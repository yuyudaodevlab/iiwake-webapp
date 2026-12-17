"use client";

import { useEffect, useState } from "react";
import { PERSONAS, RARITY_META } from "@/lib/data";
import type { Excuse, Tone } from "@/lib/engine";
import { lineSendUrl, renderShareCard, shareText, shareUrl, VERDICT_META, xIntentUrl } from "@/lib/share";
import { sfx } from "@/lib/sound";

type Props = {
  excuse: Excuse;
  results: Excuse[];
  fromShare: boolean;
  fonts: { display: string; body: string };
  onSelect: (ex: Excuse) => void;
  onAgain: () => void;
  onTen: () => void;
  onClose: () => void;
  toast: (msg: string) => void;
};

const TONES: { id: Tone; label: string }[] = [
  { id: "keigo", label: "敬語" },
  { id: "casual", label: "タメ口" },
  { id: "line", label: "LINE風" },
];

/** 経過時間ベースのタイプライター（重い端末でも所要時間が一定） */
function useTypewriter(text: string, charsPerSec = 90) {
  // 文字数を表示中のテキストと組で持ち、テキストが変わった瞬間は 0 文字として扱う
  const [state, setState] = useState({ text, n: 0 });
  const n = state.text === text ? state.n : 0;
  const total = Array.from(text).length;
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const v = Math.min(total, Math.floor(((now - start) / 1000) * charsPerSec));
      setState({ text, n: v });
      if (v < total) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, total, charsPerSec]);
  const arr = Array.from(text);
  return { shown: arr.slice(0, n).join(""), done: n >= total };
}

function useCountUp(to: number, ms = 900, delay = 0) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / ms));
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms, delay]);
  return v;
}

