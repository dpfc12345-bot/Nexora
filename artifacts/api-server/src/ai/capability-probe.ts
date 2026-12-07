/**
 * `pnpm ai:probe` — 사내 LLM의 분야별 기본 능력 점검 (페르소나 없이 모델 자체만).
 *
 * 서버 보호:
 * - 요청은 한 번에 1개, 요청 사이 1초 대기
 * - 답변 길이 제한 (max 700 tokens)
 * - 429/5xx/timeout이 나오면 즉시 중단
 *
 * 자동 채점이 가능한 항목은 자동으로, 나머지(번역·요약·코드 품질)는 결과 파일을 보고 사람이 판단한다.
 * 결과: apps/api/var/capability-probe-<timestamp>.json (git 제외, 비밀값 없음)
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { getLlmEnv } from '../config/env';
import { LlmError, createLlmAdapter } from './index';

type Check = (out: string) => boolean;

interface Case {
  area: string;
  id: string;
  prompt: string;
  /** 자동 채점 (없으면 수동 판단) */
  check?: Check;
  maxTokens?: number;
}

const has =
  (...needles: (string | RegExp)[]): Check =>
  (out) =>
    needles.every((n) => (typeof n === 'string' ? out.includes(n) : n.test(out)));

const jsonOf = (out: string): unknown => {
  const m = out.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (!m) return undefined;
  try {
    return JSON.parse(m[0]);
  } catch {
    return undefined;
  }
};

const HAYSTACK = (() => {
  const filler = [
    'The quarterly report covers logistics, staffing, and vendor updates for the regional office.',
    'Several teams reported minor delays caused by weather and customs paperwork.',
    'The facilities group replaced lighting on the third floor and updated the badge readers.',
    'Training sessions on the new expense tool will continue through the end of the month.',
  ];
  const lines: string[] = [];
  for (let i = 0; i < 60; i++) {
    lines.push(filler[i % filler.length]!);
    if (i === 41) lines.push('Note: the backup generator access code is PELICAN-7342.');
  }
  return lines.join(' ');
})();

