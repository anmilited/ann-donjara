# Ann-DonJara ～どうぶつ大集合～
初期ベータ v0.1。2〜8席、CPU補充、匿名認証、招待URL、観戦、リーチ・ツモ・ロン、役判定、得点、スマホ縦横・PC向けレスポンシブUI。

## 公開手順
1. Firebase Console > Authentication > ログイン方法で匿名を有効化。
2. Realtime Database > ルールに database.rules.json の全文を貼り、公開。
3. GitHub Settings > Pages > Deploy from a branch > main / (root) > Save。
4. https://anmilited.github.io/ann-donjara/ を開き、接続済みを確認。別端末で部屋を作成・参加し、対戦を検証。
5. Firebase側でドメインエラーが出る場合、Authentication > Settings > Authorized domains に anmilited.github.io を追加。

## ルール
通常8枚、ツモ後9枚。役は engine.js 内で定義。万能牌は任意の牌として評価。最高得点役のみ採用。同時ロンは捨てた人から近い順。ロンは放銃者払い、ツモは他全員で均等負担（端数は順番で配分）。制限時間なしでもロン確認は12秒。牌は82/102/122枚。リーチ後はツモ切り。

## 注意
身内向けホスト権威方式。ホストは山牌・全手牌を管理するため信頼が必要。通常の参加者の手牌は本人とホストのみ読み取り可能。ホストがブラウザを閉じると進行が止まり、同一ブラウザの匿名UIDで再参加すると復帰を試みる。ホスト移譲、厳密な同時入室制御、部屋の自動削除、効果音、強固な不正対策は未実装。実機通信・Firebaseルール・ブラウザ表示は未検証。公開前に身内でテストすること。動物画像は tiles.js のSVGデータを変更可能。ゲーム内編集画面は未実装。
