import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 기본 캐릭터의 대표 이미지 (앱에 들어 있는 그림) → 영상 참조 이미지.
 * 앱(NexoraUI.tsx 의 PORTRAITS)과 같은 목록이다. 테스트가 둘이 같은지 확인한다.
 * 영상 참조 이미지는 우리 서버에 등록된 캐릭터 그림만 쓴다 (사용자가 올린 사진·외부 주소는 쓰지 않는다).
 */
export const PORTRAIT_FILES: Record<string, string> = {
  nora: 'justu-nora-new-york.webp',
  violet: 'justu-sana-amman.webp',
  teal: 'justu-layla-dubai.webp',
  elias: 'justu-elias-new-york.webp',
  omar: 'justu-omar-dubai.webp',
  liam: 'justu-liam.webp',
  noah: 'justu-noah.webp',
  mateo: 'justu-mateo.webp',
  james: 'justu-james.webp',
  theo: 'justu-theo.webp',
  luca: 'justu-luca.webp',
  kai: 'justu-kai.webp',
  arjun: 'justu-arjun.webp',
  daniel: 'justu-daniel.webp',
  ben: 'justu-ben.webp',
  ava: 'justu-ava.webp',
  chloe: 'justu-chloe.webp',
  zoe: 'justu-zoe.webp',
  isabella: 'justu-isabella.webp',
  sophie: 'justu-sophie.webp',
  maya: 'justu-maya.webp',
  emma: 'justu-emma.webp',
  aisha: 'justu-aisha.webp',
  lucia: 'justu-lucia.webp',
  grace: 'justu-grace.webp',
  ruby: 'justu-ruby.webp',
  nova: 'justu-nova.webp',
  jax: 'justu-jax.webp',
  willow: 'justu-willow.webp',
  rowan: 'justu-rowan.webp',
  skye: 'justu-skye.webp',
  orion: 'justu-orion.webp',
  echo: 'justu-echo.webp',
  atlas: 'justu-atlas.webp',
  lucien: 'justu-lucien.png',
  kaien: 'justu-kaien.png',
  dante: 'justu-dante.png',
  ezra: 'justu-ezra.png',
  rian: 'justu-rian.png',
  yuna: 'justu-yuna.png',
  seren: 'justu-seren.png',
  mira: 'justu-mira.png',
  vega: 'justu-vega.png',
  rhea: 'justu-rhea.png',
  coco: 'justu-coco.webp',
  noel: 'justu-noel.webp',
  nyla: 'justu-nyla.webp',
  cassian: 'justu-cassian.webp',
  odette: 'justu-odette.webp',
  ren: 'justu-ren.webp',
  nina: 'justu-nina.webp',
  auden: 'justu-auden.webp',
  elara: 'justu-elara.webp',
  silas: 'justu-silas.webp',
  arin: 'justu-arin.webp',
  sohyang: 'justu-sohyang.webp',
  yurim: 'justu-yurim.webp',
};

/** 그림 파일이 있는 폴더 (모노레포의 앱 이미지 폴더) */
export const DEFAULT_PORTRAIT_DIR = fileURLToPath(new URL('../../../nexora-mobile/assets/images/', import.meta.url));

/** 이 캐릭터 그림 파일 경로 (목록에 없거나 파일이 없으면 undefined) */
export function portraitPath(portrait: string, dir = DEFAULT_PORTRAIT_DIR): string | undefined {
  if (!Object.hasOwn(PORTRAIT_FILES, portrait)) return undefined;
  const file = PORTRAIT_FILES[portrait];
  if (!file) return undefined;
  const full = path.join(dir, file);
  return existsSync(full) ? full : undefined;
}
