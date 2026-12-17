import type { Rarity } from "./data";
import { RARITIES } from "./data";

export const STORE_KEY = "iiwake:v1";

export type Store = {
  pulls: number;
  /** causeId -> 最高レア度 */
  zukan: Record<string, Rarity>;
  rarityCount: Record<Rarity, number>;
  history: { code: string; rarity: Rarity; text: string; at: number }[];
  muted: boolean;
};

export const emptyStore = (): Store => ({
  pulls: 0,
  zukan: {},
  rarityCount: { N: 0, R: 0, SR: 0, SSR: 0, UR: 0 },
  history: [],
  muted: false,
});

export function loadStore(): Store {
  if (typeof window === "undefined") return emptyStore();
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return emptyStore();
    return normalizeStore(JSON.parse(raw));
  } catch {
    return emptyStore();
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isRarity = (v: unknown): v is Rarity => typeof v === "string" && (RARITIES as string[]).includes(v);

/** 壊れた・古い形式の保存データでも落ちないよう、項目ごとに検証して既定値で補う */
function normalizeStore(data: unknown): Store {
  const base = emptyStore();
  if (!isObj(data)) return base;
  const pulls = typeof data.pulls === "number" && Number.isFinite(data.pulls) && data.pulls >= 0 ? Math.floor(data.pulls) : 0;
  const zukan: Store["zukan"] = {};
  if (isObj(data.zukan)) {
    for (const [k, v] of Object.entries(data.zukan)) if (isRarity(v)) zukan[k] = v;
  }
  const rarityCount = { ...base.rarityCount };
  if (isObj(data.rarityCount)) {
    for (const r of RARITIES) {
      const v = data.rarityCount[r];
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) rarityCount[r] = Math.floor(v);
    }
  }
  const history = Array.isArray(data.history)
    ? data.history
        .filter((h): h is Store["history"][number] =>
          isObj(h) && typeof h.code === "string" && isRarity(h.rarity) && typeof h.text === "string" && typeof h.at === "number")
        .slice(0, 30)
    : [];
  return { pulls, zukan, rarityCount, history, muted: data.muted === true };
}

export function saveStore(s: Store) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(s));
  } catch {
    /* プライベートモード等では保存できなくても動作は継続 */
  }
}

export function recordPull(s: Store, causeId: string, rarity: Rarity, code: string, text: string): Store {
  const prev = s.zukan[causeId];
  const better = !prev || RARITIES.indexOf(rarity) > RARITIES.indexOf(prev);
  return {
    ...s,
    pulls: s.pulls + 1,
    zukan: better ? { ...s.zukan, [causeId]: rarity } : s.zukan,
    rarityCount: { ...s.rarityCount, [rarity]: (s.rarityCount[rarity] ?? 0) + 1 },
    history: [{ code, rarity, text, at: Date.now() }, ...s.history].slice(0, 30),
  };
}

/** 引いた回数で変わる「サボり段位」 */
export function rankOf(pulls: number): string {
  if (pulls >= 100) return "サボりの神（殿堂入り）";
  if (pulls >= 50) return "言い訳マイスター";
  if (pulls >= 20) return "常習犯";
  if (pulls >= 10) return "ベテラン";
  if (pulls >= 3) return "見習い";
  return "ビギナー";
}
