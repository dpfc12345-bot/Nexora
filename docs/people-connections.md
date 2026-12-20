# JUSTU: real people connections

## What works

The Expo app has an optional **Real people** area, accessible from Account,
Chats and the people icon in an AI conversation. The existing guest AI experience
is unchanged. Human profiles, requests, mutual acceptance, messages, blocks and
reports use the existing email/password sessions and Prisma/PostgreSQL database.
Human messages survive reload and account re-login; this does **not** change the
session-only storage of the older AI character conversations.

Messages refresh every three seconds while the human chat is focused and the app
is active. Connections refresh every five seconds. There are no push notifications,
typing indicators, read receipts or verified-online claims.

Matching is opt-in. Adults can choose friendship, dating or both. Users aged
13–17 have friendship only. The server separates **13–15**, **16–17** and **adult**
bands; different bands cannot discover, request, accept or exchange messages.
Unverified, expired, suspended and opted-out accounts cannot participate.
Turning matching off pauses visibility and human chats without erasing mutual
connections. Turning it back on restores access only if both accounts are still
eligible. Explicit Leave closes connections and erases the public profile.

Only declared interests, selected conversation language and local chat-time
preference affect the current ranking. Gender, diagnoses, religion, sexual
orientation and other sensitive attributes are not inferred or used.

## Age assurance: deliberately not self-service

There is no integrated verification vendor, public age-approval endpoint, birthday
checkbox, preview auto-approval, credential shortcut or client-controlled age field.
The normal app cannot approve its own user. Until an operator completes a
**trusted external age/identity check**, people matching and messaging remain
unavailable. Do not confuse an account login with proof of age.

An authorized company operator can record a completed external check using:

```sh
pnpm --filter @nexora/api exec tsx scripts/people-operations.ts verify-age ACCOUNT_ID
```

Supply one JSON object on stdin with `birthDate` in ISO format, an opaque external
verification `reference` (8–160 letters/digits/colon/underscore/hyphen), and
`externallyVerified: true`. Do not place dates of birth, identity documents, access
tokens or verification secrets in command arguments, Git, example files or chat.
The operation cannot perform the external check: the operator must have already
verified that its receipt belongs to this account. Do not approve a real user just
because they supplied a birth date.

Only age band, expiry and opaque receipt are retained, not the birth date or ID
document. Approval expires after at most 30 days, or **before** a transition into a
different age band. Expired accounts are blocked by every relevant API immediately.
A renewal within the same band preserves connections; a band change closes old
connections and disables matching until the user opts in again.

To suspend/revoke people access:

```sh
pnpm --filter @nexora/api exec tsx scripts/people-operations.ts revoke ACCOUNT_ID
```

This removes the age approval, disables matching/analysis consent, clears interests
and closes pending/accepted connections without changing character-chat access.

For public release, integrate a trusted, account-bound age assurance process and
assess jurisdiction-specific parental consent/child safety obligations (especially
ages 13–15). Age band enforcement alone is **not** a claim of legal compliance.
Keep this application in the existing internal mock-preview environment; do not
publish it as a verified public teen messaging service.

## Analysis consent and privacy

The app never automatically scans all conversations. A signed-in user must:

1. Save a profile with separate analysis consent.
2. Choose one current AI conversation.
3. Explicitly request the preview.
4. Review/edit suggested interests, then save.

Only up to ten **user** turns, at most 2,000 characters each, are sent. Assistant
turns are not accepted. The new analysis route runs a deterministic English/Arabic
keyword preview locally. It does **not** call an LLM, store/log the submitted
prompts, or expose them to other users. It is not a psychological/personality
assessment. Manual interest selection works without analysis consent.

Revoking consent clears suggestions and saved interests; users can explicitly
select manual interests again afterward. Late client suggestions cannot reappear
after revocation or switching conversations/accounts. The profile never exposes
email, gender preference, age receipt or birth date.
The separate consent-withdrawal endpoint remains available after age verification
expires; withdrawing consent, leaving and safety reporting must not require a
current matching eligibility check.

The existing `src/ai`, `src/conversation` and QA chat route are not changed. No
external AI SDK, key, company-network access or new secret variable is introduced.
An actual private-network analysis adapter is a separate integration, not an
already working capability of this preview.

## Safety and operations

- Both users must choose a compatible purpose and accept a connection.
- Only the recipient can accept/decline a request.
- Conversation membership, current band/expiry, opt-in and both directions of a
  block are checked on every message read/write; guessing an ID grants no access.
- Requests are capped at ten/day and sent messages at thirty/minute per account
  in the database. HTTP and analysis limits are per account, not the proxy IP.
- The initial implementation serializes people operations using a PostgreSQL
  transaction advisory lock. Blocks, profile opt-out, age updates and sends use
  the same lock. Replace it with carefully ordered per-account/pair locking if
  production traffic warrants it; preserve atomic authorization.
- A stable client message ID makes retries idempotent. Reusing it with different
  text or another conversation is rejected.
- Blocking is currently irreversible through the app. Reporting also blocks.
- Reports can retain one explicitly attached incoming human message as evidence;
  AI conversations and unrelated human messages are not copied into reports.
- Obvious links/contact information are rejected, as are a limited set of unsafe
  teen-message keywords. This is **not** comprehensive multilingual moderation,
  grooming detection, continuous monitoring or a staffed emergency service.
- Reports are persisted in `people_reports` for authorized internal review using
  the existing database tools. There is not yet a moderator dashboard or live
  review SLA. Restrict report/evidence access to authorized operators.
- After reviewing a report, run `scripts/people-operations.ts resolve-report REPORT_ID`
  through the API package, with JSON `{ "decision": "DISMISS" }` or
  `{ "decision": "SUSPEND" }` on stdin. Suspension and report disposition commit
  atomically. There is no user-accessible role escalation endpoint.
- Leaving matching erases the public profile/interests and closes human
  connections. It does not claim to delete the login account, message records or
  report evidence. Define retention/deletion and staffed safeguarding before
  opening real user messaging publicly.

## Development checks

Apply the additive migration with the existing Prisma migration process, only
against the intended development database. No production migration is automatic.

```sh
pnpm --filter @nexora/db db:generate
pnpm --filter @nexora/db db:deploy
pnpm --filter @nexora/api typecheck
pnpm --filter @nexora/api test
pnpm --filter @nexora/api exec tsx scripts/verify-people-store.ts
pnpm --filter @workspace/nexora-mobile typecheck
JUSTU_PEOPLE_ONLY=1 node artifacts/nexora-mobile/scripts/verify-preview.cjs EXPO_PREVIEW_HTTPS_ORIGIN 375 812
```

The integration/browser checks generate isolated, explicitly synthetic accounts
and age receipts. Cleanup removes their social data and accounts even on failure.
The fixture helper is an operator-side test script, not an HTTP verification
route, and refuses accounts outside the randomized test-email pattern. Do not
import it into the application or use it to approve real users.
