// Trusted internal operator tool. Never expose this as an API route.
// JSON on stdin avoids retaining date of birth in shell arguments or in files.
// Do not use this to approve yourself or to invent an external verification.
import { createDbClient } from '@nexora/db';
import { z } from 'zod';
import { getAuthEnv } from '../src/config/auth-env';
import { recordAgeCheck, revokePeopleAccess } from '../src/people/age-operations';
import { withPeopleLock } from '../src/people/store';

const [action, id] = process.argv.slice(2);
if (!id || !['verify-age', 'revoke', 'resolve-report'].includes(action ?? '')) {
  throw new Error('Usage: people-operations.ts verify-age|revoke|resolve-report <account-or-report-id>; supply verification receipt or report decision as JSON on stdin.');
}
const db = createDbClient(getAuthEnv().DATABASE_URL);
try {
  if (action === 'revoke') {
    await revokePeopleAccess(db, id);
    console.log('People access revoked and connections closed.');
  } else {
    let input = '';
    for await (const chunk of process.stdin) {
      input += String(chunk);
      if (input.length > 2048) throw new Error('Input too large.');
    }
    const data: unknown = JSON.parse(input);
    if (action === 'verify-age') {
      const value = z.object({ birthDate: z.string(), reference: z.string(), externallyVerified: z.literal(true) }).strict().parse(data);
      const result = await recordAgeCheck(db, id, value.birthDate, value.reference);
      console.log(`Age band recorded: ${result.band}; expires ${result.verifiedUntil.toISOString()}. No birth date retained.`);
    } else {
      const value = z.object({ decision: z.enum(['DISMISS', 'SUSPEND']) }).strict().parse(data);
      // A suspension and report disposition commit together.
      await withPeopleLock(db, async tx => {
        const report = await tx.peopleReport.findUniqueOrThrow({ where: { id } });
        if (value.decision === 'SUSPEND') {
          await tx.peopleAgeAssurance.deleteMany({ where: { userId: report.targetId } });
          await tx.peopleProfile.updateMany({ where: { userId: report.targetId }, data: { enabled: false, topics: [], analysisConsent: false } });
          await tx.peopleConnection.updateMany({ where: { OR: [{ fromId: report.targetId }, { toId: report.targetId }] }, data: { status: 'CLOSED' } });
        }
        await tx.peopleReport.update({ where: { id }, data: { status: value.decision === 'SUSPEND' ? 'SUSPENDED' : 'DISMISSED' } });
      });
      console.log('Report decision recorded.');
    }
  }
} finally {
  await db.$disconnect();
}
