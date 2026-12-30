import {
  pgTable,
  pgEnum,
  serial,
  integer,
  text,
  varchar,
  boolean,
  numeric,
  date,
  timestamp,
  jsonb,
  primaryKey,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ---------- Enums ----------
export const roleEnum = pgEnum("role", [
  "super_admin",
  "manager",
  "sales",
  "accountant",
  "operations",
  "seo_editor",
]);

export const packageKindEnum = pgEnum("package_kind", ["safari", "zanzibar_tour"]);
export const categoryKindEnum = pgEnum("category_kind", ["safari", "zanzibar_tour"]);
export const contentKindEnum = pgEnum("content_kind", ["blog", "destination", "landing", "site_page"]);
export const contentStatusEnum = pgEnum("content_status", ["draft", "published", "archived"]);

export const packageStatusEnum = pgEnum("package_status", [
  "draft",
  "published",
  "unavailable",
  "archived",
]);

export const bookingTypeEnum = pgEnum("booking_type", ["shared", "private"]);
export const priceBasisEnum = pgEnum("price_basis", ["per_person", "per_group"]);
export const itemKindEnum = pgEnum("item_kind", ["inclusion", "exclusion"]);

export const bookingStatusEnum = pgEnum("booking_status", [
  "new_inquiry",
  "pending_review",
  "awaiting_customer_confirmation",
  "awaiting_payment",
  "partially_paid",
  "payment_received",
  "confirmed",
  "in_progress",
  "completed",
  "cancelled",
  "refunded",
]);

export const bookingSourceEnum = pgEnum("booking_source", ["website", "admin"]);

export const paymentProviderEnum = pgEnum("payment_provider", [
  "paygrid",
  "pesapal",
  "selcom",
  "cash",
  "bank",
  "mobile_money",
  "other",
]);

export const paymentStatusEnum = pgEnum("payment_status", [
  "pending",
  "completed",
  "failed",
  "cancelled",
  "refunded",
]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// ---------- Users / staff ----------
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 200 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("sales"),
  active: boolean("active").notNull().default(true),
  // bumping this invalidates all existing sessions of the user
  sessionVersion: integer("session_version").notNull().default(1),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  ...timestamps,
});

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: serial("id").primaryKey(),
    key: varchar("key", { length: 255 }).notNull(), // email or ip or rate-limit bucket
    success: boolean("success").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_attempts_key_idx").on(t.key, t.createdAt)],
);

