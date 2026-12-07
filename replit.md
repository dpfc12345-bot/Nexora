# NEXORA on Replit

## Scope

- The user uses Replit primarily for frontend changes.
- Keep the internal LLM restricted to the company network. Do not connect it to Replit or request its credentials here.
- Replit runs an explicitly selected mock preview, not a production service. Do not publish the internal QA app.
- Preserve the existing pnpm/Turborepo structure, React/Vite admin, Express API, and React Native CLI mobile stack.
- Web source lives in `artifacts/nexora-web/` (`@nexora/admin`); API source lives in `artifacts/api-server/` (`@nexora/api`). Shared packages stay in `packages/`.
- The runnable Expo mobile preview lives in `artifacts/nexora-mobile/` (`@workspace/nexora-mobile`); the original React Native CLI package in `apps/mobile/` is preserved.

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
- The `artifacts/nexora-mobile: expo` workflow starts the native/mobile preview. Browser requests stay on the Expo origin at `/api`; its development proxy forwards only to the existing loopback mock API. Outside Replit, configure the public mobile API URL with `EXPO_PUBLIC_API_BASE_URL`.
- Mobile opens Discover without forcing authentication or profile questions. Public character profiles and chat are available before signup; account-only Like/Pass actions deliberately invite sign-in.
- Member chat uses the unchanged QA chat endpoint. The separate `/v1/guest` routes are explicitly enabled only by mock-preview wiring; they never use the internal LLM factory. Normal internal server commands do not enable anonymous LLM access.
- The preview gives a cookie-bound guest 10 completed responses across all characters within 24 hours. Prisma atomically reserves quota, caches temporary replies for idempotent retries, refunds failed work, and recovers stale reservations. User prompts are not stored by these trial models. Expired anonymous rows are cleaned in bounded batches when new trials are created.
- Trial quota survives reloads, but chat history is still in memory only. Explicit sign-in/register carries current guest chats into the same app session; logout, account switching and restart clear them. Do not promise permanent account-saved history, character-specific personas, long-term memory or active billing.
- The guest cookie is not identity proof: clearing cookies, another device or expiry can start a new preview. This is a mock-preview allocation, not a production billing or anti-abuse system.
- Content orientation is a separate optional For Him / For Her header toggle. For Him uses the blue logo and shared blue emphasis tokens and puts female characters first; For Her uses pink and puts male characters first. Both keep every eligible character. Account gender and All/Women/Men character filters never change theme or content mode; do not infer identity, force a choice, hide characters, or reset explicit filters. No mode selected retains the original pink/mixed default.
- AudienceProvider stores guest mode on-device and member mode privately in Prisma via new authenticated `/v1/me/audience` routes. Keep guest/account data isolated. Failed saves keep the last persisted selection and retry re-sends the failed choice. Schema additions use a nullable AudienceMode field and a committed Prisma migration; no new ORM or provider-specific database features.
- The fictional AI sample catalog is balanced and globally varied, with a distinct portrait/profile for each character and alternating women/men in the default feed. Preserve existing character IDs and saved choices. These AI samples must never be seeded into real-user matching or presented as real people.
- Character cards/profiles use separate 3:4 scene artwork with varied poses, camera angles and activities. Small mobile avatars retain the original face portraits; calibrated web chat/voice face artwork also remains unchanged. Do not overwrite calibrated face images when updating narrative scenes. Mobile and web scene registries must stay in sync; archived characters retain their original art.
- Current launch focus is the US. Middle East setting samples are archived from discovery without deleting prior choice/chat identifiers. The catalog supports realistic and original illustrated characters, with authored worlds at `/world/[id]`, world/style/search/gender/interest intersections, and profile/world/chat navigation. World lore and authored opening lines are not live AI messages or a world-aware LLM; keep the mock-response disclosures and protected engines unchanged.
- Guest gender preference is stored locally with AsyncStorage; signed-in preference is nullable and stored per user through Prisma and `/v1/me/preferences`. Guest settings never overwrite an account preference automatically. No gender is added to public account/auth responses.
- Optional real-person matching lives in `/people`, with human chat at `/person-chat/[id]`. Adults choose friends/dating/both; ages 13–17 are friendship-only in separate 13–15 and 16–17 bands. All relevant APIs enforce current operator-reviewed age assurance, mutual acceptance, ownership, opt-in and blocking. There is no self-service age approval or public verification bypass.
- Human profiles, connections and messages use Prisma and new `/v1/people` routes. Human messages persist; the old AI chat remains session-only. Analysis is a separate, explicitly consented keyword mock using only a selected chat's user turns; no real LLM personality analysis or raw-prompt storage. Manual interests work without analysis.
- Read `docs/people-connections.md` for operator age-check receipts, expiry/transitions, reports/suspension, privacy and release limitations. Self-reported birthdays are not verification. Do not open public teen messaging without age assurance, applicable consent review and operational safeguarding.
- The normal `pnpm dev` and `pnpm dev:qa` commands retain the existing internal-network restrictions and real-service environment validation.
- Do not use Replit Auth or Clerk for NEXORA accounts. Use portable email/password authentication with bcrypt hashes and API-managed httpOnly session cookies.
- Keep account, session, and Like/Pass persistence in the existing Prisma/PostgreSQL stack. Do not add another ORM or depend on Replit-specific database APIs.
- Add authentication and Like/Pass behavior as new API route modules. Leave `artifacts/api-server/src/ai`, `artifacts/api-server/src/conversation`, and the existing `/v1/qa/chat` route implementation unchanged.
- Do not add AI SDKs or AI credentials. Any new secret variable belongs in `.env.example` as a blank name only; never commit secret values.
- Do not push changes unless the user explicitly asks. When asked to push, use the `replit-ui` branch in `dpfc12345-bot/Nexora`; never push to `main`. The consolidated API, database, environment and run handoff is in `docs/justu-handoff.md`.

