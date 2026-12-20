// Isolated development integration tests. All accounts are random synthetic
// fixtures. Age attestations below are test data, never real verification.
// No HTTP approval endpoint, production bypass, credentials or cookies are added.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { createDbClient } from '@nexora/db';
import type { PeopleProfileInput } from '@nexora/shared';
import { getAuthEnv } from '../src/config/auth-env';
import { createAuthStore } from '../src/auth/store';
import { createApp } from '../src/http/app';
import { MockAdapter } from '../src/ai/adapters/mock';
import { createPeopleStore } from '../src/people/store';
import { recordAgeCheck, revokePeopleAccess } from '../src/people/age-operations';

const db = createDbClient(getAuthEnv().DATABASE_URL);
const people = createPeopleStore(db);
const runId = randomBytes(10).toString('hex');
const ids: string[] = [];
const app = createApp({
  env: { NODE_ENV: 'test', QA_CHAT_ENABLED: false, QA_CHAT_RATE_LIMIT_PER_MIN: 60 },
  llm: new MockAdapter(0), people,
  auth: { store: createAuthStore(db), session: { secret: randomBytes(32).toString('hex'), secure: false } },
});
const profile = (name: string, purpose: PeopleProfileInput['purpose'] = 'FRIENDSHIP'): PeopleProfileInput => ({
  displayName: name, bio: 'Books, jazz and good conversation.', language: 'en', availability: 'EVENING',
  purpose, topics: ['Books', 'Music'], enabled: true, analysisConsent: false,
});
async function failure(promise: Promise<unknown>, code: string) {
  await assert.rejects(promise, (e: unknown) => (e as { code?: string }).code === code);
}
async function user(name: string, birthDate?: string) {
  const account = await db.user.create({ data: { email: `${runId}-${name}@people-test.invalid`, passwordHash: 'not-a-login-hash' } });
  ids.push(account.id);
  if (birthDate) await recordAgeCheck(db, account.id, birthDate, `test-fixture:${runId}:${name}`);
  return account.id;
}
try {
  const adult = await user('adult', '1995-01-01');
  const adult2 = await user('adulttwo', '1997-01-01');
  const adult3 = await user('adultthree', '1998-01-01');
  const teen = await user('teen', '2012-01-01');
  const teen2 = await user('teentwo', '2012-02-01');
  const olderTeen = await user('olderteen', '2010-01-01');
  const unknown = await user('unknown');
  for (const [id, name] of [[adult, 'Adult One'], [adult2, 'Adult Two'], [adult3, 'Adult Three'], [teen, 'Teen One'], [teen2, 'Teen Two'], [olderTeen, 'Older Teen']] as const) {
    await people.save(id, profile(name, id === adult || id === adult2 ? 'BOTH' : 'FRIENDSHIP'));
  }
  await people.save(unknown, { ...profile('Unknown'), enabled: false });
  await failure(people.save(unknown, profile('Unknown')), 'AGE_VERIFICATION_REQUIRED');
  await failure(people.save(teen, profile('Teen One', 'BOTH')), 'FRIENDSHIP_ONLY');
  await failure(people.recommendations(unknown, 'FRIENDSHIP'), 'AGE_VERIFICATION_REQUIRED');
  const own = await people.me(adult);
  assert(!JSON.stringify(own).includes('birthDate'));
  assert(!JSON.stringify(own).includes('reference'));
  const recommended = await people.recommendations(adult, 'FRIENDSHIP');
  assert(recommended.people.some(p => p.userId === adult2 && p.commonTopics.includes('Books')));
  assert(!recommended.people.some(p => [teen, teen2, olderTeen, unknown].includes(p.userId)));
  const teenRecommended = await people.recommendations(teen, 'FRIENDSHIP');
  assert(teenRecommended.people.some(p => p.userId === teen2));
  assert(!teenRecommended.people.some(p => [adult, adult2, olderTeen].includes(p.userId)));
  await failure(people.request(adult, teen, 'FRIENDSHIP'), 'PERSON_UNAVAILABLE');
  await failure(people.request(teen, olderTeen, 'FRIENDSHIP'), 'PERSON_UNAVAILABLE');
  await failure(people.request(teen, teen2, 'DATING'), 'FRIENDSHIP_ONLY');
  const attempts = await Promise.allSettled(Array.from({ length: 4 }, () => people.request(adult, adult2, 'DATING')));
  assert.equal(attempts.filter(p => p.status === 'fulfilled').length, 1, 'one pair, one request despite races');
  const connection = (await people.connections(adult)).connections.find(c => c.other.userId === adult2)!;
  assert(connection);
  await failure(people.send(adult, connection.id, 'before-accepted', 'Hello!'), 'MUTUAL_ACCEPTANCE_REQUIRED');
  await failure(people.respond(adult, connection.id, 'ACCEPT'), 'RECIPIENT_ONLY');
  await people.respond(adult2, connection.id, 'ACCEPT');
  const result = await Promise.all(Array.from({ length: 4 }, () => people.send(adult, connection.id, 'stable-retry-id', 'What books are you reading?')));
  assert.equal(new Set(result.map(r => r.message.id)).size, 1, 'retry creates one DB message');
  assert.equal((await people.messages(adult2, connection.id)).messages[0]!.text, 'What books are you reading?');
  assert.equal((await createPeopleStore(db).messages(adult2, connection.id)).messages.length, 1, 'a new store reads persistent messages');
  await people.save(adult2, { ...profile('Adult Two', 'BOTH'), enabled: false });
  await failure(people.messages(adult, connection.id), 'PEOPLE_NOT_ENABLED');
  await people.save(adult2, profile('Adult Two', 'BOTH'));
  assert.equal((await people.messages(adult2, connection.id)).messages.length, 1, 'pausing visibility does not erase connections');
  await failure(people.send(adult, connection.id, 'stable-retry-id', 'Changed text'), 'IDEMPOTENCY_CONFLICT');
  // Owner membership is checked even if the caller guesses a valid connection ID.
  await failure(people.messages(adult3, connection.id), 'CONNECTION_UNAVAILABLE');
  await failure(people.messages(teen, connection.id), 'CONNECTION_UNAVAILABLE');
  const historyConnection = await people.request(adult, adult3, 'FRIENDSHIP');
  await people.respond(adult3, historyConnection.id, 'ACCEPT');
  await db.peopleMessage.createMany({ data: Array.from({ length: 105 }, (_, n) => ({
    connectionId: historyConnection.id, senderId: adult3, clientId: `history-fixture-${n}`, text: `Fixture history ${n}`,
  })) });
  const latestPage = await people.messages(adult, historyConnection.id);
  assert.equal(latestPage.messages.length, 100);
  assert.equal(latestPage.hasMore, true);
  const olderPage = await people.messages(adult, historyConnection.id, latestPage.oldestSequence!);
  assert.equal(olderPage.messages.length, 5);
  assert.equal(olderPage.hasMore, false);
  assert.equal(new Set([...latestPage.messages, ...olderPage.messages].map(m => m.id)).size, 105);
  await db.peopleAgeAssurance.update({ where: { userId: adult3 }, data: { verifiedUntil: new Date(Date.now() - 1000) } });
  await failure(people.messages(adult, historyConnection.id), 'AGE_VERIFICATION_REQUIRED');
  await failure(people.respond(adult3, historyConnection.id, 'ACCEPT'), 'AGE_VERIFICATION_REQUIRED');
  await people.revokeAnalysis(adult3);
  await recordAgeCheck(db, adult3, '1998-01-01', `test-fixture:${runId}:renewal`);
  assert.equal((await people.messages(adult, historyConnection.id)).messages.length, 100, 'same-band renewal does not destroy accepted connections');
  await failure(people.analysisAllowed(adult), 'ANALYSIS_CONSENT_REQUIRED');
  await people.save(adult, { ...profile('Adult One', 'BOTH'), analysisConsent: true });
  await people.analysisAllowed(adult);
  await people.save(adult, { ...profile('Adult One', 'BOTH'), analysisConsent: false });
  assert.deepEqual((await people.me(adult)).profile!.topics, [], 'withdrawal clears stored suggestions');
  const sent = (await people.messages(adult2, connection.id)).messages[0]!;
  await people.report(adult2, { targetId: adult, reason: 'OTHER', details: 'Synthetic test report', messageId: sent.id });
  const report = await db.peopleReport.findFirstOrThrow({ where: { reporterId: adult2, targetId: adult } });
  assert.equal(report.evidence, sent.text);
  await failure(people.send(adult, connection.id, 'after-block-id', 'Can you see me?'), 'PERSON_UNAVAILABLE');
  await failure(people.messages(adult, connection.id), 'PERSON_UNAVAILABLE');
  assert(!(await people.connections(adult)).connections.some(c => c.id === connection.id));
  assert(!(await people.recommendations(adult, 'FRIENDSHIP')).people.some(p => p.userId === adult2));
  const teenConnection = await people.request(teen, teen2, 'FRIENDSHIP');
  await people.respond(teen2, teenConnection.id, 'ACCEPT');
  await failure(people.send(teen, teenConnection.id, 'unsafe-contacts', 'my phone is +1 555 123 4567'), 'CONTACT_DETAILS_NOT_ALLOWED');
  // A transition across age zones invalidates existing accepted chats, not only discovery.
  await recordAgeCheck(db, teen2, '1996-01-01', `test-fixture:${runId}:zone-transition`);
  await people.save(teen2, profile('Now Adult'));
  await failure(people.messages(teen, teenConnection.id), 'PERSON_UNAVAILABLE');
  await revokePeopleAccess(db, adult3);
  await failure(people.recommendations(adult3, 'FRIENDSHIP'), 'AGE_VERIFICATION_REQUIRED');
  await people.leave(teen);
  assert.equal((await people.me(teen)).profile, null);
  // Authenticate one synthetic fixture through the REAL cookie middleware.
  const { issueSession, sessionCookie } = await import('../src/auth/session');
  const sessionOptions = { secret: randomBytes(32).toString('hex'), secure: false };
  const authStore = createAuthStore(db);
  const session = await issueSession(adult, authStore, sessionOptions);
  const cookieApp = createApp({ env: { NODE_ENV: 'test', QA_CHAT_ENABLED: false, QA_CHAT_RATE_LIMIT_PER_MIN: 60 }, llm: new MockAdapter(0), people, auth: { store: authStore, session: sessionOptions } });
  const cookie = sessionCookie(session.token, false, 3600).split(';')[0]!;
  await request(app).get('/v1/people/me').expect(401);
  await request(cookieApp).get('/v1/people/me').set('Cookie', cookie).expect(200);
  await request(cookieApp).put('/v1/people/me').set('Cookie', cookie).set('Sec-Fetch-Site', 'cross-site').send(profile('No Cross Site')).expect(403);
  await request(cookieApp).put('/v1/people/me').set('Cookie', cookie).send({ ...profile('No Mass Assignment'), userId: teen }).expect(400);
  await request(cookieApp).post('/v1/people/analyze').set('Cookie', cookie).send({ consent: true, messages: [{ role: 'user', content: 'I like jazz' }] }).expect(403);
  await people.save(adult, { ...profile('Adult One', 'BOTH'), analysisConsent: true });
  const analysis = await request(cookieApp).post('/v1/people/analyze').set('Cookie', cookie).send({ consent: true, messages: [{ role: 'user', content: 'I like jazz, books and coffee.' }] }).expect(200);
  assert.deepEqual(analysis.body.topics, ['Music', 'Books', 'Coffee']);
  assert.equal(analysis.body.mode, 'mock-keywords');
  await request(cookieApp).post('/v1/people/analyze').set('Cookie', cookie).send({ consent: true, messages: [{ role: 'assistant', content: 'gaming' }] }).expect(400);
  await db.peopleAgeAssurance.update({ where: { userId: adult }, data: { verifiedUntil: new Date(Date.now() - 1000) } });
  await request(cookieApp).put('/v1/people/analysis-consent').set('Cookie', cookie).send({ consent: false }).expect(200);
  assert.equal((await people.me(adult)).profile!.analysisConsent, false, 'privacy withdrawal works after age expiry');
  await request(cookieApp).post('/v1/people/verify-age').set('Cookie', cookie).send({ band: 'ADULT' }).expect(404);
  console.log('People integration passed: age partitions, unverified gates, consent/withdrawal, real DB matching and chat, mutual acceptance, concurrency/retries, account isolation, blocking/report evidence, transition/revocation, cookie/API validation. Synthetic fixtures cleaned.');
} finally {
  await db.peopleReport.deleteMany({ where: { reporterId: { in: ids } } });
  await db.peopleBlock.deleteMany({ where: { ownerId: { in: ids } } });
  await db.peopleConnection.deleteMany({ where: { fromId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
}
