# 杏さんへ　にゃんじゃら！ CPU試遊版

Diorama 版 3143850160b9d9136353b846d5021b7a2385b5fa から分岐。ゲーム配信に使うのは public/ 内のファイルだけです。Python、Firebase、API、環境変数、ビルドは不要です。ルートに残る以前の実験用サーバー等は使用しません。

## Vercel への固定デプロイ

納品メッセージにある40桁の SHA を使用します。既存の本番プロジェクトとリンクしていない新しいディレクトリから実行してください。

```sh
git clone --branch playtest/nyan-jara-cpu-vercel --single-branch https://github.com/anmilited/ann-donjara.git mint-cpu-review
cd mint-cpu-review
git switch --detach <納品SHA>
git rev-parse HEAD
```

表示された値が納品 SHA と一致することを確認し、以下を実行してください。展開先には固定コミットの公開ファイルと Vercel 設定だけが入ります。

```sh
mkdir ../mint-cpu-deploy
git archive HEAD public vercel.json | tar -x -C ../mint-cpu-deploy
cd ../mint-cpu-deploy
npx vercel login
npx vercel deploy
```

- 既存プロジェクトへのリンクは No。新規試遊専用プロジェクトを作成し、ディレクトリは ./、Framework は Other、Build Command と Install Command は空、Output Directory は public。独自ドメインの設定は不要です。
- 発行されたデプロイ固有 URL をスマホで開きます。Vercel の認証画面が出たら、その試遊プロジェクトで閲覧権限を付与するか、対象デプロイの Share から試遊者向けの共有リンクを発行してください。noindex はアクセス制限ではありません。
- 同梱 ZIP を使う場合は展開先の vercel.json がある場所で上記の npx コマンドを実行できます。
- 前回の実験ブランチや main をマージしたり、既存の本番プロジェクトへデプロイしたりする必要はありません。

## 試遊

「すぐ遊ぶ」は初期設定で自分とCPU3人。人数、局数、ポンなどは「CPU戦の設定」で変更できます。音は最初のタップで有効になります。猫をなでると音とハートが出ます。捨て牌は上部の「捨て牌」で拡大できます。

初回のファイル取得には通信が必要です。対局はタブのメモリ内で完結します。再読み込み、タブを閉じる操作、退出で対局は終了します。対人戦、観戦、ポータル、ランキング、データ保存はありません。

## ローカル検証

リポジトリのルートで `python3 -m http.server 3032 --bind 127.0.0.1 --directory public` を実行して静的配信します。別のシェルで `node tests/rounds.mjs` と `python3 tests/browser.py` を実行します。後者は Python Playwright と /usr/bin/chromium を使用します。
