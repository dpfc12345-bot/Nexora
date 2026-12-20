// Development-only integration check. Uses existing Prisma configuration and
// removes only its own random anonymous trial row. Never logs cookies/secrets.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createDbClient } from '@nexora/db';
import { GUEST_TRIAL_LIMIT as LIMIT } from '@nexora/shared';
import { getAuthEnv } from '../src/config/auth-env';
import { createGuestStore } from '../src/guest/store';

const db = createDbClient(getAuthEnv().DATABASE_URL);
const store = createGuestStore(db);
let trialId: string | undefined;
try {
  const hash = randomBytes(32).toString('hex');
  const trial = await store.create(hash, new Date(Date.now() + 60000));
  trialId = trial.id;
  const results = await Promise.all(Array.from({ length: LIMIT + 15 }, (_, n) =>
    store.reserve(trial.id, `parallel_${n}`, randomBytes(32).toString('hex'))));
  const accepted = results.filter((result) => result.kind === 'reserved');
  assert.equal(accepted.length, LIMIT, 'concurrent requests cannot exceed the reply limit');
  assert.equal((await store.find(hash))!.used, LIMIT);
  const first = accepted[0]!;
  assert(first.kind === 'reserved');
  await store.release(first.request.id, trial.id);
  assert.equal((await store.find(hash))!.used, LIMIT - 1, 'failure releases exactly one reservation');
  const duplicates = await Promise.all([
    store.reserve(trial.id, 'duplicate_last_slot', 'a'.repeat(64)),
    store.reserve(trial.id, 'duplicate_last_slot', 'a'.repeat(64)),
  ]);
  assert.equal(duplicates.filter((result) => result.kind === 'reserved').length, 1);
  assert.equal(duplicates.filter((result) => result.kind === 'existing').length, 1);
  assert.equal((await store.find(hash))!.used, LIMIT, 'last-slot retry cannot double-charge');
  const last = duplicates.find((result) => result.kind === 'reserved')!;
  assert(last.kind === 'reserved');
  await store.complete(last.request.id, 'Mock reply for idempotency check.');
  const replay = await store.reserve(trial.id, 'duplicate_last_slot', 'a'.repeat(64));
  assert(replay.kind === 'existing');
  assert.equal(replay.request.reply, 'Mock reply for idempotency check.');
  const stale = accepted[1]!;
  assert(stale.kind === 'reserved');
  await db.guestTrialRequest.update({ where: { id: stale.request.id }, data: { createdAt: new Date(Date.now() - 180000) } });
  await store.recover(trial.id);
  assert.equal((await store.find(hash))!.used, LIMIT - 1, 'stale pending work is refunded after a process crash');
  assert.equal(await db.guestTrialRequest.count({ where: { trialId: trial.id } }), LIMIT - 1);
  console.log('PASS: Prisma concurrent cap, duplicate last-slot retry, cached response and crash recovery.');
} finally {
  if (trialId) await db.guestTrial.deleteMany({ where: { id: trialId } });
  await db.$disconnect();
}
