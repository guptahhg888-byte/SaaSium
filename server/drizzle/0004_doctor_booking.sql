-- Custom SQL migration file, put your code below! --
CREATE TYPE "public"."appointment_status" AS ENUM('confirmed', 'cancelled');
--> statement-breakpoint
ALTER TABLE "business_types" ADD COLUMN "template_key" varchar(40) DEFAULT 'generic' NOT NULL;
--> statement-breakpoint
UPDATE "business_types" SET "template_key" = 'doctor' WHERE "key" = 'healthcare';
--> statement-breakpoint
ALTER TABLE "profile_locations" ADD COLUMN "timezone" varchar(80) DEFAULT 'Asia/Kolkata' NOT NULL;
--> statement-breakpoint
CREATE TABLE "profile_location_closures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"reason" varchar(180),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_location_closures_range_check" CHECK ("ends_at" > "starts_at")
);
--> statement-breakpoint
CREATE TABLE "appointments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"location_id" uuid,
	"location_label" varchar(120),
	"location_address" text,
	"service_id" varchar(80) NOT NULL,
	"service_name" varchar(180) NOT NULL,
	"duration_minutes" integer NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"patient_name" varchar(160) NOT NULL,
	"patient_phone" varchar(40) NOT NULL,
	"patient_email" varchar(320),
	"note" varchar(1000),
	"status" "appointment_status" DEFAULT 'confirmed' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "appointments_range_check" CHECK ("ends_at" > "starts_at"),
	CONSTRAINT "appointments_duration_check" CHECK ("duration_minutes" > 0)
);
--> statement-breakpoint
ALTER TABLE "profile_location_closures" ADD CONSTRAINT "profile_location_closures_location_id_profile_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."profile_locations"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_location_id_profile_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."profile_locations"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "profile_location_closures_location_range_idx" ON "profile_location_closures" USING btree ("location_id","starts_at","ends_at");
--> statement-breakpoint
CREATE INDEX "appointments_location_start_idx" ON "appointments" USING btree ("location_id","status","starts_at");
--> statement-breakpoint
CREATE INDEX "appointments_profile_start_idx" ON "appointments" USING btree ("profile_id","starts_at");
