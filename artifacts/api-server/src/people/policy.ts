import type { PeopleAgeBand, PeopleIntent, PeopleTopic } from '@nexora/shared';
import { peopleTopics } from '@nexora/shared';

export class PeopleError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}
export function reject(status: number, code: string, message: string): never { throw new PeopleError(status, code, message); }

export function validAssurance(age: { band: PeopleAgeBand; verifiedUntil: Date } | null, now = new Date()): boolean {
  return !!age && age.verifiedUntil > now;
}
export function assertIntent(band: PeopleAgeBand, intent: PeopleIntent | 'BOTH') {
  if (band !== 'ADULT' && intent !== 'FRIENDSHIP') reject(403, 'FRIENDSHIP_ONLY', 'Under-18 accounts can only connect for friendship.');
}
export function sameAgeBand(a: PeopleAgeBand, b: PeopleAgeBand): boolean { return a === b; }

/** Only trusted operators call this AFTER an external age check, never a client route.
 * Birth date is used transiently and is not retained. Verification expires before
 * the next age-zone transition, even if the user never opens the settings screen.
 */
export function ageAssurance(birthDate: string, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) reject(400, 'INVALID_DATE', 'Use an ISO birth date.');
  const date = new Date(`${birthDate}T00:00:00.000Z`);
  if (Number.isNaN(+date) || date.toISOString().slice(0, 10) !== birthDate || date > now) reject(400, 'INVALID_DATE', 'Invalid birth date.');
  const month = now.getUTCMonth(), day = now.getUTCDate();
  const years = now.getUTCFullYear() - date.getUTCFullYear() -
    (month < date.getUTCMonth() || (month === date.getUTCMonth() && day < date.getUTCDate()) ? 1 : 0);
  if (years < 13 || years > 120) reject(403, 'AGE_NOT_ELIGIBLE', 'People connections are available from age 13.');
  const band: PeopleAgeBand = years < 16 ? 'TEEN_13_15' : years < 18 ? 'TEEN_16_17' : 'ADULT';
  const nextTransition = band === 'ADULT' ? Infinity : Date.UTC(date.getUTCFullYear() + (years < 16 ? 16 : 18), date.getUTCMonth(), date.getUTCDate());
  return { band, verifiedUntil: new Date(Math.min(+now + 30 * 86400_000, nextTransition)) };
}

/** Limited preview keywords, not an LLM, diagnosis or personality inference. */
export function previewTopics(messages: string[]): PeopleTopic[] {
  const text = messages.join(' ').normalize('NFKC').toLowerCase();
  const patterns: Record<PeopleTopic, RegExp> = {
    Music: /\b(music|jazz|guitar|piano|concert)\b|موسيق|غيتار/,
    Books: /\b(book|books|reading|novel|novels)\b|قراءة|كتاب|روايات/,
    Gaming: /\b(gaming|videogame|videogames|games)\b|ألعاب|العاب/,
    Art: /\b(art|painting|drawing|illustration)\b|رسم|فنون/,
    Cooking: /\b(cooking|baking|chef|recipes)\b|طبخ|طهي/,
    Sports: /\b(sport|sports|football|basketball|tennis|running)\b|رياضة|كرة/,
    Movies: /\b(movie|movies|cinema|film|films)\b|أفلام|افلام|سينما/,
    Travel: /\b(travel|travelling|traveling|trips)\b|سفر|السفر/,
    Technology: /\b(technology|programming|coding|software)\b|برمجة|تقنية/,
    Nature: /\b(nature|hiking|gardening|outdoors)\b|طبيعة|حدائق/,
    Photography: /\b(photography|photographs|camera)\b|تصوير|كاميرا/,
    Coffee: /\b(coffee|espresso|cafe)\b|قهوة/,
  };
  return peopleTopics.filter(topic => patterns[topic].test(text)).slice(0, 8);
}

export function containsContact(text: string): boolean {
  const normalized = text.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g, '');
  return /https?:|www\.|[\w.+-]+@|(?:^|\s)@\w|(?:\+?[\d\u0660-\u0669\u06f0-\u06f9][\s().-]*){7,}|(?:discord|telegram|snapchat|whatsapp)\s*[:@]/i.test(normalized);
}
export function assertSafeText(text: string, teen = false) {
  if (containsContact(text)) reject(400, 'CONTACT_DETAILS_NOT_ALLOWED', 'Keep contact details and outside links out of profiles and messages.');
  if (teen && /\b(nudes?|naked|porn|sexting|sexual|fuck)\b|عاري|إباحي|اباحي|صور عارية/i.test(text)) {
    reject(400, 'UNSAFE_MESSAGE', 'Keep teen connections friendship-only and appropriate for your age.');
  }
}
