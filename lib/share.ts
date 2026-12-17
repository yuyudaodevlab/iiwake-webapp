import { RARITY_META, type Verdict } from "./data";
import type { Excuse, Tone } from "./engine";

export const HASHTAGS = ["言い訳ガチャ", "今日の言い訳"];

export const VERDICT_META: Record<Verdict, { label: string; color: string; note: string }> = {
  accept: { label: "受理", color: "#e03131", note: "通ります" },
  hold: { label: "審議中", color: "#f08c00", note: "五分五分" },
  reject: { label: "却下", color: "#5c5f66", note: "即バレ" },
  legend: { label: "伝説", color: "#d4a017", note: "殿堂入り" },
};

/**
 * 今開いているページのURL（クエリなし）。GitHub Pages のプロジェクトページ配下（/<repo>/）でも、
 * ビルド時の設定に頼らず正しいベースパスになる。
 */
export function pageUrl(): string {
  if (typeof window === "undefined") return "";
  const path = window.location.pathname.replace(/index\.html$/, "");
  return `${window.location.origin}${path.endsWith("/") ? path : `${path}/`}`;
}

export function shareUrl(ex: Excuse): string {
  return `${pageUrl()}?e=${encodeURIComponent(ex.code)}`;
}

export function shareText(ex: Excuse): string {
  const firstLine = ex.texts.casual.split("\n")[0];
  const excerpt = firstLine.length > 60 ? `${firstLine.slice(0, 58)}…` : firstLine;
  const v = VERDICT_META[ex.verdict];
  return `【${ex.rarity}】${ex.targetLabel}への言い訳を引いた結果、成功率${ex.success}%で「${v.label}」でした\n\n「${excerpt}」\n\n称号：${ex.title}`;
}

export function xIntentUrl(ex: Excuse): string {
  const p = new URLSearchParams({
    text: shareText(ex),
    url: shareUrl(ex),
    hashtags: HASHTAGS.join(","),
  });
  return `https://x.com/intent/post?${p.toString()}`;
}

/** LINEに言い訳本文をそのまま送る（実用） */
export function lineSendUrl(text: string): string {
  return `https://line.me/R/share?text=${encodeURIComponent(text)}`;
}

