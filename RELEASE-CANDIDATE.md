# 杏さんへ　HNN CREATIVE EVOLUTION 002 リリース候補

ブランチは release/hnn-002-mint-cafe-rc です。承認までは main にマージせず、GitHub Pages の公開元も変更しないでください。

## 安全な最終試遊
1. 報告したコミットの配信用 ZIP を展開します。Git から取得する場合はレビュー用の新しいフォルダで次を実行し、HEAD が報告の SHA と完全一致することを確認します。

```sh
git clone --single-branch --branch release/hnn-002-mint-cafe-rc https://github.com/anmilited/ann-donjara.git mint-rc
cd mint-rc
git switch --detach <報告のSHA>
git rev-parse HEAD
```

2. スマホ試遊には配信用 ZIP の index.html があるディレクトリで `npx vercel deploy` を実行します。既存プロジェクトとリンクせず試遊専用プロジェクトを使い、Other、ルート ./、ビルド・インストールコマンドなし、出力はルートです。固定デプロイのURLを試遊者に共有します。PCなら同じ場所で `python3 -m http.server 3040 --bind 127.0.0.1` を実行し、同じPCのブラウザでポート3040を開きます。
3. 「CPU試遊版」を確認して「すぐ遊ぶ」。縦横切替、猫へのタップ、音の切替、捨て牌一覧、ポン、リーチ、決着と再戦をご確認ください。設定は「CPU戦の設定」から変更できます。再読み込みで試遊は終了します。

## 接続の境界
- boot.js は https://anmilited.github.io/ann-donjara/ とその index.html のみ正式接続を有効化します。独自ドメイン等へ移す場合は判定を再確認してください。他の配信先では実験用ID、ランキング送信、保存、対戦認証、実ポータルへの接続はありません。任意のクエリで本番モードを有効化する機能はありません。
- 正式接続の「すぐ遊ぶ」は既存の部屋にCPUを補充する対戦で、従来のランキング条件を適用します。正式サイトの ?solo=1 は記録なしのCPU戦です。観戦専用リンクを優先します。
- 既存の通信版8、Firebase設定、database.rules.json、engine.js、ポータル・観戦・保存モジュールを継承します。データ移行は不要です。既存のホスト進行方式とその制約も継続します。

## 独立検証
リポジトリのルートから実行します。テストには Node 24、Python 3.12、Playwright と /usr/bin/chromium を使用しました。配信は上記の3040番で続けてください。

```sh
node tests/rounds.mjs
python3 tests/solo.py
```

通信試験専用の依存関係はリポジトリ外に置きます。以下は同じシェルで実行してください。

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" --ignore-scripts --no-fund --no-audit firebase-server@1.1.0 firebase@8.10.1
npm pack firebase@13.4.0 --pack-destination "$deps"
tar xf "$deps/firebase-13.4.0.tgz" -C "$deps" package/firebase-app.js package/firebase-database.js
NODE_PATH="$deps/node_modules" node tests/server.cjs &
server_pid=$!
FIREBASE_BROWSER_SDK="$deps/package" python3 tests/online.py
kill "$server_pid"
```

- tests/online.py は使い捨てブラウザで boot.js の配信先判定をテスト内だけで置き換え、ネットワークを遮断して公式Web SDKとローカルのFirebase互換サーバー（127.0.0.1:5499）を接続します。サーバー内部用の旧SDKはテスト専用です。クライアントSDKは正式版と同じ13.4.0です。
- 匿名認証とポータルSDKはテスト用応答です。互換サーバーの制約により get は単発の onValue に置き換え、onDisconnect は登録成功の模擬応答を返します。実際の切断処理、Googleの認証、実ポータルの権限と集計、公式エミュレーター上のルール評価を保証する試験ではありません。
- 実機でのSafari/Chrome確認、隔離された検証用プロジェクトが利用できる場合の匿名認証、回線断、観戦公開解除、ランキング再送をレビュー項目としてください。実際のプレイヤーのデータで検証しないでください。

## 承認後のみ
杏さんの独立レビューとみりこさんの最終試遊の承認後、対象SHAを再確認して統合します。従来の Pages の main / (root) 設定を維持します。追加の常駐サーバー、Vercel、ビルド、Firebaseルール再公開は不要です。既存の部屋で異なる画面バージョンを混在させず、全員が再読み込みして新規ルームを作ることを推奨します。
