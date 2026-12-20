import type { Prisma, PrismaClient } from '@nexora/db';
import type { PeopleCandidate, PeopleConnection, PeopleIntent, PeopleMe, PeopleProfile, PeopleProfileInput } from '@nexora/shared';
import { assertIntent, assertSafeText, reject, sameAgeBand, validAssurance } from './policy';

type Tx = Prisma.TransactionClient;
// One transaction-scoped namespace for this initial social subsystem. Shared by
// messages, blocks, opt-out and trusted age updates, so access cannot race a block.
export async function withPeopleLock<T>(db: PrismaClient, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.$transaction(async tx => {
    // Prisma's pg adapter cannot deserialize PostgreSQL's void return type.
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(741920, 27)`;
    return fn(tx);
  }, { maxWait: 10_000, timeout: 15_000 });
}
const pairKey = (a: string, b: string) => [a, b].sort().join(':');
const pairWhere = (a: string, b: string) => ({ OR: [{ fromId: a, toId: b }, { fromId: b, toId: a }] });
const userConnections = (id: string) => ({ OR: [{ fromId: id }, { toId: id }] });
function publicProfile(p: PeopleProfile): PeopleCandidate {
  return { userId: p.userId, displayName: p.displayName, bio: p.bio, topics: p.topics, language: p.language, purpose: p.purpose, commonTopics: [], reasons: [] };
}
function ownProfile(p: Awaited<ReturnType<Tx['peopleProfile']['findUnique']>>): PeopleProfile | null {
  if (!p) return null;
  return { userId: p.userId, displayName: p.displayName, bio: p.bio, language: p.language as PeopleProfile['language'],
    availability: p.availability as PeopleProfile['availability'], purpose: p.purpose,
    topics: p.topics as PeopleProfile['topics'], enabled: p.enabled, analysisConsent: p.analysisConsent };
}
async function eligible(tx: Tx, userId: string) {
  const [age, row] = await Promise.all([
    tx.peopleAgeAssurance.findUnique({ where: { userId } }),
    tx.peopleProfile.findUnique({ where: { userId } }),
  ]);
  if (!validAssurance(age)) reject(403, 'AGE_VERIFICATION_REQUIRED', 'An operator must verify your age before people connections. Self-service verification is not connected.');
  const profile = ownProfile(row);
  if (!profile?.enabled) reject(403, 'PEOPLE_NOT_ENABLED', 'Save and enable your people profile first.');
  assertIntent(age!.band, profile.purpose);
  return { profile, age: age! };
}
async function blocked(tx: Tx, a: string, b: string) {
  return !!await tx.peopleBlock.findFirst({ where: { OR: [{ ownerId: a, targetId: b }, { ownerId: b, targetId: a }] }, select: { id: true } });
}
async function validPair(tx: Tx, a: string, b: string, intent: PeopleIntent) {
  const left = await eligible(tx, a), right = await eligible(tx, b);
  if (a === b || !sameAgeBand(left.age.band, right.age.band) || await blocked(tx, a, b)) {
    reject(404, 'PERSON_UNAVAILABLE', 'This connection is unavailable.');
  }
  assertIntent(left.age.band, intent);
  if (![left.profile.purpose, right.profile.purpose].every(p => p === 'BOTH' || p === intent)) reject(409, 'PURPOSE_MISMATCH', 'Both people must choose this connection purpose.');
  return { left, right };
}
async function connectionAccess(tx: Tx, userId: string, id: string) {
  const c = await tx.peopleConnection.findUnique({ where: { id } });
  if (!c || (c.fromId !== userId && c.toId !== userId)) reject(404, 'CONNECTION_UNAVAILABLE', 'This conversation is unavailable.');
  const otherId = c.fromId === userId ? c.toId : c.fromId;
  const pair = await validPair(tx, userId, otherId, c.intent as PeopleIntent);
  return { connection: c, otherId, ...pair };
}
async function closeConnections(tx: Tx, userId: string) {
  await tx.peopleConnection.updateMany({ where: { ...userConnections(userId), status: { in: ['PENDING', 'ACCEPTED'] } }, data: { status: 'CLOSED' } });
}
async function blockPair(tx: Tx, ownerId: string, targetId: string) {
  await tx.peopleBlock.upsert({ where: { ownerId_targetId: { ownerId, targetId } }, create: { ownerId, targetId }, update: {} });
  await tx.peopleConnection.updateMany({ where: pairWhere(ownerId, targetId), data: { status: 'CLOSED' } });
}
async function knownConnection(tx: Tx, userId: string, targetId: string) {
  if (targetId === userId) reject(400, 'INVALID_TARGET', 'Choose another person.');
  const c = await tx.peopleConnection.findUnique({ where: { pairKey: pairKey(userId, targetId) } });
  if (!c) reject(404, 'PERSON_UNAVAILABLE', 'This person is unavailable.');
  // Safety reports/blocks remain possible after an age expiry or opt-out.
  return c;
}

export function createPeopleStore(db: PrismaClient) {
  const locked = <T>(fn: (tx: Tx) => Promise<T>) => withPeopleLock(db, fn);
  return {
    me: (userId: string): Promise<PeopleMe> => locked(async tx => {
      const [profile, age] = await Promise.all([tx.peopleProfile.findUnique({ where: { userId } }), tx.peopleAgeAssurance.findUnique({ where: { userId } })]);
      return { profile: ownProfile(profile), age: { band: validAssurance(age) ? age!.band : null, verified: validAssurance(age), verifiedUntil: age?.verifiedUntil.toISOString() ?? null },
        verification: { method: 'operator-reviewed', selfServiceAvailable: false }, analysisMode: 'mock-keywords' };
    }),
    save: (userId: string, input: PeopleProfileInput) => locked(async tx => {
      const age = await tx.peopleAgeAssurance.findUnique({ where: { userId } });
      if (input.enabled || input.purpose !== 'FRIENDSHIP') {
        if (!validAssurance(age)) reject(403, 'AGE_VERIFICATION_REQUIRED', 'Complete operator-reviewed age verification before enabling people connections.');
        assertIntent(age!.band, input.purpose);
      }
      assertSafeText(`${input.displayName} ${input.bio}`, age?.band !== 'ADULT');
      const previous = await tx.peopleProfile.findUnique({ where: { userId } });
      // Revocation removes stored analysis suggestions too; users may later
      // enter manual interests in a separate explicit save.
      const data = previous?.analysisConsent && !input.analysisConsent ? { ...input, topics: [] } : input;
      const row = await tx.peopleProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
      // Disabling pauses visibility/access, without destroying mutual consent.
      // Only explicit Leave, Block, or an age-zone change closes connections.
      return { profile: ownProfile(row) };
    }),
    leave: (userId: string) => locked(async tx => {
      await closeConnections(tx, userId);
      await tx.peopleProfile.deleteMany({ where: { userId } });
      return { left: true };
    }),
    revokeAnalysis: (userId: string) => locked(async tx => {
      // Privacy withdrawal never requires a current age check, enabled profile,
      // valid bio, or a peer's cooperation.
      await tx.peopleProfile.updateMany({ where: { userId }, data: { analysisConsent: false, topics: [] } });
      return { revoked: true };
    }),
    recommendations: (userId: string, intent: PeopleIntent) => locked(async tx => {
      const me = await eligible(tx, userId);
      assertIntent(me.age.band, intent);
      if (me.profile.purpose !== 'BOTH' && me.profile.purpose !== intent) reject(409, 'PURPOSE_MISMATCH', 'Enable this purpose in your profile first.');
      const [blocks, prior] = await Promise.all([
        tx.peopleBlock.findMany({ where: { OR: [{ ownerId: userId }, { targetId: userId }] } }),
        tx.peopleConnection.findMany({ where: userConnections(userId), select: { fromId: true, toId: true } }),
      ]);
      const excluded = new Set([userId, ...blocks.flatMap(b => [b.ownerId, b.targetId]), ...prior.flatMap(c => [c.fromId, c.toId])]);
      const rows = await tx.peopleProfile.findMany({
        where: { enabled: true, userId: { notIn: [...excluded] }, purpose: { in: [intent, 'BOTH'] },
          user: { peopleAge: { is: { band: me.age.band, verifiedUntil: { gt: new Date() } } } } },
        orderBy: { userId: 'asc' }, take: 200,
      });
      const people = rows.map(row => {
        const p = ownProfile(row)!;
        const commonTopics = p.topics.filter(t => me.profile.topics.includes(t));
        const score = commonTopics.length * 4 + (p.language === me.profile.language ? 2 : 0) + (p.availability === me.profile.availability ? 1 : 0);
        return { ...publicProfile(p), commonTopics, reasons: [...commonTopics.map(t => `Shared interest: ${t}`),
          ...(p.language === me.profile.language ? ['Shared conversation language'] : []),
          ...(p.availability === me.profile.availability && p.availability !== 'ANYTIME' ? ['Similar preferred chat time'] : [])], score };
      }).sort((a, b) => b.score - a.score || a.userId.localeCompare(b.userId)).slice(0, 20).map(({ score: _score, ...p }) => p);
      return { people };
    }),
    request: (userId: string, targetId: string, intent: PeopleIntent) => locked(async tx => {
      await validPair(tx, userId, targetId, intent);
      const existing = await tx.peopleConnection.findUnique({ where: { pairKey: pairKey(userId, targetId) } });
      if (existing) reject(409, 'REQUEST_EXISTS', 'A request already exists for these people. Check your connections.');
      if (await tx.peopleConnection.count({ where: { fromId: userId, createdAt: { gt: new Date(Date.now() - 86400_000) } } }) >= 10) reject(429, 'REQUEST_LIMIT', 'You can send up to ten connection requests per day.');
      const connection = await tx.peopleConnection.create({ data: { fromId: userId, toId: targetId, intent, pairKey: pairKey(userId, targetId) } });
      return { id: connection.id, status: connection.status };
    }),
    connections: (userId: string) => locked(async tx => {
      const me = await eligible(tx, userId);
      const rows = await tx.peopleConnection.findMany({ where: { ...userConnections(userId), status: { in: ['PENDING', 'ACCEPTED'] } }, orderBy: { updatedAt: 'desc' }, take: 100 });
      const connections: PeopleConnection[] = [];
      for (const c of rows) {
        const otherId = c.fromId === userId ? c.toId : c.fromId;
        const age = await tx.peopleAgeAssurance.findUnique({ where: { userId: otherId } });
        const profile = ownProfile(await tx.peopleProfile.findUnique({ where: { userId: otherId } }));
        if (!profile?.enabled || !validAssurance(age) || age!.band !== me.age.band || await blocked(tx, userId, otherId)) continue;
        if (c.intent !== 'FRIENDSHIP' && (age!.band !== 'ADULT' || me.age.band !== 'ADULT')) continue;
        if (![profile.purpose, me.profile.purpose].every(p => p === 'BOTH' || p === c.intent)) continue;
        connections.push({ id: c.id, other: publicProfile(profile), direction: c.fromId === userId ? 'OUTGOING' : 'INCOMING', status: c.status, intent: c.intent as PeopleIntent, updatedAt: c.updatedAt.toISOString() });
      }
      return { connections };
    }),
    respond: (userId: string, id: string, action: 'ACCEPT' | 'DECLINE' | 'CLOSE') => locked(async tx => {
      const c = await tx.peopleConnection.findUnique({ where: { id } });
      if (!c || (c.fromId !== userId && c.toId !== userId)) reject(404, 'CONNECTION_UNAVAILABLE', 'This connection is unavailable.');
      if (action === 'CLOSE') {
        await tx.peopleConnection.update({ where: { id }, data: { status: 'CLOSED' } });
        return { id, status: 'CLOSED' };
      }
      if (c.toId !== userId) reject(403, 'RECIPIENT_ONLY', 'Only the recipient can answer this request.');
      if (action === 'ACCEPT') await connectionAccess(tx, userId, id);
      if (c.status === 'ACCEPTED' && action === 'ACCEPT') return { id, status: c.status };
      if (c.status !== 'PENDING') reject(409, 'REQUEST_NOT_PENDING', 'This request is no longer pending.');
      const row = await tx.peopleConnection.update({ where: { id }, data: { status: action === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED' } });
      return { id, status: row.status };
    }),
    messages: (userId: string, id: string, before?: number) => locked(async tx => {
      const { connection: c } = await connectionAccess(tx, userId, id);
      if (c.status !== 'ACCEPTED') reject(403, 'MUTUAL_ACCEPTANCE_REQUIRED', 'Both people must accept before chatting.');
      const rows = await tx.peopleMessage.findMany({ where: { connectionId: id, ...(before ? { sequence: { lt: before } } : {}) }, orderBy: { sequence: 'desc' }, take: 101 });
      const messages = rows.slice(0, 100).reverse().map(m => ({ id: m.id, sequence: m.sequence, text: m.text, isMine: m.senderId === userId, createdAt: m.createdAt.toISOString(), clientId: m.clientId }));
      return { messages, hasMore: rows.length > 100, oldestSequence: messages[0]?.sequence ?? null };
    }),
    send: (userId: string, id: string, clientId: string, text: string) => locked(async tx => {
      const { connection: c, left } = await connectionAccess(tx, userId, id);
      if (c.status !== 'ACCEPTED') reject(403, 'MUTUAL_ACCEPTANCE_REQUIRED', 'Both people must accept before chatting.');
      assertSafeText(text, left.age.band !== 'ADULT');
      const previous = await tx.peopleMessage.findUnique({ where: { senderId_clientId: { senderId: userId, clientId } } });
      if (previous) {
        if (previous.connectionId !== id || previous.text !== text) reject(409, 'IDEMPOTENCY_CONFLICT', 'Use a new message ID for different content.');
        return { message: { id: previous.id, sequence: previous.sequence, text: previous.text, isMine: true, createdAt: previous.createdAt.toISOString(), clientId } };
      }
      if (await tx.peopleMessage.count({ where: { senderId: userId, createdAt: { gt: new Date(Date.now() - 60_000) } } }) >= 30) reject(429, 'MESSAGE_LIMIT', 'Please wait before sending more messages.');
      const m = await tx.peopleMessage.create({ data: { connectionId: id, senderId: userId, clientId, text } });
      await tx.peopleConnection.update({ where: { id }, data: { updatedAt: new Date() } });
      return { message: { id: m.id, sequence: m.sequence, text: m.text, isMine: true, createdAt: m.createdAt.toISOString(), clientId } };
    }),
    block: (userId: string, targetId: string) => locked(async tx => {
      await knownConnection(tx, userId, targetId);
      await blockPair(tx, userId, targetId);
      return { blocked: true };
    }),
    report: (userId: string, input: { targetId: string; reason: string; details: string; messageId?: string }) => locked(async tx => {
      const c = await knownConnection(tx, userId, input.targetId);
      let evidence: string | undefined;
      if (input.messageId) {
        const message = await tx.peopleMessage.findFirst({ where: { id: input.messageId, connectionId: c.id, senderId: input.targetId } });
        if (!message) reject(400, 'INVALID_EVIDENCE', 'Choose a message from this person in your conversation.');
        evidence = message.text;
      }
      if (await tx.peopleReport.count({ where: { reporterId: userId, createdAt: { gt: new Date(Date.now() - 86400_000) } } }) >= 10) reject(429, 'REPORT_LIMIT', 'Your reports were received. Please wait before submitting more.');
      await tx.peopleReport.create({ data: { reporterId: userId, ...input, evidence } });
      await blockPair(tx, userId, input.targetId);
      return { reported: true, blocked: true, review: 'OPERATOR_QUEUE' };
    }),
    analysisAllowed: (userId: string) => locked(async tx => {
      const p = await tx.peopleProfile.findUnique({ where: { userId }, select: { analysisConsent: true } });
      if (!p?.analysisConsent) reject(403, 'ANALYSIS_CONSENT_REQUIRED', 'Save your explicit analysis consent first. Manual interests do not need analysis.');
    }),
  };
}
export type PeopleStore = ReturnType<typeof createPeopleStore>;
