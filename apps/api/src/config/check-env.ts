/**
 * `pnpm --filter @nexora/api env:check`
 * 현재 apps/api/.env 가 스키마를 통과하는지 확인한다.
 * 비밀값(KEY/SECRET/TOKEN/PASSWORD…)은 글자 하나도 출력하지 않고, URL의 비밀번호도 가린다.
 */
import { redactEnvValue } from '@nexora/env';
import { getEnv } from './env';

const env = getEnv(); // 실패 시 여기서 원인을 출력하고 종료한다
console.log('✔ api 환경변수 검증 통과\n');
for (const [key, value] of Object.entries(env)) {
  console.log(`  ${key.padEnd(30)} ${redactEnvValue(key, value)}`);
}
