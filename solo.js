import { el, createTable } from "./table.js";
import { play, cue } from "./music.js";
import { E } from "./engine.js?v=12";
const $ = (id) => document.getElementById(id);

const uid = "player";
const names = [
  "あずき",
  "ミルク",
  "きなこ",
  "モカ",
  "ちゃい",
  "ラテ",
  "こむぎ",
];
let state,
  view,
  priv,
  timer,
  selected = -1,
  roundId = 0;
let audio = null,
  muted = false;
function unlock() {
  if (muted) return;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    audio ||= new C();
    play(audio);
    if (audio.state !== "running") audio.resume().catch(() => {});
  } catch {}
}
document.addEventListener("pointerdown", unlock, { passive: true });
document.addEventListener("keydown", unlock);
let epoch = 0;
function cancelSounds() {
  epoch++;
}
function sound(type, own = false, delay = 0) {
  if (muted) return;
  const e = epoch;
  setTimeout(() => {
    if (e !== epoch || muted) return;
    cue(type, own, 0);
  }, delay * 1000);
}
function soundLabel() {
  $("sound").textContent = muted ? "音 OFF" : "音 ON";
  $("sound").setAttribute("aria-pressed", String(!muted));
}

$("sound").onclick = () => {
  muted = !muted;
  soundLabel();
  if (muted) {
    cancelSounds();
    audio?.suspend().catch(() => {});
  } else {
    unlock();
    sound("turn", true);
  }
};
soundLabel();
function settings() {
  return {
    size: +$("size").value,
    rounds: +$("rounds").value,
    points: Math.min(10000, Math.max(10, +$("points").value || 100)),
    seconds: +$("seconds").value,
    cpu: true,
    pon: $("ponSetting").value === "on",
  };
}

const table = createTable(sound, (i) => {
  selected = i;
  render();
});
const { inspect } = table;
function render() {
  const ponEnabled = view.settings.pon;
  $("pon").hidden = !ponEnabled;
  table.draw({ view, priv, uid, host: true, room: roundId, selected });
}

// One local player. Advance the same engine directly, with no remote clock or storage.
function redraw(fresh = false) {
  clearTimeout(timer);
  selected = -1;
  view = E.publicView(state);
  priv = E.privateView(state, uid);
  if (view.phase === "end") inspect(false);
  render();
  const events = view.events;
  if (fresh) sound("shuffle");
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
    requestAnimationFrame(() => {
      $("hand")
        .querySelector(".drawn")
        ?.animate(
          [
            { transform: "translateY(-20px)", opacity: 0.3 },
            { transform: "translateY(0)" },
          ],
          300,
        );
    });
  let offset = fresh ? 0.65 : 0;
  for (const e of events) {
    sound(e.type, e.id === uid, offset);
    offset += ["pon", "riichi", "ron", "tsumo"].includes(e.type) ? 0.55 : 0.17;
  }
  if (view.phase === "end" && view.result?.winner)
    sound("score", false, offset + 0.15);

  if (priv.canPon || priv.canRon) sound("offer");
  schedule();
}

function schedule() {
  if (!state || state.phase === "end") return;
  const cpu = state.phase === "turn" && state.players[state.turn].cpu;
  if (!cpu && !state.deadline) return;
  const delay = cpu
    ? 950
    : Math.max(0, Math.min(500, state.deadline - Date.now()));
  timer = setTimeout(() => {
    if (E.tick(state)) redraw();
    else {
      table.renderInfo(view);
      schedule();
    }
  }, delay);
}

function begin(next = false) {
  unlock();
  cancelSounds();
  const options = next ? state.settings : settings();
  const players = next
    ? state.players
    : [
        { id: uid, name: $("name").value.trim() || "みりこ", cpu: false },
        ...names
          .slice(0, options.size - 1)
          .map((name, i) => ({ id: "cpu" + i, name, cpu: true })),
      ];
  const old = next && state.round < options.rounds ? state : null;
  state = E.start(players, options, old);
  roundId++;
  $("setup").open = false;
  $("entry").hidden = true;
  $("room").hidden = $("game").hidden = false;
  document.body.classList.add("playing");
  redraw(true);
}

function leave() {
  clearTimeout(timer);
  cancelSounds();
  inspect(false);
  $("rulesMenu").open = false;
  $("game")
    .querySelectorAll(".burst")
    .forEach((e) => e.remove());
  state = view = priv = null;
  document.body.classList.remove("playing");
  $("room").hidden = $("game").hidden = true;
  $("entry").hidden = false;
}
for (let i = 2; i <= 8; i++)
  $("size").append(new Option(i + "人", i, i === 4, i === 4));
for (const r of E.roles)
  $("roles").append(
    el("p", r.name + "：" + r.points + "点 ／ " + r.description),
  );
$("roles").append(
  el(
    "p",
    "リーチ：宣言後にロンまたはツモで上がると +" +
      E.RIICHI_BONUS +
      "点。完全自力と重複します。",
  ),
);
$("roles").append(
  el(
    "p",
    "完全自力：ポンせずツモで上がると +10点。全役に頭2枚＋3枚組×3が必要です。",
  ),
);

$("quick").onclick = $("create").onclick = () => begin();
$("leave").onclick = leave;
$("next").onclick = () => begin(true);
for (const type of ["discard", "riichi", "tsumo", "ron", "pon", "pass"]) {
  $(type).onclick = () => {
    if (E.move(state, uid, { seq: view.seq, type, index: selected })) redraw();
  };
}
