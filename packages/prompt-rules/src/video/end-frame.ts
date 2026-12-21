/**
 * 이어지는 영상: 앞 영상 끝 2초에서 딴 스크린샷 중 다음 영상의 출발점으로 쓸 한 장을 고르고,
 * 그 장면의 끝 상태(자리·자세·머리 모양·옷)를 글로 적는다. 사내 LLM 이 그림을 직접 본다 (비용 0).
 *
 * 막는 문제: 맨 마지막 프레임이 눈 감은·흔들린·얼굴 잘린 장면이라 다음 영상이 엉뚱하게 이어짐.
 * 그림만 보내면 업체가 자세·머리 모양을 놓치므로 같은 내용을 글로도 프롬프트에 넣는다.
 */
export const END_FRAME_PICK_RULES = [
  'Prefer a frame where every person\'s face is visible, sharp and not cut off by the frame edge, with no motion blur.',
  'Eyes open, unless the person is clearly falling asleep or sleeping in the story.',
  'When frames are about equally good, pick the LATER one (closer to the end keeps the story continuous).',
];

export interface EndFrameParams {
  /** 후보 수 (1 이면 고르지 않고 설명만) */
  count: number;
  characterName: string;
}

/** 사내 LLM 에 보낼 시스템 프롬프트 (이미지는 사용자 메시지에 순서대로 붙인다) */
export function endFrameSystemPrompt(p: EndFrameParams): string {
  const pick = p.count > 1
    ? `You see ${p.count} frames from the last 2 seconds of a video clip, in time order (frame 0 is earliest, frame ${p.count - 1} is the very end). Pick the ONE frame the next clip should start from:\n${END_FRAME_PICK_RULES.map((r) => `- ${r}`).join('\n')}\nThen describe that frame.`
    : 'You see the last frame of a video clip. Describe it.';
  return `${pick}
The next clip of the story starts exactly from this frame, so describe what a video model must keep, in plain English (max 70 words):
- where each person is and their body pose (lying, sitting, standing; on what; facing whom), and who is on the LEFT and who is on the RIGHT of the frame;
- each person's hairstyle in detail (length, colour, tied or loose, WHERE it is tied: high ponytail, low ponytail at the nape, bun) and their clothes;
- the place and light, and how close the camera is.
Call ${p.characterName} by name and the other person "the partner". Describe only what is visible; no story, no feelings.
Return ONLY JSON: {"pick": <frame number>, "endState": "<description>"}`;
}
