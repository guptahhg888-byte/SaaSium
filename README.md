# SaaSium

SaaSium is a digital identity and vCard frontend backed by a separate Express and PostgreSQL API.

## Local development

- Start PostgreSQL: `docker compose up -d postgres`
- Copy `server/.env.example` to `server/.env`; set a strong local `SESSION_SECRET`.
- Install backend dependencies: `npm --prefix server install`
- Apply schema and load business/action catalog data: `npm run db:migrate && npm run db:seed`
- Start API: `npm run dev:server`
- Start React/Vite frontend in a second terminal: `npm run dev`

See [server/README.md](server/README.md) for database, security, API and test setup, and [docs/backend-integration-overview.md](docs/backend-integration-overview.md) for the frontend integration map.
