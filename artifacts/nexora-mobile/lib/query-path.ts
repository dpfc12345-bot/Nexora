/** 목록과 상세가 같은 주소 아래에 있는 API: 쿼리 키의 두 번째 값(id)을 주소 뒤에 붙인다 */
const DETAIL_RESOURCES = new Set(['/v1/discovery', '/v1/guest/characters', '/v1/creator/public', '/v1/authors', '/v1/worlds/public']);

/** Keep list and detail cache keys separate for both public and member data. */
export function getQueryPath(resource: string, id: unknown): string {
  return DETAIL_RESOURCES.has(resource) && typeof id === 'string' && id
    ? `${resource}/${encodeURIComponent(id)}`
    : resource;
}
