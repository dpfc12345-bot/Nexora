import type { PrismaClient } from '@nexora/db';
import { guestTrialCap } from '../content/state';

export type TrialRecord = { id: string; used: number; expiresAt: Date };
export type TrialRequest = { id: string; requestHash: string; reply: string | null };
export type Reservation =
  | { kind: 'reserved'; request: TrialRequest }
  | { kind: 'existing'; request: TrialRequest }
  | { kind: 'exhausted' };

export interface GuestStore {
  create(tokenHash: string, expiresAt: Date): Promise<TrialRecord>;
  find(tokenHash: string): Promise<TrialRecord | null>;
  reserve(trialId: string, requestId: string, requestHash: string): Promise<Reservation>;
  complete(requestId: string, reply: string): Promise<void>;
  release(requestId: string, trialId: string): Promise<void>;
  recover(trialId: string): Promise<void>;
}

/** 이 시간이 지나도 답이 없는 예약은 서버 재시작 등으로 버려진 것으로 보고 푼다 */
export const STALE_RESERVATION_MS = 45_000;

export function createGuestStore(db: PrismaClient): GuestStore {
  return {
    async create(tokenHash, expiresAt) {
      // Bounded cleanup only touches expired anonymous previews, never accounts.
      const expired = await db.guestTrial.findMany({
        where: { expiresAt: { lt: new Date() } }, take: 100, select: { id: true },
      });
      if (expired.length) await db.guestTrial.deleteMany({ where: { id: { in: expired.map((row) => row.id) } } });
      return db.guestTrial.create({ data: { tokenHash, expiresAt } });
    },
    find: (tokenHash) => db.guestTrial.findUnique({ where: { tokenHash } }),
    async reserve(trialId, requestId, requestHash) {
      const key = { trialId_requestId: { trialId, requestId } };
      const previous = await db.guestTrialRequest.findUnique({ where: key });
      if (previous) return { kind: 'existing', request: previous };
      try {
        return await db.$transaction(async (tx) => {
          const reserved = await tx.guestTrial.updateMany({
            where: { id: trialId, expiresAt: { gt: new Date() }, used: { lt: guestTrialCap() } },
            data: { used: { increment: 1 } },
          });
          if (!reserved.count) {
            const raced = await tx.guestTrialRequest.findUnique({ where: key });
            return raced ? { kind: 'existing', request: raced } as const : { kind: 'exhausted' } as const;
          }
          const request = await tx.guestTrialRequest.create({ data: { trialId, requestId, requestHash } });
          return { kind: 'reserved', request } as const;
        });
      } catch (error) {
        // The unique key rolls back a simultaneous duplicate reservation.
        if (typeof error === 'object' && error && 'code' in error && error.code === 'P2002') {
          const request = await db.guestTrialRequest.findUnique({ where: key });
          if (request) return { kind: 'existing', request };
        }
        throw error;
      }
    },
    async complete(id, reply) {
      await db.guestTrialRequest.update({ where: { id }, data: { reply } });
    },
    async release(id, trialId) {
      await db.$transaction(async (tx) => {
        const deleted = await tx.guestTrialRequest.deleteMany({ where: { id, trialId, reply: null } });
        if (deleted.count) await tx.guestTrial.update({ where: { id: trialId }, data: { used: { decrement: deleted.count } } });
      });
    },
    async recover(trialId) {
      // A crashed process must not leave a reservation charged indefinitely.
      // 답장 요청은 30초 안에 끝나거나 취소되므로, 45초가 지나도 답이 없으면 서버가 도중에 꺼진 것이다.
      await db.$transaction(async (tx) => {
        const stale = await tx.guestTrialRequest.deleteMany({
          where: { trialId, reply: null, createdAt: { lt: new Date(Date.now() - STALE_RESERVATION_MS) } },
        });
        if (stale.count) await tx.guestTrial.update({ where: { id: trialId }, data: { used: { decrement: stale.count } } });
      });
    },
  };
}