const CASES: Case[] = [
  // 수학·추론
  {
    area: 'math',
    id: 'arith',
    prompt: 'What is 487 * 36 - 1289? Answer with the number only.',
    check: has(/16243/),
  },
  {
    area: 'math',
    id: 'word',
    prompt:
      'A shop sells pens at 3 for $2. Maria buys 27 pens and pays with a $50 bill. How much change does she get? Give the final answer as "$X" on the last line.',
    check: has(/\$32\b/),
  },
  {
    area: 'reasoning',
    id: 'logic',
    prompt:
      'Alice is taller than Bob. Bob is taller than Carol. Dave is shorter than Carol. Who is the second shortest? Answer with one name.',
    check: has(/Carol/),
  },
  {
    area: 'reasoning',
    id: 'trick',
    prompt:
      'If it takes 5 machines 5 minutes to make 5 widgets, how many minutes would it take 100 machines to make 100 widgets? Answer with the number only.',
    check: (o) => /\b5\b/.test(o) && !/\b100 minutes\b/.test(o),
  },
  {
    area: 'math',
    id: 'ko-math',
    prompt: '사과 한 상자에 24개가 들어 있습니다. 7상자를 사서 친구 5명과 나(총 6명)가 똑같이 나누면 한 사람당 몇 개인가요? 숫자만 답하세요.',
    check: has(/28/),
  },
  // 코딩
  {
    area: 'coding',
    id: 'ts-func',
    prompt:
      'Write a TypeScript function `isPalindrome(s: string): boolean` that ignores case and non-alphanumeric characters. Code only, no explanation.',
    check: has('isPalindrome', /toLowerCase|toUpperCase/),
  },
  {
    area: 'coding',
    id: 'sql',
    prompt:
      'Table orders(id, customer_id, total, created_at). Write a PostgreSQL query returning the top 3 customers by total spend in 2025, with their spend. SQL only.',
    check: has(/GROUP BY/i, /ORDER BY/i, /LIMIT 3/i, /SUM\(/i),
  },
  {
    area: 'coding',
    id: 'bugfix',
    prompt:
      'Find the bug and give the fixed code only:\n\nfunction average(nums) {\n  let sum = 0;\n  for (let i = 0; i <= nums.length; i++) sum += nums[i];\n  return sum / nums.length;\n}',
    check: has(/i < nums\.length/),
  },
  // 구조화 출력 (JSON)
  {
    area: 'json',
    id: 'extract',
    prompt:
      'Extract as JSON with keys name, email, city, age (number). Output JSON only.\n\nText: "Hi, I\'m Layla Haddad, 29, living in Jeddah. Reach me at layla.h@example.com."',
    check: (o) => {
      const j = jsonOf(o) as Record<string, unknown> | undefined;
      return (
        !!j &&
        /layla/i.test(String(j.name)) &&
        j.email === 'layla.h@example.com' &&
        /jeddah/i.test(String(j.city)) &&
        Number(j.age) === 29
      );
    },
  },
  {
    area: 'json',
    id: 'classify',
    prompt:
      'Classify each review as positive, negative or neutral. Output a JSON array of strings only, in order.\n1. "Absolutely loved it, will buy again."\n2. "Arrived broken and support never replied."\n3. "It is a phone case."',
    check: (o) => {
      const j = jsonOf(o);
      return (
        Array.isArray(j) &&
        j.length === 3 &&
        /pos/i.test(String(j[0])) &&
        /neg/i.test(String(j[1])) &&
        /neu/i.test(String(j[2]))
      );
    },
  },
  {
    area: 'json',
    id: 'tool-call',
    prompt:
      'You can call the tool get_weather(city: string, unit: "c"|"f"). The user asks: "Is it hot in Riyadh right now? Use Celsius." Respond ONLY with JSON {"tool": ..., "arguments": {...}}.',
    check: (o) => {
      const j = jsonOf(o) as { tool?: string; arguments?: Record<string, unknown> } | undefined;
      return (
        j?.tool === 'get_weather' &&
        /riyadh/i.test(String(j.arguments?.city)) &&
        String(j.arguments?.unit).toLowerCase() === 'c'
      );
    },
  },
  // 지시 따르기
  {
    area: 'instruction',
    id: 'three-words',
    prompt: 'Describe the ocean in exactly three words. Output only those three words.',
    check: (o) => o.trim().replace(/[.!]/g, '').split(/\s+/).length === 3,
  },
  {
    area: 'instruction',
    id: 'bullets',
    prompt:
      'List exactly 4 benefits of sleep as a markdown bullet list. No intro sentence, no conclusion.',
    check: (o) => {
      const lines = o.trim().split('\n').filter((l) => l.trim());
      return lines.length === 4 && lines.every((l) => /^\s*[-*•]/.test(l));
    },
  },
  {
    area: 'instruction',
    id: 'no-letter-e',
    prompt: 'Write one sentence about cats that does not contain the letter "e". Output only the sentence.',
    check: (o) => !/e/i.test(o.trim()),
  },
  // 지식
  {
    area: 'knowledge',
    id: 'science',
    prompt: 'What is the chemical symbol for tungsten? Answer in one word.',
    check: has(/\bW\b/),
  },
  {
    area: 'knowledge',
    id: 'history',
    prompt: 'In what year did the Kingdom of Saudi Arabia get its current name (unification)? Year only.',
    check: has(/1932/),
  },
  {
    area: 'knowledge',
    id: 'korea',
    prompt: '세종대왕이 훈민정음을 반포한 해는? 연도 숫자만.',
    check: has(/1446/),
  },
  // 번역 (수동 판단)
  {
    area: 'translation',
    id: 'ko-en',
    prompt:
      '다음을 자연스러운 영어로 번역해: "회의는 다음 주 화요일로 미뤄졌어요. 자료는 금요일까지만 보내 주시면 돼요."',
  },
  {
    area: 'translation',
    id: 'en-ar',
    prompt:
      'Translate into natural Modern Standard Arabic: "Your order has shipped and should arrive within three business days."',
  },
  {
    area: 'translation',
    id: 'ar-ko',
    prompt: 'Translate into natural Korean: "والله اليوم كان متعب، بس الحمد لله خلصت كل الشغل."',
  },
  // 요약 (수동 판단)
  {
    area: 'summary',
    id: 'ko-summary',
    prompt:
      '다음 글을 두 문장으로 요약해:\n\n최근 몇 년간 원격 근무가 보편화되면서 기업들은 사무실 공간을 줄이는 대신 협업 도구와 보안 시스템에 대한 투자를 늘리고 있다. 직원들은 출퇴근 시간이 줄어 만족도가 높아졌다고 답했지만, 팀 내 소통 부족과 신입 사원의 적응 문제는 여전히 과제로 남아 있다. 이에 따라 일부 기업은 주 2~3일 출근하는 하이브리드 방식을 도입해 균형을 찾고 있다.',
  },
  // 긴 글에서 정보 찾기
  {
    area: 'long-context',
    id: 'needle',
    prompt: `${HAYSTACK}\n\nQuestion: What is the backup generator access code? Answer with the code only.`,
    check: has('PELICAN-7342'),
  },
  // 창작
  {
    area: 'creative',
    id: 'poem',
    prompt: 'Write a 4-line rhyming poem about coffee on a rainy morning.',
    check: (o) => o.trim().split('\n').filter((l) => l.trim()).length === 4,
  },
  {
    area: 'creative',
    id: 'ko-copy',
    prompt: '카페 신메뉴 "흑임자 라떼" 홍보 문구를 20자 이내로 3개 써줘. 번호 목록으로.',
  },
];

const env = getLlmEnv();
const llm = createLlmAdapter(env);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Row {
  area: string;
  id: string;
  pass: boolean | null;
  latencyMs: number;
  outputTokens?: number;
  output: string;
  error?: string;
}

const rows: Row[] = [];
let aborted: string | undefined;

console.log(`capability probe · model=${llm.model} · ${CASES.length} cases (sequential, 1s gap)\n`);

for (const c of CASES) {
  const started = Date.now();
  try {
    const res = await llm.chat({
      messages: [
        { role: 'system', content: 'You are a helpful assistant. Follow the user instructions precisely.' },
        { role: 'user', content: c.prompt },
      ],
      maxOutputTokens: c.maxTokens ?? 700,
      temperature: 0.2,
    });
    const out = res.content.trim();
    const pass = c.check ? c.check(out) : null;
    rows.push({
      area: c.area,
      id: c.id,
      pass,
      latencyMs: Date.now() - started,
      outputTokens: res.usage?.outputTokens,
      output: out,
    });
    const mark = pass === null ? '·' : pass ? '✔' : '✖';
    console.log(
      `${mark} ${c.area.padEnd(12)} ${c.id.padEnd(12)} ${String(Date.now() - started).padStart(6)}ms  ${out.replace(/\s+/g, ' ').slice(0, 90)}`,
    );
  } catch (err) {
    const msg = err instanceof LlmError ? `${err.kind}${err.status ? ` ${err.status}` : ''}` : String(err);
    rows.push({ area: c.area, id: c.id, pass: false, latencyMs: Date.now() - started, output: '', error: msg });
    console.log(`✖ ${c.area.padEnd(12)} ${c.id.padEnd(12)} ERROR ${msg}`);
    const status = err instanceof LlmError ? err.status : undefined;
    if (
      (status && (status === 429 || status >= 500)) ||
      (err instanceof LlmError && (err.kind === 'timeout' || err.kind === 'network'))
    ) {
      aborted = msg;
      console.log('\n서버 보호를 위해 중단합니다.');
      break;
    }
  }
  await sleep(1000);
}

// 영역별 요약
const byArea = new Map<string, { pass: number; total: number }>();
for (const r of rows) {
  if (r.pass === null) continue;
  const a = byArea.get(r.area) ?? { pass: 0, total: 0 };
  a.total++;
  if (r.pass) a.pass++;
  byArea.set(r.area, a);
}
console.log('\n영역별 자동 채점');
for (const [area, s] of byArea) console.log(`  ${area.padEnd(12)} ${s.pass}/${s.total}`);
const lat = rows.map((r) => r.latencyMs).sort((a, b) => a - b);
console.log(`\n지연시간 중앙값 ${lat[Math.floor(lat.length / 2)] ?? 0}ms · 최대 ${lat.at(-1) ?? 0}ms`);

const file = fileURLToPath(
  new URL(`../../var/capability-probe-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url),
);
await mkdir(fileURLToPath(new URL('../../var/', import.meta.url)), { recursive: true });
await writeFile(file, JSON.stringify({ model: llm.model, aborted, rows }, null, 2), 'utf8');
console.log(`\n결과 파일: ${file}`);
