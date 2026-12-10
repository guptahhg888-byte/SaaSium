-- Custom SQL migration file, put your code below! --
ALTER TABLE "profile_sections" ADD COLUMN "sections" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
WITH ranked AS (
	SELECT "id", "profile_id", row_number() OVER (PARTITION BY "profile_id" ORDER BY "created_at", "sort_order", "id") AS row_num
	FROM "profile_sections"
), aggregated AS (
	SELECT "profile_id", jsonb_agg(jsonb_build_object(
		'sectionType', "section_type",
		'title', "title",
		'subtitle', "subtitle",
		'content', "content",
		'layout', "layout",
		'isVisible', "is_visible",
		'sortOrder', "sort_order"
	) ORDER BY "sort_order", "created_at", "id") AS section_values
	FROM "profile_sections"
	GROUP BY "profile_id"
)
UPDATE "profile_sections" AS section_set SET "sections" = aggregated.section_values
FROM ranked, aggregated
WHERE section_set."id" = ranked."id" AND ranked.row_num = 1 AND aggregated."profile_id" = section_set."profile_id";
--> statement-breakpoint
WITH ranked AS (
	SELECT "id", row_number() OVER (PARTITION BY "profile_id" ORDER BY "created_at", "sort_order", "id") AS row_num
	FROM "profile_sections"
)
DELETE FROM "profile_sections" AS section_set USING ranked
WHERE section_set."id" = ranked."id" AND ranked.row_num > 1;
--> statement-breakpoint
DROP INDEX "profile_sections_profile_idx";
--> statement-breakpoint
ALTER TABLE "profile_sections"
	DROP COLUMN "section_type",
	DROP COLUMN "title",
	DROP COLUMN "subtitle",
	DROP COLUMN "content",
	DROP COLUMN "layout",
	DROP COLUMN "is_visible",
	DROP COLUMN "sort_order";
--> statement-breakpoint
CREATE UNIQUE INDEX "profile_sections_profile_uidx" ON "profile_sections" USING btree ("profile_id");
--> statement-breakpoint
INSERT INTO "profile_sections" ("profile_id", "sections")
SELECT "id", '[]'::jsonb FROM "profiles"
ON CONFLICT ("profile_id") DO NOTHING;
