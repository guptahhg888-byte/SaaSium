import { sql } from 'drizzle-orm'
import { bigint, boolean, check, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid, varchar, type AnyPgColumn } from 'drizzle-orm/pg-core'

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}

export const entityTypeEnum = pgEnum('entity_type', ['person', 'business'])
export const userRoleEnum = pgEnum('user_role', ['user', 'admin'])
export const profileStatusEnum = pgEnum('profile_status', ['draft', 'published', 'archived'])
export const actionPlacementEnum = pgEnum('action_placement', ['main', 'secondary'])
export const actionPriorityEnum = pgEnum('action_priority', ['primary', 'secondary', 'tertiary'])
export const appointmentStatusEnum = pgEnum('appointment_status', ['confirmed', 'cancelled'])
export const walletAccountStatusEnum = pgEnum('wallet_account_status', ['active', 'blocked', 'closed'])
export const walletTransactionTypeEnum = pgEnum('wallet_transaction_type', ['earning_pending', 'earning_release', 'withdrawal_request', 'withdrawal_success', 'withdrawal_failure', 'refund', 'reversal', 'adjustment'])
export const walletReferenceTypeEnum = pgEnum('wallet_reference_type', ['appointment', 'payment', 'withdrawal', 'refund', 'other'])
export const walletBucketEnum = pgEnum('wallet_bucket', ['pending', 'available', 'processing', 'withdrawn'])
export const earningStatusEnum = pgEnum('earning_status', ['pending', 'released', 'on_hold', 'reversed'])
export const payoutAccountTypeEnum = pgEnum('payout_account_type', ['bank', 'upi'])
export const payoutVerificationStatusEnum = pgEnum('payout_verification_status', ['pending', 'verified', 'rejected'])
export const withdrawalStatusEnum = pgEnum('withdrawal_status', ['requested', 'processing', 'paid', 'failed', 'cancelled'])
export const webhookProcessingStatusEnum = pgEnum('webhook_processing_status', ['received', 'processed', 'failed', 'ignored'])

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  fullName: varchar('full_name', { length: 160 }).notNull(),
  email: varchar('email', { length: 320 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  role: userRoleEnum('role').notNull().default('user'),
  status: varchar('status', { length: 24 }).notNull().default('active'),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  ...timestamps,
}, (table) => [uniqueIndex('users_email_lower_uidx').on(sql`lower(${table.email})`), check('users_status_check', sql`${table.status} in ('active', 'disabled')`)])

export const sessions = pgTable('sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('sessions_user_id_idx').on(table.userId), index('sessions_expires_at_idx').on(table.expiresAt)])

export const businessTypes = pgTable('business_types', {
  id: uuid('id').defaultRandom().primaryKey(),
  parentId: uuid('parent_id').references((): AnyPgColumn => businessTypes.id, { onDelete: 'set null' }),
  key: varchar('key', { length: 80 }).notNull().unique(),
  label: varchar('label', { length: 120 }).notNull(),
  description: text('description'),
  entityType: entityTypeEnum('entity_type').notNull(),
  templateKey: varchar('template_key', { length: 40 }).notNull().default('generic'),
  walletAccess: boolean('wallet_access').notNull().default(false),
  cmsAccess: boolean('cms_access').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('business_types_entity_active_order_idx').on(table.entityType, table.isActive, table.sortOrder)])

export const actions = pgTable('actions', {
  id: uuid('id').defaultRandom().primaryKey(),
  key: varchar('key', { length: 80 }).notNull().unique(),
  label: varchar('label', { length: 120 }).notNull(),
  description: text('description'),
  iconKey: varchar('icon_key', { length: 80 }).notNull(),
  destinationKind: varchar('destination_kind', { length: 24 }).notNull(),
  isCore: boolean('is_core').notNull().default(false),
  defaultEnabled: boolean('default_enabled').notNull().default(false),
  isRequired: boolean('is_required').notNull().default(false),
  configSchema: jsonb('config_schema').$type<Record<string, unknown>>().notNull().default({}),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const businessTypeActions = pgTable('business_type_actions', {
  businessTypeId: uuid('business_type_id').notNull().references(() => businessTypes.id, { onDelete: 'cascade' }),
  actionId: uuid('action_id').notNull().references(() => actions.id, { onDelete: 'cascade' }),
  isEnabled: boolean('is_enabled').notNull().default(true),
  isDefault: boolean('is_default').notNull().default(false),
  isRequired: boolean('is_required').notNull().default(false),
  labelOverride: varchar('label_override', { length: 120 }),
  sortOrder: integer('sort_order').notNull().default(0),
}, (table) => [unique('business_type_actions_pk').on(table.businessTypeId, table.actionId), index('business_type_actions_type_idx').on(table.businessTypeId, table.isEnabled, table.sortOrder)])

export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  businessTypeId: uuid('business_type_id').notNull().references(() => businessTypes.id),
  entityType: entityTypeEnum('entity_type').notNull(),
  displayName: varchar('display_name', { length: 160 }).notNull(),
  professionalTitle: varchar('professional_title', { length: 180 }),
  organizationName: varchar('organization_name', { length: 180 }),
  description: varchar('description', { length: 250 }),
  experience: integer('experience'),
  avatarUrl: text('avatar_url'),
  logoUrl: text('logo_url'),
  theme: varchar('theme', { length: 48 }).notNull().default('sage'),
  fullProfileUrl: text('full_profile_url'),
  showCompleteProfile: boolean('show_complete_profile').notNull().default(false),
  status: profileStatusEnum('status').notNull().default('draft'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  ...timestamps,
}, (table) => [index('profiles_user_status_idx').on(table.userId, table.status), index('profiles_business_type_idx').on(table.businessTypeId)])

export const profilePublicUrls = pgTable('profile_public_urls', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  slug: varchar('slug', { length: 48 }).notNull().unique(),
  isPrimary: boolean('is_primary').notNull().default(true),
  redirectToPrimary: boolean('redirect_to_primary').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('profile_public_urls_profile_idx').on(table.profileId, table.isActive), uniqueIndex('profile_public_urls_one_primary_uidx').on(table.profileId).where(sql`${table.isPrimary} and ${table.isActive}`)])

export const profileActions = pgTable('profile_actions', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  actions: jsonb('actions').$type<Array<{
    actionId: string
    labelOverride: string | null
    destinationUrl: string | null
    value: string | null
    configuration: Record<string, unknown>
    isVisible: boolean
    placement: 'main' | 'secondary'
    priority: 'primary' | 'secondary' | 'tertiary'
    sortOrder: number
  }>>().notNull().default([]),
  ...timestamps,
}, (table) => [uniqueIndex('profile_actions_profile_uidx').on(table.profileId)])

