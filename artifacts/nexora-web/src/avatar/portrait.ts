import noraPortraitUrl from './assets/justu-nora-new-york.webp';
import sanaPortraitUrl from './assets/justu-sana-amman.webp';
import laylaPortraitUrl from './assets/justu-layla-dubai.webp';
import eliasPortraitUrl from './assets/justu-elias-new-york.webp';
import omarPortraitUrl from './assets/justu-omar-dubai.webp';
import liamPortraitUrl from './assets/justu-liam.webp';
import noahPortraitUrl from './assets/justu-noah.webp';
import mateoPortraitUrl from './assets/justu-mateo.webp';
import jamesPortraitUrl from './assets/justu-james.webp';
import theoPortraitUrl from './assets/justu-theo.webp';
import lucaPortraitUrl from './assets/justu-luca.webp';
import kaiPortraitUrl from './assets/justu-kai.webp';
import arjunPortraitUrl from './assets/justu-arjun.webp';
import danielPortraitUrl from './assets/justu-daniel.webp';
import benPortraitUrl from './assets/justu-ben.webp';
import avaPortraitUrl from './assets/justu-ava.webp';
import chloePortraitUrl from './assets/justu-chloe.webp';
import zoePortraitUrl from './assets/justu-zoe.webp';
import isabellaPortraitUrl from './assets/justu-isabella.webp';
import sophiePortraitUrl from './assets/justu-sophie.webp';
import mayaPortraitUrl from './assets/justu-maya.webp';
import emmaPortraitUrl from './assets/justu-emma.webp';
import aishaPortraitUrl from './assets/justu-aisha.webp';
import luciaPortraitUrl from './assets/justu-lucia.webp';
import gracePortraitUrl from './assets/justu-grace.webp';
import rubyPortraitUrl from './assets/justu-ruby.webp';
import novaPortraitUrl from './assets/justu-nova.webp';
import jaxPortraitUrl from './assets/justu-jax.webp';
import willowPortraitUrl from './assets/justu-willow.webp';
import rowanPortraitUrl from './assets/justu-rowan.webp';
import skyePortraitUrl from './assets/justu-skye.webp';
import orionPortraitUrl from './assets/justu-orion.webp';
import echoPortraitUrl from './assets/justu-echo.webp';
import atlasPortraitUrl from './assets/justu-atlas.webp';

/**
 * 사진 아바타 설정: 이미지 1장 + 얼굴 기준점 (이미지 픽셀 좌표).
 * 얼굴을 바꾸려면 이미지를 교체하고 아래 좌표만 다시 측정한다.
 */
export interface Portrait {
  src: string;
  /** Newly authored samples have no calibrated facial rig; show their real artwork. */
  animated?: boolean;
  width: number;
  height: number;
  /** 출처·라이선스 (화면에는 표시하지 않음, 문서/검수용) */
  credit: string;
  mouth: {
    /** 입꼬리 좌우 x */
    left: number;
    right: number;
    /** 가운데 입술 경계선 y */
    seamY: number;
    /** 입꼬리 쪽 경계선이 가운데보다 올라가는 정도 (px) */
    cornerLift: number;
    /** 고개 기울기: 오른쪽 입꼬리가 왼쪽보다 내려가면 +, 올라가면 - (px, 절반값) */
    tilt?: number;
    /** 윗입술을 살짝 올릴 때 움직이는 영역의 위쪽 끝 y (코 밑) */
    upperTop: number;
    /** 아래턱을 내릴 때 고정되는 아래쪽 끝 y (목) */
    lowerBottom: number;
    /** 최대로 벌어지는 높이 (px) */
    maxOpen: number;
  };
  /** 눈 중심과 반지름. lidSkin: 눈 위에서 늘려 눈꺼풀로 쓸 피부 높이 (눈썹이 들어가지 않게) */
  eyes: { cx: number; cy: number; rx: number; ry: number; lidSkin?: number }[];
}

const CREDIT = 'JUSTU generated fictional portrait (not a real person), 1024x1024 WebP.';

export const NORA_PORTRAIT: Portrait = {
  src: noraPortraitUrl, width: 1024, height: 1024, credit: CREDIT,
  mouth: { left: 472, right: 560, seamY: 440, cornerLift: 6, tilt: 1, upperTop: 412, lowerBottom: 540, maxOpen: 22 },
  eyes: [
    { cx: 460, cy: 348, rx: 24, ry: 9, lidSkin: 5 },
    { cx: 556, cy: 341, rx: 24, ry: 9, lidSkin: 5 },
  ],
};

