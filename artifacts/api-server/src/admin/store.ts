import type { PrismaClient } from '@nexora/db';
import type { AdminAuditEntry, AdminUserDetail, AdminUserSummary, UserRole, UserStatus } from '@nexora/shared';

/** 어드민 화면용 DB 조회·변경 (회원·통계·활동 기록) */
export interface AdminDataStore {
  stats(): Promise<{
    users: { total: number; last7Days: number; admins: number; suspended: number };
    activity: { swipes7Days: number; likes7Days: number; activeSessions: number };
    guest: { trials24h: number; messages24h: number };
    credits: { balanceTotal: number; generations: number; generationsSucceeded: number };
    likesByCharacter: { characterId: string; likes: number }[];
    signupsByDay: { date: string; count: number }[];
  }>;
  listUsers(query: { q?: string; page: number; pageSize: number }): Promise<{ users: AdminUserSummary[]; total: number }>;
  getUser(id: string): Promise<AdminUserDetail | null>;
  updateUser(id: string, patch: { role?: UserRole; status?: UserStatus }): Promise<AdminUserSummary | null>;
  grantCredits(id: string, amount: number): Promise<number | null>;
  /** 마지막 관리자를 일반 회원으로 바꾸거나 정지하지 못하게 */
  countActiveAdmins(): Promise<number>;
  writeAudit(entry: { adminId: string; adminEmail: string; action: string; targetType: string; targetId?: string; detail?: unknown }): Promise<void>;
  listAudit(page: number, pageSize: number): Promise<{ entries: AdminAuditEntry[]; total: number }>;
  promoteAdmins(emails: string[]): Promise<number>;
}

const DAY = 24 * 60 * 60 * 1000;

