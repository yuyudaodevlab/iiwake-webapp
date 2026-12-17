import type { Rarity } from "./data";
import { RARITIES } from "./data";

const KEY = "iiwake:v1";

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
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return emptyStore();
    return { ...emptyStore(), ...JSON.parse(raw) } as Store;
  } catch {
    return emptyStore();
  }
}

export function saveStore(s: Store) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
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
