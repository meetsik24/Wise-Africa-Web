CREATE TYPE "public"."content_kind" AS ENUM('blog', 'destination', 'landing', 'site_page');--> statement-breakpoint
CREATE TYPE "public"."content_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
ALTER TYPE "public"."role" ADD VALUE 'seo_editor';--> statement-breakpoint
CREATE TABLE "content_pages" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" "content_kind" NOT NULL,
	"slug" varchar(200) NOT NULL,
	"title" varchar(200) NOT NULL,
	"heading" varchar(200),
	"excerpt" text,
	"body" text,
	"hero_image_url" text,
	"hero_image_alt" varchar(255),
	"meta_title" varchar(160),
	"meta_description" varchar(320),
	"og_image_url" text,
	"author_name" varchar(120),
	"destination_match" varchar(160),
	"status" "content_status" DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"sort" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "redirects" (
	"id" serial PRIMARY KEY NOT NULL,
	"from_path" varchar(300) NOT NULL,
	"to_path" varchar(300) NOT NULL,
	"status_code" integer DEFAULT 301 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"note" varchar(300),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "redirects_from_path_unique" UNIQUE("from_path")
);
--> statement-breakpoint
CREATE TABLE "services" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" varchar(200) NOT NULL,
	"name" varchar(200) NOT NULL,
	"heading" varchar(200),
	"short_description" text,
	"description" text,
	"price_amount" numeric(12, 2),
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"price_unit" varchar(80) DEFAULT 'per service' NOT NULL,
	"vehicle_options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"highlights" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"image_url" text,
	"image_alt" varchar(255),
	"meta_title" varchar(160),
	"meta_description" varchar(320),
	"status" "content_status" DEFAULT 'published' NOT NULL,
	"featured" boolean DEFAULT true NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "services_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "service_id" integer;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "vehicle_option" varchar(120);--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "image_alt" varchar(255);--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "heading" varchar(200);--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "meta_title" varchar(160);--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "meta_description" varchar(320);--> statement-breakpoint
ALTER TABLE "packages" ADD COLUMN "heading" varchar(200);--> statement-breakpoint
ALTER TABLE "packages" ADD COLUMN "meta_title" varchar(160);--> statement-breakpoint
ALTER TABLE "packages" ADD COLUMN "meta_description" varchar(320);--> statement-breakpoint
ALTER TABLE "packages" ADD COLUMN "og_image_url" text;--> statement-breakpoint
CREATE UNIQUE INDEX "content_pages_kind_slug_uq" ON "content_pages" USING btree ("kind","slug");--> statement-breakpoint
CREATE INDEX "content_pages_kind_status_idx" ON "content_pages" USING btree ("kind","status");--> statement-breakpoint
CREATE INDEX "redirects_active_idx" ON "redirects" USING btree ("active");--> statement-breakpoint
CREATE INDEX "services_status_idx" ON "services" USING btree ("status");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
INSERT INTO "services" (
	"slug", "name", "heading", "short_description", "description",
	"price_amount", "currency", "price_unit", "vehicle_options", "highlights",
	"image_url", "image_alt", "meta_title", "meta_description", "status", "featured", "sort"
) VALUES
(
	'transfer',
	'Transfer',
	'Airport, Hotel & Destination Transfers in Zanzibar',
	'Reliable private airport, ferry terminal, hotel and destination transfers across Zanzibar.',
	E'Travel comfortably between Abeid Amani Karume International Airport (ZNZ), Zanzibar ferry port, Stone Town, Nungwi, Kendwa, Paje, Jambiani and other island destinations.\n\nOur professional drivers meet you on arrival with a name sign, help with luggage and take you directly to your hotel or destination in an air-conditioned vehicle.\n\nLooking to explore the island after arrival? Browse our [Zanzibar Tours](/zanzibar-tours) or plan a mainland trip with our [Tanzania Safaris](/safaris).',
	25.00,
	'USD',
	'per transfer',
	'[]'::jsonb,
	'["Airport, ferry port, hotel and destination pickups","Private air-conditioned vehicle with professional local driver","Flight monitoring and meet-and-greet on arrival","Clear upfront pricing confirmed before travel"]'::jsonb,
	'/images/site/stone-town-street.webp',
	'Private airport and hotel transfer service in Zanzibar with WiseAfrica',
	'Zanzibar Airport & Hotel Transfers (USD 25) | WiseAfrica',
	'Book reliable airport, hotel and destination transfers in Zanzibar from USD 25 with WiseAfrica Travel & Tours.',
	'published',
	true,
	0
),
(
	'car-hire',
	'Car Hire',
	'Car Hire in Zanzibar',
	'Comfortable, well-maintained vehicles for hire in Zanzibar: Toyota Alphard, Toyota Noah and Volkswagen.',
	E'Explore Zanzibar at your own pace with WiseAfrica Car Hire. Choose from our well-maintained fleet including **Toyota Alphard**, **Toyota Noah**, and **Volkswagen** models suited for couples, families and small groups.\n\nAvailable for daily hire with flexible pickup and drop-off at Stone Town, the airport or your hotel. Need a driver or guided day trip? Pair your rental with our [Zanzibar Tours](/zanzibar-tours) or [contact our team](/contact) for multi-day rates.',
	55.00,
	'USD',
	'per day',
	'["Toyota Alphard","Toyota Noah","Volkswagen"]'::jsonb,
	'["Choice of Toyota Alphard, Toyota Noah and Volkswagen","Clean, air-conditioned and regularly serviced vehicles","Flexible pickup in Stone Town, airport or your hotel","Ideal for families, groups and independent island travel"]'::jsonb,
	'/images/site/zanzibar.webp',
	'WiseAfrica Zanzibar car hire fleet including Toyota Alphard, Toyota Noah and Volkswagen',
	'Zanzibar Car Hire (USD 55) — Alphard, Noah & Volkswagen | WiseAfrica',
	'Hire a car in Zanzibar from USD 55 per day with WiseAfrica. Choose Toyota Alphard, Toyota Noah or Volkswagen.',
	'published',
	true,
	1
)
ON CONFLICT ("slug") DO NOTHING;