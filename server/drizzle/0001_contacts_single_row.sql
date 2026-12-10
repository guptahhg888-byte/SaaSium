-- Custom SQL migration file, put your code below! --
ALTER TABLE "profile_contacts"
	ADD COLUMN "phone_values" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	ADD COLUMN "whatsapp_values" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	ADD COLUMN "email_values" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	ADD COLUMN "phone_is_public" boolean DEFAULT true NOT NULL,
	ADD COLUMN "whatsapp_is_public" boolean DEFAULT true NOT NULL,
	ADD COLUMN "email_is_public" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
WITH ranked AS (
	SELECT "id", "profile_id", row_number() OVER (PARTITION BY "profile_id" ORDER BY "created_at", "id") AS row_num
	FROM "profile_contacts"
), aggregated AS (
	SELECT "profile_id",
		COALESCE(array_agg("value" ORDER BY "is_primary" DESC, "sort_order", "created_at") FILTER (WHERE "type" = 'phone'), ARRAY[]::text[]) AS phone_values,
		COALESCE(array_agg("value" ORDER BY "is_primary" DESC, "sort_order", "created_at") FILTER (WHERE "type" = 'whatsapp'), ARRAY[]::text[]) AS whatsapp_values,
		COALESCE(array_agg("value" ORDER BY "is_primary" DESC, "sort_order", "created_at") FILTER (WHERE "type" = 'email'), ARRAY[]::text[]) AS email_values,
		COALESCE(bool_and("is_public") FILTER (WHERE "type" = 'phone'), true) AS phone_is_public,
		COALESCE(bool_and("is_public") FILTER (WHERE "type" = 'whatsapp'), true) AS whatsapp_is_public,
		COALESCE(bool_and("is_public") FILTER (WHERE "type" = 'email'), true) AS email_is_public
	FROM "profile_contacts"
	GROUP BY "profile_id"
)
UPDATE "profile_contacts" AS contact SET
	"phone_values" = aggregated.phone_values,
	"whatsapp_values" = aggregated.whatsapp_values,
	"email_values" = aggregated.email_values,
	"phone_is_public" = aggregated.phone_is_public,
	"whatsapp_is_public" = aggregated.whatsapp_is_public,
	"email_is_public" = aggregated.email_is_public
FROM ranked, aggregated
WHERE contact."id" = ranked."id" AND ranked.row_num = 1 AND aggregated."profile_id" = contact."profile_id";
--> statement-breakpoint
WITH ranked AS (
	SELECT "id", row_number() OVER (PARTITION BY "profile_id" ORDER BY "created_at", "id") AS row_num
	FROM "profile_contacts"
)
DELETE FROM "profile_contacts" AS contact USING ranked
WHERE contact."id" = ranked."id" AND ranked.row_num > 1;
--> statement-breakpoint
DROP INDEX "profile_contacts_profile_idx";
--> statement-breakpoint
ALTER TABLE "profile_contacts"
	DROP COLUMN "type",
	DROP COLUMN "label",
	DROP COLUMN "value",
	DROP COLUMN "is_primary",
	DROP COLUMN "is_public",
	DROP COLUMN "sort_order";
--> statement-breakpoint
CREATE UNIQUE INDEX "profile_contacts_profile_uidx" ON "profile_contacts" USING btree ("profile_id");
--> statement-breakpoint
INSERT INTO "profile_contacts" ("profile_id")
SELECT "id" FROM "profiles"
ON CONFLICT ("profile_id") DO NOTHING;
