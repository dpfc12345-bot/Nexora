const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve, dirname, basename } = require('node:path');
const { createHash } = require('node:crypto');

const mobile = resolve(__dirname, '..');
const web = resolve(mobile, '../nexora-web');
const sceneFile = resolve(mobile, 'components/portrait-scenes.ts');
const faceFile = resolve(mobile, 'components/NexoraUI.tsx');
const entries = file => new Map([...readFileSync(file, 'utf8').matchAll(/^\s+(\w+): require\('([^']+)'\)/gm)]
  .map(([, key, path]) => [key, resolve(dirname(file), path)]));
const scenes = entries(sceneFile);
const faces = entries(faceFile);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function webpSize(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const tag = bytes.toString('ascii', offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const data = offset + 8;
    if (tag === 'VP8X') return [bytes.readUIntLE(data + 4, 3) + 1, bytes.readUIntLE(data + 7, 3) + 1];
    if (tag === 'VP8 ') return [bytes.readUInt16LE(data + 6) & 0x3fff, bytes.readUInt16LE(data + 8) & 0x3fff];
    if (tag === 'VP8L') {
      const bits = bytes.readUInt32LE(data + 1);
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
    offset = data + size + (size % 2);
  }
  throw new Error('No WebP image chunk');
}

test('all thirty active characters have independent card art, including eight illustrated characters', () => {
  assert.equal(scenes.size, 30);
  for (const key of ['nova', 'jax', 'willow', 'rowan', 'skye', 'orion', 'echo', 'atlas']) assert(scenes.has(key));
  assert(!scenes.has('violet') && !scenes.has('teal') && !scenes.has('omar') && !scenes.has('aisha'));
});

test('every scene is a distinct 3:4 WebP matched across mobile and web, without replacing face artwork', () => {
  const allHashes = new Set();
  const webManifest = readFileSync(resolve(web, 'src/avatar/scenes.ts'), 'utf8');
  for (const [key, path] of scenes) {
    const art = readFileSync(path);
    assert.deepEqual(webpSize(art), [900, 1200], `${key} portrait composition`);
    assert(art.length > 5000 && art.length < 400000, `${key} optimized art size`);
    const hash = digest(art);
    assert(!allHashes.has(hash), `${key} must not reuse another character's image`);
    allHashes.add(hash);
    assert.notEqual(hash, digest(readFileSync(faces.get(key))), `${key} scene differs from retained face`);
    assert.equal(hash, digest(readFileSync(resolve(web, 'src/avatar/assets', basename(path)))), `${key} web/mobile parity`);
    assert(webManifest.includes(`import ${key} from './assets/${basename(path)}'`), `${key} web registry`);
  }
});