// ───────────────── シェア画像（Canvas）─────────────────
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const ch of Array.from(para)) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line) {
        // 句読点・閉じ括弧を行頭に置かない（簡易禁則）
        if (/^[、。」』）！？…ー]$/.test(ch)) {
          out.push(test);
          line = "";
          continue;
        }
        out.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function renderShareCard(ex: Excuse, tone: Tone, fonts: { display: string; body: string }): Promise<Blob> {
  if (typeof document !== "undefined" && document.fonts?.ready) await document.fonts.ready;
  const W = 1080;
  const H = 1350;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d")!;
  const meta = RARITY_META[ex.rarity];
  const v = VERDICT_META[ex.verdict];

  // 背景
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#120a2e");
  bg.addColorStop(0.55, "#1d0f45");
  bg.addColorStop(1, "#06141f");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 集中線っぽい放射
  ctx.save();
  ctx.translate(W / 2, 250);
  for (let i = 0; i < 48; i++) {
    ctx.rotate((Math.PI * 2) / 48);
    ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.025)" : `${meta.color}14`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(1400, -40);
    ctx.lineTo(1400, 40);
    ctx.fill();
  }
  ctx.restore();

  // 外枠
  ctx.save();
  ctx.shadowColor = meta.color;
  ctx.shadowBlur = 40;
  ctx.strokeStyle = meta.color;
  ctx.lineWidth = 10;
  roundRect(ctx, 30, 30, W - 60, H - 60, 48);
  ctx.stroke();
  ctx.restore();

  // ロゴ
  ctx.fillStyle = "#ffffff";
  ctx.font = `40px ${fonts.display}`;
  ctx.textAlign = "left";
  ctx.fillText("言い訳ガチャ", 80, 118);
  ctx.font = `bold 24px ${fonts.body}`;
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.fillText("できない理由、3秒で製造。", 80, 156);

  // レア度
  ctx.textAlign = "right";
  ctx.save();
  if (ex.rarity === "UR") {
    const g = ctx.createLinearGradient(W - 420, 60, W - 80, 170);
    ["#ff4fd8", "#ffe14f", "#4fffb0", "#4fb8ff", "#b44fff"].forEach((c, i) => g.addColorStop(i / 4, c));
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = meta.color;
  }
  ctx.shadowColor = meta.glow;
  ctx.shadowBlur = 30;
  ctx.font = `120px ${fonts.display}`;
  ctx.fillText(ex.rarity, W - 80, 170);
  ctx.restore();
  ctx.fillStyle = "#ffe08a";
  ctx.font = `34px ${fonts.body}`;
  ctx.fillText("★".repeat(meta.star) + "☆".repeat(5 - meta.star), W - 84, 220);

  // 称号
  ctx.textAlign = "left";
  ctx.fillStyle = meta.color;
  ctx.font = `bold 30px ${fonts.body}`;
  ctx.fillText(`称号：${ex.title}`, 80, 262);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = `bold 28px ${fonts.body}`;
  ctx.fillText(`TO：${ex.targetLabel}　／　案件：${ex.eventLabel}`, 80, 310);

  // 本文カード
  const boxX = 70;
  const boxY = 350;
  const boxW = W - 140;
  const boxH = 560;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 30;
  ctx.fillStyle = "#fffdf5";
  roundRect(ctx, boxX, boxY, boxW, boxH, 32);
  ctx.fill();
  ctx.restore();
  // 罫線
  ctx.strokeStyle = "rgba(60,80,140,0.12)";
  ctx.lineWidth = 2;
  for (let y = boxY + 100; y < boxY + boxH - 20; y += 54) {
    ctx.beginPath();
    ctx.moveTo(boxX + 40, y);
    ctx.lineTo(boxX + boxW - 40, y);
    ctx.stroke();
  }
  ctx.fillStyle = "#1b1b2f";
  let fontSize = 36;
  let lines: string[] = [];
  for (; fontSize >= 24; fontSize -= 2) {
    ctx.font = `bold ${fontSize}px ${fonts.body}`;
    lines = wrapLines(ctx, ex.texts[tone], boxW - 100);
    if (lines.length * fontSize * 1.5 <= boxH - 80) break;
  }
  const lh = fontSize * 1.5;
  lines.forEach((ln, i) => ctx.fillText(ln, boxX + 50, boxY + 70 + i * lh));

  // ハンコ
  ctx.save();
  ctx.translate(boxX + boxW - 150, boxY + boxH - 120);
  ctx.rotate(-0.22);
  ctx.globalAlpha = 0.88;
  ctx.strokeStyle = v.color;
  ctx.fillStyle = v.color;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 0, 105, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 88, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.font = `${v.label.length > 2 ? 44 : 64}px ${fonts.display}`;
  ctx.fillText(v.label, 0, v.label.length > 2 ? 16 : 22);
  ctx.font = `bold 18px ${fonts.body}`;
  ctx.fillText(v.note, 0, 62);
  ctx.restore();

  // スコア
  const bars: [string, number, string][] = [
    ["信じられ度", ex.scores.believe, "#38d9a9"],
    ["笑える度", ex.scores.funny, "#ffb703"],
    ["失礼度", ex.scores.rude, "#ff6b6b"],
  ];
  ctx.textAlign = "left";
  bars.forEach(([label, val, col], i) => {
    const y = 980 + i * 64;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = `bold 26px ${fonts.body}`;
    ctx.fillText(label, 80, y + 10);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    roundRect(ctx, 250, y - 14, 420, 28, 14);
    ctx.fill();
    ctx.fillStyle = col;
    roundRect(ctx, 250, y - 14, Math.max(28, (420 * val) / 100), 28, 14);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(`${val}`, 690, y + 10);
  });

  // 成功率
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = `bold 26px ${fonts.body}`;
  ctx.fillText("成功率", 880, 975);
  ctx.save();
  ctx.fillStyle = ex.success >= 68 ? "#7cffd4" : ex.success >= 40 ? "#ffd166" : "#ff8787";
  ctx.shadowColor = ctx.fillStyle as string;
  ctx.shadowBlur = 24;
  ctx.font = `110px ${fonts.display}`;
  ctx.fillText(`${ex.success}`, 860, 1090);
  ctx.restore();
  ctx.fillStyle = "#fff";
  ctx.font = `40px ${fonts.display}`;
  ctx.fillText("%", 960, 1090);

  // フッター
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `bold 26px ${fonts.body}`;
  ctx.fillText(HASHTAGS.map((h) => `#${h}`).join("  "), W / 2, 1225);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.font = `22px ${fonts.body}`;
  const host = pageUrl().replace(/^https?:\/\//, "").replace(/\/$/, "");
  ctx.fillText(host, W / 2, 1268);

  return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png"));
}
