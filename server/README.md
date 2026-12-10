# SaaSium API

Express and TypeScript API backed by PostgreSQL through Drizzle ORM. The frontend keeps its existing routes and calls this API through `VITE_API_BASE_URL`.

## Local setup

1. Install Node.js 20 or newer and Docker with Compose, or use a local PostgreSQL 15+ database.
2. From the repository root, start PostgreSQL with `docker compose up -d postgres`.
3. Copy `server/.env.example` to `server/.env`. Set `SESSION_SECRET` to at least 32 random characters. Keep `FRONTEND_URL` and `PUBLIC_PROFILE_BASE_URL` aligned with the Vite origin.
4. Copy the root `.env.example` to `.env` if the frontend API URL needs to differ from `http://localhost:4000`.
5. Install backend dependencies: `npm --prefix server install`.
6. Apply migrations and seed the backend-managed business types/actions:

   ```sh
   npm run db:migrate
   npm run db:seed
   ```

7. Start the backend and frontend in separate terminals with `npm run dev:server` and `npm run dev`.

The local Compose credentials are for development only. Do not use them in production.

Public account registration is disabled. The frontend exposes the public SaaSium overview and sign-in only; user records are provisioned manually in `users`. Store an Argon2id password hash in `password_hash` and set `role` to `user` or `admin`. The public landing page saves subscription inquiries to `subscription_inquiries` for manual follow-up.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run db:generate` | Generate a committed SQL migration from Drizzle schema changes. |
| `npm run db:migrate` | Apply committed migrations. |
| `npm run db:seed` | Idempotently upsert catalog definitions and eligibility mappings. |
| `npm run server:build` | Type-check and compile the backend. |
| `npm run server:test` | Run backend unit tests and configured integration tests. |

Integration tests run when `DATABASE_URL`, `SESSION_SECRET`, and `FRONTEND_URL` are set. Run them against a disposable database after migrations and seeds. Unit tests run without PostgreSQL.

## Authentication and security

Login hashes passwords with Argon2id and establishes a random opaque HttpOnly cookie. Only a SHA-256 hash of the session token is stored in PostgreSQL. Production cookies use `Secure`; mutation routes validate the request origin. CORS allows the configured frontend origin and credentials. Login and public subscription inquiries are rate limited. Profile management requires an active session and checks profile ownership. Public endpoints return only published profiles and public child records.

Email verification, password reset, OAuth, file uploads, admin catalog editing, and profile deletion are not part of this integration. The Google button remains disabled until a provider is configured.

## API and database

- API base path: `/api/v1`
- API documentation: `server/openapi/openapi.yaml`
- Migration history: `server/drizzle/`
- Seed definitions: `server/src/db/seed.ts`
- Health endpoint: `GET /health`
- Public subscription inquiry: `POST /api/v1/public/subscription-inquiries` (saved for manual follow-up; limited to five requests per hour per IP)

The generated first migration creates `users`, `sessions`, `business_types`, `actions`, `business_type_actions`, `profiles`, `profile_public_urls`, `profile_actions`, `profile_contacts`, `profile_links`, `profile_locations`, and `profile_sections`.

### Wallet and withdrawals

Wallet APIs are available only to an owner with a non-deleted profile whose active backend business type has `walletAccess` enabled and enables the `book_appointment` action. These flags are stored per business type/profession, so an administrator can grant different access to each profession. Draft profiles qualify once their type grants access; earnings still require the specific source profile to be published. The server rechecks this access for wallet, payout-account and withdrawal requests.

Each user has a database `role` (`user` or `admin`). Registration always creates a `user`. After applying migrations, promote a trusted account once from DataGrip or another database client with `UPDATE users SET role = 'admin' WHERE email = 'your@email.com';`. The account then signs in through the regular login page; `/auth/me` returns the role. Admins can list individual professions and their flags with `GET /api/v1/business-types/admin?entityType=person`, then update any type by ID through `PATCH /api/v1/business-types/admin/:businessTypeId/features` with `{ "walletAccess": true, "cmsAccess": true }`.

Each business type/profession has backend-managed `walletAccess` and `cmsAccess` feature flags. Admins can manage them in the frontend at `/admin/business-types` or through the API. Healthcare starts with wallet access enabled; CMS is enabled by default. Enabling wallet access requires that profession's `book_appointment` action. Profile owners see only the actions their type allows. Content changes use the onboarding form and are saved to the existing profile; the public profile remains owner-editable only when CMS access is enabled.

Regular users can create one non-deleted profile; admins can create multiple profiles and see all profiles on the dashboard. `GET /api/v1/profiles/admin/all` is admin-only. Owners can enter payout account details in the wallet or in onboarding after selecting `book_appointment`; the onboarding form sends these to the encrypted payout-account service, not to profile content fields. Admins can review a user's wallet at `GET /api/v1/wallet/admin/:ownerId` and submit a payout at `POST /api/v1/wallet/admin/:ownerId/withdrawals`.

The wallet balance is calculated from append-only ledger entries in integer paise. The current RazorpayX payout adapter supports INR. A verified payment can add an earning to `pending`; the scheduled release job moves it to `available` only after both T+1 (next calendar day at midnight in `WALLET_RELEASE_TIMEZONE`) and a trusted `fundsAvailableAt` time. There is currently no payment gateway or payment webhook module in this repository, and appointment bookings do not collect money. Consequently, this change does not generate earnings from bookings or frontend callbacks. The internal `createPendingEarning` service is the integration point for a future verified payment flow.

Withdrawals are disabled by default. Enable them only after RazorpayX is configured and the business's collection and settlement flow is approved. Set both `WALLET_PAYOUTS_ENABLED=true` and `WALLET_PAYOUT_FLOW_APPROVED=true`; configure the RazorpayX credentials, webhook secret and a 32-byte hex `WALLET_ENCRYPTION_KEY`. Payout outcomes with uncertain submission status remain reserved and are reconciled by the withdrawal reference; the service never submits a second payout for an unresolved withdrawal. Do not enable the approval flag until the provider arrangement has been confirmed for the intended funds flow.

Useful endpoints (all private endpoints require the SaaSium session cookie):

```http
GET    /api/v1/wallet
GET    /api/v1/wallet/transactions?limit=20&offset=0
GET    /api/v1/wallet/earnings?status=pending
GET    /api/v1/wallet/earnings/:earningId
GET    /api/v1/wallet/withdrawals
POST   /api/v1/wallet/withdrawals
GET    /api/v1/wallet/payout-account
POST   /api/v1/wallet/payout-account
PATCH  /api/v1/wallet/payout-account/:accountId
POST   /api/v1/webhooks/razorpayx/payouts
```

Example withdrawal request (amounts are paise):

```http
POST /api/v1/wallet/withdrawals
Idempotency-Key: 52f75a23-2632-46a9-b6d1-bcc984bc8595
Content-Type: application/json

{"amountPaise":500000,"payoutAccountId":"e53cd100-510c-4d90-a4fb-b6874df85608"}
```

Payout-account details are linked to the profile and encrypted at rest with AES-256-GCM. Saving details writes only to SaaSium's database and does not contact RazorpayX. In development, the stable `SESSION_SECRET` derives a separate encryption key if `WALLET_ENCRYPTION_KEY` is unset; production requires an explicit 32-byte hex encryption key. Bank details remain pending until a withdrawal is submitted; only then does the backend send the details to RazorpayX to create the fund account and transfer. API responses expose only the account type, holder name and last four digits. RazorpayX payout webhooks use the raw JSON request body for signature validation and are deduplicated by provider event ID.

The root README describes the app's development commands. See [the backend integration overview](../docs/backend-integration-overview.md) for the existing frontend flow and DTO mapping.
