ALTER TABLE "business_types" ADD COLUMN "wallet_access" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "business_types" ADD COLUMN "cms_access" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
UPDATE "business_types" SET "wallet_access" = true WHERE "key" = 'healthcare';
