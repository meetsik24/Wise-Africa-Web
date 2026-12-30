"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { and, eq, inArray, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { bookingEvents, bookings, contactMessages, customers, packagePriceOptions, packages, services, type SubmittedContact } from "@/db/schema";
import { runAction, type ActionResult } from "@/lib/action-result";
import { audit, nextBookingReference, notify, rateLimit } from "@/lib/server/common";
import { estimateTotal, formatMoney, isOptionValid, todayISO } from "@/lib/pricing";
import { LAST_BOOKING_COOKIE } from "@/components/site/site-utils";


const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Please keep this under ${max} characters.`)
    .optional()
    .transform((v) => (v ? v : null));

const BookingSchema = z
  .object({
    package: z.string().trim().min(1, "Please choose a tour, safari or service.").max(200),
    priceOptionId: z
      .string()
      .optional()
      .transform((v) => (v && v.trim() ? Number(v) : null))
      .refine((v) => v === null || (Number.isInteger(v) && v > 0), "Please choose shared or private."),
    vehicleOption: optionalText(120),
    travelDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Please choose your travel date.")
      .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), "Please choose a valid date.")
      .refine((d) => d > todayISO(), "Please choose a date in the future.")
      .refine((d) => d <= addYears(todayISO(), 3), "Please choose a date within the next 3 years."),
    adults: z.coerce.number().int("Whole numbers only.").min(1, "At least 1 adult is required.").max(60, "For groups over 60, please contact us."),
    children: z.coerce.number().int("Whole numbers only.").min(0).max(60, "For groups over 60, please contact us."),
    pickupLocation: optionalText(300),
    name: z.string().trim().min(2, "Please enter your full name.").max(160),
    email: z.string().trim().toLowerCase().email("Please enter a valid email address.").max(200),
    phone: z
      .string()
      .trim()
      .min(6, "Please enter a phone or WhatsApp number.")
      .max(40)
      .regex(/^[+0-9()\-\s.]+$/, "Phone numbers may contain digits, spaces and + ( ) - only."),
    country: optionalText(80),
    specialRequests: optionalText(2000),
    // honeypot: real users never see or fill this field
    website: z.string().max(0).optional(),
  });

export type BookingFormState = ActionResult<{ reference: string }>;

function addYears(iso: string, years: number): string {
  return `${Number(iso.slice(0, 4)) + years}${iso.slice(4)}`;
}

function formValues(formData: FormData) {
  const get = (k: string) => {
    const v = formData.get(k);
    return typeof v === "string" ? v : undefined;
  };
  return {
    package: get("package") ?? "",
    priceOptionId: get("priceOptionId") ?? "",
    vehicleOption: get("vehicleOption"),
    travelDate: get("travelDate") ?? "",
    adults: get("adults") ?? "1",
    children: get("children") || "0",
    pickupLocation: get("pickupLocation"),
    name: get("name") ?? "",
    email: get("email") ?? "",
    phone: get("phone") ?? "",
    country: get("country"),
    specialRequests: get("specialRequests"),
    website: get("website") ?? "",
  };
}

export async function submitBookingRequest(_prev: BookingFormState, formData: FormData): Promise<BookingFormState> {
  return runAction(async (): Promise<BookingFormState> => {
    const raw = formValues(formData);
    // Honeypot filled → silently pretend success without storing anything.
    if (raw.website) redirect("/book/confirmation");

    const data = BookingSchema.parse(raw);

    if (!(await rateLimit("booking", 5, 3600))) {
      return {
        ok: false,
        error: "You have sent several booking requests in a short time. Please try again later or contact us on WhatsApp.",
      };
    }

    const guests = data.adults + data.children;
    const isServiceSelection = data.package.startsWith("service:");

    let packageId: number | null = null;
    let serviceId: number | null = null;
    let priceOptionId: number | null = null;
    let snapshotName = "";
    let selectedVehicle: string | null = null;
    let bookingType: "shared" | "private" = "private";
    let priceBasis: "per_person" | "per_group" | null = "per_group";
    let unitPrice: string | null = null;
    let estimate: number | null = null;
    let currency = "USD";
    let summaryType = "service";

    if (isServiceSelection) {
      const svcSlug = data.package.slice("service:".length);
      const [svc] = await db
        .select()
        .from(services)
        .where(and(eq(services.slug, svcSlug), eq(services.status, "published")))
        .limit(1);
      if (!svc) {
        return { ok: false, error: "This service is not available.", fieldErrors: { package: ["Please choose an available service."] } };
      }
      if (svc.vehicleOptions.length > 0) {
        if (!data.vehicleOption || !svc.vehicleOptions.includes(data.vehicleOption)) {
          return {
            ok: false,
            error: "Please choose one of the available vehicle options.",
            fieldErrors: { vehicleOption: ["Choose an available vehicle."] },
          };
        }
        selectedVehicle = data.vehicleOption;
      }
      serviceId = svc.id;
      snapshotName = selectedVehicle ? `${svc.name} — ${selectedVehicle}` : svc.name;
      unitPrice = svc.priceAmount;
      estimate = svc.priceAmount !== null ? Number(svc.priceAmount) : null;
      currency = svc.currency;
      summaryType = selectedVehicle || svc.priceUnit;
    } else {
      // Package must be published (unavailable/draft/archived cannot be booked).
      const [pkg] = await db
        .select({ id: packages.id, name: packages.name, kind: packages.kind, status: packages.status })
        .from(packages)
        .where(and(eq(packages.slug, data.package), inArray(packages.status, ["published", "unavailable"])))
        .limit(1);
      if (!pkg) return { ok: false, error: "This tour could not be found.", fieldErrors: { package: ["Please choose a tour, safari or service."] } };
      if (pkg.status !== "published") {
        return {
          ok: false,
          error: "This tour is currently unavailable for booking. Please contact us and we will suggest an alternative.",
          fieldErrors: { package: ["Currently unavailable."] },
        };
      }
      if (!data.priceOptionId) {
        return {
          ok: false,
          error: "Please choose shared or private.",
          fieldErrors: { priceOptionId: ["Please choose shared or private."] },
        };
      }

      // Option must belong to this package and be valid today. Prices always come from the DB.
      const [option] = await db
        .select()
        .from(packagePriceOptions)
        .where(and(eq(packagePriceOptions.id, data.priceOptionId), eq(packagePriceOptions.packageId, pkg.id)))
        .limit(1);
      const today = todayISO();
      if (!option || !isOptionValid(option, today)) {
        return {
          ok: false,
          error: "That booking option is no longer available. Please choose again.",
          fieldErrors: { priceOptionId: ["Please choose shared or private."] },
        };
      }

      if (option.maximumGuests && guests > option.maximumGuests) {
        return {
          ok: false,
          error: `This option is for up to ${option.maximumGuests} guests. Please choose another option or contact us for larger groups.`,
          fieldErrors: { adults: [`Maximum ${option.maximumGuests} guests for this option.`] },
        };
      }

      packageId = pkg.id;
      priceOptionId = option.id;
      snapshotName = pkg.name;
      bookingType = option.bookingType;
      priceBasis = option.priceBasis;
      unitPrice = option.priceAmount;
      estimate = estimateTotal(option, guests, today);
      currency = option.currency;
      summaryType = option.bookingType;
    }

    const reference = await nextBookingReference();
    const viewToken = randomBytes(32).toString("base64url");

    const bookingId = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(customers)
        .where(sql`lower(${customers.email}) = ${data.email}`)
        .limit(1);
      let customerId: number;
      let submittedContact: SubmittedContact | null = null;
      if (existing) {
        customerId = existing.id;
        // Anyone can type someone else's email here, so never change the saved customer from this form.
        const digits = (v: string | null) => (v ?? "").replace(/\D/g, "");
        const samePhone = [existing.phone, existing.whatsapp].some((p) => digits(p) === digits(data.phone));
        const sameName = existing.name.trim().toLowerCase() === data.name.toLowerCase();
        const sameCountry = !data.country || existing.country?.trim().toLowerCase() === data.country.toLowerCase();
        if (!samePhone || !sameName || !sameCountry) submittedContact = { name: data.name, phone: data.phone, country: data.country };
      } else {
        const [c] = await tx
          .insert(customers)
          .values({ name: data.name, email: data.email, phone: data.phone, whatsapp: data.phone, country: data.country })
          .returning({ id: customers.id });
        customerId = c.id;
      }

      const [b] = await tx
        .insert(bookings)
        .values({
          reference,
          customerId,
          packageId,
          serviceId,
          priceOptionId,
          packageName: snapshotName,
          vehicleOption: selectedVehicle,
          bookingType,
          priceBasis,
          unitPrice,
          travelDate: data.travelDate,
          adults: data.adults,
          children: data.children,
          guests,
          pickupLocation: data.pickupLocation,
          specialRequests: data.specialRequests,
          estimatedTotal: estimate === null ? null : estimate.toFixed(2),
          currency,
          status: "new_inquiry",
          source: "website",
          viewToken,
          submittedContact,
        })
        .returning({ id: bookings.id });

      await tx.insert(bookingEvents).values({
        bookingId: b.id,
        type: "created",
        toStatus: "new_inquiry",
        message: "Booking request submitted on the website.",
      });
      return b.id;
    });

    await audit(null, "booking.request", "booking", bookingId, { reference, source: "website", serviceId });
    await notify(
      "booking",
      `New booking request ${reference}`,
      `${data.name} — ${snapshotName} (${summaryType}), ${guests} guest${guests === 1 ? "" : "s"}, ${data.travelDate}. ${
        estimate === null ? "Price on Request" : `Estimate ${formatMoney(estimate, currency)}`
      }`,
      `/admin/bookings/${bookingId}`,
    );

    const jar = await cookies();
    jar.set(LAST_BOOKING_COOKIE, viewToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/book",
      maxAge: 60 * 60 * 24,
    });

    redirect(`/book/confirmation?ref=${encodeURIComponent(reference)}`);
  });
}

// ---------- Contact form ----------
const ContactSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(160),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address.").max(200),
  phone: z
    .string()
    .trim()
    .max(40)
    .regex(/^[+0-9()\-\s.]*$/, "Phone numbers may contain digits, spaces and + ( ) - only.")
    .optional()
    .transform((v) => (v ? v : null)),
  subject: optionalText(200),
  message: z.string().trim().min(10, "Please write a little more (at least 10 characters).").max(5000),
  website: z.string().max(0).optional(),
});

export type ContactFormState = ActionResult;

export async function submitContactMessage(_prev: ContactFormState, formData: FormData): Promise<ContactFormState> {
  return runAction(async (): Promise<ContactFormState> => {
    const get = (k: string) => {
      const v = formData.get(k);
      return typeof v === "string" ? v : undefined;
    };
    const success: ContactFormState = {
      ok: true,
      message: "Thank you — your message has been sent. Our team will reply by email or WhatsApp.",
    };
    if (get("website")) return success; // honeypot

    const data = ContactSchema.parse({
      name: get("name") ?? "",
      email: get("email") ?? "",
      phone: get("phone"),
      subject: get("subject"),
      message: get("message") ?? "",
      website: "",
    });

    if (!(await rateLimit("contact", 5, 3600))) {
      return { ok: false, error: "You have sent several messages in a short time. Please try again later or contact us on WhatsApp." };
    }

    const [m] = await db
      .insert(contactMessages)
      .values({ name: data.name, email: data.email, phone: data.phone, subject: data.subject, message: data.message })
      .returning({ id: contactMessages.id });

    await notify(
      "contact",
      `New message from ${data.name}`,
      data.subject ? `${data.subject} — ${data.message.slice(0, 160)}` : data.message.slice(0, 200),
      `/admin/messages?id=${m.id}`,
    );
    return success;
  });
}
