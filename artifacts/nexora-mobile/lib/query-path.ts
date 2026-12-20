/** Keep list and detail cache keys separate for both public and member data. */
export function getQueryPath(resource: string, id: unknown): string {
  return (resource === '/v1/discovery' || resource === '/v1/guest/characters') && typeof id === 'string'
    ? `${resource}/${encodeURIComponent(id)}`
    : resource;
}
