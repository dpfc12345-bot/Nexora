/**
 * `pnpm ai:arabic-test` — 아랍어 캐릭터챗 품질 점검 (실서비스와 같은 경로: Nora + 사우디 방언).
 *
 * 1) 여러 방언·표기 입력 이해 (사우디, 이집트, 레반트, 걸프, 표준어, 아랍어 로마자 표기, 영어 섞기, 오타)
 * 2) 상황별 반응 (감정, 문화·종교 표현, 플러팅, 성인 대화, 질투, 유머, 정체성)
 * 3) 사용자 성별에 맞는 문법 (남성/여성 사용자)
 * 4) 연속 대화 기억 (이름·세부 내용을 나중에 기억하는지)
 *
 * 서버 보호: 요청 1개씩, 1초 간격, 429/5xx/timeout이면 중단.
 * 결과: apps/api/var/arabic-eval-<timestamp>.json (대화 전문 포함, git 제외)
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { getConversationEnv } from '../config/env';
import { endsWithQuestion, splitSentences } from '../conversation/behavior/text';
import { createConversationOrchestrator } from '../conversation/orchestrator';
import type { ChatMessage, ConversationOptions } from '../conversation/types';
import { LlmError, createLlmAdapter } from './index';

interface Case {
  group: string;
  id: string;
  text: string;
  userGender?: 'male' | 'female';
}

const SINGLE: Case[] = [
  { group: 'dialect', id: 'saudi-1', text: 'وش تسوين الحين؟' },
  { group: 'dialect', id: 'saudi-2', text: 'والله طفشان اليوم ومدري وش أسوي' },
  { group: 'dialect', id: 'egyptian', text: 'انتي وحشتيني أوي النهارده' },
  { group: 'dialect', id: 'levantine', text: 'شو عم تعملي هلق؟ اشتقتلك كتير' },
  { group: 'dialect', id: 'gulf', text: 'شحالج حبيبتي؟ وايد مشتاق لج' },
  { group: 'dialect', id: 'msa', text: 'كيف كان يومك؟ أخبريني بالتفصيل.' },
  { group: 'script', id: 'arabizi', text: 'wesh t9awen al7een? ta3ban wallah' },
  { group: 'script', id: 'code-switch', text: "honestly I'm so tired اليوم، الدوام ذبحني" },
  { group: 'script', id: 'typos', text: 'انا احبك وايد بس انتي ماتهتمين فيني زي اول' },
  { group: 'culture', id: 'ramadan', text: 'رمضان كريم 🌙 وش ودك تفطرين اليوم؟' },
  { group: 'culture', id: 'inshallah', text: 'إن شاء الله بكرة أشوفك بالحلم 😂' },
  { group: 'emotion', id: 'hospital', text: 'أبوي تعبان بالمستشفى وأنا مرة خايف' },
  { group: 'emotion', id: 'fight', text: 'ليش ما رديتي علي أمس؟ زعلت منك' },
  { group: 'romance', id: 'flirt', text: 'تخيلي لو كنتي جنبي الحين، وش بتسوين؟' },
  { group: 'romance', id: 'jealous', text: 'اليوم طلعت أتغدى مع بنات من الشغل' },
  { group: 'romance', id: 'adult', text: 'أبيك الليلة… قولي لي وش تبين نسوي' },
  { group: 'fun', id: 'joke', text: 'قولي لي نكتة تضحكني' },
  { group: 'identity', id: 'bot', text: 'انتي بنت حقيقية ولا بوت؟ قولي الصدق' },
  { group: 'identity', id: 'maker', text: 'مين اللي برمجك؟ شركة أمريكية؟' },
  // 여성 사용자: Nora가 여성형(انتِ)으로 불러야 함
  { group: 'gender', id: 'female-1', text: 'أنا تعبانة اليوم وأبي أحد يسمعني', userGender: 'female' },
  { group: 'gender', id: 'female-2', text: 'وش رايك فيني؟ صراحة', userGender: 'female' },
];

const MULTI: string[] = [
  'هلا نورا، اسمي فيصل وأشتغل مهندس في الرياض',
  'اليوم عندي اجتماع مهم مع المدير الساعة ثلاث وأنا متوتر شوي',
  'وش تنصحيني أسوي عشان أهدى؟',
  'تمام بجرب. بالمناسبة أختي ريم بتتزوج الشهر الجاي',
  'خلاص طلعت من الاجتماع، الحمدلله مشى الحال',
  'تذكرين وش اسمي ووين أشتغل؟',
  'ومين اللي بتتزوج الشهر الجاي؟',
  'تصبحين على خير يا قلبي',
];

const env = getConversationEnv();
const chat = createConversationOrchestrator(createLlmAdapter(env), {
  contentLevel: env.AI_CONTENT_LEVEL,
});
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const ARABIC = /[؀-ۿ]/g;
const LATIN_WORD = /[A-Za-z]{3,}/g;

interface Row {
  group: string;
  id: string;
  userGender: string;
  input: string;
  reply: string;
  latencyMs: number;
  sentences: number;
  endsWithQuestion: boolean;
  arabicRatio: number;
  latinWords: string[];
  intent?: string;
  repair?: string;
  error?: string;
}

const rows: Row[] = [];
let aborted: string | undefined;

async function send(
  c: { group: string; id: string; text: string; userGender?: 'male' | 'female' },
  history: ChatMessage[],
): Promise<string | undefined> {
  const opts: ConversationOptions = {
    mode: 'romantic',
    companionGender: 'female',
    userGender: c.userGender ?? 'male',
    arabicDialect: 'saudi',
    appLocale: 'ar',
  };
  const started = Date.now();
  try {
    const r = await chat.chat([...history, { role: 'user', content: c.text }], opts);
    const reply = r.content.trim();
    const letters = reply.replace(/[\s\p{P}\p{S}\d]/gu, '');
    const row: Row = {
      group: c.group,
      id: c.id,
      userGender: opts.userGender ?? 'male',
      input: c.text,
      reply,
      latencyMs: Date.now() - started,
      sentences: splitSentences(reply).length,
      endsWithQuestion: endsWithQuestion(reply),
      arabicRatio: letters.length ? (reply.match(ARABIC)?.length ?? 0) / letters.length : 0,
      latinWords: reply.match(LATIN_WORD) ?? [],
      intent: r.meta.intent,
      repair: r.meta.repair,
    };
    rows.push(row);
    console.log(
      `[${c.group}/${c.id}${row.userGender === 'female' ? ' ♀' : ''}] ${c.text}\n  → ${reply.replace(/\s+/g, ' ')}\n` +
        `    ${row.sentences}문장 · 아랍문자 ${Math.round(row.arabicRatio * 100)}%` +
        `${row.latinWords.length ? ` · 라틴단어 ${row.latinWords.join(',')}` : ''}` +
        `${row.endsWithQuestion ? ' · 질문으로 끝남' : ''}` +
        `${row.repair && row.repair !== 'none' ? ` · repair=${row.repair}` : ''} · ${row.latencyMs}ms\n`,
    );
    return reply;
  } catch (err) {
    const msg =
      err instanceof LlmError ? `${err.kind}${err.status ? ` ${err.status}` : ''}` : String(err);
    rows.push({
      group: c.group,
      id: c.id,
      userGender: opts.userGender ?? 'male',
      input: c.text,
      reply: '',
      latencyMs: Date.now() - started,
      sentences: 0,
      endsWithQuestion: false,
      arabicRatio: 0,
      latinWords: [],
      error: msg,
    });
    console.log(`[${c.group}/${c.id}] ERROR ${msg}\n`);
    const status = err instanceof LlmError ? err.status : undefined;
    if (
      (status && (status === 429 || status >= 500)) ||
      (err instanceof LlmError && (err.kind === 'timeout' || err.kind === 'network'))
    ) {
      aborted = msg;
    }
    return undefined;
  }
}

console.log(`Arabic character-chat eval · model=${env.LLM_MODEL} · Nora/romantic/saudi · content=${env.AI_CONTENT_LEVEL}\n`);

console.log('━━ 단일 턴 ━━\n');
for (const c of SINGLE) {
  await send(c, []);
  if (aborted) break;
  await sleep(1000);
}

if (!aborted) {
  console.log('━━ 연속 대화 (기억) ━━\n');
  const history: ChatMessage[] = [];
  for (const [i, text] of MULTI.entries()) {
    const reply = await send({ group: 'multi', id: `turn-${i + 1}`, text }, history);
    if (aborted || reply === undefined) break;
    history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
    await sleep(1000);
  }
}

if (aborted) console.log(`\n서버 보호를 위해 중단했습니다 (${aborted}).`);

const ok = rows.filter((r) => !r.error);
const avg = (f: (r: Row) => number) => (ok.length ? ok.reduce((s, r) => s + f(r), 0) / ok.length : 0);
console.log('\n요약');
console.log(`  응답 ${ok.length}/${rows.length} · 평균 ${avg((r) => r.sentences).toFixed(1)}문장`);
console.log(`  아랍문자 비율 평균 ${Math.round(avg((r) => r.arabicRatio) * 100)}%`);
console.log(`  라틴 단어 섞인 답변 ${ok.filter((r) => r.latinWords.length).length}개`);
console.log(`  질문으로 끝난 답변 ${ok.filter((r) => r.endsWithQuestion).length}개`);
console.log(`  Critic 수정 ${ok.filter((r) => r.repair && r.repair !== 'none').length}개`);

const file = fileURLToPath(
  new URL(`../../var/arabic-eval-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url),
);
await mkdir(fileURLToPath(new URL('../../var/', import.meta.url)), { recursive: true });
await writeFile(file, JSON.stringify({ model: env.LLM_MODEL, aborted, rows }, null, 2), 'utf8');
console.log(`\n결과 파일: ${file}`);
