import {
  CAUSES, COMEBACKS, DAILY_TOPICS, DIALS, END_C, END_K, LEVEL_COUNTERS, PERSONAS, RARITIES, RARITY_META,
  SITUATIONS, TARGETS, TITLE_NOUN, TITLE_PREFIX,
  type Cause, type PersonaId, type Rarity, type SituationKind, type Verdict,
} from "./data";
import { createRng, hashString } from "./rng";

export type Tone = "keigo" | "casual" | "line";

export type ExcuseInput = {
  seed: number;
  /** プリセットのID、または自由入力テキスト */
  situation: string;
  target: string;
  dial: 0 | 1 | 2;
  persona: PersonaId;
};

export type Excuse = {
  input: ExcuseInput;
  code: string;
  rarity: Rarity;
  cause: Cause;
  eventLabel: string;
  targetLabel: string;
  texts: Record<Tone, string>;
  defaultTone: Tone;
  scores: { believe: number; funny: number; rude: number };
  success: number;
  verdict: Verdict;
  counter: string;
  comeback: string;
  comment: string;
  title: string;
};

const SAD = ["😭", "🥲", "😇", "💦", "🫠"];
const LINE_HEAD = ["【悲報】", "【緊急】", "【ご報告】", ""];
const LINE_CLOSE = ["ほんとごめん🙏🙏", "ゆるして🥺", "埋め合わせする🫡", "まじでごめん🙇"];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function findSituation(situation: string) {
  return SITUATIONS.find((s) => s.id === situation);
}

export function rollRarity(r: () => number, dial: 0 | 1 | 2): Rarity {
  const rates = DIALS[dial].rates;
  const total = rates.reduce((a, b) => a + b, 0);
  let x = r() * total;
  for (let i = 0; i < rates.length; i++) {
    x -= rates[i];
    if (x < 0) return RARITIES[i];
  }
  return "N";
}

export function generateExcuse(input: ExcuseInput): Excuse {
  const preset = findSituation(input.situation);
  const kind: SituationKind = preset?.kind ?? "free";
  const eventLabel = preset?.label ?? (input.situation.trim() || "今日の予定");
  const target = TARGETS.find((t) => t.id === input.target) ?? TARGETS[0];
  const persona = PERSONAS.find((p) => p.id === input.persona) ?? PERSONAS[0];

  // 同じ seed でも状況・相手が違えば別の結果になるよう混ぜる
  const rng = createRng(input.seed ^ hashString(`${input.situation}|${input.target}|${input.dial}`));

  const rarity = rollRarity(rng.next, input.dial);
  const meta = RARITY_META[rarity];
  const pool = CAUSES.filter((c) => c.lv === meta.lv);
  const cause = rng.pick(pool);
  const withDetail = rarity !== "N";

  // ── 敬語
  const k: string[] = [];
  k.push(rng.pick(target.openK));
  k.push(`${eventLabel}の件ですが、${cause.t}ため、${rng.pick(END_K[kind])}`);
  if (withDetail) k.push(cause.dk);
  k.push(rng.pick(target.closeK));
  if (rarity === "UR") k.push("追伸：本件は何卒、他言無用でお願いいたします。");

  // ── タメ口
  const c: string[] = [];
  c.push(`${rng.pick(target.openC)}${eventLabel}なんだけど、${cause.t}から、${rng.pick(END_C[kind])}`);
  if (withDetail) c.push(cause.dc);
  c.push(rng.pick(target.closeC));
  if (rarity === "UR") c.push("追伸：これ誰にも言わないでね。");

  // ── LINE
  const s1 = rng.pick(SAD);
  const s2 = rng.pick(SAD);
  const l: string[] = [];
  l.push(`${rng.pick(LINE_HEAD)}${eventLabel}、むりになった${s1}`);
  l.push(`${cause.t}の${s2}`);
  if (withDetail) l.push(cause.dc);
  l.push(rng.pick(LINE_CLOSE));

  // ── スコア
  const lv = meta.lv;
  const believe = clamp(
    { 1: rng.int(74, 96), 2: rng.int(42, 68), 3: rng.int(12, 36), 4: rng.int(1, 12) }[lv] + (rarity === "R" ? 3 : 0),
    1, 99,
  );
  const funny = clamp({ 1: rng.int(4, 24), 2: rng.int(32, 58), 3: rng.int(62, 88), 4: rng.int(90, 100) }[lv], 0, 100);
  const rude = clamp(rng.int(4, 26) + lv * 7 + (target.formal ? 8 : 0), 0, 100);
  const success = clamp(Math.round(believe * target.strict - rude * 0.25 + rng.int(-4, 4)), 1, 99);

  const verdict: Verdict = rarity === "UR" ? "legend" : success >= 68 ? "accept" : success >= 40 ? "hold" : "reject";

  const counter = rng.pick([...target.counters, ...LEVEL_COUNTERS[lv]]);
  const comeback = rng.pick(COMEBACKS[lv]);
  const comment = rng.pick(persona.lines[verdict]);
  const title = `${rng.pick(TITLE_PREFIX[rarity])}${rng.pick(TITLE_NOUN)}`;

  return {
    input,
    code: encodeExcuse(input),
    rarity,
    cause,
    eventLabel,
    targetLabel: target.label,
    texts: { keigo: k.join("\n"), casual: c.join("\n"), line: l.join("\n") },
    defaultTone: target.formal ? "keigo" : "casual",
    scores: { believe, funny, rude },
    success,
    verdict,
    counter,
    comeback,
    comment,
    title,
  };
}

// ───────────────── 共有コード ─────────────────
// 形式: <seed36>.<targetIdx><dial><personaIdx>.<situation>
// situation はプリセットならID、自由入力なら "~" + URLエンコード文字列
const PERSONA_ORDER: PersonaId[] = ["runa", "dara", "sebas"];

export function encodeExcuse(input: ExcuseInput): string {
  const t = Math.max(0, TARGETS.findIndex((x) => x.id === input.target));
  const p = Math.max(0, PERSONA_ORDER.indexOf(input.persona));
  const sit = findSituation(input.situation) ? input.situation : `~${input.situation.slice(0, 24)}`;
  return `${(input.seed >>> 0).toString(36)}.${t}${input.dial}${p}.${sit}`;
}

export function decodeExcuse(code: string): ExcuseInput | null {
  try {
    const m = /^([0-9a-z]{1,8})\.(\d)(\d)(\d)\.(.+)$/.exec(code);
    if (!m) return null;
    const seed = parseInt(m[1], 36) >>> 0;
    const target = TARGETS[Number(m[2])]?.id;
    const dial = Number(m[3]);
    const persona = PERSONA_ORDER[Number(m[4])];
    let situation = m[5];
    if (situation.startsWith("~")) situation = situation.slice(1, 25);
    else if (!findSituation(situation)) return null;
    if (!target || !persona || dial < 0 || dial > 2 || !situation.trim()) return null;
    return { seed, target, dial: dial as 0 | 1 | 2, persona, situation };
  } catch {
    return null;
  }
}

// ───────────────── 今日のお題（日本時間の日付で固定）─────────────────
export function todayKeyJST(now = new Date()): string {
  const jst = new Date(now.getTime() + 9 * 3600 * 1000);
  return jst.toISOString().slice(0, 10);
}

export function dailyTopic(now = new Date()) {
  const key = todayKeyJST(now);
  const t = DAILY_TOPICS[hashString(key) % DAILY_TOPICS.length];
  const sit = findSituation(t.situation)!;
  const tgt = TARGETS.find((x) => x.id === t.target)!;
  return { key, situation: sit, target: tgt };
}
