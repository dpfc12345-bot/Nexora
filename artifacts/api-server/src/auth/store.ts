import type { PrismaClient } from '@nexora/db';
import type { SwipeAction } from '@nexora/shared';

export interface AuthUserRecord {
  id: string;
  email: string;
  passwordHash: string;
}

export interface AuthSessionRecord {
  id: string;
  userId: string;
  expiresAt: Date;
  user: Pick<AuthUserRecord, 'id' | 'email'>;
}

export interface AuthStore {
  findUserByEmail(email: string): Promise<AuthUserRecord | null>;
  createUser(email: string, passwordHash: string): Promise<AuthUserRecord>;
  createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<AuthSessionRecord | null>;
  deleteSessionByTokenHash(tokenHash: string): Promise<void>;
  listSwipedCharacterIds(userId: string): Promise<string[]>;
  upsertSwipe(userId: string, characterId: string, action: SwipeAction): Promise<Date>;
}

export function createAuthStore(prisma: PrismaClient): AuthStore {
  return {
    async findUserByEmail(email) {
      return prisma.user.findUnique({
        where: { email },
        select: { id: true, email: true, passwordHash: true },
      });
    },
    async createUser(email, passwordHash) {
      return prisma.user.create({
        data: { email, passwordHash },
        select: { id: true, email: true, passwordHash: true },
      });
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
          user: { select: { id: true, email: true } },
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
