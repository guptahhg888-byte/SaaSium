CREATE TYPE "public"."action_placement" AS ENUM('main', 'secondary');--> statement-breakpoint
CREATE TYPE "public"."action_priority" AS ENUM('primary', 'secondary', 'tertiary');--> statement-breakpoint
CREATE TYPE "public"."entity_type" AS ENUM('person', 'business');--> statement-breakpoint
CREATE TYPE "public"."profile_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TABLE "actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" varchar(80) NOT NULL,
	"label" varchar(120) NOT NULL,
	"description" text,
	"icon_key" varchar(80) NOT NULL,
	"destination_kind" varchar(24) NOT NULL,
	"is_core" boolean DEFAULT false NOT NULL,
	"default_enabled" boolean DEFAULT false NOT NULL,
	"is_required" boolean DEFAULT false NOT NULL,
	"config_schema" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "actions_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "business_type_actions" (
	"business_type_id" uuid NOT NULL,
	"action_id" uuid NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"is_required" boolean DEFAULT false NOT NULL,
	"label_override" varchar(120),
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "business_type_actions_pk" UNIQUE("business_type_id","action_id")
);
--> statement-breakpoint
CREATE TABLE "business_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_id" uuid,
	"key" varchar(80) NOT NULL,
	"label" varchar(120) NOT NULL,
	"description" text,
	"entity_type" "entity_type" NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_types_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "profile_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"action_id" uuid NOT NULL,
	"label_override" varchar(120),
	"destination_url" text,
	"value" text,
	"configuration" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_visible" boolean DEFAULT true NOT NULL,
	"placement" "action_placement" DEFAULT 'main' NOT NULL,
	"priority" "action_priority" DEFAULT 'secondary' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_actions_profile_action_unique" UNIQUE("profile_id","action_id")
);
--> statement-breakpoint
CREATE TABLE "profile_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"type" varchar(24) NOT NULL,
	"label" varchar(120),
	"value" text NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profile_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"type" varchar(40) NOT NULL,
	"label" varchar(120) NOT NULL,
	"url" text NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profile_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"label" varchar(120),
	"address" text NOT NULL,
	"city" varchar(120),
	"state" varchar(120),
	"postal_code" varchar(32),
	"country" varchar(120),
	"maps_url" text,
	"opening_hours" jsonb,
	"is_primary" boolean DEFAULT false NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profile_public_urls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"slug" varchar(48) NOT NULL,
	"is_primary" boolean DEFAULT true NOT NULL,
	"redirect_to_primary" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_public_urls_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "profile_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"section_type" varchar(64) NOT NULL,
	"title" varchar(180),
	"subtitle" varchar(240),
	"content" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"layout" varchar(40) DEFAULT 'grid' NOT NULL,
	"is_visible" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"business_type_id" uuid NOT NULL,
	"entity_type" "entity_type" NOT NULL,
	"display_name" varchar(160) NOT NULL,
	"professional_title" varchar(180),
	"organization_name" varchar(180),
	"description" varchar(250),
	"experience" integer,
	"avatar_url" text,
	"logo_url" text,
	"theme" varchar(48) DEFAULT 'sage' NOT NULL,
	"full_profile_url" text,
	"show_complete_profile" boolean DEFAULT false NOT NULL,
	"status" "profile_status" DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"email" varchar(320) NOT NULL,
	"password_hash" text NOT NULL,
	"status" varchar(24) DEFAULT 'active' NOT NULL,
	"email_verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_status_check" CHECK ("users"."status" in ('active', 'disabled'))
);
--> statement-breakpoint
ALTER TABLE "business_type_actions" ADD CONSTRAINT "business_type_actions_business_type_id_business_types_id_fk" FOREIGN KEY ("business_type_id") REFERENCES "public"."business_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_type_actions" ADD CONSTRAINT "business_type_actions_action_id_actions_id_fk" FOREIGN KEY ("action_id") REFERENCES "public"."actions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_types" ADD CONSTRAINT "business_types_parent_id_business_types_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."business_types"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_actions" ADD CONSTRAINT "profile_actions_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_actions" ADD CONSTRAINT "profile_actions_action_id_actions_id_fk" FOREIGN KEY ("action_id") REFERENCES "public"."actions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_contacts" ADD CONSTRAINT "profile_contacts_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_links" ADD CONSTRAINT "profile_links_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_locations" ADD CONSTRAINT "profile_locations_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_public_urls" ADD CONSTRAINT "profile_public_urls_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_sections" ADD CONSTRAINT "profile_sections_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_business_type_id_business_types_id_fk" FOREIGN KEY ("business_type_id") REFERENCES "public"."business_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "business_type_actions_type_idx" ON "business_type_actions" USING btree ("business_type_id","is_enabled","sort_order");--> statement-breakpoint
CREATE INDEX "business_types_entity_active_order_idx" ON "business_types" USING btree ("entity_type","is_active","sort_order");--> statement-breakpoint
CREATE INDEX "profile_actions_profile_order_idx" ON "profile_actions" USING btree ("profile_id","sort_order");--> statement-breakpoint
CREATE INDEX "profile_contacts_profile_idx" ON "profile_contacts" USING btree ("profile_id","is_public","sort_order");--> statement-breakpoint
CREATE INDEX "profile_links_profile_idx" ON "profile_links" USING btree ("profile_id","is_public","sort_order");--> statement-breakpoint
CREATE INDEX "profile_locations_profile_idx" ON "profile_locations" USING btree ("profile_id","is_public","sort_order");--> statement-breakpoint
CREATE INDEX "profile_public_urls_profile_idx" ON "profile_public_urls" USING btree ("profile_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_public_urls_one_primary_uidx" ON "profile_public_urls" USING btree ("profile_id") WHERE "profile_public_urls"."is_primary" and "profile_public_urls"."is_active";--> statement-breakpoint
CREATE INDEX "profile_sections_profile_idx" ON "profile_sections" USING btree ("profile_id","is_visible","sort_order");--> statement-breakpoint
CREATE INDEX "profiles_user_status_idx" ON "profiles" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "profiles_business_type_idx" ON "profiles" USING btree ("business_type_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_at_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_lower_uidx" ON "users" USING btree (lower("email"));