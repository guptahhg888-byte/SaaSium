CREATE TYPE "public"."wallet_account_status" AS ENUM('active', 'blocked', 'closed');
--> statement-breakpoint
CREATE TYPE "public"."wallet_transaction_type" AS ENUM('earning_pending', 'earning_release', 'withdrawal_request', 'withdrawal_success', 'withdrawal_failure', 'refund', 'reversal', 'adjustment');
--> statement-breakpoint
CREATE TYPE "public"."wallet_reference_type" AS ENUM('appointment', 'payment', 'withdrawal', 'refund', 'other');
--> statement-breakpoint
CREATE TYPE "public"."wallet_bucket" AS ENUM('pending', 'available', 'processing', 'withdrawn');
--> statement-breakpoint
CREATE TYPE "public"."earning_status" AS ENUM('pending', 'released', 'on_hold', 'reversed');
--> statement-breakpoint
CREATE TYPE "public"."payout_account_type" AS ENUM('bank', 'upi');
--> statement-breakpoint
CREATE TYPE "public"."payout_verification_status" AS ENUM('pending', 'verified', 'rejected');
--> statement-breakpoint
CREATE TYPE "public"."withdrawal_status" AS ENUM('requested', 'processing', 'paid', 'failed', 'cancelled');
--> statement-breakpoint
CREATE TYPE "public"."webhook_processing_status" AS ENUM('received', 'processed', 'failed', 'ignored');
--> statement-breakpoint
CREATE TABLE "wallet_accounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "owner_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "currency" varchar(3) DEFAULT 'INR' NOT NULL,
  "status" "wallet_account_status" DEFAULT 'active' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "wallet_accounts_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX "wallet_accounts_owner_currency_uq" ON "wallet_accounts" USING btree ("owner_id", "currency");
--> statement-breakpoint
CREATE INDEX "wallet_accounts_owner_status_idx" ON "wallet_accounts" USING btree ("owner_id", "status");
--> statement-breakpoint
CREATE TABLE "wallet_transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "wallet_account_id" uuid NOT NULL REFERENCES "wallet_accounts"("id") ON DELETE RESTRICT,
  "transaction_type" "wallet_transaction_type" NOT NULL,
  "reference_type" "wallet_reference_type" DEFAULT 'other' NOT NULL,
  "reference_id" varchar(160),
  "idempotency_key" varchar(160),
  "description" varchar(240) NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "wallet_transactions_idempotency_uidx" ON "wallet_transactions" USING btree ("idempotency_key") WHERE "idempotency_key" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX "wallet_transactions_account_created_idx" ON "wallet_transactions" USING btree ("wallet_account_id", "created_at", "id");
--> statement-breakpoint
CREATE TABLE "wallet_ledger_entries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "transaction_id" uuid NOT NULL REFERENCES "wallet_transactions"("id") ON DELETE RESTRICT,
  "wallet_account_id" uuid NOT NULL REFERENCES "wallet_accounts"("id") ON DELETE RESTRICT,
  "bucket" "wallet_bucket" NOT NULL,
  "amount" bigint NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "wallet_ledger_nonzero_check" CHECK ("amount" <> 0)
);
--> statement-breakpoint
CREATE INDEX "wallet_ledger_account_bucket_idx" ON "wallet_ledger_entries" USING btree ("wallet_account_id", "bucket", "created_at");
--> statement-breakpoint
CREATE INDEX "wallet_ledger_transaction_idx" ON "wallet_ledger_entries" USING btree ("transaction_id");
--> statement-breakpoint
CREATE TABLE "earning_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "wallet_account_id" uuid NOT NULL REFERENCES "wallet_accounts"("id") ON DELETE RESTRICT,
  "profile_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE RESTRICT,
  "source_type" varchar(40) NOT NULL,
  "source_id" varchar(160) NOT NULL,
  "payment_provider" varchar(40) NOT NULL,
  "payment_id" varchar(160) NOT NULL,
  "gross_amount" bigint NOT NULL,
  "commission_amount" bigint NOT NULL,
  "gateway_fee_amount" bigint DEFAULT 0 NOT NULL,
  "tax_amount" bigint DEFAULT 0 NOT NULL,
  "net_amount" bigint NOT NULL,
  "currency" varchar(3) DEFAULT 'INR' NOT NULL,
  "status" "earning_status" DEFAULT 'pending' NOT NULL,
  "expected_release_at" timestamp with time zone NOT NULL,
  "funds_available_at" timestamp with time zone,
  "released_at" timestamp with time zone,
  "hold_reason" varchar(240),
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "earning_records_amounts_check" CHECK ("gross_amount" > 0 AND "commission_amount" >= 0 AND "gateway_fee_amount" >= 0 AND "tax_amount" >= 0 AND "net_amount" > 0),
  CONSTRAINT "earning_records_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX "earning_records_payment_provider_id_uq" ON "earning_records" USING btree ("payment_provider", "payment_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "earning_records_source_uq" ON "earning_records" USING btree ("source_type", "source_id");