export const profileContacts = pgTable('profile_contacts', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  phoneValues: text('phone_values').array().notNull().default(sql`ARRAY[]::text[]`),
  whatsappValues: text('whatsapp_values').array().notNull().default(sql`ARRAY[]::text[]`),
  emailValues: text('email_values').array().notNull().default(sql`ARRAY[]::text[]`),
  phoneIsPublic: boolean('phone_is_public').notNull().default(true),
  whatsappIsPublic: boolean('whatsapp_is_public').notNull().default(true),
  emailIsPublic: boolean('email_is_public').notNull().default(true),
  ...timestamps,
}, (table) => [uniqueIndex('profile_contacts_profile_uidx').on(table.profileId)])

export const profileLinks = pgTable('profile_links', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  type: varchar('type', { length: 40 }).notNull(),
  label: varchar('label', { length: 120 }).notNull(),
  url: text('url').notNull(),
  isPublic: boolean('is_public').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  ...timestamps,
}, (table) => [index('profile_links_profile_idx').on(table.profileId, table.isPublic, table.sortOrder)])

export const profileLocations = pgTable('profile_locations', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  label: varchar('label', { length: 120 }),
  address: text('address').notNull(),
  city: varchar('city', { length: 120 }),
  state: varchar('state', { length: 120 }),
  postalCode: varchar('postal_code', { length: 32 }),
  country: varchar('country', { length: 120 }),
  mapsUrl: text('maps_url'),
  openingHours: jsonb('opening_hours').$type<Record<string, unknown> | null>(),
  timezone: varchar('timezone', { length: 80 }).notNull().default('Asia/Kolkata'),
  isPrimary: boolean('is_primary').notNull().default(false),
  isPublic: boolean('is_public').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  ...timestamps,
}, (table) => [index('profile_locations_profile_idx').on(table.profileId, table.isPublic, table.sortOrder)])