## Checks

- `pnpm --filter @nexora/admin typecheck`
- `pnpm --filter @nexora/api typecheck`
- `pnpm test`
- `pnpm lint`
- `pnpm --filter @nexora/admin build`
- `pnpm --filter @workspace/nexora-mobile typecheck`
- `node --test artifacts/nexora-mobile/scripts/preview-api-proxy.test.cjs`
- `node --test artifacts/nexora-mobile/scripts/creator-revenue.test.mjs` checks draft policy state, USD/Arabic amount parsing, whole-cent rounding and exact allocation totals.
- `node --test artifacts/nexora-mobile/scripts/query-path.test.mjs` checks public/member catalog and profile query paths.
- `node --test artifacts/nexora-mobile/scripts/character-art.test.cjs` checks all 30 distinct scene assets, 900×1200 dimensions, optimized size, separate face assets and web/mobile byte parity.
- `JUSTU_ART_ONLY=1 node artifacts/nexora-mobile/scripts/verify-preview.cjs <Expo-preview-origin> 375 812 [web-preview-origin]` verifies all scene URLs, illustrated/realistic filtering, phone-size row screenshots, profile art and retained face avatars. The optional web check creates one isolated development test account.
- `pnpm --filter @nexora/api exec tsx scripts/verify-guest-store.ts` verifies concurrent quotas, duplicate final-slot retries and crash recovery using the development Prisma database, then deletes only its own random anonymous trial.
- `node artifacts/nexora-mobile/scripts/verify-preview.cjs <Expo-preview-origin>` exercises content-mode blue/pink chips and tabs, full-catalog recommendation order, filter/identity independence, guest/device and member/DB restoration, failed-save retry, 320/375/402px layouts, guest-first EN/AR chat and quotas, signup continuity, HttpOnly cookies, saved Like, and Creator Center. It creates one isolated development test account; credentials are never printed.
- The browser script also checks all four original worlds, illustrated/realistic filtering, profile/world/chat navigation, missing-world recovery and Arabic text. `JUSTU_WORLDS_ONLY=1` runs just those flows. Optional: append `375 812 <web-preview-origin>` to check illustrated and photographic web profile art and rendered avatars, creating a second isolated test account.
- `pnpm --filter @nexora/api exec tsx scripts/verify-people-store.ts` checks real Prisma matching, age partitions/expiry/transitions, consent withdrawal, mutual acceptance, message history/pagination/retries, account isolation, block/report evidence and cookie-route validation; it removes its synthetic fixtures.
- `JUSTU_PEOPLE_ONLY=1 node artifacts/nexora-mobile/scripts/verify-preview.cjs <Expo-preview-origin> 375 812` checks AI-to-people entry, consent/keyword preview, disabled unverified profiles, isolated two-account matching/chat/reload, reporting/blocking, leaving and Arabic; it removes both synthetic accounts.

The root `.npmrc` disables recursive automatic package-manager downloads in this workspace; it does not disable lockfile validation. Use pnpm 10+.
The install skips lifecycle hooks because the imported `prepare` hook changes Git configuration, which is protected in Replit. The mock preview requires Prisma Client generation and the auth/swipe migration to be applied to the development database. Do not apply migrations to production automatically.
