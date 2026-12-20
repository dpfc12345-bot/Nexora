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
