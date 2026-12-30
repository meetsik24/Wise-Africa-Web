"use server";

import { z } from "zod";
import { and, count, eq, inArray, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  bookingEvents,
  bookingStatusEnum,
  bookings,
  contactMessages,
  customers,
  notifications,
  packagePriceOptions,
  packages,
  roleEnum,
  users,
  type BookingStatus,
} from "@/db/schema";
import { AuthError, assertPermission, hashPassword } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { passwordSchema } from "@/lib/password";
import { can, visibleNotificationTypes } from "@/lib/permissions";
import { runAction, type ActionResult } from "@/lib/action-result";
import { audit, diffObjects, getSettings, nextBookingReference, saveSettings } from "@/lib/server/common";
import { estimateTotal, formatMoney } from "@/lib/pricing";
import { BOOKING_STATUS_LABEL } from "@/lib/booking-status";
import { confirmedPriceError, statusChangeError } from "@/components/admin/ops/booking-rules";

// ---------- zod helpers ----------
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be at most ${max} characters.`)
    .optional()
    .transform((v) => (v ? v : null));
const optDate = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))), "Enter a valid date.");
const id = z.coerce.number().int().positive();
const optId = z
  .string()
  .optional()
  .transform((v) => (v ? Number(v) : null))
  .refine((v) => v === null || (Number.isInteger(v) && v > 0), "Invalid selection.");
const guestsNum = (min: number) => z.coerce.number().int().min(min).max(500);
const optEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(200)
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || z.email().safeParse(v).success, "Enter a valid email.");
const money = z.coerce.number().finite().min(0).max(100_000_000);

function form(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") out[k] = v;
  return out;
}

function revalidateBooking(bookingId: number) {
  revalidatePath(`/admin/bookings/${bookingId}`);
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/calendar");
  revalidatePath("/admin");
}

async function loadBooking(bookingId: number) {
  const [b] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  if (!b) throw new UserError("Booking not found.");
  return b;
}

async function priceSnapshot(packageId: number, priceOptionId: number | null, guests: number) {
  const [pkg] = await db.select().from(packages).where(eq(packages.id, packageId)).limit(1);
  if (!pkg) throw new UserError("Package not found.");
  if (priceOptionId === null) return { pkg, option: null, estimate: null };
  const [option] = await db
    .select()
    .from(packagePriceOptions)
    .where(and(eq(packagePriceOptions.id, priceOptionId), eq(packagePriceOptions.packageId, packageId)))
    .limit(1);
  if (!option) throw new UserError("That price option does not belong to the selected package.");
  if (option.maximumGuests && guests > option.maximumGuests) {
    throw new UserError(`This price option allows at most ${option.maximumGuests} guests.`);
  }
  return { pkg, option, estimate: estimateTotal(option, guests) };
}

// ======================================================================
// Bookings
// ======================================================================

const CreateBookingSchema = z
  .object({
    customerMode: z.enum(["existing", "new"]),
    customerId: optId,
    name: optText(160),
    email: optEmail,
    phone: optText(40),
    whatsapp: optText(40),
    country: optText(80),
    packageId: id,
    priceOptionId: optId,
    bookingType: z.enum(["shared", "private"]).default("shared"),
    adults: guestsNum(1),
    children: guestsNum(0).default(0),
    travelDate: optDate,
    pickupLocation: optText(500),
    specialRequests: optText(4000),
    internalNotes: optText(4000),
    assignedTo: optId,
    initialStatus: z.enum(["new_inquiry", "pending_review", "awaiting_customer_confirmation"]).default("new_inquiry"),
  })
  .superRefine((v, ctx) => {
    if (v.customerMode === "existing" && !v.customerId)
      ctx.addIssue({ code: "custom", path: ["customerId"], message: "Choose a customer." });
    if (v.customerMode === "new" && !v.name)
      ctx.addIssue({ code: "custom", path: ["name"], message: "Customer name is required." });
    if (v.customerMode === "new" && !v.email && !v.phone)
      ctx.addIssue({ code: "custom", path: ["email"], message: "Enter an email or phone number for the customer." });
  });

export async function createBookingAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("bookings:edit");
    const v = CreateBookingSchema.parse(form(fd));
    const guests = v.adults + v.children;
    const { pkg, option, estimate } = await priceSnapshot(v.packageId, v.priceOptionId, guests);
    const settings = await getSettings();

    let customerId = v.customerId;
    if (v.customerMode === "existing") {
      const [c] = await db.select({ id: customers.id }).from(customers).where(eq(customers.id, customerId!)).limit(1);
      if (!c) throw new UserError("Customer not found.");
    } else {
      const existing = v.email
        ? (await db.select({ id: customers.id }).from(customers).where(sql`lower(${customers.email}) = ${v.email}`).limit(1))[0]
        : undefined;
      if (existing) customerId = existing.id;
      else {
        const [c] = await db
          .insert(customers)
          .values({ name: v.name!, email: v.email, phone: v.phone, whatsapp: v.whatsapp, country: v.country })
          .returning({ id: customers.id });
        customerId = c.id;
        await audit(user.id, "customer.create", "customer", c.id, { name: v.name, email: v.email });
      }
    }

    if (v.assignedTo) {
      const [u] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, v.assignedTo), eq(users.active, true)));
      if (!u) throw new UserError("Assigned staff member not found.");
    }

    const reference = await nextBookingReference();
    const [b] = await db
      .insert(bookings)
      .values({
        reference,
        customerId: customerId!,
        packageId: pkg.id,
        priceOptionId: option?.id ?? null,
        packageName: pkg.name,
        bookingType: option?.bookingType ?? v.bookingType,
        priceBasis: option?.priceBasis ?? null,
        unitPrice: option?.priceAmount ?? null,
        travelDate: v.travelDate,
        adults: v.adults,
        children: v.children,
        guests,
        pickupLocation: v.pickupLocation,
        specialRequests: v.specialRequests,
        internalNotes: v.internalNotes,
        estimatedTotal: estimate === null ? null : String(estimate),
        currency: option?.currency ?? settings.currency ?? "USD",
        status: v.initialStatus,
        source: "admin",
        assignedTo: v.assignedTo,
      })
      .returning({ id: bookings.id });
    await db.insert(bookingEvents).values({
      bookingId: b.id,
      userId: user.id,
      type: "created",
      toStatus: v.initialStatus,
      message: `Booking created by ${user.name}${estimate !== null ? ` — estimate ${formatMoney(estimate, option?.currency)}` : " — price on request"}.`,
    });
    await audit(user.id, "booking.create", "booking", b.id, { reference, packageId: pkg.id, priceOptionId: option?.id, guests, estimate });
    revalidateBooking(b.id);
    revalidatePath("/admin/customers");
    redirect(`/admin/bookings/${b.id}?created=1`);
  });
}

const UpdateBookingSchema = z.object({
  id,
  priceOptionId: optId,
  bookingType: z.enum(["shared", "private"]).optional(),
  adults: guestsNum(1),
  children: guestsNum(0).default(0),
  travelDate: optDate,
  pickupLocation: optText(500),
  specialRequests: optText(4000),
});

export async function updateBookingDetailsAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("bookings:edit");
    const v = UpdateBookingSchema.parse(form(fd));
    const b = await loadBooking(v.id);
    if (["completed", "cancelled", "refunded"].includes(b.status)) {
      throw new UserError("Completed, cancelled or refunded bookings cannot be edited.");
    }
    const guests = v.adults + v.children;
    const next: Partial<typeof bookings.$inferInsert> = {
      travelDate: v.travelDate,
      adults: v.adults,
      children: v.children,
      guests,
      pickupLocation: v.pickupLocation,
      specialRequests: v.specialRequests,
    };
    const priceRelevant = guests !== b.guests || v.priceOptionId !== b.priceOptionId;
    if (b.packageId && priceRelevant) {
      const { option, estimate } = await priceSnapshot(b.packageId, v.priceOptionId, guests);
      Object.assign(next, {
        priceOptionId: option?.id ?? null,
        bookingType: option?.bookingType ?? v.bookingType ?? b.bookingType,
        priceBasis: option?.priceBasis ?? null,
        unitPrice: option?.priceAmount ?? null,
        estimatedTotal: estimate === null ? null : String(estimate),
      });
      if (option && Number(b.amountPaid) <= 0) next.currency = option.currency;
    } else if (!v.priceOptionId && v.bookingType) {
      next.bookingType = v.bookingType;
    }
    const diff = diffObjects(b as unknown as Record<string, unknown>, next as Record<string, unknown>);
    if (!Object.keys(diff).length) return { ok: true, message: "No changes." };
    await db.update(bookings).set(next).where(eq(bookings.id, b.id));
    const priceWarning = priceRelevant && b.confirmedTotal ? " Guests or price option changed after the price was confirmed — review the confirmed total." : "";
    await db.insert(bookingEvents).values({
      bookingId: b.id,
      userId: user.id,
      type: "updated",
      message: `Details updated: ${Object.keys(diff).join(", ")}.${priceWarning}`,
    });
    await audit(user.id, "booking.update", "booking", b.id, diff);
    revalidateBooking(b.id);
    return { ok: true, message: `Booking updated.${priceWarning}` };
  });
}

const ConfirmPriceSchema = z.object({
  id,
  amount: money,
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a 3-letter currency code."),
  note: z.string().trim().min(5, "Explain what the final price includes (at least 5 characters).").max(2000),
});

export async function confirmPriceAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("bookings:confirm_price");
    const v = ConfirmPriceSchema.parse(form(fd));
    const b = await loadBooking(v.id);
    const err = confirmedPriceError(v.amount, b.amountPaid, b.status);
    if (err) throw new UserError(err);
    if (Number(b.amountPaid) > 0 && v.currency !== b.currency) {
      throw new UserError(`Payments were already recorded in ${b.currency}; keep the same currency.`);
    }
    const amount = v.amount.toFixed(2);
    await db
      .update(bookings)
      .set({ confirmedTotal: amount, currency: v.currency, priceConfirmedAt: new Date(), priceConfirmedBy: user.id })
      .where(eq(bookings.id, b.id));
    const was = b.confirmedTotal ? ` (was ${formatMoney(b.confirmedTotal, b.currency)})` : "";
    await db.insert(bookingEvents).values({
      bookingId: b.id,
      userId: user.id,
      type: "price_confirmed",
      message: `Final price confirmed: ${formatMoney(amount, v.currency)}${was}. ${v.note}`,
    });
    await audit(user.id, "booking.confirm_price", "booking", b.id, {
      confirmedTotal: [b.confirmedTotal, amount],
      currency: [b.currency, v.currency],
      note: v.note,
    });
    revalidateBooking(b.id);
    return { ok: true, message: `Final price confirmed: ${formatMoney(amount, v.currency)}.` };
  });
}

const StatusSchema = z.object({
  id,
  to: z.enum(bookingStatusEnum.enumValues),
  note: optText(2000),
});

export async function changeBookingStatusAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("bookings:edit");
    const v = StatusSchema.parse(form(fd));
    if (v.to === "refunded" && !can(user.role, "payments:refund")) throw new AuthError("Only staff who can record refunds may mark a booking as refunded.");
    const result = await db.transaction(async (tx) => {
      const [b] = await tx.select().from(bookings).where(eq(bookings.id, v.id)).for("update").limit(1);
      if (!b) throw new UserError("Booking not found.");
      // Enforced server-side (never trust the UI): transition map + confirmed price + verified payments.
      const err = statusChangeError(b, v.to);
      if (err) throw new UserError(err);
      await tx.update(bookings).set({ status: v.to }).where(eq(bookings.id, b.id));
      await tx.insert(bookingEvents).values({
        bookingId: b.id,
        userId: user.id,
        type: "status_change",
        fromStatus: b.status,
        toStatus: v.to,
        message: v.note,
      });
      return b.status as BookingStatus;
    });
    await audit(user.id, "booking.status", "booking", v.id, { status: [result, v.to], note: v.note });
    revalidateBooking(v.id);
    return { ok: true, message: `Status changed to ${BOOKING_STATUS_LABEL[v.to]}.` };
  });
}

export async function assignBookingAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("bookings:edit");
    const v = z.object({ id, assignedTo: optId }).parse(form(fd));
    const b = await loadBooking(v.id);
    let name = "nobody";
    if (v.assignedTo) {
      const [u] = await db
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(and(eq(users.id, v.assignedTo), eq(users.active, true)));
      if (!u) throw new UserError("Staff member not found or inactive.");
      name = u.name;
    }
    if (b.assignedTo === v.assignedTo) return { ok: true, message: "No changes." };
    await db.update(bookings).set({ assignedTo: v.assignedTo }).where(eq(bookings.id, b.id));
    await db.insert(bookingEvents).values({ bookingId: b.id, userId: user.id, type: "assigned", message: `Assigned to ${name}.` });
    await audit(user.id, "booking.assign", "booking", b.id, { assignedTo: [b.assignedTo, v.assignedTo] });
    revalidateBooking(b.id);
    return { ok: true, message: `Assigned to ${name}.` };
  });
}

export async function saveInternalNotesAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("bookings:edit");
    const v = z.object({ id, internalNotes: optText(8000) }).parse(form(fd));
    const b = await loadBooking(v.id);
    await db.update(bookings).set({ internalNotes: v.internalNotes }).where(eq(bookings.id, b.id));
    await audit(user.id, "booking.internal_notes", "booking", b.id, { internalNotes: [b.internalNotes, v.internalNotes] });
    revalidateBooking(b.id);
    return { ok: true, message: "Internal notes saved." };
  });
}

export async function addBookingNoteAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("bookings:view");
    if (!can(user.role, "bookings:edit") && !can(user.role, "bookings:confirm_price")) throw new AuthError();
    const v = z.object({ id, message: z.string().trim().min(1, "Write a note.").max(4000) }).parse(form(fd));
    await loadBooking(v.id);
    await db.insert(bookingEvents).values({ bookingId: v.id, userId: user.id, type: "note", message: v.message });
    await audit(user.id, "booking.note", "booking", v.id, { message: v.message });
    revalidateBooking(v.id);
    return { ok: true, message: "Note added." };
  });
}

// ======================================================================
// Customers
// ======================================================================

const CustomerSchema = z.object({
  id,
  name: z.string().trim().min(1, "Name is required.").max(160),
  email: optEmail,
  phone: optText(40),
  whatsapp: optText(40),
  country: optText(80),
  notes: optText(8000),
});

export async function updateCustomerAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("customers:edit");
    const v = CustomerSchema.parse(form(fd));
    const [c] = await db.select().from(customers).where(eq(customers.id, v.id)).limit(1);
    if (!c) throw new UserError("Customer not found.");
    const { id: cid, ...next } = v;
    const diff = diffObjects(c as unknown as Record<string, unknown>, next);
    if (!Object.keys(diff).length) return { ok: true, message: "No changes." };
    await db.update(customers).set(next).where(eq(customers.id, cid));
    await audit(user.id, "customer.update", "customer", cid, diff);
    revalidatePath(`/admin/customers/${cid}`);
    revalidatePath("/admin/customers");
    return { ok: true, message: "Customer saved." };
  });
}

/** The public form never changes an existing customer; staff accept or dismiss the details typed there. */
export async function reviewContactAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("customers:edit");
    const v = z.object({ id, decision: z.enum(["accept", "dismiss"]) }).parse(form(fd));
    const done = await db.transaction(async (tx) => {
      const [b] = await tx.select().from(bookings).where(eq(bookings.id, v.id)).for("update").limit(1);
      if (!b) throw new UserError("Booking not found.");
      const sent = b.submittedContact;
      if (!sent) return null;
      const [c] = await tx.select().from(customers).where(eq(customers.id, b.customerId)).for("update").limit(1);
      const next = { name: sent.name, phone: sent.phone, whatsapp: sent.phone, ...(sent.country ? { country: sent.country } : {}) };
      if (v.decision === "accept") await tx.update(customers).set(next).where(eq(customers.id, c.id));
      await tx.update(bookings).set({ submittedContact: null }).where(eq(bookings.id, b.id));
      await tx.insert(bookingEvents).values({
        bookingId: b.id,
        userId: user.id,
        type: "note",
        message: v.decision === "accept" ? "New contact details from the website form accepted." : `New contact details from the website form dismissed (${sent.name}, ${sent.phone}).`,
      });
      return { customerId: c.id, diff: diffObjects(c as unknown as Record<string, unknown>, next) };
    });
    if (!done) return { ok: true, message: "Already reviewed." };
    if (v.decision === "accept") await audit(user.id, "customer.update", "customer", done.customerId, done.diff);
    else await audit(user.id, "booking.contact_dismissed", "booking", v.id);
    revalidateBooking(v.id);
    revalidatePath(`/admin/customers/${done.customerId}`);
    return { ok: true, message: v.decision === "accept" ? "Customer updated." : "Dismissed." };
  });
}

// ======================================================================
// Staff (super admin)
// ======================================================================

const roleSchema = z.enum(roleEnum.enumValues);
async function activeSuperAdminsExcluding(userId: number) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(users)
    .where(and(eq(users.role, "super_admin"), eq(users.active, true), ne(users.id, userId)));
  return n;
}

async function loadStaff(userId: number) {
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u) throw new UserError("User not found.");
  return u;
}

export async function createStaffAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const me = await assertPermission("staff:manage");
    const v = z
      .object({
        name: z.string().trim().min(2, "Name is required.").max(120),
        email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email.")),
        role: roleSchema,
        password: passwordSchema,
      })
      .parse(form(fd));
    const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, v.email)).limit(1);
    if (exists) throw new UserError("A user with that email already exists.");
    const [u] = await db
      .insert(users)
      .values({ name: v.name, email: v.email, role: v.role, passwordHash: await hashPassword(v.password) })
      .returning({ id: users.id });
    await audit(me.id, "user.create", "user", u.id, { name: v.name, email: v.email, role: v.role });
    revalidatePath("/admin/staff");
    return { ok: true, message: `${v.name} can now sign in with the temporary password.` };
  });
}

export async function changeRoleAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const me = await assertPermission("staff:manage");
    const v = z.object({ id, role: roleSchema }).parse(form(fd));
    const u = await loadStaff(v.id);
    if (u.role === v.role) return { ok: true, message: "No changes." };
    if (u.id === me.id) throw new UserError("You cannot change your own role.");
    if (u.role === "super_admin" && u.active && (await activeSuperAdminsExcluding(u.id)) === 0) {
      throw new UserError("This is the last active Super Admin and cannot be demoted.");
    }
    // Role is embedded in the session token, so force a fresh sign-in.
    await db
      .update(users)
      .set({ role: v.role, sessionVersion: sql`${users.sessionVersion} + 1` })
      .where(eq(users.id, u.id));
    await audit(me.id, "user.role", "user", u.id, { role: [u.role, v.role] });
    revalidatePath("/admin/staff");
    return { ok: true, message: "Role updated. The user must sign in again." };
  });
}

export async function setStaffActiveAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const me = await assertPermission("staff:manage");
    const v = z.object({ id, active: z.enum(["true", "false"]).transform((s) => s === "true") }).parse(form(fd));
    const u = await loadStaff(v.id);
    if (u.id === me.id && !v.active) throw new UserError("You cannot deactivate your own account.");
    if (!v.active && u.role === "super_admin" && (await activeSuperAdminsExcluding(u.id)) === 0) {
      throw new UserError("This is the last active Super Admin and cannot be deactivated.");
    }
    await db
      .update(users)
      .set({ active: v.active, sessionVersion: sql`${users.sessionVersion} + 1` })
      .where(eq(users.id, u.id));
    await audit(me.id, v.active ? "user.reactivate" : "user.deactivate", "user", u.id, { active: [u.active, v.active] });
    revalidatePath("/admin/staff");
    return { ok: true, message: v.active ? `${u.name} reactivated.` : `${u.name} deactivated and signed out.` };
  });
}

export async function resetStaffPasswordAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const me = await assertPermission("staff:manage");
    const v = z.object({ id, password: passwordSchema }).parse(form(fd));
    const u = await loadStaff(v.id);
    if (u.id === me.id) throw new UserError("Change your own password from your account page.");
    await db
      .update(users)
      .set({ passwordHash: await hashPassword(v.password), sessionVersion: sql`${users.sessionVersion} + 1` })
      .where(eq(users.id, u.id));
    await audit(me.id, "user.reset_password", "user", u.id);
    revalidatePath("/admin/staff");
    return { ok: true, message: `Password reset for ${u.name}. Share the temporary password securely.` };
  });
}

// ======================================================================
// Notifications
// ======================================================================

export async function markNotificationReadAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("notifications:view");
    const v = z.object({ id, read: z.enum(["true", "false"]).default("true") }).parse(form(fd));
    await db.update(notifications).set({ read: v.read === "true" }).where(and(eq(notifications.id, v.id), inArray(notifications.type, visibleNotificationTypes(user.role))));
    await audit(user.id, v.read === "true" ? "notification.read" : "notification.unread", "notification", v.id);
    revalidatePath("/admin", "layout");
    return { ok: true };
  });
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("notifications:view");
    const rows = await db.update(notifications).set({ read: true }).where(and(eq(notifications.read, false), inArray(notifications.type, visibleNotificationTypes(user.role)))).returning({ id: notifications.id });
    await audit(user.id, "notification.read_all", "notification", null, { count: rows.length });
    revalidatePath("/admin", "layout");
    return { ok: true, message: `${rows.length} notification(s) marked as read.` };
  });
}

export async function openNotificationAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("notifications:view");
    const v = z.object({ id }).parse(form(fd));
    const [n] = await db.update(notifications).set({ read: true }).where(and(eq(notifications.id, v.id), inArray(notifications.type, visibleNotificationTypes(user.role)))).returning();
    if (!n) throw new UserError("Notification not found.");
    await audit(user.id, "notification.read", "notification", n.id);
    revalidatePath("/admin", "layout");
    // Only internal links (no open redirects)
    const link = n.link && n.link.startsWith("/") && !n.link.startsWith("//") ? n.link : "/admin/notifications";
    redirect(link);
  });
}

// ======================================================================
// Contact messages
// ======================================================================

export async function setMessageHandledAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("messages:view");
    const v = z.object({ id, handled: z.enum(["true", "false"]).transform((s) => s === "true") }).parse(form(fd));
    const [m] = await db.update(contactMessages).set({ handled: v.handled }).where(eq(contactMessages.id, v.id)).returning({ id: contactMessages.id });
    if (!m) throw new UserError("Message not found.");
    await audit(user.id, v.handled ? "message.handled" : "message.reopened", "contact_message", v.id);
    revalidatePath("/admin/messages");
    revalidatePath(`/admin/messages/${v.id}`);
    revalidatePath("/admin");
    return { ok: true, message: v.handled ? "Marked as handled." : "Marked as open." };
  });
}

// ======================================================================
// Settings
// ======================================================================

const SOCIAL_KEYS = ["facebook", "instagram", "tiktok", "youtube", "tripadvisor", "x"] as const;
const optUrl = z
  .string()
  .trim()
  .max(300)
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https?:\/\/\S+$/.test(v), "Enter a full URL starting with https://");

const SettingsSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required.").max(160),
  tagline: z.string().trim().max(200).default(""),
  phone: optText(40),
  whatsapp: optText(40),
  email: optEmail,
  salesEmail: optEmail,
  address: optText(300),
  mapUrl: optUrl,
  officeHours: optText(200),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a 3-letter currency code.")
    .default("USD"),
  bookingTerms: z.string().trim().max(8000).default(""),
  paymentTerms: z.string().trim().max(8000).default(""),
  cancellationPolicy: z.string().trim().max(8000).default(""),
  depositPercent: z.coerce.number().min(0, "Deposit must be 0–100%.").max(100, "Deposit must be 0–100%."),
  ...Object.fromEntries(SOCIAL_KEYS.map((k) => [`social_${k}`, optUrl])),
});

export async function saveSettingsAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("settings:edit");
    const raw = SettingsSchema.parse(form(fd)) as z.infer<typeof SettingsSchema> & Record<string, string | null>;
    const before = await getSettings();
    const socials: Record<string, string | null> = { ...before.socials };
    for (const k of SOCIAL_KEYS) {
      const url = raw[`social_${k}`];
      if (url) socials[k] = url;
      else delete socials[k];
    }
    const next = {
      companyName: raw.companyName,
      tagline: raw.tagline,
      phone: raw.phone,
      whatsapp: raw.whatsapp,
      email: raw.email,
      salesEmail: raw.salesEmail,
      address: raw.address,
      mapUrl: raw.mapUrl,
      officeHours: raw.officeHours,
      currency: raw.currency,
      bookingTerms: raw.bookingTerms,
      paymentTerms: raw.paymentTerms,
      cancellationPolicy: raw.cancellationPolicy,
      depositPercent: raw.depositPercent,
      socials,
    };
    const diff = diffObjects(before as unknown as Record<string, unknown>, next);
    if (!Object.keys(diff).length) return { ok: true, message: "No changes." };
    await saveSettings(next);
    await audit(user.id, "settings.update", "settings", "site", diff);
    revalidatePath("/", "layout");
    return { ok: true, message: "Settings saved." };
  });
}
