import { z } from 'zod';

export const peopleTopics = ['Music', 'Books', 'Gaming', 'Art', 'Cooking', 'Sports', 'Movies', 'Travel', 'Technology', 'Nature', 'Photography', 'Coffee'] as const;
export const peopleTopicSchema = z.enum(peopleTopics);
export const peoplePurposeSchema = z.enum(['FRIENDSHIP', 'DATING', 'BOTH']);
export const peopleIntentSchema = z.enum(['FRIENDSHIP', 'DATING']);
export const peopleAgeBandSchema = z.enum(['TEEN_13_15', 'TEEN_16_17', 'ADULT']);
export const peopleProfileInputSchema = z.object({
  displayName: z.string().trim().min(2).max(40),
  bio: z.string().trim().max(300),
  language: z.enum(['en', 'ar']),
  availability: z.enum(['ANYTIME', 'MORNING', 'EVENING']),
  purpose: peoplePurposeSchema,
  topics: z.array(peopleTopicSchema).max(8).refine(v => new Set(v).size === v.length),
  enabled: z.boolean(),
  analysisConsent: z.boolean(),
}).strict();
export type PeopleProfileInput = z.infer<typeof peopleProfileInputSchema>;
export type PeopleAgeBand = z.infer<typeof peopleAgeBandSchema>;
export type PeopleIntent = z.infer<typeof peopleIntentSchema>;
export type PeopleTopic = z.infer<typeof peopleTopicSchema>;
export type PeopleProfile = PeopleProfileInput & { userId: string };
export type PeopleMe = {
  profile: PeopleProfile | null;
  age: { band: PeopleAgeBand | null; verified: boolean; verifiedUntil: string | null };
  verification: { method: 'operator-reviewed'; selfServiceAvailable: false };
  analysisMode: 'mock-keywords';
};
export type PeopleCandidate = {
  userId: string; displayName: string; bio: string; topics: PeopleTopic[];
  language: 'en' | 'ar'; purpose: z.infer<typeof peoplePurposeSchema>;
  commonTopics: PeopleTopic[]; reasons: string[];
};
export type PeopleConnection = {
  id: string; other: PeopleCandidate;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CLOSED';
  direction: 'INCOMING' | 'OUTGOING';
  intent: PeopleIntent; updatedAt: string;
};
export type PeopleMessage = {
  id: string; sequence: number; text: string; isMine: boolean; createdAt: string; clientId: string;
};
export const peopleAnalysisInputSchema = z.object({
  consent: z.literal(true),
  messages: z.array(z.object({ role: z.literal('user'), content: z.string().trim().min(1).max(2000) }).strict()).min(1).max(10),
}).strict();
export type PeopleAnalysis = { mode: 'mock-keywords'; topics: PeopleTopic[]; notice: string };
