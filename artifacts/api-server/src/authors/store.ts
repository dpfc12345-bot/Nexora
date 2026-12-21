import { randomBytes } from 'node:crypto';
import type { PrismaClient } from '@nexora/db';
import type { AuthorRef } from '@nexora/shared';

/** 작가 페이지·팔로우 저장소. 작가는 회원만 (게스트는 만들 수 없다). */
export interface AuthorRow {
  id: string;
  userId: string;
  name: string;
  bio: string | null;
  hidden: boolean;
  hiddenNote: string | null;
  followerCount: number;
  createdAt: Date;
}
export type AdminAuthorRow = AuthorRow & { email: string };

export interface AuthorStore {
  byUser(userId: string): Promise<AuthorRow | null>;
  byId(id: string): Promise<AuthorRow | null>;
  /** 만들거나 고친다 */
  save(userId: string, input: { name: string; bio?: string }): Promise<AuthorRow>;
  /** 팔로우/취소. 작가가 없으면 null. 바뀐 뒤의 팔로워 수를 돌려준다 */
  setFollow(authorId: string, followerId: string, on: boolean): Promise<number | null>;
  isFollowing(authorId: string, followerId: string): Promise<boolean>;
  following(followerId: string, take: number): Promise<AuthorRow[]>;
  /** 회원 id → 작가 표시 (숨긴 작가는 빼고). 공개 캐릭터 카드에 붙인다 */
  refsForUsers(userIds: string[]): Promise<Map<string, AuthorRef>>;
  adminList(filter: { q?: string; take: number }): Promise<AdminAuthorRow[]>;
  setHidden(id: string, hidden: boolean, note: string | null): Promise<AuthorRow | null>;
}

/** 공개 주소용 id (회원 id 를 드러내지 않는다) */
export const newAuthorId = () => `a${randomBytes(8).toString('base64url').replace(/[-_]/g, 'x').toLowerCase().slice(0, 11)}`;

export function createAuthorStore(db: PrismaClient): AuthorStore {
  return {
    byUser: (userId) => db.authorProfile.findUnique({ where: { userId } }),
    byId: (id) => db.authorProfile.findUnique({ where: { id } }),
    async save(userId, input) {
      const data = { name: input.name, bio: input.bio || null };
      return db.authorProfile.upsert({ where: { userId }, update: data, create: { id: newAuthorId(), userId, ...data } });
    },
    async setFollow(authorId, followerId, on) {
      return db.$transaction(async (tx) => {
        const author = await tx.authorProfile.findUnique({ where: { id: authorId }, select: { id: true } });
        if (!author) return null;
        const changed = on
          ? (await tx.authorFollow.createMany({ data: [{ authorId, followerId }], skipDuplicates: true })).count
          : (await tx.authorFollow.deleteMany({ where: { authorId, followerId } })).count;
        // 세어 둔 값이 어긋나지 않게 실제 줄 수로 맞춘다
        const followerCount = changed ? await tx.authorFollow.count({ where: { authorId } }) : undefined;
        const row = followerCount === undefined
          ? await tx.authorProfile.findUnique({ where: { id: authorId }, select: { followerCount: true } })
          : await tx.authorProfile.update({ where: { id: authorId }, data: { followerCount }, select: { followerCount: true } });
        return row?.followerCount ?? 0;
      });
    },
    isFollowing: async (authorId, followerId) => (await db.authorFollow.count({ where: { authorId, followerId } })) > 0,
    async following(followerId, take) {
      const rows = await db.authorFollow.findMany({ where: { followerId, author: { hidden: false } }, orderBy: { createdAt: 'desc' }, take, include: { author: true } });
      return rows.map((r) => r.author);
    },
    async refsForUsers(userIds) {
      if (!userIds.length) return new Map();
      const rows = await db.authorProfile.findMany({ where: { userId: { in: userIds }, hidden: false }, select: { id: true, userId: true, name: true } });
      return new Map(rows.map((r) => [r.userId, { id: r.id, name: r.name }]));
    },
    async adminList({ q, take }) {
      const rows = await db.authorProfile.findMany({
        where: q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { user: { email: { contains: q, mode: 'insensitive' } } }] } : {},
        orderBy: { createdAt: 'desc' }, take, include: { user: { select: { email: true } } },
      });
      return rows.map(({ user, ...r }) => ({ ...r, email: user.email }));
    },
    async setHidden(id, hidden, note) {
      const found = await db.authorProfile.findUnique({ where: { id }, select: { id: true } });
      return found ? db.authorProfile.update({ where: { id }, data: { hidden, hiddenNote: hidden ? note : null } }) : null;
    },
  };
}

export function createInMemoryAuthorStore(emailOf: (userId: string) => string = (id) => `${id}@test.local`): AuthorStore {
  const rows = new Map<string, AuthorRow>();
  const follows = new Set<string>();
  const byUser = (userId: string) => [...rows.values()].find((r) => r.userId === userId) ?? null;
  const count = (authorId: string) => [...follows].filter((f) => f.startsWith(`${authorId} `)).length;
  return {
    byUser: async (userId) => byUser(userId),
    byId: async (id) => rows.get(id) ?? null,
    async save(userId, input) {
      const old = byUser(userId);
      const row: AuthorRow = { ...(old ?? { id: newAuthorId(), userId, hidden: false, hiddenNote: null, followerCount: 0, createdAt: new Date() }), name: input.name, bio: input.bio || null };
      rows.set(row.id, row);
      return row;
    },
    async setFollow(authorId, followerId, on) {
      const row = rows.get(authorId);
      if (!row) return null;
      if (on) follows.add(`${authorId} ${followerId}`); else follows.delete(`${authorId} ${followerId}`);
      rows.set(authorId, { ...row, followerCount: count(authorId) });
      return count(authorId);
    },
    isFollowing: async (authorId, followerId) => follows.has(`${authorId} ${followerId}`),
    following: async (followerId, take) => [...follows].filter((f) => f.endsWith(` ${followerId}`)).map((f) => rows.get(f.split(' ')[0]!)!).filter((r) => r && !r.hidden).slice(0, take),
    refsForUsers: async (userIds) => new Map([...rows.values()].filter((r) => userIds.includes(r.userId) && !r.hidden).map((r) => [r.userId, { id: r.id, name: r.name }])),
    adminList: async ({ q, take }) => [...rows.values()].filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase())).slice(0, take).map((r) => ({ ...r, email: emailOf(r.userId) })),
    async setHidden(id, hidden, note) {
      const row = rows.get(id);
      if (!row) return null;
      const next = { ...row, hidden, hiddenNote: hidden ? note : null };
      rows.set(id, next);
      return next;
    },
  };
}
