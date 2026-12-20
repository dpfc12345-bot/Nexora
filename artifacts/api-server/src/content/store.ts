import { copyFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { PrismaClient } from '@nexora/db';
import {
  SETTING_SCHEMAS,
  aiCharacterSchema,
  characterWorldSchema,
  characterWorlds,
  defaultAppSettings,
  type AiCharacter,
  type AppSettings,
  type CharacterWorld,
  type SettingKey,
} from '@nexora/shared';
import { seedCatalog } from '../discovery/catalog';
import { bumpSettingsStamp, setContentState, type CharacterEntry, type WorldEntry } from './state';

export interface ContentStore {
  /** DB에서 다시 읽어 메모리 캐시를 갈아 끼운다 */
  reload(): Promise<void>;
  saveCharacter(character: AiCharacter, published: boolean): Promise<{ created: boolean }>;
  deleteCharacter(id: string): Promise<boolean>;
  reorderCharacters(ids: string[]): Promise<void>;
  saveWorld(world: CharacterWorld, published: boolean): Promise<{ created: boolean }>;
  deleteWorld(id: string): Promise<boolean>;
  reorderWorlds(ids: string[]): Promise<void>;
  saveSetting<K extends SettingKey>(key: K, value: AppSettings[K]): Promise<void>;
}

export type SeedOptions = {
  /** 처음 채울 때 함께 옮길 기본 영상 (캐릭터 ID → 파일 경로) */
  videos?: Record<string, string>;
  /** 업로드 파일 저장 폴더 */
  uploadsDir: string;
  /** 처음 채울 때 쓸 운영 설정 기본값 (환경변수) */
  operationsDefaults?: Partial<AppSettings['operations']>;
};

async function exists(file: string): Promise<boolean> {
  return stat(file).then(() => true, () => false);
}

export function createContentStore(prisma: PrismaClient): ContentStore {
  async function reload() {
    const [chars, worlds, settings] = await Promise.all([
      prisma.catalogCharacter.findMany(),
      prisma.catalogWorld.findMany(),
      prisma.appSetting.findMany(),
    ]);
    const characters: CharacterEntry[] = [];
    for (const row of chars) {
      const parsed = aiCharacterSchema.safeParse(row.data);
      if (!parsed.success) {
        console.warn(`[content] character ${row.id} has invalid data, skipped`);
        continue;
      }
      characters.push({ character: parsed.data, published: row.published, sortOrder: row.sortOrder, updatedAt: row.updatedAt });
    }
    const worldEntries: WorldEntry[] = [];
    for (const row of worlds) {
      const parsed = characterWorldSchema.safeParse(row.data);
      if (!parsed.success) {
        console.warn(`[content] world ${row.id} has invalid data, skipped`);
        continue;
      }
      worldEntries.push({ world: parsed.data as CharacterWorld, published: row.published, sortOrder: row.sortOrder, updatedAt: row.updatedAt });
    }
    const merged = defaultAppSettings();
    for (const row of settings) {
      const schema = SETTING_SCHEMAS[row.key as SettingKey];
      if (!schema) continue;
      const parsed = schema.safeParse(row.value);
      if (parsed.success) (merged as Record<string, unknown>)[row.key] = parsed.data;
      bumpSettingsStamp(row.updatedAt);
    }
    setContentState({ characters, worlds: worldEntries, settings: merged });
  }

  const json = (v: unknown) => JSON.parse(JSON.stringify(v));

  return {
    reload,
    async saveCharacter(character, published) {
      const existing = await prisma.catalogCharacter.findUnique({ where: { id: character.id }, select: { id: true } });
      const max = existing ? null : await prisma.catalogCharacter.aggregate({ _max: { sortOrder: true } });
      await prisma.catalogCharacter.upsert({
        where: { id: character.id },
        create: { id: character.id, data: json(character), published, sortOrder: (max?._max.sortOrder ?? 0) + 1 },
        update: { data: json(character), published },
      });
      await reload();
      return { created: !existing };
    },
    async deleteCharacter(id) {
      const { count } = await prisma.catalogCharacter.deleteMany({ where: { id } });
      await reload();
      return count > 0;
    },
    async reorderCharacters(ids) {
      await prisma.$transaction(ids.map((id, i) => prisma.catalogCharacter.updateMany({ where: { id }, data: { sortOrder: i } })));
      await reload();
    },
    async saveWorld(world, published) {
      const existing = await prisma.catalogWorld.findUnique({ where: { id: world.id }, select: { id: true } });
      const max = existing ? null : await prisma.catalogWorld.aggregate({ _max: { sortOrder: true } });
      await prisma.catalogWorld.upsert({
        where: { id: world.id },
        create: { id: world.id, data: json(world), published, sortOrder: (max?._max.sortOrder ?? 0) + 1 },
        update: { data: json(world), published },
      });
      await reload();
      return { created: !existing };
    },
    async deleteWorld(id) {
      const { count } = await prisma.catalogWorld.deleteMany({ where: { id } });
      await reload();
      return count > 0;
    },
    async reorderWorlds(ids) {
      await prisma.$transaction(ids.map((id, i) => prisma.catalogWorld.updateMany({ where: { id }, data: { sortOrder: i } })));
      await reload();
    },
    async saveSetting(key, value) {
      const parsed = SETTING_SCHEMAS[key].parse(value);
      await prisma.appSetting.upsert({ where: { key }, create: { key, value: json(parsed) }, update: { value: json(parsed) } });
      await reload();
    },
  };
}

/**
 * 서버 시작 시: DB가 비어 있으면 코드의 기본 카탈로그·세계관·영상으로 채우고, 메모리 캐시에 올린다.
 * 이미 채워져 있으면 건드리지 않는다 (어드민에서 고친 내용 유지).
 */
export async function initContent(prisma: PrismaClient, store: ContentStore, opts: SeedOptions): Promise<void> {
  await mkdir(opts.uploadsDir, { recursive: true });
  if ((await prisma.catalogCharacter.count()) === 0) {
    const videoUrls: Record<string, string> = {};
    for (const [id, file] of Object.entries(opts.videos ?? {})) {
      if (!(await exists(file))) continue;
      const name = `justu-${id}.mp4`;
      await copyFile(file, path.join(opts.uploadsDir, name));
      videoUrls[id] = `v1/files/${name}`;
    }
    const seed = seedCatalog();
    await prisma.catalogCharacter.createMany({
      data: seed.map(({ character, published, sortOrder }) => ({
        id: character.id,
        data: JSON.parse(JSON.stringify(videoUrls[character.id] ? { ...character, videoUrl: videoUrls[character.id] } : character)),
        published,
        sortOrder,
      })),
    });
    console.log(`[content] seeded ${seed.length} characters (${Object.keys(videoUrls).length} with video)`);
  }
  if ((await prisma.catalogWorld.count()) === 0) {
    await prisma.catalogWorld.createMany({
      data: characterWorlds.map((world, i) => ({ id: world.id, data: JSON.parse(JSON.stringify(world)), published: true, sortOrder: i })),
    });
    console.log(`[content] seeded ${characterWorlds.length} worlds`);
  }
  if (opts.operationsDefaults && !(await prisma.appSetting.findUnique({ where: { key: 'operations' } }))) {
    const value = SETTING_SCHEMAS.operations.parse({ ...defaultAppSettings().operations, ...opts.operationsDefaults });
    await prisma.appSetting.create({ data: { key: 'operations', value: JSON.parse(JSON.stringify(value)) } });
  }
  await store.reload();
}

/** 여러 서버를 띄웠을 때 다른 서버의 어드민 변경을 따라가도록 주기적으로 다시 읽는다 */
export function startAutoReload(store: ContentStore, everyMs = 60_000): () => void {
  const timer = setInterval(() => void store.reload().catch((e) => console.warn('[content] reload failed', e)), everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
