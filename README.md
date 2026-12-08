# 資産プラン

個人の資産、収支、これからの生活設計を一つの画面で見るためのアプリです。Phase 1 では、いまの資産と毎月の収支を記録し、グラフで確認できます。将来シミュレーションと家計の改善提案は、画面に「未実装」と出します。数字は作りません。

データの置き場所は、開いているブラウザの中だけです。サーバにも、外部の API にも送りません。

## 動かし方

```bash
npm install
npm run dev
```

表示された URL を開きます。初回は「サンプルで試す」か「空ではじめる」を選びます。

```bash
npm test
npm run build
npm run preview
```

`npm run build` は型チェックのあと `dist` を作ります。

## 仕様

実装の基準は [docs/SPEC.md](docs/SPEC.md) です。画面、データ、集計、Phase 2 以降の計算、テストの範囲をそこに書いています。

## Vercel

STRING LAB と同じ、環境変数のない Vite の静的アプリです。画面遷移は `#/home` のようなハッシュなので、リライト用の設定ファイルは不要です。

このフォルダをリポジトリのルートにする場合:

- Root Directory: `./`
- Framework Preset: Vite
- Build Command: `npm run build`
- Output Directory: `dist`
- 環境変数: なし

`mypro` 全体がリポジトリの場合は、Root Directory だけ `asset` にします。他は同じです。

デプロイ用の Git リポジトリ作成と Vercel への登録は、このプロトタイプの作業には含めていません。
