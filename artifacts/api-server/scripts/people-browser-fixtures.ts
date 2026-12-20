// Development browser-test helper; NEVER imported by a server or exposed over HTTP.
// Only touches random synthetic mobile-*@example.test accounts created by tests.
import { createDbClient } from '@nexora/db';
import { getAuthEnv } from '../src/config/auth-env';
import { recordAgeCheck } from '../src/people/age-operations';

const [action, ...ids] = process.argv.slice(2);
if (!['verify', 'cleanup'].includes(action ?? '') || !ids.length) throw new Error('Expected a fixture action and account IDs.');
const db = createDbClient(getAuthEnv().DATABASE_URL);
try {
  const accounts = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, email: true } });
  if (accounts.length !== ids.length || accounts.some(a => !/^mobile-[a-f0-9]{16,40}@example\.test$/.test(a.email))) throw new Error('Refusing non-fixture accounts.');
  if (action === 'verify') {
    for (const id of ids) await recordAgeCheck(db, id, '1995-01-01', `synthetic-browser-fixture:${id}`);
    console.log('Synthetic age fixtures ready; not real age verification.');
  } else {
    await db.peopleReport.deleteMany({ where: { reporterId: { in: ids } } });
    await db.peopleBlock.deleteMany({ where: { OR: [{ ownerId: { in: ids } }, { targetId: { in: ids } }] } });
    await db.peopleConnection.deleteMany({ where: { OR: [{ fromId: { in: ids } }, { toId: { in: ids } }] } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
    console.log('Synthetic browser fixtures removed.');
  }
} finally { await db.$disconnect(); }
