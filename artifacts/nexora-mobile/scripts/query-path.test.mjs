import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getQueryPath } from '../lib/query-path.ts';

test('guest and member list/detail keys resolve to the matching response shape', () => {
  for (const resource of ['/v1/discovery', '/v1/guest/characters', '/v1/creator/public', '/v1/authors', '/v1/worlds/public']) {
    assert.equal(getQueryPath(resource, undefined), resource);
    assert.equal(getQueryPath(resource, 'nora'), `${resource}/nora`);
    assert.equal(getQueryPath(resource, 'id/with space'), `${resource}/id%2Fwith%20space`);
  }
  assert.equal(getQueryPath('/v1/auth/me', undefined), '/v1/auth/me');
  assert.equal(getQueryPath('/v1/authors/me', undefined), '/v1/authors/me');
  // 꺼 둔 쿼리의 빈 id 는 목록 주소로 (상세 주소 끝에 / 만 붙지 않게)
  assert.equal(getQueryPath('/v1/authors', ''), '/v1/authors');
  assert.equal(getQueryPath('/v1/guest/session', undefined), '/v1/guest/session');
});
