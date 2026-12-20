import type { PrismaClient } from '@nexora/db';
import type { AudienceMode, Gender, SwipeAction } from '@nexora/shared';

export interface AuthUserRecord {
  id: string;
  email: string;
  passwordHash: string;
  /** 어드민 권한 / 정지 여부 (없으면 USER / ACTIVE) */
  role?: 'USER' | 'ADMIN';
  status?: 'ACTIVE' | 'SUSPENDED';
}

export interface AuthSessionRecord {
  id: string;
  userId: string;
  expiresAt: Date;
  user: Pick<AuthUserRecord, 'id' | 'email' | 'role' | 'status'>;
}

export interface AuthStore {
  findUserByEmail(email: string): Promise<AuthUserRecord | null>;
  createUser(email: string, passwordHash: string): Promise<AuthUserRecord>;
  createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<AuthSessionRecord | null>;
  deleteSessionByTokenHash(tokenHash: string): Promise<void>;
  listSwipedCharacterIds(userId: string): Promise<string[]>;
  upsertSwipe(userId: string, characterId: string, action: SwipeAction): Promise<Date>;
  getGender(userId: string): Promise<Gender | null>;
  setGender(userId: string, gender: Gender | null): Promise<Gender | null>;
  getAudienceMode(userId: string): Promise<AudienceMode | null>;
  setAudienceMode(userId: string, mode: AudienceMode | null): Promise<AudienceMode | null>;
}

export function createAuthStore(prisma: PrismaClient): AuthStore {
  return {
    async getAudienceMode(id) {
      const user = await prisma.user.findUniqueOrThrow({ where: { id }, select: { audienceMode: true } });
      return user.audienceMode;
    },
    async setAudienceMode(id, audienceMode) {
      const user = await prisma.user.update({ where: { id }, data: { audienceMode }, select: { audienceMode: true } });
      return user.audienceMode;
    },
    async getGender(id) {
      const user = await prisma.user.findUniqueOrThrow({ where: { id }, select: { gender: true } });
      return user.gender;
    },
    async setGender(id, gender) {
      const user = await prisma.user.update({ where: { id }, data: { gender }, select: { gender: true } });
      return user.gender;
    },
    async findUserByEmail(email) {
      const user = await prisma.user.findUnique({
        where: { email },
        select: { id: true, email: true, passwordHash: true, role: true, status: true },
      });
      // 구글로만 가입한 계정은 비밀번호가 없다 → 빈 문자열(로그인 라우트가 거절)
      return user ? { ...user, passwordHash: user.passwordHash ?? '' } : null;
    },
    async createUser(email, passwordHash) {
      const user = await prisma.user.create({
        data: { email, passwordHash },
        select: { id: true, email: true, passwordHash: true },
      });
      return { ...user, passwordHash: user.passwordHash ?? '' };
    },
    async createSession(userId, tokenHash, expiresAt) {
      await prisma.session.create({ data: { userId, tokenHash, expiresAt } });
    },
    async findSessionByTokenHash(tokenHash) {
      return prisma.session.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          userId: true,
          expiresAt: true,
          user: { select: { id: true, email: true, role: true, status: true } },
        },
      });
    },
    async deleteSessionByTokenHash(tokenHash) {
      await prisma.session.deleteMany({ where: { tokenHash } });
    },
    async listSwipedCharacterIds(userId) {
      const rows = await prisma.userSwipe.findMany({
        where: { userId },
        select: { characterId: true },
      });
      return rows.map((row) => row.characterId);
    },
    async upsertSwipe(userId, characterId, action) {
      const row = await prisma.userSwipe.upsert({
        where: { userId_characterId: { userId, characterId } },
        update: { action },
        create: { userId, characterId, action },
        select: { updatedAt: true },
      });
      return row.updatedAt;
    },
  };
}
