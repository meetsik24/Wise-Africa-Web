CREATE TABLE "media_assets" (
	"id" serial PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"filename" varchar(255) NOT NULL,
	"alt" varchar(255),
	"caption" varchar(300),
	"folder" varchar(60) DEFAULT 'media' NOT NULL,
	"mime_type" varchar(80),
	"size_bytes" integer,
	"uploaded_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_url_unique" UNIQUE("url")
);
--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_assets_folder_idx" ON "media_assets" USING btree ("folder");--> statement-breakpoint
CREATE INDEX "media_assets_created_idx" ON "media_assets" USING btree ("created_at");--> statement-breakpoint
INSERT INTO "media_assets" ("url", "filename", "alt", "folder")
SELECT DISTINCT ON ("url")
  "url",
  COALESCE(NULLIF(regexp_replace("url", '^.*/', ''), ''), 'tour-image'),
  "alt",
  'packages'
FROM "package_images"
WHERE "url" IS NOT NULL AND "url" <> ''
ON CONFLICT ("url") DO NOTHING;--> statement-breakpoint
INSERT INTO "media_assets" ("url", "filename", "alt", "folder")
SELECT DISTINCT ON ("image_url")
  "image_url",
  COALESCE(NULLIF(regexp_replace("image_url", '^.*/', ''), ''), 'category-image'),
  COALESCE("image_alt", "name"),
  'categories'
FROM "categories"
WHERE "image_url" IS NOT NULL AND "image_url" <> ''
ON CONFLICT ("url") DO NOTHING;--> statement-breakpoint
INSERT INTO "media_assets" ("url", "filename", "alt", "folder")
SELECT DISTINCT ON ("image_url")
  "image_url",
  COALESCE(NULLIF(regexp_replace("image_url", '^.*/', ''), ''), 'service-image'),
  COALESCE("image_alt", "name"),
  'services'
FROM "services"
WHERE "image_url" IS NOT NULL AND "image_url" <> ''
ON CONFLICT ("url") DO NOTHING;--> statement-breakpoint
INSERT INTO "media_assets" ("url", "filename", "alt", "folder")
SELECT DISTINCT ON ("hero_image_url")
  "hero_image_url",
  COALESCE(NULLIF(regexp_replace("hero_image_url", '^.*/', ''), ''), 'content-image'),
  COALESCE("hero_image_alt", "title"),
  'content'
FROM "content_pages"
WHERE "hero_image_url" IS NOT NULL AND "hero_image_url" <> ''
ON CONFLICT ("url") DO NOTHING;