export const profileLocationClosures = pgTable('profile_location_closures', {
  id: uuid('id').defaultRandom().primaryKey(),
  locationId: uuid('location_id').notNull().references(() => profileLocations.id, { onDelete: 'cascade' }),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  reason: varchar('reason', { length: 180 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('profile_location_closures_location_range_idx').on(table.locationId, table.startsAt, table.endsAt), check('profile_location_closures_range_check', sql`${table.endsAt} > ${table.startsAt}`)])

export const appointments = pgTable('appointments', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  locationId: uuid('location_id').references(() => profileLocations.id, { onDelete: 'set null' }),
  locationLabel: varchar('location_label', { length: 120 }),
  locationAddress: text('location_address'),
  serviceId: varchar('service_id', { length: 80 }).notNull(),
  serviceName: varchar('service_name', { length: 180 }).notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  patientName: varchar('patient_name', { length: 160 }).notNull(),
  patientPhone: varchar('patient_phone', { length: 40 }).notNull(),
  patientEmail: varchar('patient_email', { length: 320 }),
  note: varchar('note', { length: 1000 }),
  status: appointmentStatusEnum('status').notNull().default('confirmed'),
  ...timestamps,
}, (table) => [index('appointments_location_start_idx').on(table.locationId, table.status, table.startsAt), index('appointments_profile_start_idx').on(table.profileId, table.startsAt), check('appointments_range_check', sql`${table.endsAt} > ${table.startsAt}`), check('appointments_duration_check', sql`${table.durationMinutes} > 0`)])

export const walletAccounts = pgTable('wallet_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  currency: varchar('currency', { length: 3 }).notNull().default('INR'),
  status: walletAccountStatusEnum('status').notNull().default('active'),
  ...timestamps,
}, (table) => [unique('wallet_accounts_owner_currency_uq').on(table.ownerId, table.currency), check('wallet_accounts_currency_check', sql`${table.currency} ~ '^[A-Z]{3}$'`), index('wallet_accounts_owner_status_idx').on(table.ownerId, table.status)])

export const walletTransactions = pgTable('wallet_transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  walletAccountId: uuid('wallet_account_id').notNull().references(() => walletAccounts.id, { onDelete: 'restrict' }),
  transactionType: walletTransactionTypeEnum('transaction_type').notNull(),
  referenceType: walletReferenceTypeEnum('reference_type').notNull().default('other'),
  referenceId: varchar('reference_id', { length: 160 }),
  idempotencyKey: varchar('idempotency_key', { length: 160 }),
  description: varchar('description', { length: 240 }).notNull(),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex('wallet_transactions_idempotency_uidx').on(table.idempotencyKey).where(sql`${table.idempotencyKey} is not null`), index('wallet_transactions_account_created_idx').on(table.walletAccountId, table.createdAt, table.id)])

export const walletLedgerEntries = pgTable('wallet_ledger_entries', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id').notNull().references(() => walletTransactions.id, { onDelete: 'restrict' }),
  walletAccountId: uuid('wallet_account_id').notNull().references(() => walletAccounts.id, { onDelete: 'restrict' }),
  bucket: walletBucketEnum('bucket').notNull(),
  amount: bigint('amount', { mode: 'bigint' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('wallet_ledger_account_bucket_idx').on(table.walletAccountId, table.bucket, table.createdAt), index('wallet_ledger_transaction_idx').on(table.transactionId), check('wallet_ledger_nonzero_check', sql`${table.amount} <> 0`)])

export const earningRecords = pgTable('earning_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  walletAccountId: uuid('wallet_account_id').notNull().references(() => walletAccounts.id, { onDelete: 'restrict' }),
  profileId: uuid('profile_id').notNull().references(() => profiles.id, { onDelete: 'restrict' }),
  sourceType: varchar('source_type', { length: 40 }).notNull(),
  sourceId: varchar('source_id', { length: 160 }).notNull(),
  paymentProvider: varchar('payment_provider', { length: 40 }).notNull(),
  paymentId: varchar('payment_id', { length: 160 }).notNull(),
  grossAmount: bigint('gross_amount', { mode: 'bigint' }).notNull(),
  commissionAmount: bigint('commission_amount', { mode: 'bigint' }).notNull(),
  gatewayFeeAmount: bigint('gateway_fee_amount', { mode: 'bigint' }).notNull().default(sql`0`),
  taxAmount: bigint('tax_amount', { mode: 'bigint' }).notNull().default(sql`0`),
  netAmount: bigint('net_amount', { mode: 'bigint' }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull().default('INR'),
  status: earningStatusEnum('status').notNull().default('pending'),
  expectedReleaseAt: timestamp('expected_release_at', { withTimezone: true }).notNull(),
  fundsAvailableAt: timestamp('funds_available_at', { withTimezone: true }),
  releasedAt: timestamp('released_at', { withTimezone: true }),
  holdReason: varchar('hold_reason', { length: 240 }),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  ...timestamps,
}, (table) => [unique('earning_records_payment_provider_id_uq').on(table.paymentProvider, table.paymentId), unique('earning_records_source_uq').on(table.sourceType, table.sourceId), index('earning_records_release_idx').on(table.status, table.expectedReleaseAt, table.fundsAvailableAt), index('earning_records_wallet_created_idx').on(table.walletAccountId, table.createdAt), check('earning_records_amounts_check', sql`${table.grossAmount} > 0 and ${table.commissionAmount} >= 0 and ${table.gatewayFeeAmount} >= 0 and ${table.taxAmount} >= 0 and ${table.netAmount} > 0`), check('earning_records_currency_check', sql`${table.currency} ~ '^[A-Z]{3}$'`)])

export const payoutAccounts = pgTable('payout_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  profileId: uuid('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  provider: varchar('provider', { length: 40 }).notNull(),
  providerContactId: varchar('provider_contact_id', { length: 120 }),
  providerFundAccountId: varchar('provider_fund_account_id', { length: 120 }),
  accountType: payoutAccountTypeEnum('account_type').notNull(),
  accountHolderName: varchar('account_holder_name', { length: 160 }).notNull(),
  accountLast4: varchar('account_last4', { length: 4 }),
  encryptedDetails: text('encrypted_details').notNull(),
  verificationStatus: payoutVerificationStatusEnum('verification_status').notNull().default('pending'),
  isPrimary: boolean('is_primary').notNull().default(false),
  ...timestamps,
}, (table) => [index('payout_accounts_owner_status_idx').on(table.ownerId, table.verificationStatus), index('payout_accounts_profile_status_idx').on(table.profileId, table.verificationStatus), uniqueIndex('payout_accounts_one_primary_uidx').on(table.profileId).where(sql`${table.isPrimary}`)])

