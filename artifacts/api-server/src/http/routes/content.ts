import path from 'node:path';
import { Router } from 'express';
import { appContent } from '../../content/state';
import { sendError } from '../middleware';

/** GET /v1/content — 앱이 시작할 때 받는 콘텐츠 (세계관·홈 배너·공지·기능 설정). 공개, 로그인 불필요. */
export function contentRouter(): Router {
  const router = Router();
  router.get('/', (_req, res) => {
    // 어드민 변경이 1분 안에 앱에 반영되도록 짧게만 캐시
    res.set('Cache-Control', 'public, max-age=30');
    res.json(appContent());
  });
  return router;
}

export const UPLOAD_NAME = /^[a-z0-9][a-z0-9_-]{0,79}\.(png|jpg|webp|mp4)$/;

/** GET /v1/files/:name — 어드민이 올린 이미지·영상 (이름이 바뀌면 새 파일이므로 오래 캐시) */
export function filesRouter(uploadsDir: string): Router {
  const router = Router();
  router.get('/:name', (req, res) => {
    const name = req.params.name ?? '';
    if (!UPLOAD_NAME.test(name)) return sendError(res, 404, 'NOT_FOUND', 'Not found');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    // 영상은 Range 요청(구간 재생)을 sendFile이 처리한다
    return res.sendFile(path.join(uploadsDir, name), { maxAge: '30d', immutable: true, dotfiles: 'deny' }, (err) => {
      if (err && !res.headersSent) sendError(res, 404, 'NOT_FOUND', 'Not found');
    });
  });
  return router;
}
