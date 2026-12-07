/**
 * `pnpm check:env-example`
 * env.schema.ts 와 .env.example 의 키 목록이 일치하는지 검사한다 (CI용).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseDotenv } from '@nexora/env';
import { apiEnvShape } from './env.schema';

const examplePath = fileURLToPath(new URL('../../.env.example', import.meta.url));
const exampleKeys = new Set(Object.keys(parseDotenv(readFileSync(examplePath, 'utf8'))));
const schemaKeys = new Set(Object.keys(apiEnvShape));

const missingInExample = [...schemaKeys].filter((k) => !exampleKeys.has(k));
const unknownInExample = [...exampleKeys].filter((k) => !schemaKeys.has(k));

if (missingInExample.length || unknownInExample.length) {
  if (missingInExample.length) {
    console.error(`✖ .env.example에 없는 키: ${missingInExample.join(', ')}`);
  }
  if (unknownInExample.length) {
    console.error(`✖ 스키마에 없는 키: ${unknownInExample.join(', ')}`);
  }
  process.exit(1);
}
console.log(`✔ apps/api/.env.example ↔ env.schema.ts 일치 (${schemaKeys.size}개 키)`);
