import { describe, expect, it } from 'vitest';
import { advanceCreatorState, stateLines, type StateEvent, type StateVariable } from '@nexora/prompt-rules';
import { characterPersona, creatorTurn } from './character';

const vars: StateVariable[] = [
  { key: 'affection', label: '호감도', initial: 40, min: 0, max: 100, rules: [{ keywords: ['고마워', '커피 맛있'], delta: 5 }, { keywords: ['싫어'], delta: -10 }] },
  { key: 'trust', label: '신뢰', initial: 0, min: 0, max: 10, rules: [{ keywords: ['비밀'], delta: 20 }], hidden: true },
];
const events: StateEvent[] = [
  { id: 'date', when: { kind: 'variable', key: 'affection', op: 'gte', value: 50 }, then: '처음으로 이름을 부르며 커피 한 잔 더 하겠냐고 묻는다' },
  { id: 'piano', when: { kind: 'keyword', keyword: '피아노' }, then: '오른손을 숨긴다', once: false },
  { id: 'low', when: { kind: 'variable', key: 'affection', op: 'lte', value: 20 }, then: '가게 문을 닫으려 한다', once: false },
];

describe('creator status and events', () => {
  it('changes values by keyword rules and clamps them', () => {
    const a = advanceCreatorState(vars, events, undefined, '정말 고마워요. 커피 맛있어요! 비밀 하나 말해 줄게요');
    expect(a.state.vars).toEqual({ affection: 45, trust: 10 });
    expect(a.due).toEqual([]);
  });

  it('fires a once-event the first time only, and a repeat event only when crossing the line', () => {
    const one = advanceCreatorState(vars, events, { vars: { affection: 48, trust: 0 }, fired: [] }, '고마워');
    expect(one.due.map((e) => e.id)).toEqual(['date']);
    expect(one.state.fired).toEqual(['date']);
    const again = advanceCreatorState(vars, events, one.state, '고마워');
    expect(again.due).toEqual([]);

    const down = advanceCreatorState(vars, events, { vars: { affection: 25, trust: 0 }, fired: [] }, '싫어');
    expect(down.due.map((e) => e.id)).toEqual(['low']);
    const stillLow = advanceCreatorState(vars, events, down.state, '그냥');
    expect(stillLow.due).toEqual([]);
    expect(advanceCreatorState(vars, events, stillLow.state, '피아노 쳐 줘').due.map((e) => e.id)).toEqual(['piano']);
  });

  it('resets values the sheet no longer has and fills new ones from their start value', () => {
    const a = advanceCreatorState(vars, [], { vars: { gone: 99, affection: 500 }, fired: [] }, '');
    expect(a.state.vars).toEqual({ affection: 100, trust: 0 });
  });

  it('puts the status and due events in the prompt without numbers leaking into the reply rules', () => {
    const lines = stateLines(vars, { vars: { affection: 55, trust: 3 }, fired: [] }, [events[0]!], '서이준');
    expect(lines.join('\n')).toContain('- 호감도: 55 (from 0 to 100)');
    expect(lines.join('\n')).toContain('Never mention numbers');
    expect(lines.join('\n')).toContain('처음으로 이름을 부르며');
  });

  it('adds the lines to a custom character persona and returns the new state', () => {
    const sheet = { name: '서이준', gender: 'MALE' as const, age: 31, occupation: '카페 사장', personality: '무뚝뚝', bio: '비 오는 날만 연다', variables: vars, events };
    const turn = creatorTurn(sheet, { vars: { affection: 48, trust: 0 }, fired: [] }, [{ role: 'user', content: '커피 맛있네요' }]);
    expect(turn?.state.vars.affection).toBe(53);
    const persona = characterPersona('my-test01', 'ko', sheet, { state: turn!.lines });
    expect(persona?.creator?.state?.join('\n')).toContain('커피 한 잔 더');
    expect(creatorTurn({ ...sheet, variables: undefined, events: undefined }, undefined, [])).toBeUndefined();
  });
});