// ---------- Catalog ----------
export const categories = pgTable(
  "categories",
  {
    id: serial("id").primaryKey(),
    slug: varchar("slug", { length: 120 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    kind: categoryKindEnum("kind").notNull(),
    description: text("description"),
    imageUrl: text("image_url"),
    imageAlt: varchar("image_alt", { length: 255 }),
    heading: varchar("heading", { length: 200 }),
    metaTitle: varchar("meta_title", { length: 160 }),
    metaDescription: varchar("meta_description", { length: 320 }),
    sort: integer("sort").notNull().default(0),
    ...timestamps,
  },
  (t) => [uniqueIndex("categories_kind_slug_uq").on(t.kind, t.slug)],
);

export type ItineraryDay = { day: number; title: string; description: string };

export const packages = pgTable(
  "packages",
  {
    id: serial("id").primaryKey(),
    kind: packageKindEnum("kind").notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    slug: varchar("slug", { length: 200 }).notNull().unique(),
    destination: varchar("destination", { length: 200 }),
    circuit: varchar("circuit", { length: 80 }),
    durationDays: integer("duration_days"),
    durationNights: integer("duration_nights"),
    durationLabel: varchar("duration_label", { length: 120 }),
    departurePoint: varchar("departure_point", { length: 160 }),
    transport: text("transport"),
    transportIncluded: boolean("transport_included"),
    accommodation: text("accommodation"),
    pickup: text("pickup"),
    shortDescription: text("short_description"),
    description: text("description"),
    highlights: jsonb("highlights").$type<string[]>().notNull().default([]),
    itinerary: jsonb("itinerary").$type<ItineraryDay[]>().notNull().default([]),
    whatToBring: jsonb("what_to_bring").$type<string[]>().notNull().default([]),
    bestTime: text("best_time"),
    status: packageStatusEnum("status").notNull().default("draft"),
    featured: boolean("featured").notNull().default(false),
    // Reference data from the brief (not shown as selling price)
    currentWebsitePriceUsd: numeric("current_website_price_usd", { precision: 12, scale: 2 }),
    suggestedMinUsd: numeric("suggested_min_usd", { precision: 12, scale: 2 }),
    suggestedMaxUsd: numeric("suggested_max_usd", { precision: 12, scale: 2 }),
    confirmationNotes: text("confirmation_notes"), // e.g. fees to confirm before "all-inclusive"
    internalNotes: text("internal_notes"),
    heading: varchar("heading", { length: 200 }),
    metaTitle: varchar("meta_title", { length: 160 }),
    metaDescription: varchar("meta_description", { length: 320 }),
    ogImageUrl: text("og_image_url"),
    sort: integer("sort").notNull().default(0),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("packages_kind_status_idx").on(t.kind, t.status)],
);

export const packageCategories = pgTable(
  "package_categories",
  {
    packageId: integer("package_id")
      .notNull()
      .references(() => packages.id, { onDelete: "cascade" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.packageId, t.categoryId] })],
);

/**
 * Price options (safari brief section 7). price_amount NULL means "Price on Request".
 */
export const packagePriceOptions = pgTable(
  "package_price_options",
  {
    id: serial("id").primaryKey(),
    packageId: integer("package_id")
      .notNull()
      .references(() => packages.id, { onDelete: "cascade" }),
    bookingType: bookingTypeEnum("booking_type").notNull(),
    label: varchar("label", { length: 160 }),
    priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    priceBasis: priceBasisEnum("price_basis").notNull().default("per_person"),
    isFromPrice: boolean("is_from_price").notNull().default(true),
    minimumGuests: integer("minimum_guests").notNull().default(1),
    maximumGuests: integer("maximum_guests"),
    validFrom: date("valid_from"),
    validTo: date("valid_to"),
    notes: text("notes"),
    active: boolean("active").notNull().default(true),
    sort: integer("sort").notNull().default(0),
    ...timestamps,
  },
  (t) => [index("price_options_package_idx").on(t.packageId)],
);

export const packageItems = pgTable(
  "package_items",
  {
    id: serial("id").primaryKey(),
    packageId: integer("package_id")
      .notNull()
      .references(() => packages.id, { onDelete: "cascade" }),
    kind: itemKindEnum("kind").notNull(),
    text: text("text").notNull(),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("package_items_package_idx").on(t.packageId)],
);

export const packageImages = pgTable(
  "package_images",
  {
    id: serial("id").primaryKey(),
    packageId: integer("package_id")
      .notNull()
      .references(() => packages.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    alt: varchar("alt", { length: 255 }),
    sort: integer("sort").notNull().default(0),
    isPrimary: boolean("is_primary").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("package_images_package_idx").on(t.packageId)],
);

/** Group discounts are kept separate so they never change chart prices. */
export const groupDiscounts = pgTable("group_discounts", {
  id: serial("id").primaryKey(),
  packageId: integer("package_id").references(() => packages.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 160 }).notNull(),
  minGuests: integer("min_guests").notNull().default(4),
  percent: numeric("percent", { precision: 5, scale: 2 }),
  amountOff: numeric("amount_off", { precision: 12, scale: 2 }),
  active: boolean("active").notNull().default(true),
  notes: text("notes"),
  ...timestamps,
});

// ---------- Services (Transfer, Car Hire, etc.) ----------
export const services = pgTable(
  "services",
  {
    id: serial("id").primaryKey(),
    slug: varchar("slug", { length: 200 }).notNull().unique(),
    name: varchar("name", { length: 200 }).notNull(),
    heading: varchar("heading", { length: 200 }),
    shortDescription: text("short_description"),
    description: text("description"),
    priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    priceUnit: varchar("price_unit", { length: 80 }).notNull().default("per service"),
    vehicleOptions: jsonb("vehicle_options").$type<string[]>().notNull().default([]),
    highlights: jsonb("highlights").$type<string[]>().notNull().default([]),
    imageUrl: text("image_url"),
    imageAlt: varchar("image_alt", { length: 255 }),
    metaTitle: varchar("meta_title", { length: 160 }),
    metaDescription: varchar("meta_description", { length: 320 }),
    status: contentStatusEnum("status").notNull().default("published"),
    featured: boolean("featured").notNull().default(true),
    sort: integer("sort").notNull().default(0),
    ...timestamps,
  },
  (t) => [index("services_status_idx").on(t.status)],
);

// ---------- CMS Content (Blog, Destinations, Landing pages, Core page overrides) ----------
export const contentPages = pgTable(
  "content_pages",
  {
    id: serial("id").primaryKey(),
    kind: contentKindEnum("kind").notNull(),
    slug: varchar("slug", { length: 200 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    heading: varchar("heading", { length: 200 }),
    excerpt: text("excerpt"),
    body: text("body"),
    heroImageUrl: text("hero_image_url"),
    heroImageAlt: varchar("hero_image_alt", { length: 255 }),
    metaTitle: varchar("meta_title", { length: 160 }),
    metaDescription: varchar("meta_description", { length: 320 }),
    ogImageUrl: text("og_image_url"),
    authorName: varchar("author_name", { length: 120 }),
    destinationMatch: varchar("destination_match", { length: 160 }),
    status: contentStatusEnum("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    sort: integer("sort").notNull().default(0),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("content_pages_kind_slug_uq").on(t.kind, t.slug),
    index("content_pages_kind_status_idx").on(t.kind, t.status),
  ],
);

// ---------- Media Library ----------
export const mediaAssets = pgTable(
  "media_assets",
  {
    id: serial("id").primaryKey(),
    url: text("url").notNull().unique(),
    filename: varchar("filename", { length: 255 }).notNull(),
    alt: varchar("alt", { length: 255 }),
    caption: varchar("caption", { length: 300 }),
    folder: varchar("folder", { length: 60 }).notNull().default("media"),
    mimeType: varchar("mime_type", { length: 80 }),
    sizeBytes: integer("size_bytes"),
    uploadedBy: integer("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("media_assets_folder_idx").on(t.folder), index("media_assets_created_idx").on(t.createdAt)],
);

// ---------- URL Redirects (auto-created on slug change + manual SEO rules) ----------
export const redirects = pgTable(
  "redirects",
  {
    id: serial("id").primaryKey(),
    fromPath: varchar("from_path", { length: 300 }).notNull().unique(),
    toPath: varchar("to_path", { length: 300 }).notNull(),
    statusCode: integer("status_code").notNull().default(301),
    active: boolean("active").notNull().default(true),
    note: varchar("note", { length: 300 }),
    ...timestamps,
  },
  (t) => [index("redirects_active_idx").on(t.active)],
);

// ---------- CRM / bookings ----------
export const customers = pgTable(
  "customers",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 160 }).notNull(),
    email: varchar("email", { length: 200 }),
    phone: varchar("phone", { length: 40 }),
    whatsapp: varchar("whatsapp", { length: 40 }),
    country: varchar("country", { length: 80 }),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [index("customers_email_idx").on(t.email)],
);

export type SubmittedContact = { name: string; phone: string; country: string | null };

export const bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    reference: varchar("reference", { length: 20 }).notNull().unique(),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    packageId: integer("package_id").references(() => packages.id, { onDelete: "set null" }),
    serviceId: integer("service_id").references(() => services.id, { onDelete: "set null" }),
    priceOptionId: integer("price_option_id").references(() => packagePriceOptions.id, {
      onDelete: "set null",
    }),
    // snapshot fields so history survives catalog edits
    packageName: varchar("package_name", { length: 200 }).notNull(),
    vehicleOption: varchar("vehicle_option", { length: 120 }),
    bookingType: bookingTypeEnum("booking_type").notNull().default("shared"),
    priceBasis: priceBasisEnum("price_basis"),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }),
    travelDate: date("travel_date"),
    adults: integer("adults").notNull().default(1),
    children: integer("children").notNull().default(0),
    guests: integer("guests").notNull().default(1),
    pickupLocation: text("pickup_location"),
    specialRequests: text("special_requests"),
    estimatedTotal: numeric("estimated_total", { precision: 12, scale: 2 }),
    confirmedTotal: numeric("confirmed_total", { precision: 12, scale: 2 }),
    priceConfirmedAt: timestamp("price_confirmed_at", { withTimezone: true }),
    priceConfirmedBy: integer("price_confirmed_by").references(() => users.id),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    amountPaid: numeric("amount_paid", { precision: 12, scale: 2 }).notNull().default("0"),
    status: bookingStatusEnum("status").notNull().default("new_inquiry"),
    source: bookingSourceEnum("source").notNull().default("website"),
    assignedTo: integer("assigned_to").references(() => users.id, { onDelete: "set null" }),
    internalNotes: text("internal_notes"),
    /** Random secret kept in the customer's browser; the reference is guessable, this is not. */
    viewToken: varchar("view_token", { length: 64 }),
    /** Details typed on the public form when they differ from the existing customer; staff accept or dismiss them. */
    submittedContact: jsonb("submitted_contact").$type<SubmittedContact>(),
    ...timestamps,
  },
  (t) => [
    index("bookings_status_idx").on(t.status),
    index("bookings_travel_date_idx").on(t.travelDate),
  ],
);

