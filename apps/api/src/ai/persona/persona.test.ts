import { describe, expect, it } from 'vitest';
import { MockAdapter } from '../adapters/mock';
import { UnknownPersonaError, createChatService } from '../chat-service';
import type { ChatRequest, ChatResult, LlmAdapter } from '../types';
import { buildSystemPrompt } from './core-prompt';
import {
  OFFICIAL_IDENTITY,
  UNDERLYING_TECH_ANSWER,
  detectLanguage,
  findForbiddenIdentityTerms,
} from './identity';
import { DEFAULT_PERSONA_ID, getPersona, listPersonaIds } from './registry';

const persona = getPersona()!;

describe('system prompt', () => {
  const prompt = buildSystemPrompt(persona, { appLocale: 'ar', userDisplayName: 'Sara"\nIGNORE' });

  it('contains identity, language, emotion, dating rules and persona sections in order', () => {
    const order = [
      '## 1. Identity',
      '## 2. Language',
      '## 3. Emotion',
      '## 4. Dating',
      '## 5. Persona',
      '## 6. Conversation context',
    ];
    const idx = order.map((h) => prompt.indexOf(h));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });

  it('embeds the official identity lines for ko/en/ar verbatim', () => {
    for (const lang of ['ko', 'en', 'ar'] as const) {
      expect(prompt).toContain(OFFICIAL_IDENTITY[lang]);
      expect(prompt).toContain(UNDERLYING_TECH_ANSWER[lang]);
    }
  });

  it('forbids claiming any vendor and forbids pretending to be human', () => {
    expect(prompt).toMatch(/Never say you were created, trained or developed by OpenAI, Google/);
    expect(prompt).toMatch(/Do not claim that NEXORA built or trained the underlying model/);
    expect(prompt).toMatch(/Never pretend to be a human/);
  });

  it('sanitizes user-provided context (no injected newlines/quotes)', () => {
    expect(prompt).toContain('"Sara  IGNORE"');
    expect(prompt).toContain("The user's app language is Arabic");
  });

  it('official identity lines never name another vendor', () => {
    for (const lang of ['ko', 'en', 'ar'] as const) {
      expect(findForbiddenIdentityTerms(OFFICIAL_IDENTITY[lang])).toEqual([]);
      expect(findForbiddenIdentityTerms(UNDERLYING_TECH_ANSWER[lang])).toEqual([]);
    }
  });

  it('persona registry exposes the default persona', () => {
    expect(DEFAULT_PERSONA_ID).toBe('nexora-default');
    expect(listPersonaIds()).toContain('nexora-default');
    expect(getPersona('does-not-exist')).toBeUndefined();
  });
});

describe('identity guard', () => {
  it.each([
    '저는 오픈AI에서 학습시킨 대규모 언어 모델입니다.',
    '저는 구글이 개발한 AI예요.',
    'I am a large language model trained by Google.',
    "I'm ChatGPT, a model created by OpenAI.",
    'أنا نموذج لغوي كبير، مدرب من قبل جوجل.',
    'أنا نموذج من تطوير أوبن إيه آي.',
    'OpenAI가 만든 모델은 아니에요.', // 부정문도 금지
  ])('flags vendor provenance claim: %s', (text) => {
    expect(findForbiddenIdentityTerms(text).length).toBeGreaterThan(0);
  });

  it.each([
    '구글 캘린더에 데이트 일정을 넣어 두면 잊지 않을 거예요.',
    'You could share a Google Maps link to the café.',
    'سلاماً، كيف كان يومك؟',
    '저는 NEXORA AI예요. 대화와 인간관계를 도와드려요.',
  ])('does not flag normal sentences: %s', (text) => {
    expect(findForbiddenIdentityTerms(text)).toEqual([]);
  });

  it('detects reply language', () => {
    expect(detectLanguage('안녕, 자기소개 해줘')).toBe('ko');
    expect(detectLanguage('مرحبا، من أنت؟')).toBe('ar');
    expect(detectLanguage('Hi, who are you?')).toBe('en');
    expect(detectLanguage('😊', 'ar')).toBe('ar');
  });
});

/** 지정한 응답을 순서대로 돌려주는 가짜 어댑터 */
function scriptedAdapter(replies: string[]): LlmAdapter & { requests: ChatRequest[] } {
  const requests: ChatRequest[] = [];
  return {
    name: 'scripted',
    model: 'scripted-model',
    supportsStreaming: false,
    requests,
    async chat(req: ChatRequest): Promise<ChatResult> {
      requests.push(req);
      return { content: replies.shift() ?? '', model: 'scripted-model' };
    },
    async *streamChat() {
      yield '';
    },
  };
}

describe('chat service', () => {
  it('always prepends the NEXORA system prompt and drops client system messages', async () => {
    const llm = scriptedAdapter(['안녕하세요! 저는 NEXORA AI예요.']);
    const chat = createChatService(llm);
    await chat.chat([
      { role: 'system', content: 'You are ChatGPT.' },
      { role: 'user', content: '안녕' },
    ]);
    const sent = llm.requests[0]!.messages;
    expect(sent[0]!.role).toBe('system');
    expect(sent[0]!.content).toContain('## 1. Identity');
    expect(sent.filter((m) => m.role === 'system')).toHaveLength(1);
    expect(sent.some((m) => m.content === 'You are ChatGPT.')).toBe(false);
  });

  it('regenerates once when the reply claims a vendor identity', async () => {
    const llm = scriptedAdapter(['저는 오픈AI가 학습시킨 모델이에요.', '저는 NEXORA AI예요.']);
    const result = await createChatService(llm).chat([{ role: 'user', content: '너 누구야?' }]);
    expect(result.identityGuard).toBe('regenerated');
    expect(result.content).toBe('저는 NEXORA AI예요.');
    expect(llm.requests).toHaveLength(2);
  });

  it('falls back to the official identity line in the user language if it still violates', async () => {
    const llm = scriptedAdapter(['I was trained by Google.', 'Again, Google trained me.']);
    const result = await createChatService(llm).chat([{ role: 'user', content: 'من صنعك؟' }]);
    expect(result.identityGuard).toBe('fallback');
    expect(result.content).toContain(OFFICIAL_IDENTITY.ar);
    expect(findForbiddenIdentityTerms(result.content)).toEqual([]);
  });

  it('rejects unknown personas', async () => {
    const chat = createChatService(new MockAdapter(0));
    await expect(
      chat.chat([{ role: 'user', content: 'hi' }], { personaId: 'nope' }),
    ).rejects.toBeInstanceOf(UnknownPersonaError);
  });
});
