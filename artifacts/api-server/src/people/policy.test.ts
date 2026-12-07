import { describe, expect, it } from 'vitest';
import { ageAssurance, assertIntent, assertSafeText, containsContact, previewTopics, sameAgeBand, validAssurance } from './policy';

describe('people age and intent policy', () => {
  const now = new Date('2026-12-07T12:00:00Z');
  it('requires 13 and never interprets future or invalid birthdays', () => {
    for (const date of ['2013-12-08', '2027-01-01', '2010-02-30', 'wrong', '1900-01-01']) expect(() => ageAssurance(date, now)).toThrow();
    expect(ageAssurance('2013-12-07', now).band).toBe('TEEN_13_15');
  });
  it('uses exact birthday boundaries and expires before crossing a band', () => {
    expect(ageAssurance('2010-12-08', now)).toEqual({ band: 'TEEN_13_15', verifiedUntil: new Date('2026-12-08T00:00:00Z') });
    expect(ageAssurance('2010-12-07', now).band).toBe('TEEN_16_17');
    expect(ageAssurance('2008-12-08', now).verifiedUntil).toEqual(new Date('2026-12-08T00:00:00Z'));
    expect(ageAssurance('2008-12-07', now).band).toBe('ADULT');
  });
  it('never permits teen/adult or the two teen bands to mix', () => {
    expect(sameAgeBand('ADULT', 'TEEN_16_17')).toBe(false);
    expect(sameAgeBand('TEEN_13_15', 'TEEN_16_17')).toBe(false);
    expect(sameAgeBand('TEEN_16_17', 'TEEN_16_17')).toBe(true);
    for (const band of ['TEEN_13_15', 'TEEN_16_17'] as const) {
      expect(() => assertIntent(band, 'DATING')).toThrow();
      expect(() => assertIntent(band, 'BOTH')).toThrow();
      expect(() => assertIntent(band, 'FRIENDSHIP')).not.toThrow();
    }
    expect(() => assertIntent('ADULT', 'BOTH')).not.toThrow();
  });
  it('fails closed for absent/expired verification', () => {
    expect(validAssurance(null, now)).toBe(false);
    expect(validAssurance({ band: 'ADULT', verifiedUntil: now }, now)).toBe(false);
    expect(validAssurance({ band: 'ADULT', verifiedUntil: new Date(+now + 1) }, now)).toBe(true);
  });
});
describe('limited consented keyword preview and contact guard', () => {
  it('only suggests allowed interests with direct textual evidence', () => {
    expect(previewTopics(['I like jazz, coffee and reading books.'])).toEqual(['Music', 'Books', 'Coffee']);
    expect(previewTopics(['أحب الموسيقى والقهوة والتصوير'])).toEqual(['Music', 'Photography', 'Coffee']);
    expect(previewTopics(['I am lonely, depressed and religious.'])).toEqual([]);
    expect(previewTopics(['Hello there'])).toEqual([]);
  });
  it('blocks obvious off-platform contact without pretending to be full moderation', () => {
    for (const text of ['https://example.test', 'me@example.test', '@myhandle', '+1 (555) 123-4567', '٠٥٠١٢٣٤٥٦٧', 'www.example.test']) expect(containsContact(text)).toBe(true);
    expect(containsContact('I enjoy books and coffee')).toBe(false);
    expect(() => assertSafeText('Send nudes', true)).toThrow();
    expect(() => assertSafeText('Shall we talk about jazz?', true)).not.toThrow();
  });
});