export const bookingEvents = pgTable(
  "booking_events",
  {
    id: serial("id").primaryKey(),
    bookingId: integer("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    type: varchar("type", { length: 40 }).notNull(), // status_change | note | payment | price_confirmed | created
    fromStatus: bookingStatusEnum("from_status"),
    toStatus: bookingStatusEnum("to_status"),
    message: text("message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("booking_events_booking_idx").on(t.bookingId)],
);

export const bookingCounters = pgTable("booking_counters", {
  year: integer("year").primaryKey(),
  last: integer("last").notNull().default(0),
});

// ---------- Payments ----------
export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    bookingId: integer("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "restrict" }),
    provider: paymentProviderEnum("provider").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    status: paymentStatusEnum("status").notNull().default("pending"),
    // Selcom order id we generate; unique => webhook idempotency
    providerOrderId: varchar("provider_order_id", { length: 80 }).unique(),
    providerTransId: varchar("provider_trans_id", { length: 120 }),
    providerReference: varchar("provider_reference", { length: 120 }),
    paymentGatewayUrl: text("payment_gateway_url"),
    // public token used for /pay/[token]
    publicToken: varchar("public_token", { length: 64 }).unique(),
    channel: varchar("channel", { length: 60 }),
    reference: varchar("reference", { length: 160 }), // manual payment reference (bank slip, M-Pesa code)
    notes: text("notes"),
    rawPayload: jsonb("raw_payload"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    // set once the amount was applied to bookings.amount_paid; guards double counting
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("payments_booking_idx").on(t.bookingId), index("payments_status_idx").on(t.status)],
);

export const webhookEvents = pgTable("webhook_events", {
  id: serial("id").primaryKey(),
  provider: varchar("provider", { length: 40 }).notNull(),
  orderId: varchar("order_id", { length: 80 }),
  payload: jsonb("payload"),
  headers: jsonb("headers"),
  processed: boolean("processed").notNull().default(false),
  result: text("result"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Admin support ----------
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    action: varchar("action", { length: 80 }).notNull(),
    entity: varchar("entity", { length: 60 }).notNull(),
    entityId: varchar("entity_id", { length: 60 }),
    diff: jsonb("diff"),
    ip: varchar("ip", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_entity_idx").on(t.entity, t.entityId), index("audit_created_idx").on(t.createdAt)],
);

export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  type: varchar("type", { length: 40 }).notNull(), // booking | payment | contact | system
  title: varchar("title", { length: 200 }).notNull(),
  body: text("body"),
  link: text("link"),
  read: boolean("read").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  key: varchar("key", { length: 80 }).primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const contactMessages = pgTable("contact_messages", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 200 }).notNull(),
  phone: varchar("phone", { length: 40 }),
  subject: varchar("subject", { length: 200 }),
  message: text("message").notNull(),
  handled: boolean("handled").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const rateLimits = pgTable("rate_limits", {
  key: varchar("key", { length: 255 }).primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Relations ----------
export const packagesRelations = relations(packages, ({ many }) => ({
  priceOptions: many(packagePriceOptions),
  items: many(packageItems),
  images: many(packageImages),
  categories: many(packageCategories),
}));
export const categoriesRelations = relations(categories, ({ many }) => ({
  packages: many(packageCategories),
}));
export const packageCategoriesRelations = relations(packageCategories, ({ one }) => ({
  package: one(packages, { fields: [packageCategories.packageId], references: [packages.id] }),
  category: one(categories, { fields: [packageCategories.categoryId], references: [categories.id] }),
}));
export const priceOptionsRelations = relations(packagePriceOptions, ({ one }) => ({
  package: one(packages, { fields: [packagePriceOptions.packageId], references: [packages.id] }),
}));
export const itemsRelations = relations(packageItems, ({ one }) => ({
  package: one(packages, { fields: [packageItems.packageId], references: [packages.id] }),
}));
export const imagesRelations = relations(packageImages, ({ one }) => ({
  package: one(packages, { fields: [packageImages.packageId], references: [packages.id] }),
}));
export const customersRelations = relations(customers, ({ many }) => ({
  bookings: many(bookings),
}));
export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  customer: one(customers, { fields: [bookings.customerId], references: [customers.id] }),
  package: one(packages, { fields: [bookings.packageId], references: [packages.id] }),
  service: one(services, { fields: [bookings.serviceId], references: [services.id] }),
  priceOption: one(packagePriceOptions, {
    fields: [bookings.priceOptionId],
    references: [packagePriceOptions.id],
  }),
  assignee: one(users, { fields: [bookings.assignedTo], references: [users.id] }),
  events: many(bookingEvents),
  payments: many(payments),
}));
export const bookingEventsRelations = relations(bookingEvents, ({ one }) => ({
  booking: one(bookings, { fields: [bookingEvents.bookingId], references: [bookings.id] }),
  user: one(users, { fields: [bookingEvents.userId], references: [users.id] }),
}));
export const paymentsRelations = relations(payments, ({ one }) => ({
  booking: one(bookings, { fields: [payments.bookingId], references: [bookings.id] }),
}));
export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  user: one(users, { fields: [auditLogs.userId], references: [users.id] }),
}));

export type Package = typeof packages.$inferSelect;
export type PriceOption = typeof packagePriceOptions.$inferSelect;
export type Service = typeof services.$inferSelect;
export type ContentPage = typeof contentPages.$inferSelect;
export type MediaAsset = typeof mediaAssets.$inferSelect;
export type RedirectRule = typeof redirects.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type User = typeof users.$inferSelect;
export type Role = (typeof roleEnum.enumValues)[number];
export type BookingStatus = (typeof bookingStatusEnum.enumValues)[number];
export type PackageStatus = (typeof packageStatusEnum.enumValues)[number];
export type ContentKind = (typeof contentKindEnum.enumValues)[number];
export type ContentStatus = (typeof contentStatusEnum.enumValues)[number];
