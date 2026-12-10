# SaaSium frontend: backend integration overview

This document maps the current frontend to a backend contract. It is intended to align the API and data model before replacing the frontend's mock and browser-local behavior.

## Implementation status

The integration described below is now implemented in this workspace. The backend lives under `server/`, with a generated initial PostgreSQL migration, idempotent catalog seeds, OpenAPI documentation, and frontend calls through the existing feature service boundaries. Use `server/README.md` for local startup and test instructions. Database-backed integration tests require a running PostgreSQL instance; they are skipped when database credentials are not configured.

## Product flow in the frontend

The app is a React, Vite and TypeScript single-page application. `src/App.tsx` currently exposes:

| Route | Purpose | Current data source |
| --- | --- | --- |
| `/register` | Create account | Form only; saves name/email in local storage. Google button only navigates. |
| `/onboarding` | Five-step profile setup, actions, theme and preview | Local draft, hardcoded categories, action catalog service, browser-only slug check. |
| `/onboarding/success` | Show published URL and QR | Router state from the just-published mock profile. |
| `/v/:slug` | Public digital vCard | Large mock profile array plus locally published profiles. |
| `/p/:shortUrl` | Complete profile / microsite | Sections keyed by hardcoded sample slugs; fallback sections derived from vCard. |

The onboarding steps collect entity type and category, public identity, contact methods, location, action destinations, theme, and URL slug. The public card renders identity, contacts, links, locations and ordered actions. The Save Contact vCard file and QR image are generated in the frontend from profile data.

## What should become backend-owned

1. **Registration and identity:** account creation, sign-in, session/token lifecycle, and ownership of profiles. Current registration is not authentication; password is only checked in the browser and is not sent anywhere.
2. **Business types:** replace `categoryOptions` in `src/features/onboarding/onboarding.service.ts` with a backend taxonomy. The first onboarding step should load the allowed types for the selected entity type and submit the stable type ID, not a display label.
3. **Action catalog and eligibility:** replace the embedded catalog in `src/features/onboarding/actions/actionCatalog.service.ts` with backend action definitions and backend-managed associations from business type to available actions.
4. **Profiles and actions:** persist drafts and published profiles, profile contacts/links/locations, and the selected actions including destination, visibility and order. The backend should validate that selected actions are allowed for the profile's business type.
5. **Slug availability and canonical URL:** check uniqueness on the backend and enforce it again transactionally when creating/publishing. Return the canonical public URL from the server.
6. **Public profile and complete profile:** serve only published, public fields. Complete-profile sections and visibility/order should be profile data rather than hardcoded slug-specific content.

The frontend should retain presentation responsibilities: render the backend-provided profile/action data, create the downloadable `.vcf`, render/share the QR, and safely resolve supported action destinations. UI must not infer a profile's actions from its business type.

## Suggested data model

Use stable UUID primary keys and store machine identifiers separately from user-facing names.

| Table | Key fields and purpose |
| --- | --- |
| `users` | `id`, normalized unique `email`, password hash / identity-provider reference, timestamps. Never return password material. |
| `business_types` | `id`, unique `key` (for example `food`), `label`, `description`, `entity_type`, `sort_order`, `is_active`. This drives the registration/onboarding dropdown. |
| `actions` | `id`, unique `key` (for example `reserve_table`), `label`, `description`, `icon_key`, `destination_kind`, `is_core`, `default_enabled`, `is_active`, `sort_order`. Defines reusable action behavior and display metadata. |
| `business_type_actions` | `business_type_id`, `action_id`, `is_enabled`, `is_default`, `is_required`, optional per-type label/order. Composite unique key. This is the requested association table that decides which action buttons can be configured for each business type. |
| `profiles` | `id`, `user_id`, unique `slug`, `entity_type`, `business_type_id` (nullable only if allowed for person profiles), `display_name`, title, organization, description, experience, avatar/logo asset keys, theme, status, visibility and timestamps. |
| `profile_actions` | `id`, `profile_id`, `action_id`, optional label override, `destination_url`/`value`, `is_visible`, `placement`, `priority`, `sort_order`. Unique `(profile_id, action_id)` unless custom duplicate actions are intentionally supported. This records the user's configured instance and drives buttons on the vCard. |
| `profile_contacts` | `id`, `profile_id`, `type`, `label`, `value`, `is_primary`, `is_public`, `sort_order`. |
| `profile_links` | `id`, `profile_id`, `type`, `label`, `url`, `is_public`, `sort_order`. |
| `profile_locations` | `id`, `profile_id`, address fields, maps URL, primary/public flags and order. |
| `profile_sections` | `id`, `profile_id`, section type, title/subtitle, JSONB section content, layout, visibility and order. Supports the complete-profile microsite without slug-specific frontend fixtures. |

