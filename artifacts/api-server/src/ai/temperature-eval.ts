/**
 * `pnpm ai:temperature-test [0.5,0.8,1.0]`
 * 같은 캐릭터 대화를 temperature 값별로 돌려 비교한다 (실제 사내 LLM).
 * - default = temperature 를 보내지 않음 (사내 LLM 서버 기본값)
 * - 지표: 평균 길이, 길이 편차, 첫 마디 중복, 표현 다양성(서로 다른 2글자 조각 비율), 언어 이탈, Critic 교정 수
 */
import { getConversationEnv } from '../config/env';
import { createConversationOrchestrator } from '../conversation/orchestrator';
import { characterPersona } from '../conversation/persona/character';
import { openerOf } from '../conversation/behavior/analyzer';
import type { ChatMessage } from '../conversation/types';
import { createLlmAdapter } from './index';
import { detectLanguage } from './persona/identity';

const SCRIPTS: { characterId: string; lines: string[] }[] = [
  { characterId: 'mira', lines: ['오늘 진짜 피곤하다', '팀장님이 또 나한테 일 몰아줬어', 'ㅋㅋ 미라는 오늘 뭐했어?', '배고파', '아 몰라 그냥 자고 싶어', '내일 보자'] },
  { characterId: 'lucien', lines: ['안녕', '여기 책 많네요', '추천해줄 책 있어요?', '음 그건 좀 어려워 보이는데', '당신은 왜 밤에만 책방 열어요?', 'ㅋㅋ 비밀 많은 사람이네'] },
  { characterId: 'yuna', lines: ['괜찮아요? 숨 좀 돌려요', '나 SNS 안 해요 ㅋㅋ', '배우 생활 힘들어요?', '오늘 촬영 어땠어요?', '나 사실 유나 씨 영화 봤어요', '또 숨고 싶으면 여기 와요'] },
];

const env = getConversationEnv();
const llm = createLlmAdapter(env);
const arg = process.argv.slice(2).find((a) => /^[\d.,]+$/.test(a));
const temps: (number | undefined)[] = [undefined, ...(arg ? arg.split(',').map(Number) : [0.5, 0.8, 1.0])];

const bigrams = (s: string) => {
  const t = s.replace(/\s+/g, '');
  return Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2));
};

type Row = { temp: string; avgLen: number; lenSd: number; dupOpeners: number; diversity: number; langMiss: number; repairs: number; errors: number };
const rows: Row[] = [];

for (const temp of temps) {
  const label = temp === undefined ? 'default' : String(temp);
  const chat = createConversationOrchestrator(llm, { contentLevel: env.AI_CONTENT_LEVEL, ...(temp !== undefined ? { temperature: temp } : {}) });
  const replies: string[] = [];
  let openersDup = 0;
  let langMiss = 0;
  let repairs = 0;
  let errors = 0;
  console.log(`\n━━━━━━━━ temperature ${label} ━━━━━━━━`);
  for (const script of SCRIPTS) {
    const persona = characterPersona(script.characterId, 'ko')!;
    const history: ChatMessage[] = persona.openingLine ? [{ role: 'assistant', content: persona.openingLine }] : [];
    const openers: string[] = [];
    console.log(`\n[${persona.name}]`);
    for (const line of script.lines) {
      history.push({ role: 'user', content: line });
      try {
        const r = await chat.chat(history, {
          mode: 'caring', character: persona, appLocale: 'ko', companionGender: persona.gender,
          timing: { gapMinutes: 1, localTime: '2026-12-09 22:30 Wed' },
        });
        history.push({ role: 'assistant', content: r.content });
        replies.push(r.content);
        if (r.meta.repair !== 'none') repairs++;
        const op = openerOf(r.content);
        if (op && openers.includes(op)) openersDup++;
        openers.push(op);
        if (detectLanguage(r.content, 'ko') !== 'ko') langMiss++;
        console.log(`  나: ${line}\n  AI: ${r.content.replace(/\n+/g, ' / ')}`);
      } catch (e) {
        errors++;
        history.pop();
        console.log(`  나: ${line}\n  AI: (오류) ${(e as Error).message}`);
      }
    }
  }
  const lens = replies.map((r) => r.length);
  const avg = lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length);
  const sd = Math.sqrt(lens.reduce((a, b) => a + (b - avg) ** 2, 0) / Math.max(1, lens.length));
  const all = replies.flatMap(bigrams);
  rows.push({
    temp: label, avgLen: Math.round(avg), lenSd: Math.round(sd), dupOpeners: openersDup,
    diversity: Math.round((new Set(all).size / Math.max(1, all.length)) * 100),
    langMiss, repairs, errors,
  });
}

console.log('\n━━━━━━━━ 요약 ━━━━━━━━');
console.log('temp     평균길이  길이편차  첫마디중복  표현다양성%  언어이탈  교정  오류');
for (const r of rows) {
  console.log(`${r.temp.padEnd(8)} ${String(r.avgLen).padStart(7)} ${String(r.lenSd).padStart(9)} ${String(r.dupOpeners).padStart(10)} ${String(r.diversity).padStart(11)} ${String(r.langMiss).padStart(8)} ${String(r.repairs).padStart(5)} ${String(r.errors).padStart(5)}`);
}
