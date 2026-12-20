import { characterPortraitSchema } from '@nexora/shared';
import { CHARACTER_PORTRAITS } from '../avatar/portrait';
import { fileUrl } from './api';
import dante from './assets/portrait-dante.webp';
import ezra from './assets/portrait-ezra.webp';
import kaien from './assets/portrait-kaien.webp';
import lucien from './assets/portrait-lucien.webp';
import mira from './assets/portrait-mira.webp';
import rhea from './assets/portrait-rhea.webp';
import rian from './assets/portrait-rian.webp';
import seren from './assets/portrait-seren.webp';
import vega from './assets/portrait-vega.webp';
import yuna from './assets/portrait-yuna.webp';
import coco from './assets/portrait-coco.webp';
import noel from './assets/portrait-noel.webp';
import nyla from './assets/portrait-nyla.webp';
import cassian from './assets/portrait-cassian.webp';
import odette from './assets/portrait-odette.webp';
import ren from './assets/portrait-ren.webp';
import nina from './assets/portrait-nina.webp';
import auden from './assets/portrait-auden.webp';
import elara from './assets/portrait-elara.webp';
import silas from './assets/portrait-silas.webp';
import arin from './assets/portrait-arin.webp';
import sohyang from './assets/portrait-sohyang.webp';
import yurim from './assets/portrait-yurim.webp';
import astraFrontier from './assets/world-astra-frontier.webp';
import crownfallCity from './assets/world-crownfall-city.webp';
import evergreenHollow from './assets/world-evergreen-hollow.webp';
import neonHarbor from './assets/world-neon-harbor.webp';

/** 앱에 포함된 기본 이미지 키 목록 (shared 스키마 기준) */
export const PORTRAIT_KEYS: readonly string[] = characterPortraitSchema.options;

const WEBTOON: Record<string, string> = {
  dante, ezra, kaien, lucien, mira, rhea, rian, seren, vega, yuna,
  coco, noel, nyla, cassian, odette, ren, nina, auden, elara, silas,
  arin,
  sohyang,
  yurim,
};
const WORLD_COVERS: Record<string, string> = {
  'astra-frontier': astraFrontier,
  'crownfall-city': crownfallCity,
  'evergreen-hollow': evergreenHollow,
  'neon-harbor': neonHarbor,
};

/** 앱 기본 이미지 (어드민 미리보기용 사본). 없으면 undefined → 키 텍스트를 보여 준다. */
export const bundledPortrait = (key: string | undefined): string | undefined =>
  key ? (WEBTOON[key] ?? CHARACTER_PORTRAITS[key]?.src) : undefined;

/** 캐릭터 대표 이미지: 업로드 이미지 → 앱 기본 이미지 */
export const characterImage = (c: { imageUrl?: string; portrait: string }): string | undefined =>
  fileUrl(c.imageUrl) ?? bundledPortrait(c.portrait);

export const worldCover = (w: { id: string; imageUrl?: string }): string | undefined =>
  fileUrl(w.imageUrl) ?? WORLD_COVERS[w.id];
