import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/client/client';

export { Prisma, PrismaClient } from '../generated/client/client';

/**
 * DB 연결은 항상 UTC 로 고정한다.
 * Prisma 는 시각을 시간대 표시 없이 UTC 글자로 보내는데, DB 연결의 시간대가 UTC 가 아니면(예: Asia/Seoul)
 * 그 글자를 현지 시각으로 읽어 9시간 어긋난 값이 저장된다. 앱에서는 읽을 때도 같은 식으로 어긋나 맞아 보이지만,
 * DB 를 직접 조회하는 통계·정산이나 시간대가 다른 서버에서는 틀린 시각이 된다.
 */
export const DB_SESSION_OPTIONS = '-c timezone=UTC';

export function createDbClient(connectionString: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString, options: DB_SESSION_OPTIONS });
  return new PrismaClient({ adapter });
}