--> statement-breakpoint
CREATE INDEX "earning_records_release_idx" ON "earning_records" USING btree ("status", "expected_release_at", "funds_available_at");
--> statement-breakpoint
CREATE INDEX "earning_records_wallet_created_idx" ON "earning_records" USING btree ("wallet_account_id", "created_at");
--> statement-breakpoint
CREATE TABLE "payout_accounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "owner_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "provider" varchar(40) NOT NULL,
  "provider_contact_id" varchar(120),
  "provider_fund_account_id" varchar(120),
  "account_type" "payout_account_type" NOT NULL,
  "account_holder_name" varchar(160) NOT NULL,
  "account_last4" varchar(4),
  "encrypted_details" text NOT NULL,
  "verification_status" "payout_verification_status" DEFAULT 'pending' NOT NULL,
  "is_primary" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "payout_accounts_owner_status_idx" ON "payout_accounts" USING btree ("owner_id", "verification_status");
--> statement-breakpoint
CREATE UNIQUE INDEX "payout_accounts_one_primary_uidx" ON "payout_accounts" USING btree ("owner_id") WHERE "is_primary";
--> statement-breakpoint
CREATE TABLE "withdrawals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "wallet_account_id" uuid NOT NULL REFERENCES "wallet_accounts"("id") ON DELETE RESTRICT,
  "payout_account_id" uuid NOT NULL REFERENCES "payout_accounts"("id") ON DELETE RESTRICT,
  "amount" bigint NOT NULL,
  "currency" varchar(3) DEFAULT 'INR' NOT NULL,
  "status" "withdrawal_status" DEFAULT 'requested' NOT NULL,
  "provider" varchar(40),
  "provider_payout_id" varchar(160),
  "idempotency_key" varchar(160) NOT NULL,
  "failure_reason" varchar(500),
  "requested_at" timestamp with time zone DEFAULT now() NOT NULL,
  "processed_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  CONSTRAINT "withdrawals_amount_check" CHECK ("amount" > 0),
  CONSTRAINT "withdrawals_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX "withdrawals_wallet_idempotency_uq" ON "withdrawals" USING btree ("wallet_account_id", "idempotency_key");
--> statement-breakpoint
CREATE UNIQUE INDEX "withdrawals_provider_payout_uidx" ON "withdrawals" USING btree ("provider", "provider_payout_id") WHERE "provider_payout_id" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX "withdrawals_wallet_created_idx" ON "withdrawals" USING btree ("wallet_account_id", "requested_at");
--> statement-breakpoint
CREATE TABLE "webhook_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider" varchar(40) NOT NULL,
  "provider_event_id" varchar(180) NOT NULL,
  "event_type" varchar(100) NOT NULL,
  "processing_status" "webhook_processing_status" DEFAULT 'received' NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "received_at" timestamp with time zone DEFAULT now() NOT NULL,
  "processed_at" timestamp with time zone,
  "error_message" varchar(500)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "webhook_events_provider_event_uq" ON "webhook_events" USING btree ("provider", "provider_event_id");
--> statement-breakpoint
CREATE INDEX "webhook_events_status_received_idx" ON "webhook_events" USING btree ("processing_status", "received_at");
--> statement-breakpoint
CREATE FUNCTION "public"."reject_wallet_ledger_mutation"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Wallet ledger records are append-only';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "wallet_transactions_append_only" BEFORE UPDATE OR DELETE ON "wallet_transactions" FOR EACH ROW EXECUTE FUNCTION "public"."reject_wallet_ledger_mutation"();
--> statement-breakpoint
CREATE TRIGGER "wallet_ledger_entries_append_only" BEFORE UPDATE OR DELETE ON "wallet_ledger_entries" FOR EACH ROW EXECUTE FUNCTION "public"."reject_wallet_ledger_mutation"();
