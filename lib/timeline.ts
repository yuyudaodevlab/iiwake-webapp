import type { Rarity } from "./data";

export type Phase = "idle" | "spinning" | "dropping" | "opening" | "revealed";

export const SPIN_SEC = 1.0;
export const DROP_SEC = 1.1;
export const OPEN_SEC: Record<Rarity, number> = { N: 0.55, R: 0.65, SR: 0.9, SSR: 1.5, UR: 2.1 };

/** 昇格演出：落ちてくる時は1ランク下の色で、開封直前に本当の色へ化ける */
export const FAKE_RARITY: Record<Rarity, Rarity> = { N: "N", R: "R", SR: "R", SSR: "SR", UR: "SSR" };