export function createAdminDataStore(prisma: PrismaClient): AdminDataStore {
  const summarySelect = {
    id: true, email: true, role: true, status: true, createdAt: true, googleSub: true, passwordHash: true,
    creditAccount: { select: { balance: true } },
    _count: { select: { swipes: true } },
  } as const;
  type Row = {
    id: string; email: string; role: UserRole; status: UserStatus; createdAt: Date; googleSub: string | null; passwordHash: string | null;
    creditAccount: { balance: number } | null; _count: { swipes: number };
  };
  const toSummary = (u: Row): AdminUserSummary => ({
    id: u.id, email: u.email, role: u.role, status: u.status, createdAt: u.createdAt.toISOString(),
    googleLinked: !!u.googleSub, hasPassword: !!u.passwordHash,
    credits: u.creditAccount?.balance ?? 0, swipes: u._count.swipes,
  });

  return {
    async stats() {
      const now = Date.now();
      const week = new Date(now - 7 * DAY);
      const day = new Date(now - DAY);
      const [total, last7Days, admins, suspended, swipes7Days, likes7Days, activeSessions, trials24h, messages24h, balance, generations, generationsSucceeded, likes, recent] =
        await Promise.all([
          prisma.user.count(),
          prisma.user.count({ where: { createdAt: { gte: week } } }),
          prisma.user.count({ where: { role: 'ADMIN' } }),
          prisma.user.count({ where: { status: 'SUSPENDED' } }),
          prisma.userSwipe.count({ where: { updatedAt: { gte: week } } }),
          prisma.userSwipe.count({ where: { updatedAt: { gte: week }, action: { in: ['LIKE', 'SUPER_LIKE'] } } }),
          prisma.session.count({ where: { expiresAt: { gt: new Date() } } }),
          prisma.guestTrial.count({ where: { createdAt: { gte: day } } }),
          prisma.guestTrialRequest.count({ where: { createdAt: { gte: day } } }),
          prisma.creditAccount.aggregate({ _sum: { balance: true } }),
          prisma.mediaGeneration.count(),
          prisma.mediaGeneration.count({ where: { status: 'SUCCEEDED' } }),
          prisma.userSwipe.groupBy({ by: ['characterId'], where: { action: { in: ['LIKE', 'SUPER_LIKE'] } }, _count: { _all: true } }),
          prisma.user.findMany({ where: { createdAt: { gte: new Date(now - 14 * DAY) } }, select: { createdAt: true } }),
        ]);
      const byDay = new Map<string, number>();
      for (let i = 13; i >= 0; i--) byDay.set(new Date(now - i * DAY).toISOString().slice(0, 10), 0);
      for (const r of recent) {
        const k = r.createdAt.toISOString().slice(0, 10);
        if (byDay.has(k)) byDay.set(k, (byDay.get(k) ?? 0) + 1);
      }
      return {
        users: { total, last7Days, admins, suspended },
        activity: { swipes7Days, likes7Days, activeSessions },
        guest: { trials24h, messages24h },
        credits: { balanceTotal: balance._sum.balance ?? 0, generations, generationsSucceeded },
        likesByCharacter: likes.map((l) => ({ characterId: l.characterId, likes: l._count._all })),
        signupsByDay: [...byDay].map(([date, count]) => ({ date, count })),
      };
    },

    async listUsers({ q, page, pageSize }) {
      const where = q ? { OR: [{ email: { contains: q, mode: 'insensitive' as const } }, { id: q }] } : {};
      const [rows, total] = await Promise.all([
        prisma.user.findMany({ where, select: summarySelect, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.user.count({ where }),
      ]);
      return { users: rows.map(toSummary), total };
    },

    async getUser(id) {
      const u = await prisma.user.findUnique({
        where: { id },
        select: {
          ...summarySelect, gender: true, audienceMode: true,
          _count: { select: { swipes: true, mediaGenerations: true } },
          creditTransactions: { orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, delta: true, reason: true, createdAt: true } },
        },
      });
      if (!u) return null;
      const [activeSessions, groups] = await Promise.all([
        prisma.session.count({ where: { userId: id, expiresAt: { gt: new Date() } } }),
        prisma.userSwipe.groupBy({ by: ['action'], where: { userId: id }, _count: { _all: true } }),
      ]);
      const n = (a: string) => groups.find((g) => g.action === a)?._count._all ?? 0;
      return {
        ...toSummary(u),
        gender: u.gender, audienceMode: u.audienceMode, activeSessions,
        likes: n('LIKE'), passes: n('PASS'), superLikes: n('SUPER_LIKE'),
        mediaGenerations: u._count.mediaGenerations,
        creditHistory: u.creditTransactions.map((t) => ({ id: t.id, amount: t.delta, reason: t.reason, createdAt: t.createdAt.toISOString() })),
      };
    },

    async updateUser(id, patch) {
      const exists = await prisma.user.findUnique({ where: { id }, select: { id: true } });
      if (!exists) return null;
      const row = await prisma.user.update({ where: { id }, data: patch, select: summarySelect });
      // 정지하면 로그인돼 있던 기기에서도 바로 로그아웃
      if (patch.status === 'SUSPENDED') await prisma.session.deleteMany({ where: { userId: id } });
      return toSummary(row);
    },

    async grantCredits(id, amount) {
      const exists = await prisma.user.findUnique({ where: { id }, select: { id: true } });
      if (!exists) return null;
      const [account] = await prisma.$transaction([
        prisma.creditAccount.upsert({
          where: { userId: id },
          create: { userId: id, balance: Math.max(0, amount) },
          update: { balance: { increment: amount } },
        }),
        prisma.creditTransaction.create({ data: { userId: id, delta: amount, reason: amount > 0 ? 'admin_grant' : 'admin_deduct' } }),
      ]);
      // 차감으로 음수가 되면 0으로 맞춘다
      if (account.balance < 0) {
        await prisma.creditAccount.update({ where: { userId: id }, data: { balance: 0 } });
        return 0;
      }
      return account.balance;
    },

    countActiveAdmins: () => prisma.user.count({ where: { role: 'ADMIN', status: 'ACTIVE' } }),

    async writeAudit(e) {
      await prisma.adminAuditLog.create({
        data: { adminId: e.adminId, adminEmail: e.adminEmail, action: e.action, targetType: e.targetType, targetId: e.targetId ?? null, ...(e.detail === undefined ? {} : { detail: JSON.parse(JSON.stringify(e.detail)) }) },
      });
    },

    async listAudit(page, pageSize) {
      const [rows, total] = await Promise.all([
        prisma.adminAuditLog.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.adminAuditLog.count(),
      ]);
      return {
        entries: rows.map((r) => ({ id: r.id, adminEmail: r.adminEmail, action: r.action, targetType: r.targetType, targetId: r.targetId, detail: r.detail, createdAt: r.createdAt.toISOString() })),
        total,
      };
    },

    async promoteAdmins(emails) {
      if (!emails.length) return 0;
      const { count } = await prisma.user.updateMany({ where: { email: { in: emails }, role: 'USER' }, data: { role: 'ADMIN' } });
      return count;
    },
  };
}