export const SANA_PORTRAIT: Portrait = {
  src: sanaPortraitUrl, width: 1024, height: 1024, credit: CREDIT,
  mouth: { left: 478, right: 570, seamY: 372, cornerLift: 7, tilt: -1, upperTop: 345, lowerBottom: 470, maxOpen: 22 },
  eyes: [
    { cx: 466, cy: 276, rx: 24, ry: 9, lidSkin: 5 },
    { cx: 567, cy: 268, rx: 24, ry: 9, lidSkin: 5 },
  ],
};

export const LAYLA_PORTRAIT: Portrait = {
  src: laylaPortraitUrl, width: 1024, height: 1024, credit: CREDIT,
  mouth: { left: 476, right: 574, seamY: 440, cornerLift: 6, tilt: 0, upperTop: 412, lowerBottom: 545, maxOpen: 22 },
  eyes: [
    { cx: 463, cy: 336, rx: 26, ry: 9, lidSkin: 5 },
    { cx: 578, cy: 331, rx: 26, ry: 9, lidSkin: 5 },
  ],
};

const ELIAS_PORTRAIT: Portrait = {
  src: eliasPortraitUrl, width: 768, height: 768, credit: CREDIT,
  mouth: { left: 361, right: 423, seamY: 286, cornerLift: 5, upperTop: 267, lowerBottom: 340, maxOpen: 16 },
  eyes: [{ cx: 354, cy: 220, rx: 17, ry: 7, lidSkin: 4 }, { cx: 421, cy: 213, rx: 17, ry: 7, lidSkin: 4 }],
};
const OMAR_PORTRAIT: Portrait = {
  src: omarPortraitUrl, width: 768, height: 768, credit: CREDIT,
  mouth: { left: 355, right: 410, seamY: 273, cornerLift: 5, upperTop: 255, lowerBottom: 330, maxOpen: 16 },
  eyes: [{ cx: 357, cy: 213, rx: 17, ry: 7, lidSkin: 4 }, { cx: 414, cy: 208, rx: 17, ry: 7, lidSkin: 4 }],
};

const samplePortrait = (src: string): Portrait => ({
  src, width: 768, height: 768, animated: false,
  credit: 'JUSTU generated fictional character portrait, 768x768 WebP; not a real person.',
  mouth: { left: 0, right: 0, seamY: 0, cornerLift: 0, upperTop: 0, lowerBottom: 0, maxOpen: 0 },
  eyes: [],
});

/** Keyed by the stable catalog portrait key. */
export const CHARACTER_PORTRAITS: Record<string, Portrait> = {
  nora: NORA_PORTRAIT,
  violet: SANA_PORTRAIT,
  teal: LAYLA_PORTRAIT,
  elias: ELIAS_PORTRAIT,
  omar: OMAR_PORTRAIT,
  liam: samplePortrait(liamPortraitUrl),
  noah: samplePortrait(noahPortraitUrl),
  mateo: samplePortrait(mateoPortraitUrl),
  james: samplePortrait(jamesPortraitUrl),
  theo: samplePortrait(theoPortraitUrl),
  luca: samplePortrait(lucaPortraitUrl),
  kai: samplePortrait(kaiPortraitUrl),
  arjun: samplePortrait(arjunPortraitUrl),
  daniel: samplePortrait(danielPortraitUrl),
  ben: samplePortrait(benPortraitUrl),
  ava: samplePortrait(avaPortraitUrl),
  chloe: samplePortrait(chloePortraitUrl),
  zoe: samplePortrait(zoePortraitUrl),
  isabella: samplePortrait(isabellaPortraitUrl),
  sophie: samplePortrait(sophiePortraitUrl),
  maya: samplePortrait(mayaPortraitUrl),
  emma: samplePortrait(emmaPortraitUrl),
  aisha: samplePortrait(aishaPortraitUrl),
  lucia: samplePortrait(luciaPortraitUrl),
  grace: samplePortrait(gracePortraitUrl),
  ruby: samplePortrait(rubyPortraitUrl),
  nova: samplePortrait(novaPortraitUrl),
  jax: samplePortrait(jaxPortraitUrl),
  willow: samplePortrait(willowPortraitUrl),
  rowan: samplePortrait(rowanPortraitUrl),
  skye: samplePortrait(skyePortraitUrl),
  orion: samplePortrait(orionPortraitUrl),
  echo: samplePortrait(echoPortraitUrl),
  atlas: samplePortrait(atlasPortraitUrl),
};
export const portraitForKey = (key?: string | null): Portrait =>
  (key && CHARACTER_PORTRAITS[key]) || NORA_PORTRAIT;
