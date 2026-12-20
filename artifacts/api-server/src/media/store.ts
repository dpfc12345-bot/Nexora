import type { PrismaClient } from '@nexora/db';
import type { MediaGeneration, MediaKind } from '@nexora/shared';

type GenerationRow = {
  id: string; kind: 'IMAGE' | 'VIDEO'; status: 'PENDING' | 'SUCCEEDED' | 'FAILED';
  resultUrl: string | null; cost: number; provider: string; createdAt: Date;
};

export const toMediaGeneration = (g: GenerationRow): MediaGeneration => ({
  id: g.id, kind: g.kind === 'VIDEO' ? 'video' : 'image', status: g.status,
  url: g.resultUrl, cost: g.cost, provider: g.provider, createdAt: g.createdAt.toISOString(),
});

export type MediaReservation =
  | { kind: 'reserved'; generation: GenerationRow }
  | { kind: 'existing'; generation: GenerationRow }
  | { kind: 'insufficient'; balance: number };

export interface CreditStore {
  balance(userId: string): Promise<number>;
  grant(userId: string, amount: number, reason: string): Promise<number>;
  /** 크레딧을 먼저 차감하고 생성 기록을 만든다. 같은 requestId 재시도는 다시 과금하지 않는다. */
  reserve(userId: string, input: { requestId: string; kind: MediaKind; prompt: string; style: string; provider: string; cost: number }): Promise<MediaReservation>;
  complete(id: string, url: string): Promise<GenerationRow>;
  /** 실패: 아직 PENDING 이면 FAILED 로 바꾸고 크레딧을 돌려준다 (한 번만). */
  refund(id: string): Promise<void>;
}

const isUniqueViolation = (e: unknown) => typeof e === 'object' && e !== null && 'code' in e && (e as { code: string }).code === 'P2002';

export function createCreditStore(db: PrismaClient): CreditStore {
  const ensure = (userId: string) => db.creditAccount.upsert({ where: { userId }, create: { userId }, update: {} });
  return {
    async balance(userId) { return (await ensure(userId)).balance; },
    async grant(userId, amount, reason) {
      await ensure(userId);
      const [account] = await db.$transaction([
        db.creditAccount.update({ where: { userId }, data: { balance: { increment: amount } } }),
        db.creditTransaction.create({ data: { userId, delta: amount, reason } }),
      ]);
      return account.balance;
    },
    async reserve(userId, input) {
      const key = { userId_requestId: { userId, requestId: input.requestId } };
      const previous = await db.mediaGeneration.findUnique({ where: key });
      if (previous) return { kind: 'existing', generation: previous };
      await ensure(userId);
      try {
        return await db.$transaction(async (tx) => {
          // 잔액이 충분할 때만 차감 (동시에 여러 요청이 와도 음수가 되지 않는다)
          const charged = await tx.creditAccount.updateMany({
            where: { userId, balance: { gte: input.cost } },
            data: { balance: { decrement: input.cost } },
          });
          if (!charged.count) {
            const account = await tx.creditAccount.findUnique({ where: { userId } });
            return { kind: 'insufficient', balance: account?.balance ?? 0 } as const;
          }
          const generation = await tx.mediaGeneration.create({
            data: {
              userId, requestId: input.requestId, kind: input.kind === 'video' ? 'VIDEO' : 'IMAGE',
              prompt: input.prompt, style: input.style, provider: input.provider, cost: input.cost,
            },
          });
          await tx.creditTransaction.create({ data: { userId, delta: -input.cost, reason: 'media_generate', refId: generation.id } });
          return { kind: 'reserved', generation } as const;
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          const generation = await db.mediaGeneration.findUnique({ where: key });
          if (generation) return { kind: 'existing', generation };
        }
        throw error;
      }
    },
    async complete(id, url) {
      return db.mediaGeneration.update({ where: { id }, data: { status: 'SUCCEEDED', resultUrl: url } });
    },
    async refund(id) {
      await db.$transaction(async (tx) => {
        const generation = await tx.mediaGeneration.findUnique({ where: { id } });
        if (!generation) return;
        const failed = await tx.mediaGeneration.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'FAILED' } });
        if (!failed.count || generation.cost === 0) return;
        await tx.creditAccount.update({ where: { userId: generation.userId }, data: { balance: { increment: generation.cost } } });
        await tx.creditTransaction.create({ data: { userId: generation.userId, delta: generation.cost, reason: 'media_refund', refId: id } });
      });
    },
  };
}
