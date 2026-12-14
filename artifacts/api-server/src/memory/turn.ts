import { analyzeTurn } from '../conversation/behavior/analyzer';
import type { ChatMessage, Lang } from '../conversation/types';
import type { MemoryService } from './service';
import type { MemoryOwner } from './store';

/** "잊어줘" 요청은 바로 반영한다 */
const FORGET = /잊어|잊어버려|지워\s*줘|기억\s*(하지\s*마|지워)|forget|忘れて|忘记|忘掉|انس[َى]?|انسي/i;
/** 사용자 메시지 몇 번마다 기억을 뽑을지 */
export const LEARN_EVERY_USER_TURNS = 3;

/**
 * 채팅 한 턴의 장기 기억 처리 (로그인 유저·게스트 체험 세션 공통).
 * - recall(): 답장 전에 관련 기억을 골라온다. 실패하면 빈 문자열 (대화는 그대로 진행)
 * - learnAfter(reply): 답장 뒤 몇 턴마다(또는 "잊어줘"면 바로) 기억을 뽑아 저장. 응답을 기다리게 하지 않는다.
 */
export function memoryTurn(
  memory: MemoryService,
  input: { owner: MemoryOwner; characterId: string; characterName: string; locale?: Lang; messages: ChatMessage[]; localTime?: string },
) {
  const { owner, characterId, messages } = input;
  const localTime = input.localTime ? { localTime: input.localTime } : {};
  return {
    async recall(): Promise<string> {
      try {
        return (await memory.recall({ owner, characterId, messages, ...localTime })).text;
      } catch (err) {
        console.warn('[memory] recall failed', (err as Error).message);
        return '';
      }
    },
    learnAfter(reply: string): void {
      const userTurns = messages.filter((m) => m.role === 'user');
      const latest = userTurns.at(-1)?.content ?? '';
      if (userTurns.length % LEARN_EVERY_USER_TURNS !== 0 && !FORGET.test(latest)) return;
      const recent = [...messages.slice(-(LEARN_EVERY_USER_TURNS * 2)), { role: 'assistant' as const, content: reply }];
      void memory
        .learn({
          owner,
          characterId,
          characterName: input.characterName,
          lang: analyzeTurn(messages, input.locale ?? 'en').lang,
          messages: recent,
          ...localTime,
        })
        .then((r) => {
          if (r.added || r.updated || r.removed)
            console.log(`[memory] ${owner.kind} ${characterId}: +${r.added} ~${r.updated} -${r.removed}`);
        })
        .catch((err) => console.warn('[memory] learn failed', (err as Error).message));
    },
  };
}