`business_type_actions` is the catalog eligibility join; `profile_actions` is each profile's chosen/configured buttons. Keeping these separate allows admins to change catalog availability without losing a profile's action values, and lets the backend enforce eligibility at write time. Core actions such as Call can be marked default/required in catalog metadata; Save Contact is currently a frontend-generated vCard download and need not be a destination action unless product requirements change.

For person profiles, either provide a backend `business_types` taxonomy with `entity_type='person'` (e.g. healthcare, legal, consulting) and name it generically in the UI as “profession/type”, or model `profile_type_id` separately from `business_type_id`. Avoid presenting business-only wording for every person profile.

## Proposed API contract

All endpoints should be versioned under `/api/v1`, return JSON, and use a consistent envelope/error shape. Suggested shapes below are illustrative, not a claim that an API exists yet.

### Catalog and registration

```http
GET /api/v1/business-types?entityType=business
200 { "data": [{ "id": "uuid", "key": "food", "label": "Food and beverage", "description": null, "sortOrder": 1 }] }

GET /api/v1/actions?entityType=business&businessTypeId=uuid
200 { "data": [{ "id": "uuid", "key": "reserve_table", "label": "Reserve a table", "description": "...", "iconKey": "calendar", "isCore": false, "defaultEnabled": false, "required": false, "destinationKind": "url" }] }

POST /api/v1/auth/register
201 { "data": { "user": { "id": "uuid", "email": "..." }, "accessToken": "...", "refreshToken": "..." } }
```

`GET /business-types` should return active choices, in display order. `GET /actions` should return only active actions enabled for the selected entity/business type, with core/default/required and destination requirements. Do not require the frontend to know the category-to-action matrix.

### Profile setup and publishing

```http
GET  /api/v1/profiles/slug-availability?slug=blue-orchid-cafe
POST /api/v1/profiles                    # create draft
PATCH /api/v1/profiles/:profileId         # update draft/profile
POST /api/v1/profiles/:profileId/publish  # validate and publish
GET  /api/v1/me/profiles                  # authenticated user's profiles
```

Profile writes can accept nested contacts, links, locations and action configuration for frontend convenience, while the backend persists normalized child tables. Publish must validate slug uniqueness, required profile fields, action membership in `business_type_actions`, required destinations and URL safety; it then returns the canonical public URL. Draft persistence should replace `localStorage` so users can resume on another device.

### Public rendering

```http
GET /api/v1/public/profiles/:slug
GET /api/v1/public/profiles/:slug/complete
```

The vCard response should match `PublicVCardResponse` in `src/shared/types/publicVCard.types.ts` (profile, public contacts, links, locations, visible actions, `publicUrl`; QR URL is optional because the UI can render the QR itself). Return only published profiles and public child records. Sort actions by `sortOrder`; keep `type`/`icon` machine keys stable. Unknown external-link actions can remain renderable when they include a validated URL, as the current action registry supports that fallback.

The complete endpoint should return the profile plus ordered `pageConfig.sections`, actions, contacts and locations, matching `CompleteProfileResponse`. Section `data` can be JSONB initially, with validation by section type in the API.

