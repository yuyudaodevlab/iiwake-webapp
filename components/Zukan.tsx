"use client";

import { CAUSES, RARITIES, RARITY_META, type Level } from "@/lib/data";
import { rankOf, type Store } from "@/lib/storage";

const LEVEL_NAME: Record<Level, string> = { 1: "現実的", 2: "ちょい盛り", 3: "ネタ", 4: "伝説" };

export default function Zukan({ store, onClose, onOpen }: { store: Store; onClose: () => void; onOpen: (code: string) => void }) {
  const total = CAUSES.length;
  const got = Object.keys(store.zukan).length;
  const pct = Math.round((got / total) * 100);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="zukan" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="言い訳図鑑">
        <button className="sheet-close" onClick={onClose} aria-label="閉じる">×</button>
        <h2>言い訳図鑑</h2>
        <div className="zukan-stats">
          <div className="zukan-progress">
            <div className="zukan-progress-bar" style={{ width: `${pct}%` }} />
            <span>{got} / {total}（{pct}%）</span>
          </div>
          <div className="zukan-meta">
            <span>段位：<b>{rankOf(store.pulls)}</b></span>
            <span>通算 <b>{store.pulls}</b> 回</span>
          </div>
          <div className="rates">
            {RARITIES.map((r) => (
              <span key={r} className={`rate rate-${r}`}>{r} <b>{store.rarityCount[r] ?? 0}</b></span>
            ))}
          </div>
        </div>

        {([1, 2, 3, 4] as Level[]).map((lv) => (
          <section key={lv} className="zukan-sec">
            <h3>Lv.{lv} {LEVEL_NAME[lv]}</h3>
            <div className="zukan-grid">
              {CAUSES.filter((c) => c.lv === lv).map((c) => {
                const r = store.zukan[c.id];
                return (
                  <div key={c.id} className={`zukan-cell ${r ? "got" : ""}`} style={r ? { ["--rc" as string]: RARITY_META[r].color } : undefined}>
                    {r ? (
                      <>
                        <span className="zukan-r">{r}</span>
                        <span className="zukan-t">{c.t}</span>
                      </>
                    ) : (
                      <span className="zukan-lock">？？？</span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        {store.history.length > 0 && (
          <section className="zukan-sec">
            <h3>最近引いた言い訳</h3>
            <ul className="history">
              {store.history.map((h) => (
                <li key={h.code + h.at}>
                  <button onClick={() => onOpen(h.code)}>
                    <span className={`rate rate-${h.rarity}`}>{h.rarity}</span>
                    <span className="history-text">{h.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
