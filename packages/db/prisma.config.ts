import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// 로컬 개발: DB 연결 정보는 API 서버의 .env 를 단일 출처로 사용한다.
const apiEnvFile = '../../artifacts/api-server/.env';
if (existsSync(apiEnvFile)) process.loadEnvFile(apiEnvFile);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
});
