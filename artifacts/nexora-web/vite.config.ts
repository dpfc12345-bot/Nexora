// import가 없는 단일 파일 서브패스: Node가 vite.config 로딩 시 직접 실행할 수 있다.
import { isInternalAddress } from '@nexora/shared/network';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Admin 개발 서버 설정.
 * - ADMIN_DEV_HOST / ADMIN_DEV_PORT / API_PROXY_TARGET 은 VITE_ 접두사가 없으므로
 *   브라우저 번들에 포함되지 않는다 (이 파일에서만 사용).
 * - 브라우저는 항상 같은 Origin의 /api 로만 호출하고, Vite가 API 서버로 전달한다.
 *   → 동료 PC는 API 서버 주소/포트를 알 필요가 없고, API는 127.0.0.1에만 바인딩된다.
 */

/** 사내망(루프백/사설 IP) 외 접속을 차단한다. 방화벽 다음의 2차 방어선. */
function internalNetworkOnly(): Plugin {
  const guard = (
    req: { socket: { remoteAddress?: string } },
    res: { statusCode: number; end: (body: string) => void },
    next: () => void,
  ) => {
    if (isInternalAddress(req.socket.remoteAddress)) return next();
    res.statusCode = 403;
    res.end('Internal network only');
  };
  return {
    name: 'nexora:internal-network-only',
    configureServer: (server) => void server.middlewares.use(guard),
    configurePreviewServer: (server) => void server.middlewares.use(guard),
  };
}

const ALLOWED_BIND_HOSTS =
  /^(127\.0\.0\.1|localhost|0\.0\.0\.0|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|192\.168\.\d+\.\d+)$/;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Replit은 프런트엔드 전용 모의 API만 사용한다. 사내 API 주소는 무시한다.
  const replitPreview = mode === 'replit';
  // `vite --mode qa` (pnpm dev:qa) 이면 사내 QA용으로 0.0.0.0, 아니면 내 PC 전용 127.0.0.1
  const host = replitPreview
    ? '0.0.0.0'
    : env.ADMIN_DEV_HOST || (mode === 'qa' ? '0.0.0.0' : '127.0.0.1');
  const port = replitPreview ? Number(process.env.PORT || 5000) : Number(env.ADMIN_DEV_PORT || 5173);
  const apiTarget = replitPreview
    ? 'http://127.0.0.1:4100'
    : env.API_PROXY_TARGET || 'http://127.0.0.1:4000';

  if (!ALLOWED_BIND_HOSTS.test(host)) {
    throw new Error(
      `ADMIN_DEV_HOST="${host}" 는 허용되지 않습니다. 127.0.0.1(기본) / 0.0.0.0(사내 QA) / 사설 IP만 사용하세요.`,
    );
  }

  const proxy = {
    '/api': {
      target: apiTarget,
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api/, ''),
    },
  };

  const fromRoot = (p: string) => fileURLToPath(new URL(p, new URL('../../', import.meta.url)));

  return {
    base: process.env.BASE_PATH || '/',
    build: { outDir: 'dist/public' },
    // 브라우저 번들에는 VITE_ 접두사 값만 포함 (기본값이지만 실수로 바뀌지 않도록 명시)
    envPrefix: 'VITE_',
    plugins: [react(), ...(!replitPreview ? [internalNetworkOnly()] : [])],
    // 클라이언트 설정도 고정해 .env의 사내 주소로 직접 요청하지 못하게 한다.
    ...(replitPreview
      ? { define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') } }
      : {}),
    server: {
      host,
      port,
      allowedHosts: replitPreview ? true : undefined,
      strictPort: true,
      proxy,
      fs: {
        // 개발 서버가 내려줄 수 있는 파일 범위를 Admin 앱과 공용 패키지로 제한한다.
        // (apps/api 소스, 각 .env 파일 등은 /@fs/ 경로로도 접근 불가)
        strict: true,
        allow: [
          fileURLToPath(new URL('.', import.meta.url)),
          fromRoot('packages/i18n'),
          fromRoot('packages/shared'),
          fromRoot('packages/env'),
          fromRoot('node_modules'),
        ],
        deny: ['.env', '.env.*', '**/.env', '**/.env.*', '*.{crt,pem,key,p12}', '**/.git/**'],
      },
    },
    preview: { host, port: port + 1, strictPort: true, proxy },
  };
});
