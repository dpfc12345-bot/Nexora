/**
 * `pnpm llm:ping`            Companion 대화 엔진을 거쳐 연결/응답 확인 (기본 romantic 모드)
 * `pnpm llm:ping "안녕"`      보낼 메시지 지정
 * `pnpm llm:ping --raw`      대화 엔진 없이 원본 모델 응답 + 응답 JSON 출력 (스펙 확인용)
 * `pnpm llm:ping --stream`   (LLM_STREAMING=true 일 때) 스트리밍 확인
 *
 * DB/JWT 설정 없이 LLM 관련 환경변수(LLM_*, AI_CONTENT_LEVEL)만으로 사내 LLM 연결을 점검한다.
 * 출력에는 API Key가 포함되지 않는다 (마스킹 + 출력 방어선).
 */
import { maskSecret } from '@nexora/env';
import { getConversationEnv } from '../config/env';
import { createConversationOrchestrator } from '../conversation/orchestrator';
import { LlmError, createLlmAdapter } from './index';

const args = process.argv.slice(2);
const rawFlag = args.includes('--raw');
const streamFlag = args.includes('--stream');
const message = args.find((a) => !a.startsWith('--')) ?? 'Reply with exactly one word: pong';

const env = getConversationEnv();
const adapter = createLlmAdapter(env);
const chat = createConversationOrchestrator(adapter, { contentLevel: env.AI_CONTENT_LEVEL });

console.log('NEXORA LLM ping');
console.log(`  adapter    ${env.LLM_ADAPTER}`);
console.log(`  POST       ${env.LLM_BASE_URL.replace(/\/+$/, '')}${env.LLM_CHAT_ENDPOINT}`);
console.log(`  model      ${env.LLM_MODEL}`);
console.log(`  auth       Bearer ${maskSecret(env.LLM_API_KEY)}`);
console.log(`  streaming  ${env.LLM_STREAMING}`);
console.log(
  `  engine     ${rawFlag ? '(none: --raw)' : `companion / romantic / content ${env.AI_CONTENT_LEVEL}`}`,
);
console.log(`  message    ${JSON.stringify(message)}\n`);

if (streamFlag && !env.LLM_STREAMING) {
  console.warn('  ⚠ LLM_STREAMING=false 이므로 일반 JSON 응답으로 테스트합니다.\n');
}

const messages = [{ role: 'user' as const, content: message }];
const started = performance.now();
const elapsed = () => `${Math.round(performance.now() - started)}ms`;

try {
  if (streamFlag && env.LLM_STREAMING && !rawFlag) {
    process.stdout.write('  reply      ');
    let chunks = 0;
    for await (const text of chat.streamChat(messages)) {
      chunks++;
      process.stdout.write(text);
    }
    console.log(`\n\n✔ OK — ${chunks} chunk(s), ${elapsed()}`);
  } else if (rawFlag) {
    const result = await adapter.chat({ messages, maxOutputTokens: 512 });
    console.log(`  reply      ${result.content.trim()}`);
    console.log(`  model      ${result.model}`);
    if (result.contentPath) console.log(`  parsed at  ${result.contentPath}`);
    console.log(`\n  raw response:\n${JSON.stringify(result.raw, null, 2).slice(0, 4000)}`);
    console.log(`\n✔ OK — ${elapsed()}`);
  } else {
    const result = await chat.chat(messages);
    console.log(`  reply      ${result.content.trim()}`);
    console.log(`  model      ${result.model}`);
    console.log(
      `  turn       intent=${result.meta.intent} acts=${result.meta.acts.join('+')} repair=${result.meta.repair}` +
        (result.meta.violations.length ? ` violations=${result.meta.violations.join(',')}` : ''),
    );
    if (result.usage) console.log(`  usage      ${JSON.stringify(result.usage)}`);
    console.log(`\n✔ OK — ${elapsed()}`);
  }
} catch (err) {
  if (err instanceof LlmError) {
    console.error(`\n✖ ${err.kind}${err.status ? ` (HTTP ${err.status})` : ''} — ${elapsed()}`);
    console.error(`  ${err.message}`);
    if (err.hint) console.error(`  → ${err.hint}`);
    process.exit(1);
  }
  throw err;
}
