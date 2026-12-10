-- Custom SQL migration file, put your code below! --
ALTER TABLE "profile_actions" ADD COLUMN "actions" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
WITH ranked AS (
	SELECT "id", "profile_id", row_number() OVER (PARTITION BY "profile_id" ORDER BY "created_at", "sort_order", "id") AS row_num
	FROM "profile_actions"
), aggregated AS (
	SELECT "profile_id", jsonb_agg(jsonb_build_object(
		'actionId', "action_id",
		'labelOverride', "label_override",
		'destinationUrl', "destination_url",
		'value', "value",
		'configuration', "configuration",
		'isVisible', "is_visible",
		'placement', "placement",
		'priority', "priority",
		'sortOrder', "sort_order"
	) ORDER BY "sort_order", "created_at", "id") AS action_values
	FROM "profile_actions"
	GROUP BY "profile_id"
)
UPDATE "profile_actions" AS configured SET "actions" = aggregated.action_values
FROM ranked, aggregated
WHERE configured."id" = ranked."id" AND ranked.row_num = 1 AND aggregated."profile_id" = configured."profile_id";
--> statement-breakpoint
WITH ranked AS (
	SELECT "id", row_number() OVER (PARTITION BY "profile_id" ORDER BY "created_at", "sort_order", "id") AS row_num
	FROM "profile_actions"
)
DELETE FROM "profile_actions" AS configured USING ranked
WHERE configured."id" = ranked."id" AND ranked.row_num > 1;
--> statement-breakpoint
DROP INDEX "profile_actions_profile_order_idx";
--> statement-breakpoint
ALTER TABLE "profile_actions"
	DROP CONSTRAINT "profile_actions_profile_action_unique",
	DROP CONSTRAINT "profile_actions_action_id_actions_id_fk",
	DROP COLUMN "action_id",
	DROP COLUMN "label_override",
	DROP COLUMN "destination_url",
	DROP COLUMN "value",
	DROP COLUMN "configuration",
	DROP COLUMN "is_visible",
	DROP COLUMN "placement",
	DROP COLUMN "priority",
	DROP COLUMN "sort_order";
--> statement-breakpoint
CREATE UNIQUE INDEX "profile_actions_profile_uidx" ON "profile_actions" USING btree ("profile_id");
--> statement-breakpoint
INSERT INTO "profile_actions" ("profile_id", "actions")
SELECT "id", '[]'::jsonb FROM "profiles"
ON CONFLICT ("profile_id") DO NOTHING;
