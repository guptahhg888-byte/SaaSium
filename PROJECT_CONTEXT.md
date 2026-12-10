# SaaSium Project Context

## Product

SaaSium is a generic digital identity and digital visiting card platform for individuals, professionals, and businesses. Each public profile has a shareable URL and QR code. Visitors can identify the person or business, save public contact details, and connect through available channels. The product must remain profession-agnostic.

## Current Phase

Integrate the existing React application with the Node.js/Express/PostgreSQL API. Preserve existing frontend pages and visual designs; replace mock and browser-local data sources through the existing service boundaries. Do not add a dashboard, analytics or admin UI unless explicitly requested.

Current user-facing functionality includes:
- Account registration and login with PostgreSQL-backed cookie sessions.
- Five-step profile onboarding with database-backed drafts, business/profession types, action catalog and publishing.
- Responsive public profiles at `/v/:slug`.
- Save Contact as a downloadable `.vcf` file using public profile data.
- Call and WhatsApp actions, appointment links, and directions when configured.
- Public social links, profile sharing with Web Share/clipboard fallback, and a QR code for the canonical profile URL.
- Optional link to a complete professional profile/microsite, with sections delivered by the API.

## Stack

- React, Vite, TypeScript
- Material UI and MUI icons
- React Router
- TanStack Query
- `qrcode.react`

## Architecture and Data Rules

- Keep profile data in the feature service layer, not in page components.
- Use shared TypeScript contracts and keep UI generic for person and business entities.
- Respect public/private visibility and hide unavailable optional content.
- Keep vCard generation and URL validation in utilities, not presentation components.
- Preserve the feature-first structure under `src/features/public-vcard`; keep genuinely shared code under `src/shared`.
- Keep components focused, strict TypeScript, and avoid unnecessary abstractions or dependencies.
- Backend: separate strict TypeScript Express application under `server/`, Drizzle ORM, PostgreSQL, Zod, Argon2id, database-backed opaque cookie sessions and Pino logging.
- Profiles have stable UUIDs; public slugs resolve to profiles and are not the data owner. S3 and CloudFront remain planned for future asset storage.
- Business/profession types and available actions are backend catalog data. `business_type_actions` determines eligibility; `profile_actions` stores each configured vCard action. Do not add frontend category-to-action mappings.
- Public APIs return published data only and enforce public/private flags. Draft profile management requires an authenticated owner.

## Design

Premium minimal digital identity. Central brand colors:

| Token | Value |
| --- | --- |
| Primary | `#174D3F` |
| Primary light | `#E6EEE8` |
| Background | `#F8F8F3` |
| Surface | `#FFFFFF` |
| Primary text | `#193E32` |
| Secondary text | `#64776E` |
| Border | `#E1E5E0` |
| Accent | `#A8C4AC` |

Use clean typography, accessible contrast, balanced whitespace, subtle shadows, rounded surfaces, and consistent tokens. Avoid admin-template styling, excessive gradients, and profession-specific layouts.

## Responsive Requirements

- Desktop is a full web layout, around 1100–1200px maximum width, with a desktop-specific multi-column composition.
- Tablet adapts between columns and stacking without overflow.
- Mobile targets 360–430px, with compact identity, centered profile image, immediately accessible Save Contact, Call/WhatsApp actions, and minimal unnecessary scrolling.
- Do not render the narrow mobile card centered in desktop space.

## Current Implementation Notes

- Example profile slugs are no longer a production data source; public profiles are fetched from PostgreSQL through the API.
- Business-specific actions come from `profile.actions` and are resolved through the centralized registry in `src/features/public-vcard/constants/actionRegistry.tsx`. UI must not infer actions from the business category.
- The action panel prioritizes Save Contact, supports ordered main and secondary actions, and renders unknown actions only when they have a valid external URL. Website quick action remains omitted per product direction.
- QR and share use each response's canonical `publicUrl`.
- Backend setup, migrations, catalog seeds, OpenAPI and integration-test instructions are in `server/README.md`.
- Public vCard and complete-profile services must remain API-backed; VCF and QR generation remain frontend utilities.

## Development Guardrails

1. Keep SaaSium generic and profile-driven; never make doctor-specific fields mandatory.
2. Do not start future product phases without an explicit request.
3. Preserve existing user-directed UI decisions when making follow-up changes.
4. When changing implementation, run the relevant build/lint checks if the user asks for verification or the change warrants it.
