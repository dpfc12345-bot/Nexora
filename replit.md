# NEXORA on Replit

## Scope

- The user uses Replit primarily for frontend changes.
- Keep the internal LLM restricted to the company network. Do not connect it to Replit or request its credentials here.
- Replit runs an explicitly selected mock preview, not a production service. Do not publish the internal QA app.
- Preserve the existing pnpm/Turborepo structure, React/Vite admin, Express API, and React Native CLI mobile stack.
- Web source lives in `artifacts/nexora-web/` (`@nexora/admin`); API source lives in `artifacts/api-server/` (`@nexora/api`). Shared packages stay in `packages/`.

## Run

- Node.js 24 is required.
- Install: `pnpm install --frozen-lockfile --ignore-scripts`
- Run: `pnpm dev:preview`
- The `Project` workflow starts `NEXORA Preview` (API only) and the managed `artifacts/nexora-web: web` workflow.
- Admin: `0.0.0.0:$PORT` (21711 in the web artifact, 5000 when running `pnpm dev:preview` directly), accessible through Replit Preview.
- Mock API: `127.0.0.1:4100`, reachable by the admin's same-origin `/api` proxy only.
- The preview requires the standard `DATABASE_URL` and `SESSION_SECRET` variables plus the Prisma migration; it does not require JWT secrets or internal LLM keys.
- Chat replies use the existing mock adapter; avatar/voice use the existing mock/browser behavior. Accounts, sessions, and Like/Pass choices use the existing Prisma/PostgreSQL stack. This does not verify actual LLM behavior.
- Replit mode fixes the API target to the mock API and the client API base to `/api`, ignoring internal API overrides.
- The normal `pnpm dev` and `pnpm dev:qa` commands retain the existing internal-network restrictions and real-service environment validation.
- Do not use Replit Auth or Clerk for NEXORA accounts. Use portable email/password authentication with bcrypt hashes and API-managed httpOnly session cookies.
- Keep account, session, and Like/Pass persistence in the existing Prisma/PostgreSQL stack. Do not add another ORM or depend on Replit-specific database APIs.
- Add authentication and Like/Pass behavior as new API route modules. Leave `artifacts/api-server/src/ai`, `artifacts/api-server/src/conversation`, and the existing `/v1/qa/chat` route implementation unchanged.
- Do not add AI SDKs or AI credentials. Any new secret variable belongs in `.env.example` as a blank name only; never commit secret values.
- Do not push changes unless the user explicitly asks. When asked to push, use the `replit-ui` branch.

## Checks

- `pnpm --filter @nexora/admin typecheck`
- `pnpm --filter @nexora/api typecheck`
- `pnpm test`
- `pnpm lint`
- `pnpm --filter @nexora/admin build`

The root `.npmrc` disables recursive automatic package-manager downloads in this workspace; it does not disable lockfile validation. Use pnpm 10+.
The install skips lifecycle hooks because the imported `prepare` hook changes Git configuration, which is protected in Replit. The mock preview requires Prisma Client generation and the auth/swipe migration to be applied to the development database. Do not apply migrations to production automatically.
