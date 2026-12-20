import { describe, expect, it } from 'vitest';
import { hasChinese, stripChinese } from '@nexora/prompt-rules';

describe('stray Chinese guard', () => {
  it('flags any Chinese character in ko/en/ar replies', () => {
    expect(hasChinese('오늘 진짜 好累 했어', 'ko')).toBe(true);
    expect(hasChinese('I missed you 很想你', 'en')).toBe(true);
    expect(hasChinese('اشتقت لك 想你', 'ar')).toBe(true);
    expect(hasChinese('오늘 진짜 피곤했어 ㅋㅋ', 'ko')).toBe(false);
  });

  it('allows normal Japanese kanji but flags Chinese sentences', () => {
    expect(hasChinese('今日は本当に疲れたよ。大丈夫？', 'ja')).toBe(false);
    expect(hasChinese('今日は疲れた。我们一起去吧。', 'ja')).toBe(true);
    expect(hasChinese('我今天非常想念你', 'ja')).toBe(true);
  });

  it('never touches Chinese replies', () => {
    expect(hasChinese('我们一起去吧', 'zh')).toBe(false);
    expect(stripChinese('我们一起去吧', 'zh')).toBe('我们一起去吧');
  });

  it('strips leftovers as a last resort', () => {
    expect(stripChinese('오늘 진짜 好累 했어', 'ko')).toBe('오늘 진짜 했어');
    expect(stripChinese('I missed you 很想你!', 'en')).toBe('I missed you!');
    expect(stripChinese('今日は疲れた。我们一起去吧。', 'ja')).toBe('今日は疲れた。');
  });
});