## Frontend integration map

| Frontend module | Change when API is ready |
| --- | --- |
| `src/features/onboarding/pages/RegistrationPage.tsx` | Submit registration to auth endpoint; handle validation/session and remove fake social login navigation. |
| `src/features/onboarding/components/OnboardingSteps.tsx` | Load entity/business type options; load actions with the selected type ID; render labels/icons/required URL fields from the catalog. |
| `src/features/onboarding/actions/actionCatalog.service.ts` | Keep as service boundary, remove hardcoded catalog fallback for production, map API DTOs to shared types. |
| `src/features/onboarding/onboarding.service.ts` | Replace local-storage profile publishing and slug check with API calls; stop synthesizing server-owned IDs/labels/public URLs. |
| `src/features/onboarding/pages/OnboardingPage.tsx` | Save/update draft and publish via mutations; use server slug-availability and publish result; retain live local preview. |
| `src/features/public-vcard/services/publicVCard.service.ts` | Replace mock profile list and local profile merge with public API call. |
| `src/features/public-vcard/hooks/usePublicVCard.ts` | Existing TanStack Query boundary is suitable; add API error/404 behavior and cache invalidation as needed. |
| `src/features/complete-profile/services/completeProfile.service.ts` | Replace slug fixture map with complete-profile endpoint. |
| `src/shared/types/publicVCard.types.ts` and `completeProfile.types.ts` | Align contracts with API DTOs, particularly stable IDs, business type ID/key, status and optional/private fields. |

## Decisions to agree before implementation

1. Is the selected dropdown called **business type**, **industry**, or **profession** for person profiles? Does the one taxonomy cover both person and business, or should these be separate catalogs?
2. Are catalog action definitions globally managed, or do tenant/admin users customize actions? The initial model assumes a global catalog plus per-business-type eligibility.
3. Can users add arbitrary custom buttons, or only choose catalog actions? The current UI includes `custom_link`; decide whether it maps to a reusable action plus per-profile label or allows multiple custom action rows.
4. Is Save Contact always a frontend utility, or should it appear in the backend action catalog? Current UI keeps it always available and outside selected actions.
5. Which auth/session strategy and asset upload flow should the frontend target? Avatar/logo fields exist in the profile contract, but current onboarding does not upload them.
6. Should publish be immediate, or should every profile remain draft until an explicit publish operation? The UI currently offers both “Save draft” and “Publish digital card”.

## Suggested implementation order

1. Agree entity/business type vocabulary and action semantics.
2. Implement seedable `business_types`, `actions`, and `business_type_actions` tables plus read-only catalog endpoints; switch onboarding dropdown and action chooser to these endpoints.
3. Define shared API DTOs and error format; implement auth, draft/profile persistence, server-side slug check and publish.
4. Replace public profile and complete-profile fixtures with read endpoints while preserving the current response shape.
5. Add asset upload and profile editing after the core create/read/publish path is stable.

## Known gaps in the current frontend contract

- `Profile.category` is a display label while `Profile.businessType` is a key; backend responses should make this explicit with `businessTypeId`, `businessTypeKey`, and `businessTypeLabel` (or a nested object) to avoid key/label confusion.
- Action catalog currently filters with a string `category`; it has no stable catalog IDs in persisted profile actions (only action type strings). Prefer `actionId` plus a stable key in API writes/responses.
- The onboarding schema's validation and the catalog's `urlRequired` metadata are not fully coupled; backend publish validation must be authoritative.
- `isSlugAvailable` checks only browser-local profiles, so it cannot prevent collisions across users.
- `createPublicProfile` generates IDs/timestamps and canonical URLs in the browser. The server must own these values once integrated.
- Public profile data has a `status`, but visibility filtering currently happens in the mock service. The API must enforce access control and not expose drafts.
- Complete-profile sections and sample content are mock fixtures in `completeProfile.service.ts`; the UI can render flexible section data, but the backend schema/content authoring model remains to be agreed.
