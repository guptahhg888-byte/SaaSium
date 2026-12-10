CREATE TABLE "subscription_inquiries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"business_name" varchar(180),
	"email" varchar(320) NOT NULL,
	"phone" varchar(40) NOT NULL,
	"profession" varchar(120) NOT NULL,
	"plan" varchar(24) NOT NULL,
	"consent" boolean DEFAULT false NOT NULL,
	"status" varchar(24) DEFAULT 'new' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_inquiries_plan_check" CHECK ("subscription_inquiries"."plan" in ('vcard', 'booking_site', 'help')),
	CONSTRAINT "subscription_inquiries_status_check" CHECK ("subscription_inquiries"."status" in ('new', 'contacted', 'converted', 'closed')),
	CONSTRAINT "subscription_inquiries_consent_check" CHECK ("subscription_inquiries"."consent")
);
--> statement-breakpoint
CREATE INDEX "subscription_inquiries_status_created_idx" ON "subscription_inquiries" USING btree ("status", "created_at");
