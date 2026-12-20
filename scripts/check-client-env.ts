/**
 * `pnpm check:client-env`
 * 모바일/Admin의 .env* 파일에 비밀값으로 보이는 키가 있으면 실패한다.
 * (클라이언트 env는 번들에 그대로 포함되므로 LLM API Key 등이 들어가면 곧 유출이다.)
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { findForbiddenClientKeys, parseDotenv } from '@nexora/env';

interface ClientApp {
  dir: string;
  /** 번들에 포함되는 키의 접두사 */
  requiredPrefix?: string;
  /** 접두사가 없어도 되는 키: 개발 서버 설정 전용 (번들에 포함되지 않음) */
  devServerKeys?: string[];
}

const CLIENT_APPS: ClientApp[] = [
  {
    dir: 'artifacts/nexora-web',
    requiredPrefix: 'VITE_',
    devServerKeys: ['ADMIN_DEV_HOST', 'ADMIN_DEV_PORT', 'API_PROXY_TARGET'],
  },
  { dir: 'apps/mobile' },
];

let failed = false;
let checked = 0;

for (const { dir, requiredPrefix, devServerKeys = [] } of CLIENT_APPS) {
  if (!existsSync(dir)) continue;
  const envFiles = readdirSync(dir).filter((f) => f === '.env' || f.startsWith('.env.'));
  for (const file of envFiles) {
    const path = join(dir, file);
    const keys = Object.keys(parseDotenv(readFileSync(path, 'utf8')));
    checked++;
    // 개발 서버 전용 키도 비밀값 패턴 검사는 동일하게 적용한다.
    for (const key of findForbiddenClientKeys(keys)) {
      console.error(
        `✖ ${path}: "${key}" — 비밀값으로 보이는 키는 클라이언트 env에 둘 수 없습니다.`,
      );
      failed = true;
    }
    if (requiredPrefix) {
      for (const key of keys) {
        if (!key.startsWith(requiredPrefix) && !devServerKeys.includes(key)) {
          console.error(`✖ ${path}: "${key}" — "${requiredPrefix}" 접두사가 필요합니다.`);
          failed = true;
        }
      }
    }
  }
}

if (failed) process.exit(1);
console.log(`✔ 클라이언트 env 검사 통과 (${checked}개 파일)`);
