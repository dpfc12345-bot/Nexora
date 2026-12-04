# NEXORA on Replit

## Scope

- The user uses Replit primarily for frontend changes.
- Keep the internal LLM restricted to the company network. Do not connect it to Replit or request its credentials here.
- Replit runs an explicitly selected mock preview, not a production service. Do not publish the internal QA app.
- Preserve the existing pnpm/Turborepo structure, React/Vite admin, Express API, and React Native CLI mobile stack.

## Run

- Node.js 24 is required.
- Install: `pnpm install --frozen-lockfile --ignore-scripts`
- Run: `pnpm dev:preview`
- The `NEXORA Preview` workflow runs that command.
- Admin: `0.0.0.0:5000`, accessible through Replit Preview.
- Mock API: `127.0.0.1:4100`, reachable by the admin's same-origin `/api` proxy only.
- No database, JWT secrets, internal LLM keys, or `.env` files are required for this preview.
- Chat replies use the existing mock adapter; avatar/voice use the existing mock/browser behavior. This does not verify actual LLM behavior or database persistence.
- Replit mode fixes the API target to the mock API and the client API base to `/api`, ignoring internal API overrides.
- The normal `pnpm dev` and `pnpm dev:qa` commands retain the existing internal-network restrictions and real-service environment validation.

## Checks

- `pnpm --filter @nexora/admin typecheck`
- `pnpm --filter @nexora/api typecheck`
- `pnpm test`
- `pnpm lint`
- `pnpm --filter @nexora/admin build`

The root `.npmrc` disables recursive automatic package-manager downloads in this workspace; it does not disable lockfile validation. Use pnpm 10+.
The install skips lifecycle hooks because the imported `prepare` hook changes Git configuration, which is protected in Replit. The mock preview does not require Prisma generation.
