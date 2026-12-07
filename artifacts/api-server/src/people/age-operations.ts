import type { PrismaClient } from '@nexora/db';
import { ageAssurance, reject } from './policy';
import { withPeopleLock } from './store';

/** Server-operator integration point. There is intentionally NO HTTP equivalent,
 * environment bypass, dev-only auto-approval or "I am over 18" verification.
 * The operator must complete a trusted external check before issuing a receipt.
 */
export async function recordAgeCheck(db: PrismaClient, userId: string, birthDate: string, reference: string, now = new Date()) {
  if (!/^[A-Za-z0-9:_-]{8,160}$/.test(reference)) reject(400, 'INVALID_REFERENCE', 'Supply an opaque external verification receipt, not a document or personal data.');
  const assurance = ageAssurance(birthDate, now);
  return withPeopleLock(db, async tx => {
    const previous = await tx.peopleAgeAssurance.findUnique({ where: { userId } });
    if (!await tx.user.findUnique({ where: { id: userId }, select: { id: true } })) reject(404, 'USER_NOT_FOUND', 'The account does not exist.');
    const row = await tx.peopleAgeAssurance.upsert({ where: { userId }, create: { userId, ...assurance, reference }, update: { ...assurance, reference } });
    if (!previous || previous.band !== assurance.band) {
      await tx.peopleConnection.updateMany({ where: { OR: [{ fromId: userId }, { toId: userId }] }, data: { status: 'CLOSED' } });
      await tx.peopleProfile.updateMany({ where: { userId }, data: { enabled: false, ...(assurance.band === 'ADULT' ? {} : { purpose: 'FRIENDSHIP' }) } });
    }
    return { band: row.band, verifiedUntil: row.verifiedUntil };
  });
}

export async function revokePeopleAccess(db: PrismaClient, userId: string) {
  return withPeopleLock(db, async tx => {
    await tx.peopleAgeAssurance.deleteMany({ where: { userId } });
    await tx.peopleProfile.updateMany({ where: { userId }, data: { enabled: false, analysisConsent: false, topics: [] } });
    await tx.peopleConnection.updateMany({ where: { OR: [{ fromId: userId }, { toId: userId }] }, data: { status: 'CLOSED' } });
    return { revoked: true };
  });
}
