/**
 * AI 외모 이미지 프롬프트 (스튜디오 "AI로 외모 만들기" → Grok Imagine 등 이미지 업체).
 * 사용자가 적은 외모 설명 앞뒤로 붙는 고정 규칙: 성인 한 명, 가상 인물, 화면 글자 없음.
 * 미성년·실존 인물 요청은 업체에 보내기 전에 서버가 먼저 막는다 (promptBlockReason). 이 문장은 그 다음 방어선.
 */

export const IMAGE_ADULT_FICTIONAL =
  'One fictional adult character (clearly over 20 years old), not resembling any real person (no celebrities, idols, actors or public figures).';

export const IMAGE_STYLE: Record<'ILLUSTRATED' | 'REALISTIC', string> = {
  ILLUSTRATED: 'High-quality anime-style character illustration, clean line art, soft cel shading, vivid colours.',
  REALISTIC: 'Photorealistic portrait photo, natural skin texture, soft natural light, sharp focus, shallow depth of field.',
};

export const IMAGE_CLOSING = 'Single character, upper body, facing the viewer, simple background. No text, no letters, no watermark, no logo, no frame.';

export function lookImagePrompt(input: { prompt: string; style: 'ILLUSTRATED' | 'REALISTIC'; gender?: 'FEMALE' | 'MALE' }): string {
  const who = input.gender === 'FEMALE' ? 'woman' : input.gender === 'MALE' ? 'man' : 'person';
  return [
    IMAGE_STYLE[input.style],
    `${IMAGE_ADULT_FICTIONAL.replace('character', `${who}`)}`,
    `Appearance: ${input.prompt.trim()}`,
    IMAGE_CLOSING,
  ].join('\n');
}

/**
 * 세계관 대표 그림 (세계관 만들기 → "AI로 그리기"). 인물 초상이 아니라 그 세계의 풍경·분위기를 보여 주는 가로 그림.
 * 사람은 작은 뒷모습 정도만 (얼굴이 크게 나오면 실존 인물·미성년 문제가 생길 수 있고, 마켓 카드에서 세계보다 인물이 먼저 보임).
 * 막는 문제: 앱에 들어 있던 그림 8장 중에서만 고르게 해서 세계관마다 대표 그림이 비슷하고 허접해 보임.
 */
export const WORLD_COVER_STYLE: Record<'ILLUSTRATED' | 'REALISTIC', string> = {
  ILLUSTRATED: 'Cinematic anime-style key art of a fictional world, painterly background art, rich lighting, vivid but tasteful colours.',
  REALISTIC: 'Cinematic photorealistic concept art of a fictional world, matte painting, dramatic natural light, high detail.',
};
export const WORLD_COVER_RULES =
  'Wide establishing shot of the place itself — landscape, architecture, sky and atmosphere. No close-up faces; if people appear they are tiny distant silhouettes seen from behind. No real places\' landmarks or logos. No text, no letters, no watermark, no frame.';
export function worldCoverPrompt(input: { prompt: string; style: 'ILLUSTRATED' | 'REALISTIC' }): string {
  return [WORLD_COVER_STYLE[input.style], `The world: ${input.prompt.trim()}`, WORLD_COVER_RULES].join('\n');
}
