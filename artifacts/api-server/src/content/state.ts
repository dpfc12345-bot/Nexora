import {
  characterWorlds,
  defaultAppSettings,
  publicCharacter,
  type AiCharacter,
  type AppContent,
  type AppSettings,
  type CharacterWorld,
} from '@nexora/shared';
import { seedCatalog } from '../discovery/catalog';

/**
 * 지금 서비스 중인 앱 콘텐츠 (메모리 캐시).
 * 읽기는 동기 함수로 어디서나 쓰고, 어드민이 바꾸면 store가 DB에 저장한 뒤 setContentState로 갈아 끼운다.
 * DB를 읽기 전(테스트 포함)에는 코드에 들어 있는 기본 콘텐츠를 쓴다.
 * 서버를 여러 대 띄우면 각 서버가 주기적으로 다시 읽는다 (store.startAutoReload).
 */
export type CharacterEntry = { character: AiCharacter; published: boolean; sortOrder: number; updatedAt: Date };
export type WorldEntry = { world: CharacterWorld; published: boolean; sortOrder: number; updatedAt: Date };

type ContentState = {
  characters: CharacterEntry[];
  worlds: WorldEntry[];
  settings: AppSettings;
  version: string;
};

const epoch = new Date(0);
function defaults(): ContentState {
  return {
    characters: seedCatalog().map((c) => ({ ...c, updatedAt: epoch })).sort((a, b) => a.sortOrder - b.sortOrder),
    worlds: characterWorlds.map((world, i) => ({ world, published: true, sortOrder: i, updatedAt: epoch })),
    settings: defaultAppSettings(),
    version: 'default',
  };
}

let state: ContentState = defaults();
let publishedCache: AiCharacter[] | null = null;

export function setContentState(next: Omit<ContentState, 'version'> & { version?: string }): void {
  const characters = [...next.characters].sort((a, b) => a.sortOrder - b.sortOrder || a.character.id.localeCompare(b.character.id));
  const worlds = [...next.worlds].sort((a, b) => a.sortOrder - b.sortOrder || a.world.id.localeCompare(b.world.id));
  const latest = Math.max(0, ...characters.map((c) => c.updatedAt.getTime()), ...worlds.map((w) => w.updatedAt.getTime()));
  state = { characters, worlds, settings: next.settings, version: next.version ?? `${latest}-${characters.length}-${worlds.length}` };
  publishedCache = null;
}

/** 테스트용: 기본 콘텐츠로 되돌린다 */
export function resetContentState(): void {
  state = defaults();
  publishedCache = null;
}

export const allCharacterEntries = (): readonly CharacterEntry[] => state.characters;
export const allWorldEntries = (): readonly WorldEntry[] => state.worlds;

/** 앱 목록에 보이는 캐릭터 (공개만, 순서대로). AI 전용 설정은 빼고 보낸다. */
export function publishedCharacters(): AiCharacter[] {
  publishedCache ??= state.characters.filter((c) => c.published).map((c) => publicCharacter(c.character));
  return publishedCache;
}

/** 캐릭터 찾기 (숨긴 캐릭터 포함: 이미 시작한 대화는 계속 이어지게) */
export function findCharacter(id: string): AiCharacter | undefined {
  return state.characters.find((c) => c.character.id === id)?.character;
}

export function publishedWorlds(): CharacterWorld[] {
  return state.worlds.filter((w) => w.published).map((w) => w.world);
}

export function findWorld(id: string | undefined): CharacterWorld | undefined {
  return id ? state.worlds.find((w) => w.world.id === id)?.world : undefined;
}

export const appSettings = (): AppSettings => state.settings;

/** 테스트 기간: 게스트 체험 답장 횟수 제한 끄기 (env GUEST_TRIAL_UNLIMITED) */
let guestTrialUnlimited = false;
export function setGuestTrialUnlimited(on: boolean): void {
  guestTrialUnlimited = on;
}
/** DB 의 used 열(int4)에 들어가는 사실상 무제한 값 */
const UNLIMITED_CAP = 1_000_000_000;
/** 게스트 체험에서 실제로 적용하는 답장 한도 */
export const guestTrialCap = (): number => (guestTrialUnlimited ? UNLIMITED_CAP : state.settings.operations.guestTrialLimit);

/** GET /v1/content 응답 */
export function appContent(): AppContent {
  const { home, notice, operations } = state.settings;
  return {
    version: `${state.version}-${settingsStamp}`,
    worlds: publishedWorlds(),
    home,
    notice,
    features: operations.features,
    maintenance: operations.maintenance,
    guestTrialLimit: operations.guestTrialLimit,
    creator: { modes: operations.creator.modes, aiWriter: operations.creator.aiWriter, publishing: operations.creator.publishing },
    ...(guestTrialUnlimited ? { guestTrialUnlimited: true } : {}),
  };
}

let settingsStamp = 0;
export function bumpSettingsStamp(at: Date): void {
  settingsStamp = Math.max(settingsStamp, at.getTime());
}