export const withdrawals = pgTable('withdrawals', {
  id: uuid('id').defaultRandom().primaryKey(),
  walletAccountId: uuid('wallet_account_id').notNull().references(() => walletAccounts.id, { onDelete: 'restrict' }),
  payoutAccountId: uuid('payout_account_id').notNull().references(() => payoutAccounts.id, { onDelete: 'restrict' }),
  amount: bigint('amount', { mode: 'bigint' }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull().default('INR'),
  status: withdrawalStatusEnum('status').notNull().default('requested'),
  provider: varchar('provider', { length: 40 }),
  providerPayoutId: varchar('provider_payout_id', { length: 160 }),
  idempotencyKey: varchar('idempotency_key', { length: 160 }).notNull(),
  failureReason: varchar('failure_reason', { length: 500 }),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
}, (table) => [unique('withdrawals_wallet_idempotency_uq').on(table.walletAccountId, table.idempotencyKey), uniqueIndex('withdrawals_provider_payout_uidx').on(table.provider, table.providerPayoutId).where(sql`${table.providerPayoutId} is not null`), index('withdrawals_wallet_created_idx').on(table.walletAccountId, table.requestedAt), check('withdrawals_amount_check', sql`${table.amount} > 0`), check('withdrawals_currency_check', sql`${table.currency} ~ '^[A-Z]{3}$'`)])

export const webhookEvents = pgTable('webhook_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  provider: varchar('provider', { length: 40 }).notNull(),
  providerEventId: varchar('provider_event_id', { length: 180 }).notNull(),
  eventType: varchar('event_type', { length: 100 }).notNull(),
  processingStatus: webhookProcessingStatusEnum('processing_status').notNull().default('received'),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
  errorMessage: varchar('error_message', { length: 500 }),
}, (table) => [unique('webhook_events_provider_event_uq').on(table.provider, table.providerEventId), index('webhook_events_status_received_idx').on(table.processingStatus, table.receivedAt)])

export const subscriptionInquiries = pgTable('subscription_inquiries', {
  id: uuid('id').defaultRandom().primaryKey(),
  fullName: varchar('full_name', { length: 160 }).notNull(),
  businessName: varchar('business_name', { length: 180 }),
  email: varchar('email', { length: 320 }).notNull(),
  phone: varchar('phone', { length: 40 }).notNull(),
  profession: varchar('profession', { length: 120 }).notNull(),
  plan: varchar('plan', { length: 24 }).notNull(),
  consent: boolean('consent').notNull().default(false),
  status: varchar('status', { length: 24 }).notNull().default('new'),
  ...timestamps,
}, (table) => [index('subscription_inquiries_status_created_idx').on(table.status, table.createdAt), check('subscription_inquiries_plan_check', sql`${table.plan} in ('vcard', 'booking_site', 'help')`), check('subscription_inquiries_status_check', sql`${table.status} in ('new', 'contacted', 'converted', 'closed')`), check('subscription_inquiries_consent_check', sql`${table.consent}`)])

export const profileSections = pgTable('profile_sections', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  sections: jsonb('sections').$type<Array<{
    sectionType: string
    title: string | null
    subtitle: string | null
    content: Record<string, unknown>
    layout: string
    isVisible: boolean
    sortOrder: number
  }>>().notNull().default([]),
  ...timestamps,
}, (table) => [uniqueIndex('profile_sections_profile_uidx').on(table.profileId)])
