"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { PERSONAS, RARITIES, RARITY_META, SITUATIONS, TARGETS, DIALS, type PersonaId } from "@/lib/data";
import { dailyTopic, decodeExcuse, generateExcuse, type Excuse, type ExcuseInput } from "@/lib/engine";
import { randomSeed } from "@/lib/rng";
import { sfx, setMuted } from "@/lib/sound";
import { emptyStore, loadStore, rankOf, recordPull, saveStore, STORE_KEY, type Store } from "@/lib/storage";
import { DROP_SEC, OPEN_SEC, SPIN_SEC, type Phase } from "@/lib/timeline";
import ResultSheet from "./ResultSheet";
import Zukan from "./Zukan";

const Scene = dynamic(() => import("./Scene"), {
  ssr: false,
  loading: () => <div className="scene-loading"><span>ガチャ筐体を搬入中…</span></div>,
});

type Props = { fonts: { display: string; body: string } };

const best = (list: Excuse[]) =>
  list.reduce((a, b) => (RARITIES.indexOf(b.rarity) > RARITIES.indexOf(a.rarity) ? b : a), list[0]);

export default function App({ fonts }: Props) {
  const [situation, setSituation] = useState<string>("meeting");
  const [custom, setCustom] = useState("");
  const [target, setTarget] = useState<string>("boss");
  const [dial, setDial] = useState<0 | 1 | 2>(1);
  const [persona, setPersona] = useState<PersonaId>("runa");

  const [phase, setPhase] = useState<Phase>("idle");
  const [results, setResults] = useState<Excuse[]>([]);
  const [current, setCurrent] = useState<Excuse | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [bubble, setBubble] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const [hype, setHype] = useState<string | null>(null);
  const [store, setStore] = useState<Store>(emptyStore);
  const [zukanOpen, setZukanOpen] = useState(false);
  const [incoming, setIncoming] = useState<Excuse | null>(null);
  const [fromShare, setFromShare] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const timers = useRef<number[]>([]);
  const pendingRef = useRef<Excuse[]>([]);
  const toastTimer = useRef<number | undefined>(undefined);
  const flashTimer = useRef<number | undefined>(undefined);
  // 日付に依存するため、静的HTMLには含めずクライアントで決める
  const [topic, setTopic] = useState<ReturnType<typeof dailyTopic> | null>(null);
  const p = PERSONAS.find((x) => x.id === persona)!;
  const busy = phase === "spinning" || phase === "dropping" || phase === "opening";

  // 初期化：保存データ・共有リンク
  useEffect(() => {
    const s = loadStore();
    setStore(s);
    setMuted(s.muted);
    setTopic(dailyTopic());
    const code = new URLSearchParams(window.location.search).get("e");
    if (code) {
      const input = decodeExcuse(code);
      if (input) {
        const ex = generateExcuse(input);
        setIncoming(ex);
        setPersona(input.persona);
        setTarget(input.target);
        setDial(input.dial);
        if (SITUATIONS.some((x) => x.id === input.situation)) setSituation(input.situation);
        else { setSituation("custom"); setCustom(input.situation); }
      }
    }
  }, []);

  // 日本時間の日付が変わったらお題を更新
  useEffect(() => {
    const id = window.setInterval(() => {
      setTopic((t) => {
        const next = dailyTopic();
        return t && t.key === next.key ? t : next;
      });
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // 別タブで保存された内容を取り込む
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORE_KEY) setStore(loadStore());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  /** 保存済みの最新データに変更を適用してから保存する（他タブの進捗を消さない） */
  const updateStore = useCallback((fn: (s: Store) => Store) => {
    const next = fn(loadStore());
    saveStore(next);
    setStore(next);
    return next;
  }, []);

  // 待機中のひとこと
  useEffect(() => {
    if (phase !== "idle") return;
    setBubble(p.idle[0]);
    let i = 0;
    const id = window.setInterval(() => {
      i = (i + 1) % p.idle.length;
      setBubble(p.idle[i]);
    }, 7000);
    return () => window.clearInterval(id);
  }, [phase, p]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1800);
  }, []);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));

  const finish = useCallback((list: Excuse[]) => {
    clearTimers();
    const main = best(list);
    const lv = RARITY_META[main.rarity].lv;
    setPhase("revealed");
    setHype(null);
    setFlash(main.rarity);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 700);
    sfx.pop();
    sfx.fanfare(lv);
    setBubble(main.comment);
    setCurrent(main);
    setResults(list);
    timers.current.push(window.setTimeout(() => setShowResult(true), lv >= 3 ? 900 : 550));
    if (navigator.vibrate) navigator.vibrate(lv >= 3 ? [40, 60, 120] : 30);
  }, []);

  const runGacha = useCallback(
    (list: Excuse[], record: boolean) => {
      sfx.unlock();
      clearTimers();
      // スマホでは筐体が見える位置まで戻す
      if (window.innerWidth < 860 && window.scrollY > 0) window.scrollTo({ top: 0, behavior: "smooth" });
      pendingRef.current = list;
      const main = best(list);
      const lv = RARITY_META[main.rarity].lv;
      setShowResult(false);
      setCurrent(main);
      setResults(list);
      setPhase("spinning");
      setBubble(PERSONAS.find((x) => x.id === main.input.persona)!.pull[Math.floor(Math.random() * 3)]);
      sfx.ratchet();
      const spin = SPIN_SEC * 1000;
      const drop = DROP_SEC * 1000;
      const open = OPEN_SEC[main.rarity] * 1000;
      if (lv >= 3) at(spin * 0.55, () => setHype(main.rarity === "UR" ? "!?!?" : "!?"));
      at(spin, () => { setPhase("dropping"); sfx.drop(); });
      at(spin + drop, () => {
        setPhase("opening");
        if (lv >= 2) sfx.tension();
        if (main.rarity === "SSR") setHype("激アツ");
        if (main.rarity === "UR") setHype("虹色確定");
        if (main.rarity === "SR") setHype("チャンス");
      });
      at(spin + drop + open, () => finish(list));
      if (record) {
        updateStore((s) => {
          let next = s;
          // 履歴は新しい順に先頭へ積まれるので、10連の並び順を保つため逆順で記録する
          for (const ex of [...list].reverse()) next = recordPull(next, ex.cause.id, ex.rarity, ex.code, ex.texts.casual.split("\n")[0]);
          return next;
        });
      }
    },
    [finish, updateStore],
  );

  const currentInput = useCallback(
    (seed: number): ExcuseInput => ({
      seed,
      situation: situation === "custom" ? custom.trim() || "今日の予定" : situation,
      target,
      dial,
      persona,
    }),
    [situation, custom, target, dial, persona],
  );

  const pull = useCallback(
    (count: 1 | 10 = 1) => {
      if (busy) return;
      setFromShare(false);
      const list = Array.from({ length: count }, () => generateExcuse(currentInput(randomSeed())));
      runGacha(list, true);
    },
    [busy, currentInput, runGacha],
  );

  const skip = () => {
    if (busy) finish(pendingRef.current);
  };

  const openIncoming = () => {
    if (!incoming) return;
    setFromShare(true);
    runGacha([incoming], true);
    setIncoming(null);
    window.history.replaceState(null, "", window.location.pathname);
  };

  const replayFromCode = (code: string) => {
    const input = decodeExcuse(code);
    if (!input) return;
    const ex = generateExcuse(input);
    clearTimers();
    setHype(null);
    setZukanOpen(false);
    setFromShare(false);
    setCurrent(ex);
    setResults([ex]);
    setPhase("revealed");
    setBubble(ex.comment);
    setShowResult(true);
  };

  const toggleMute = () => {
    const next = updateStore((s) => ({ ...s, muted: !s.muted }));
    setMuted(next.muted);
  };

  const useTopic = () => {
    if (!topic) return;
    setSituation(topic.situation.id);
    setTarget(topic.target.id);
    sfx.click();
    showToast("今日のお題をセットしました");
  };

  // 結果を表示している間は、その結果を出した相棒を表示する
  const shownPersona = showResult && current ? current.input.persona : persona;
  const shownP = PERSONAS.find((x) => x.id === shownPersona)!;

  const mascotTalk = () => {
    sfx.click();
    const pool = phase === "revealed" && current ? [current.comment, ...shownP.idle] : shownP.idle;
    setBubble(pool[Math.floor(Math.random() * pool.length)]);
  };

  const zukanCount = Object.keys(store.zukan).length;

  return (
    <main className={`app ${showResult ? "has-result" : ""}`}>
      <div className="stage" onClick={skip}>
        <Scene
          sheetOpen={showResult}
          phase={phase}
          rarity={current?.rarity ?? null}
          persona={shownPersona}
          verdict={phase === "revealed" ? current?.verdict ?? null : null}
          bubble={bubble}
          onPull={() => pull(1)}
          onMascot={mascotTalk}
        />
        {flash && <div className={`flash flash-${flash}`} />}
        {hype && <div className={`hype hype-${current?.rarity}`} key={hype}>{hype}</div>}
        {busy && <div className="skip-hint">タップでスキップ</div>}
        {phase === "idle" && <div className="handle-hint">↓ ハンドルをクリックしても回せるよ</div>}
      </div>

      <header className="topbar">
        <div className="logo">
          <span className="logo-main">言い訳ガチャ</span>
          <span className="logo-sub">できない理由、3秒で製造。</span>
        </div>
        <div className="top-actions">
          <button className="chip-btn" onClick={() => setZukanOpen(true)} aria-label="言い訳図鑑">
            📖 図鑑 <b>{zukanCount}</b>
          </button>
          <button className="icon-btn" onClick={toggleMute} aria-label={store.muted ? "音をオンにする" : "音をミュートする"}>
            {store.muted ? "🔇" : "🔊"}
          </button>
        </div>
      </header>

      <section className="panel" aria-label="ガチャの設定">
        <button className="topic" onClick={useTopic} disabled={!topic}>
          <span className="topic-tag">今日のお題</span>
          <span className="topic-body">
            {topic ? `${topic.target.emoji} ${topic.target.label}に「${topic.situation.label}」を断る言い訳` : "　"}
          </span>
          <span className="topic-go">セット →</span>
        </button>

        <div className="field">
          <div className="field-label"><span className="num">1</span>何から逃げる？</div>
          <div className="chips">
            {SITUATIONS.map((s) => (
              <button key={s.id} className={`chip ${situation === s.id ? "on" : ""}`} onClick={() => { setSituation(s.id); sfx.click(); }}>
                {s.emoji} {s.label}
              </button>
            ))}
            <button className={`chip ${situation === "custom" ? "on" : ""}`} onClick={() => { setSituation("custom"); sfx.click(); }}>
              ✏️ 自由入力
            </button>
          </div>
          {situation === "custom" && (
            <input
              className="text-input"
              value={custom}
              maxLength={20}
              placeholder="例：町内会のゴミ拾い"
              onChange={(e) => setCustom(e.target.value)}
              autoFocus
            />
          )}
        </div>

        <div className="field">
          <div className="field-label"><span className="num">2</span>誰に言う？</div>
          <div className="chips">
            {TARGETS.map((t) => (
              <button key={t.id} className={`chip ${target === t.id ? "on" : ""}`} onClick={() => { setTarget(t.id); sfx.click(); }}>
                {t.emoji} {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <div className="field-label"><span className="num">3</span>盛りダイヤル</div>
          <div className="dial" role="radiogroup">
            {DIALS.map((d) => (
              <button
                key={d.id}
                role="radio"
                aria-checked={dial === d.id}
                className={`dial-btn dial-${d.id} ${dial === d.id ? "on" : ""}`}
                onClick={() => { setDial(d.id); sfx.click(); }}
              >
                <b>{d.label}</b>
                <small>{d.sub}</small>
              </button>
            ))}
          </div>
          <div className="rates">
            {RARITIES.map((r, i) => (
              <span key={r} className={`rate rate-${r}`}>
                {r} <b>{DIALS[dial].rates[i]}%</b>
              </span>
            ))}
          </div>
        </div>

        <div className="field">
          <div className="field-label"><span className="num">4</span>相棒をえらぶ</div>
          <div className="personas">
            {PERSONAS.map((x) => (
              <button
                key={x.id}
                className={`persona ${persona === x.id ? "on" : ""}`}
                style={{ ["--pc" as string]: x.color }}
                onClick={() => { setPersona(x.id); sfx.click(); }}
              >
                <span className="persona-dot" />
                <b>{x.name}</b>
                <small>{x.title}</small>
              </button>
            ))}
          </div>
        </div>

        <div className="pull-row">
          <button className="pull-btn" onClick={() => pull(1)} disabled={busy}>
            <span className="pull-main">ガチャを回す</span>
            <span className="pull-sub">1回</span>
          </button>
          <button className="pull-btn ten" onClick={() => pull(10)} disabled={busy}>
            <span className="pull-main">10連</span>
            <span className="pull-sub">SR以上の夢</span>
          </button>
        </div>
        <p className="rank">
          サボり段位：<b>{rankOf(store.pulls)}</b>（通算 {store.pulls} 回）
        </p>
      </section>

      {showResult && current && (
        <ResultSheet
          key={current.code + results.length}
          excuse={current}
          results={results}
          fromShare={fromShare}
          fonts={fonts}
          onSelect={(ex) => { setCurrent(ex); setBubble(ex.comment); }}
          onAgain={() => pull(1)}
          onTen={() => pull(10)}
          onClose={() => { setShowResult(false); setPhase("idle"); }}
          toast={showToast}
        />
      )}

      {incoming && (
        <div className="modal-backdrop">
          <div className="incoming">
            <div className="incoming-capsule" />
            <h2>言い訳カプセルが届きました</h2>
            <p>
              誰かが <b>{incoming.targetLabel}</b> への「{incoming.eventLabel}」の言い訳を引きました。
              <br />中身は開けてみるまでわかりません。
            </p>
            <button className="pull-btn" onClick={openIncoming}>
              <span className="pull-main">開封する</span>
            </button>
            <button className="link-btn" onClick={() => { setIncoming(null); window.history.replaceState(null, "", window.location.pathname); }}>
              自分で引く
            </button>
          </div>
        </div>
      )}

      {zukanOpen && <Zukan store={store} onClose={() => setZukanOpen(false)} onOpen={replayFromCode} />}

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
