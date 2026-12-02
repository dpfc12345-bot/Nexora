import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * 로컬 개발용: apps/api/.env 가 있으면 로드한다.
 * 이미 설정된 OS 환경변수가 우선한다. 배포 환경에서는 플랫폼이 주입한 값을 사용한다.
 */
export function loadApiEnvFile(): void {
  const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
  if (existsSync(envFile)) process.loadEnvFile(envFile);
}
