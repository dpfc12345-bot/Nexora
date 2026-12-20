import { fileURLToPath } from 'node:url';

/**
 * 문장 임베딩. 서버 안에서 오픈소스 모델(multilingual-e5-small, MIT, ko/en/ja/zh/ar)을 CPU로 돌린다.
 * 외부 API 호출·비용 없음. 모델 파일은 처음 한 번 Hugging Face에서 받아 .cache/models 에 둔다.
 * 모델을 못 불러오면 null을 돌려주고, 기억 검색은 글자 유사도로 대신한다.
 */
export interface Embedder {
  readonly model: string;
  /** query: 지금 대화(검색어), passage: 저장할 기억 */
  embed(texts: string[], kind: 'query' | 'passage'): Promise<number[][] | null>;
}

export const DEFAULT_EMBED_MODEL = 'Xenova/multilingual-e5-small';
const CACHE_DIR = fileURLToPath(new URL('../../.cache/models', import.meta.url));

type Extractor = (texts: string[], opts: { pooling: 'mean'; normalize: boolean }) => Promise<{ tolist(): unknown }>;

export function createLocalEmbedder(model = DEFAULT_EMBED_MODEL): Embedder & { warmUp(): Promise<boolean> } {
  let loading: Promise<Extractor | null> | null = null;
  const load = () =>
    (loading ??= (async () => {
      try {
        const t = await import('@huggingface/transformers');
        t.env.cacheDir = CACHE_DIR;
        const started = Date.now();
        const fe = (await t.pipeline('feature-extraction', model, { dtype: 'q8' })) as unknown as Extractor;
        console.log(`[memory] embedder ready: ${model} (${Date.now() - started}ms)`);
        return fe;
      } catch (err) {
        console.warn(`[memory] embedder unavailable (${(err as Error).message}); using text similarity`);
        return null;
      }
    })());
  return {
    model,
    async warmUp() {
      return (await load()) !== null;
    },
    async embed(texts, kind) {
      if (!texts.length) return [];
      const fe = await load();
      if (!fe) return null;
      // e5 모델은 앞에 "query: " / "passage: " 를 붙여야 제대로 동작한다
      const out = await fe(texts.map((t) => `${kind}: ${t}`), { pooling: 'mean', normalize: true });
      return out.tolist() as number[][];
    },
  };
}

/** 정규화된 벡터끼리의 코사인 유사도 (= 내적) */
export function cosine(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || !a.length) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
}

/** 임베딩이 없을 때: 글자 2-gram 겹침 (한국어 조사가 붙어도 "보리"/"보리가"가 이어진다) */
export function textSimilarity(a: string, b: string): number {
  const grams = (s: string) => {
    const t = s.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, ' ').trim();
    const set = new Set<string>();
    for (const w of t.split(' ')) {
      if (w.length === 1) set.add(w);
      for (let i = 0; i < w.length - 1; i++) set.add(w.slice(i, i + 2));
    }
    return set;
  };
  const A = grams(a);
  const B = grams(b);
  if (!A.size || !B.size) return 0;
  let hit = 0;
  for (const g of A) if (B.has(g)) hit++;
  return hit / Math.sqrt(A.size * B.size);
}
