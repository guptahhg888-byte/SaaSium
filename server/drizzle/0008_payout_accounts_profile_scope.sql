ALTER TABLE "payout_accounts" ADD COLUMN "profile_id" uuid;
--> statement-breakpoint
UPDATE "payout_accounts" AS pa
SET "profile_id" = (
  SELECT p."id" FROM "profiles" AS p
  WHERE p."user_id" = pa."owner_id"
  ORDER BY p."created_at" ASC, p."id" ASC
  LIMIT 1
)
WHERE pa."profile_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "payout_accounts" ALTER COLUMN "profile_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
DROP INDEX "payout_accounts_one_primary_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX "payout_accounts_one_primary_uidx" ON "payout_accounts" USING btree ("profile_id") WHERE "is_primary";
--> statement-breakpoint
CREATE INDEX "payout_accounts_profile_status_idx" ON "payout_accounts" USING btree ("profile_id", "verification_status");
