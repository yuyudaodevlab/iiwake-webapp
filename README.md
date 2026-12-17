# 言い訳ガチャ（iiwake-webapp）

暇だから作った、「できない言い訳」を考えるサイト。

3D のガチャ筐体のハンドルを回すと、上司・恋人・先生などへの言い訳がカプセルで出てきます。
**Next.js（静的エクスポート）＋ Three.js（React Three Fiber）** で作っており、サーバーも AI API も使わないので GitHub Pages でそのまま動きます。

## 遊び方とギミック

| ギミック | 内容 |
| --- | --- |
| 🎰 3D ガチャ筐体 | ハンドル（3D 上をクリックするか、ボタン）を回すと、筐体が揺れてカプセルが排出され、手前に飛んできて割れる |
| 🌈 レア度 N〜UR | レア度は「現実的 → ちょい盛り → ネタ → 伝説級」の盛り具合に対応。SSR 以上は「激アツ」「虹色確定」演出、カメラの揺れ、光の柱つき |
| ⬆️ 昇格演出 | 落ちてくる時は 1 ランク下の色で、開封直前に本当の色に化ける（SR → SSR など） |
| 🎛 盛りダイヤル | 実用／バランス／暴走で排出率が変わる。「実用」はほぼ本当に使える言い訳だけが出る |
| 🧑‍🤝‍🧑 相棒キャラ | 毒舌ギャル「ルナ」、サボりの神「ダラ様」、執事「セバス」。3D で目線がカーソルを追い、結果に応じてリアクションして吹き出しでコメントする |
| ✍️ 3 つの文体 | 同じ言い訳を「敬語」「タメ口」「LINE風（絵文字つき）」に切り替えられる |
| 📊 判定 | 信じられ度・笑える度・失礼度の 3 軸と、相手の厳しさを考慮した成功率。判定はハンコ（受理／審議中／却下／伝説）で押される |
| 💬 ツッコミ予測 | 相手が返してきそうなツッコミと、その切り返し方まで表示 |
| 🔈 読み上げ | Web Speech API で、相棒ごとに声の高さを変えて読み上げる |
| 🔟 10連ガチャ | 10 個まとめて引いて「SSR×2」などの結果を一覧表示 |
| 📖 言い訳図鑑 | 引いた言い訳をコレクション（localStorage）。コンプ率・サボり段位・履歴つき |
| 📅 今日のお題 | 日本時間の日付で全員共通のお題が決まる（#今日の言い訳） |
| 📤 拡散 | X でポスト、LINE に本文をそのまま送る、1080×1350 の「診断カード」画像を生成してシェア・保存 |
| 📩 カプセル共有リンク | シェアされた URL を開くと「言い訳カプセルが届きました」と表示され、受け取った側も同じガチャ演出で開封できる（URL の乱数シードから同じ言い訳を再現するので、サーバー不要） |

効果音はすべて WebAudio で合成しているので、音声ファイルなどの外部アセットはありません。

## 技術構成

- Next.js 16（App Router, `output: "export"`）
- React 19 / TypeScript
- three.js + @react-three/fiber + @react-three/drei + @react-three/postprocessing（Bloom）
- フォント: Dela Gothic One / M PLUS Rounded 1c（`next/font` でビルド時にセルフホスト）

```
app/            レイアウト・ページ・グローバル CSS
components/
  App.tsx         画面全体の状態管理とガチャのタイムライン
  Scene.tsx       3D シーン（筐体・カプセル・パーティクル・相棒・カメラ）
  ResultSheet.tsx 結果表示（判定・シェア）
  Zukan.tsx       言い訳図鑑
lib/
  data.ts         言い訳の素材・相手・相棒・排出率
  engine.ts       シード付き言い訳生成、共有コードのエンコード／デコード
  share.ts        シェア URL・診断カード画像（Canvas）
  sound.ts        WebAudio 効果音
  storage.ts      図鑑・履歴（localStorage）
public/og.png   OGP 画像
```

## ローカルで動かす

```bash
npm install
```

```bash
npm run dev
```

http://localhost:3000 を開きます。

静的ファイルの書き出しは次のとおりです（`out/` に出力）。

```bash
npm run build
```

## GitHub Pages へのデプロイ

`.github/workflows/nextjs.yml` が、`main` への push をきっかけに自動でビルドしてデプロイします。

1. リポジトリの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** にする
2. `main` に push する（Actions タブから手動で実行することもできます）

- **ベースパス**：プロジェクトページ（`https://<user>.github.io/<repo>/`）用のベースパスは、`actions/configure-pages` が設定します。
- **シェア用リンク**：開いているページの URL から作るので、ビルド時の設定は不要です。
- **OGP 画像の絶対 URL**：`NEXT_PUBLIC_SITE_URL` があればその値を使います。なければ、GitHub Actions が設定する `GITHUB_REPOSITORY` から自動で組み立てます。

---

※ 言い訳はすべてネタです。ご利用は自己責任で、ほどほどに。