export default function ResultSheet({ excuse, results, fromShare, fonts, onSelect, onAgain, onTen, onClose, toast }: Props) {
  const [tone, setTone] = useState<Tone>(excuse.defaultTone);
  const [busyImg, setBusyImg] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const meta = RARITY_META[excuse.rarity];
  const v = VERDICT_META[excuse.verdict];
  const persona = PERSONAS.find((x) => x.id === excuse.input.persona)!;
  const text = excuse.texts[tone];
  const { shown, done } = useTypewriter(text);
  const success = useCountUp(excuse.success, 1100, 300);
  const [stamped, setStamped] = useState(false);

  useEffect(() => {
    setTone(excuse.defaultTone);
  }, [excuse]);

  useEffect(() => {
    if (done && !stamped) {
      const id = window.setTimeout(() => {
        setStamped(true);
        sfx.stamp();
      }, 180);
      return () => window.clearTimeout(id);
    }
  }, [done, stamped]);

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const copy = async (s: string, msg = "コピーしました") => {
    try {
      await navigator.clipboard.writeText(s);
      toast(msg);
    } catch {
      toast("コピーできませんでした");
    }
  };

  const speak = () => {
    const synth = window.speechSynthesis;
    if (!synth) return toast("この端末は読み上げ非対応です");
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(text.replace(/\p{Extended_Pictographic}/gu, ""));
    u.lang = "ja-JP";
    const voice = synth.getVoices().find((x) => x.lang.startsWith("ja"));
    if (voice) u.voice = voice;
    u.rate = persona.id === "dara" ? 0.85 : 1.08;
    u.pitch = persona.id === "runa" ? 1.45 : persona.id === "dara" ? 0.6 : 0.9;
    u.onend = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(u);
  };

  const shareImage = async () => {
    setBusyImg(true);
    try {
      const blob = await renderShareCard(excuse, tone, fonts);
      const file = new File([blob], `iiwake-${excuse.rarity}.png`, { type: "image/png" });
      const data: ShareData = { files: [file], text: `${shareText(excuse)}\n#言い訳ガチャ #今日の言い訳`, url: shareUrl(excuse) };
      if (navigator.canShare?.(data)) {
        await navigator.share(data);
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        toast("診断カードを保存しました");
      }
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") toast("画像を作れませんでした");
    } finally {
      setBusyImg(false);
    }
  };

  const nativeShare = async () => {
    const data = { title: "言い訳ガチャ", text: shareText(excuse), url: shareUrl(excuse) };
    if (navigator.share) {
      try { await navigator.share(data); } catch { /* キャンセル */ }
    } else {
      copy(`${data.text}\n${data.url}`, "シェア文をコピーしました");
    }
  };

  const counts = results.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.rarity]: (acc[r.rarity] ?? 0) + 1 }), {});
  const bars: [string, number, string][] = [
    ["信じられ度", excuse.scores.believe, "believe"],
    ["笑える度", excuse.scores.funny, "funny"],
    ["失礼度", excuse.scores.rude, "rude"],
  ];

  return (
    <aside className={`sheet rarity-${excuse.rarity}`} style={{ ["--rc" as string]: meta.color }} aria-label="ガチャ結果">
      <button className="sheet-close" onClick={onClose} aria-label="閉じる">×</button>

      {fromShare && <div className="from-share">📩 届いたカプセルの中身はこちら</div>}

      {results.length > 1 && (
        <div className="ten-strip">
          <div className="ten-summary">
            10連結果：{(["UR", "SSR", "SR", "R", "N"] as const).filter((r) => counts[r]).map((r) => `${r}×${counts[r]}`).join("　")}
          </div>
          <div className="ten-caps">
            {results.map((r, i) => (
              <button
                key={r.code + i}
                className={`ten-cap cap-${r.rarity} ${r.code === excuse.code ? "on" : ""}`}
                onClick={() => { sfx.click(); onSelect(r); }}
                style={{ animationDelay: `${i * 60}ms` }}
                aria-label={`${i + 1}個目 ${r.rarity}`}
              >
                {r.rarity}
              </button>
            ))}
          </div>
        </div>
      )}

      <header className="sheet-head">
        <div className={`rarity-badge badge-${excuse.rarity}`}>{excuse.rarity}</div>
        <div className="sheet-head-info">
          <div className="stars">{"★".repeat(meta.star)}<span>{"★".repeat(5 - meta.star)}</span></div>
          <div className="rarity-label">{meta.label}の言い訳</div>
          <div className="title-line">称号：<b>{excuse.title}</b></div>
        </div>
      </header>

      <div className="to-line">
        <span>TO：{excuse.targetLabel}</span>
        <span>案件：{excuse.eventLabel}</span>
      </div>

      <div className="tones" role="tablist">
        {TONES.map((t) => (
          <button key={t.id} role="tab" aria-selected={tone === t.id} className={`tone ${tone === t.id ? "on" : ""}`} onClick={() => { setTone(t.id); sfx.click(); }}>
            {t.label}
          </button>
        ))}
      </div>

      <div className={`paper ${tone === "line" ? "paper-line" : ""}`}>
        <p className="excuse-text">
          {shown}
          {!done && <span className="caret" />}
        </p>
        {stamped && (
          <div className={`hanko hanko-${excuse.verdict}`} style={{ ["--hc" as string]: v.color }}>
            <span className="hanko-main">{v.label}</span>
            <span className="hanko-sub">{v.note}</span>
          </div>
        )}
      </div>

      <div className="quick-actions">
        <button className="act" onClick={() => copy(text)}>📋 コピー</button>
        <button className="act" onClick={speak}>{speaking ? "⏹ 停止" : "🔈 読み上げ"}</button>
        <a className="act act-line" href={lineSendUrl(text)} target="_blank" rel="noopener noreferrer">💬 LINEで送る</a>
      </div>

      <div className="scores">
        <div className="bars">
          {bars.map(([label, val, cls], i) => (
            <div className="bar-row" key={cls}>
              <span className="bar-label">{label}</span>
              <span className="bar-track">
                <span className={`bar-fill fill-${cls}`} style={{ width: `${val}%`, animationDelay: `${200 + i * 120}ms` }} />
              </span>
              <span className="bar-val">{val}</span>
            </div>
          ))}
        </div>
        <div className={`success ${excuse.success >= 68 ? "good" : excuse.success >= 40 ? "mid" : "bad"}`}>
          <small>成功率</small>
          <b>{success}<i>%</i></b>
        </div>
      </div>

      <div className="tsukkomi">
        <div className="tsukkomi-q">
          <span className="tag">予想されるツッコミ</span>
          <p>「{excuse.counter}」</p>
        </div>
        <div className="tsukkomi-a">
          <span className="tag tag-a">切り返し</span>
          <p>{excuse.comeback}</p>
        </div>
      </div>

      <div className="partner" style={{ ["--pc" as string]: persona.color }}>
        <span className="partner-dot" />
        <p><b>{persona.name}</b>「{excuse.comment}」</p>
      </div>

      <div className="share">
        <div className="share-title">この言い訳を晒す</div>
        <div className="share-grid">
          <a className="share-btn x" href={xIntentUrl(excuse)} target="_blank" rel="noopener noreferrer">𝕏 でポスト</a>
          <button className="share-btn img" onClick={shareImage} disabled={busyImg}>{busyImg ? "生成中…" : "🖼 診断カード"}</button>
          <button className="share-btn other" onClick={nativeShare}>📤 その他</button>
          <button className="share-btn link" onClick={() => copy(shareUrl(excuse), "カプセルのリンクをコピーしました")}>🔗 リンク</button>
        </div>
        <p className="share-note">リンクを送ると、相手もガチャ演出つきで同じ言い訳を開封できます。</p>
      </div>

      <div className="again-row">
        <button className="pull-btn small" onClick={onAgain}><span className="pull-main">もう1回</span></button>
        <button className="pull-btn small ten" onClick={onTen}><span className="pull-main">10連</span></button>
      </div>
      <p className="disclaimer">※ 本アプリの言い訳はネタです。ご利用は自己責任で、ほどほどに。</p>
    </aside>
  );
}
