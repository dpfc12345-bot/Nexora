import type { Request, Response } from 'express';
import type { AuthDependencies } from '../auth/dependencies';
import { resolveSession } from '../auth/session';
import type { GuestDependencies } from '../guest/dependencies';
import type { MemoryOwner } from '../memory/store';
import { sendError } from './middleware';
import { resolveGuestTrial } from './routes/guest';

export interface OwnerDeps {
  auth?: AuthDependencies;
  guest?: Pick<GuestDependencies, 'store' | 'session'>;
}

/** 요청의 주인: 로그인 회원이 먼저, 없으면 게스트 체험 세션 (기억·영상·스튜디오 공통) */
export function ownerResolver({ auth, guest }: OwnerDeps) {
  const ownerOf = async (req: Request): Promise<MemoryOwner | null> => {
    if (auth) {
      const session = await resolveSession(req, auth.store, auth.session).catch(() => null);
      if (session) return { kind: 'user', id: session.user.id };
    }
    if (guest) {
      const trial = await resolveGuestTrial(req, guest).catch(() => null);
      if (trial) return { kind: 'guest', id: trial.id };
    }
    return null;
  };
  const requireOwner = async (req: Request, res: Response) => {
    const owner = await ownerOf(req);
    if (!owner) sendError(res, 401, 'SESSION_REQUIRED', 'Sign in or start a guest preview first.');
    return owner;
  };
  return { ownerOf, requireOwner };
}

/** 다른 사이트에서 보낸 요청은 막는다 (앱은 같은 출처 API 만 쓴다) */
export function rejectCrossSite(req: Request, res: Response) {
  if (['same-site', 'cross-site'].includes(req.get('sec-fetch-site') ?? '')) {
    sendError(res, 403, 'ORIGIN_REJECTED', 'Use the app’s same-origin API.');
    return true;
  }
  return false;
}
