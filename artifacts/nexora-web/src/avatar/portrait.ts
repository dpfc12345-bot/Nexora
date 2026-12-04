import noraPortraitUrl from './assets/nora-portrait.jpg';

/**
 * 사진 아바타 설정: 이미지 1장 + 얼굴 기준점 (이미지 픽셀 좌표).
 * 얼굴을 바꾸려면 이미지를 교체하고 아래 좌표만 다시 측정한다.
 */
export interface Portrait {
  src: string;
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

export const NORA_PORTRAIT: Portrait = {
  src: noraPortraitUrl,
  width: 800,
  height: 906,
  credit:
    'Wikimedia Commons "File:X-Y plot of algorithmically-generated photorealistic portraits by nationality.png" ' +
    '(Stable Diffusion generated, not a real person), CC BY-SA 4.0. Cropped and resized ("Russian" cell).',
  mouth: {
    left: 349,
    right: 459,
    seamY: 460,
    cornerLift: 9,
    tilt: -5,
    upperTop: 420,
    lowerBottom: 590,
    maxOpen: 22,
  },
  eyes: [
    { cx: 318, cy: 314, rx: 36, ry: 13, lidSkin: 5 },
    { cx: 460, cy: 301, rx: 40, ry: 13, lidSkin: 5 },
  ],
};
