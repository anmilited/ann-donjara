// Watch links must never initialize the game, room, or ranking machinery.
const params = new URL(location.href).searchParams;
// Only the existing Pages site can use Firebase and the portal. Other hosts are CPU-only.
const production =
  location.origin === "https://anmilited.github.io" &&
  /^\/ann-donjara\/(index\.html)?$/.test(location.pathname);
const watching = params.has("watch") || params.has("host");
if (!production || (!watching && params.get("solo") === "1")) {
  document
    .querySelectorAll(
      ".online-only,#lobby,#liveToggle,#share,#liveState,.rules-panel .credit",
    )
    .forEach((e) => e.remove());
  document.querySelector("#setup summary").textContent = "CPU戦の設定";
  document.querySelector("#setup h3").textContent = "対局設定";
  document.querySelector("#portalState").textContent =
    "CPU専用 ・ 対局データは保存されません";
  document.querySelector("#status").textContent = "CPU試遊版";
  const start = document.createElement("button");
  start.id = "create";
  start.textContent = "この設定で遊ぶ";
  document.querySelector("#setup").append(start);
  await import("./solo.js");
  document.querySelector("#quick").disabled = false;
} else if (watching) {
  try {
    await import("./spectate-view.js?v=16");
  } catch {
    const main = document.querySelector("main"),
      p = document.createElement("p"),
      a = document.createElement("a");
    p.textContent = "観戦画面を読み込めませんでした。";
    a.href = "https://anmilited.github.io/nyan-portal/";
    a.textContent = "観戦広場へ戻る";
    main.replaceChildren(p, a);
  }
} else {
  try {
    await import("./app.js?v=mint2");
  } catch (err) {
    console.error(err);
    document.querySelector("#status").textContent = "接続失敗";
  }
  if (document.querySelector("#quick").disabled) {
    const link = document.createElement("a");
    link.href = "?solo=1";
    link.textContent = "通信なしでCPU戦を遊ぶ（記録なし）";
    document.querySelector("#portalState").after(link);
  }
}
