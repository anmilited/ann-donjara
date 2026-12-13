import { el, createTable } from "./table.js";
import { play, cue } from "./music.js";
import { createGameProfiles } from "./cloud-profile-preview.mjs";
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  signInAnonymously,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getDatabase,
  ref,
  set,
  get,
  update,
  onValue,
  runTransaction,
  serverTimestamp,
  onDisconnect,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";
import {
  makePublicFrame,
  canPublish,
  createBroadcastLink,
} from "./spectate-link.js?v=16";
import { createRankingLink } from "./portal-link.js?v=15";
import { E } from "./engine.js?v=12";
const app = initializeApp({
  apiKey: "AIzaSyA-oO5UPEsZ42XEBNId-aBWpWr53anAoXI",
  authDomain: "ann-donjara.firebaseapp.com",
  databaseURL:
    "https://ann-donjara-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "ann-donjara",
  appId: "1:520246004216:web:c4f50425f8588d8a612e0d",
});
const auth = getAuth(app),
  db = getDatabase(app),
  $ = (id) => document.getElementById(id);
let uid,
  room,
  meta,
  members = {},
  view,
  priv,
  state,
  selected = -1,
  unsubs = [],
  busy = false,
  timer,
  host = false,
  commands = {},
  pendingClaim = null;
const portalLink = createRankingLink({
  loadSDK: () =>
    import("https://anmilited.github.io/nyan-portal/portal-sdk.js"),
  storage: localStorage,
  onProfile: (p, mode) => {
    const input = $("name");
    if (p) {
      input.value = p.nickname;
      input.readOnly = true;
      $("portalState").textContent = "共通ID連携済み： " + p.nickname;
    } else {
      if (input.readOnly)
        input.value = localStorage.getItem("donjara-name") || "";
      input.readOnly = false;
      $("portalState").textContent =
        mode === "error"
          ? "ポータル接続未確認（ゲストで遊べます）"
          : "ゲストプレイ（ランキング対象外）";
    }
    liveProfileChanged(p, mode);
    if (cloud && (p || mode === "guest")) {
      cloud.bind(p?.uid || null);
      if (!p) {
        muted = localStorage.getItem("donjara-muted") === "1";
        soundLabel();
      }
    }
  },
  onStatus: (s) => {
    const e = $("portalResult");
    if (e) e.textContent = s;
  },
});

let liveConsent = false,
  liveConsentReady = false,
  liveConsentOwner = null,
  liveScope = 0,
  liveStatus = "off",
  liveHeartbeat = 0,
  liveConnected = false;
const liveBindingKey = (id) => "nyanjara.live.owner." + id;
let liveBindings = new Map();
function bindLiveOwner(id, owner) {
  liveBindings.set(id, owner || null);
  try {
    localStorage.setItem(liveBindingKey(id), JSON.stringify(owner || null));
  } catch {}
}
function getLiveOwner(id) {
  if (liveBindings.has(id)) return liveBindings.get(id);
  try {
    return JSON.parse(localStorage.getItem(liveBindingKey(id)) || "null");
  } catch {
    return null;
  }
}
async function loadLivePublisher() {
  const sdk = await import(
    "https://anmilited.github.io/nyan-portal/spectate-sdk.js"
  );
  return {
    startBroadcast: (args) =>
      new Promise((resolve, reject) => {
        // The room has one host; lock also excludes duplicate host tabs on this origin.
        if (!navigator.locks) {
          reject(Error("LIVE_LOCK_UNAVAILABLE"));
          return;
        }
        const lockName = "nyanjara-live-" + room;
        navigator.locks
          .request(lockName, { ifAvailable: true }, async (lock) => {
            if (!lock) {
              reject(Error("LIVE_ALREADY_OPEN"));
              return;
            }
            try {
              const b = await sdk.startBroadcast(args);
              if (!b) {
                resolve(null);
                return;
              }
              let release;
              const hold = new Promise((r) => (release = r));
              let stopping;
              resolve({
                ...b,
                stop: () =>
                  stopping ||
                  (stopping = (async () => {
                    try {
                      await b.stop();
                    } finally {
                      release();
                    }
                  })()),
              });
              await hold;
            } catch (e) {
              reject(e);
            }
          })
          .catch(reject);
      }),
  };
}
const liveLink = createBroadcastLink({
  loadSDK: loadLivePublisher,
  onStatus: (s) => {
    liveStatus = s;
    paintLive();
  },
});
function paintLive() {
  const b = $("liveToggle"),
    status = $("liveState");
  if (!b || !status) return;
  const eligible =
    !!room &&
    !!portalLink.profile &&
    !!members[uid] &&
    !members[uid].spectator &&
    (!view || view.players.some((p) => p.id === uid && !p.cpu));
  b.disabled = !eligible || !liveConsentReady;
  b.textContent = liveConsent ? "公開 ON" : "公開 OFF";
  b.setAttribute("aria-pressed", String(liveConsent));
  const msg = !eligible
    ? "公開には登録済みプレイヤーとしての参加が必要です。"
    : !liveConsentReady
      ? "公開設定の通信を確認中"
      : !liveConsent
        ? "観戦公開はOFFです"
        : !view
          ? "公開許可済み・対局開始待ち"
          : !host
            ? "公開許可済み・ホストと全員の同意待ち"
            : liveStatus === "live"
              ? "観戦広場に公開中"
              : liveStatus === "starting"
                ? "公開準備中"
                : liveStatus === "error"
                  ? "公開接続未確認・再試行中"
                  : view.phase === "end" && view.round === view.settings.rounds
                    ? "対局終了・公開停止"
                    : !getLiveOwner(view.matchId)
                      ? "次の対局開始時から公開可能"
                      : "全員の公開同意待ち";
  status.textContent = msg;
  b.title = msg;
}
function syncLive() {
  try {
    const p = portalLink.profile,
      owner = view?.matchId ? getLiveOwner(view.matchId) : null;
    if (
      !liveConnected ||
      !canPublish({
        host,
        view,
        commands,
        uid,
        consent: liveConsent,
        playerUid: p?.uid,
        matchOwner: owner,
      })
    ) {
      void liveLink.stop();
      paintLive();
      return;
    }
    const frame = makePublicFrame(view),
      humans = frame.players.filter((x) => !x.cpu).length;
    void liveLink.sync({
      key: view.matchId + "-" + owner,
      playerUid: owner,
      mode:
        humans === 1
          ? "CPU戦"
          : frame.players.some((x) => x.cpu)
            ? "オンライン＋CPU"
            : "オンライン対戦",
      detail:
        "第" +
        frame.round +
        "/" +
        frame.rounds +
        "局・" +
        frame.players.length +
        "人",
      frame,
    });
    paintLive();
  } catch {
    void liveLink.stop();
    paintLive();
  }
}
function revokeLive() {
  liveConsent = false;
  liveConsentOwner = null;
  void liveLink.stop();
  paintLive();
  if (room) {
    const target = path("commands/" + uid);
    update(target, { liveConsent: false, liveAt: 0 }).catch(() => {});
  }
}
function liveProfileChanged(p, mode) {
  if (!room) return;
  if (liveConsent && (mode === "error" || p?.uid !== liveConsentOwner))
    revokeLive();
  if (host && view?.matchId && mode !== "error") {
    const owner = getLiveOwner(view.matchId);
    if (owner && owner !== p?.uid) bindLiveOwner(view.matchId, null);
  }
  syncLive();
}
function setupLiveConsent() {
  const scope = ++liveScope,
    target = path("commands/" + uid);
  liveConsent = false;
  liveConsentOwner = null;
  liveConsentReady = false;
  liveConnected = false;
  paintLive();
  let connEpoch = 0;
  // Existing command rule requires these three fields; consent is auxiliary, never a move.
  const initial = update(target, {
    type: "spectate",
    seq: -1,
    index: -1,
    liveConsent: false,
    liveAt: 0,
  }).then(
    () => true,
    () => false,
  );
  unsubs.push(
    onValue(ref(db, ".info/connected"), (snap) => {
      const e = ++connEpoch;
      liveConnected = !!snap.val();
      liveConsentReady = false;
      if (!liveConnected) {
        liveConsent = false;
        liveConsentOwner = null;
        syncLive();
        return;
      }
      (async () => {
        try {
          if (!(await initial) || scope !== liveScope || e !== connEpoch)
            return;
          await onDisconnect(target).update({ liveConsent: false, liveAt: 0 });
          if (scope !== liveScope || e !== connEpoch) return;
          await update(target, { liveConsent: false, liveAt: 0 });
          if (scope !== liveScope || e !== connEpoch) return;
          liveConsentReady = true;
          paintLive();
        } catch {
          if (scope === liveScope && e === connEpoch) {
            liveConsentReady = false;
            paintLive();
          }
        }
      })();
    }),
  );
  liveHeartbeat = Date.now();
}
async function toggleLive() {
  if (liveConsent) {
    revokeLive();
    return;
  }
  const p = portalLink.profile;
  if (
    !room ||
    !p ||
    !liveConsentReady ||
    !members[uid] ||
    members[uid].spectator ||
    (view && !view.players.some((x) => x.id === uid && !x.cpu))
  )
    return;
  const scope = liveScope,
    target = path("commands/" + uid);
  liveConsent = true;
  liveConsentOwner = p.uid;
  liveHeartbeat = Date.now();
  paintLive();
  try {
    await update(target, { liveConsent: true, liveAt: serverTimestamp() });
    if (scope === liveScope) syncLive();
  } catch {
    if (scope === liveScope) revokeLive();
  }
}
function liveTick() {
  if (liveConsent && liveConsentReady && Date.now() - liveHeartbeat >= 15000) {
    liveHeartbeat = Date.now();
    const scope = liveScope;
    update(path("commands/" + uid), {
      liveConsent: true,
      liveAt: serverTimestamp(),
    }).catch(() => {
      if (scope === liveScope) revokeLive();
    });
  }
  if (host) syncLive();
}
$("liveToggle").onclick = () => void toggleLive();
window.addEventListener("pagehide", () => {
  if (room) revokeLive();
});

const error = (e) => {
  $("error").textContent = e?.message || String(e);
};
const safe = (fn) => async () => {
  try {
    $("error").textContent = "";
    await fn();
  } catch (e) {
    error(e);
  }
};
const path = (p = "") => ref(db, "rooms/" + room + (p ? "/" + p : ""));
let audio = null,
  muted = localStorage.getItem("donjara-muted") === "1";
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
const cloud = createGameProfiles({
  game: "jara",
  anchor: $("portalState").parentElement,
  apply: (slot, v, owner) => {
    if (owner && slot === "settings" && !room) {
      muted = v.muted;
      soundLabel();
      if (muted) {
        cancelSounds();
        if (audio) audio.suspend().catch(() => {});
      }
    }
  },
});
$("sound").onclick = () => {
  muted = !muted;
  if (cloud && portalLink.profile) {
    if (!cloud.set("settings", portalLink.profile.uid, { muted }))
      $("portalState").textContent = "音設定の保存に失敗";
  } else localStorage.setItem("donjara-muted", muted ? "1" : "0");
  soundLabel();
  if (muted) {
    cancelSounds();
    if (audio) audio.suspend().catch(() => {});
  } else {
    unlock();
    if (audio)
      audio
        .resume()
        .then(() => sound("turn", true))
        .catch(() => {});
  }
};
soundLabel();
function name() {
  const n = $("name").value.trim();
  if (!n) throw Error("ニックネームを入力してね");
  if (!portalLink.profile) localStorage.setItem("donjara-name", n);
  return n;
}
function watch(p, fn) {
  unsubs.push(onValue(path(p), (s) => fn(s.val()), error));
}
function settings() {
  return {
    size: +$("size").value,
    rounds: +$("rounds").value,
    points: Math.min(10000, Math.max(10, +$("points").value || 100)),
    seconds: +$("seconds").value,
    cpu: $("cpu").checked,
    pon: $("ponSetting").value === "on",
  };
}
const table = createTable(sound, (i) => {
  selected = i;
  render();
});
const { inspect } = table;
function render() {
  if (!meta) return;
  const ponEnabled = meta.settings.pon !== false;
  $("pon").hidden = !ponEnabled;
  $("roomRules").textContent = ponEnabled ? "ポンあり" : "ポンなし";
  const playing = !!view;
  document.body.classList.toggle("playing", playing);
  $("lobby").hidden = playing;
  $("game").hidden = !playing;
  $("start").hidden = !host;
  $("start").disabled =
    Object.values(members).filter((m) => !m.spectator).length < 2 &&
    !meta.settings.cpu;
  $("members").replaceChildren(
    ...Object.values(members).map((m) =>
      el("div", m.name + (m.spectator ? "（観戦）" : ""), "player"),
    ),
  );
  if (!playing) return;
  table.draw({
    view,
    priv,
    uid,
    host,
    room,
    selected,
    pendingClaim,
    ranking: portalLink.status,
  });
}
function hydrate(s) {
  if (!s) return null;
  s.pile = Object.values(s.pile || {});
  s.players = Object.values(s.players || {});
  s.hands = s.hands || {};
  s.rivers = s.rivers || {};
  s.ready = s.ready || {};
  s.melds = s.melds || {};
  s.events = Object.values(s.events || {});
  for (const p of s.players) {
    s.hands[p.id] = Object.values(s.hands[p.id] || {});
    s.rivers[p.id] = Object.values(s.rivers[p.id] || {});
    s.melds[p.id] = Object.values(s.melds[p.id] || {}).map((m) => ({
      ...m,
      tiles: Object.values(m.tiles || {}),
    }));
  }
  if (s.claim) {
    s.claim.eligible = Object.values(s.claim.eligible || {});
    s.claim.answers = s.claim.answers || {};
    s.claim.ron = Object.values(s.claim.ron || {});
    s.claim.pon = Object.values(s.claim.pon || {});
  }
  return s;
}
async function publish() {
  const data = {
    secret: state,
    public: {
      ...E.publicView(state),
      ...(state.matchId
        ? { matchId: state.matchId, matchStartSeq: state.matchStartSeq }
        : {}),
    },
  };
  for (const p of state.players)
    if (!p.cpu) data["private/" + p.id] = E.privateView(state, p.id);
  await update(path(), data);
}
async function process() {
  if (!host || !state || busy) return;
  busy = true;
  try {
    let changed = false;
    for (const [id, c] of Object.entries(commands || {})) {
      if (c.seq === state.seq && E.move(state, id, c)) {
        changed = true;
        break;
      }
    }
    if (!changed) {
      const p = state.players[state.turn];
      if (
        state.phase !== "turn" ||
        !p.cpu ||
        Date.now() - (state.lastMove || 0) > 900
      )
        changed = E.tick(state);
    }
    if (changed) {
      state.lastMove = Date.now();
      await publish();
    }
  } catch (e) {
    error(e);
    state = hydrate((await get(path("secret"))).val());
  } finally {
    busy = false;
  }
}
async function enter(code, n, create = false) {
  room = code;
  const root = path();
  if (create) {
    await set(root, {
      meta: {
        host: uid,
        version: 8,
        settings: settings(),
        createdAt: serverTimestamp(),
      },
      members: { [uid]: { name: n, spectator: false } },
    });
  } else {
    const m = (await get(path("meta"))).val();
    if (!m) throw Error("部屋が見つかりません");
    if (m.version !== 8)
      throw Error(
        "旧バージョンの部屋です。全員再読み込みして新しい部屋を作ってね",
      );
    const old = (await get(path("members/" + uid))).val();
    if (!old) {
      const current = (await get(path("members"))).val() || {},
        started = (await get(path("public"))).exists();
      await set(path("members/" + uid), {
        name: n,
        spectator:
          started ||
          Object.values(current).filter((x) => !x.spectator).length >=
            m.settings.size,
      });
    }
  }
  $("setup").open = false;
  meta = (await get(path("meta"))).val();
  host = meta.host === uid;
  view = null;
  priv = null;
  state = null;
  selected = -1;
  pendingClaim = null;
  commands = {};
  $("entry").hidden = true;
  $("room").hidden = false;
  $("roomCode").textContent = "部屋 " + room;
  const u = new URL(location.href);
  u.searchParams.set("room", room);
  history.replaceState(null, "", u);
  watch("members", (v) => {
    members = v || {};
    render();
    paintLive();
    syncLive();
  });
  watch("public", (v) => {
    if (view?.seq !== v?.seq) {
      if (v?.phase === "end") inspect(false);
      selected = -1;
      pendingClaim = null;
      if (v) {
        const events = Object.values(v.events || {}),
          fresh =
            (!view || view.phase === "end") &&
            v.phase === "turn" &&
            events.length === 1 &&
            events[0].type === "turn" &&
            v.remaining ===
              E.deck(Object.values(v.players || {}).length).length -
                E.BASE * Object.values(v.players || {}).length -
                1;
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
          offset += ["pon", "riichi", "ron", "tsumo"].includes(e.type)
            ? 0.55
            : 0.17;
        }
        if (v.phase === "end" && v.result?.winner)
          sound("score", false, offset + 0.15);
      }
    }
    view = v;
    if (view) {
      view.players = Object.values(view.players || {});
      view.ready = view.ready || {};
      portalLink.observe(room, view, uid);
    }
    render();
    syncLive();
  });
  watch("private/" + uid, (v) => {
    if (v && (v.canPon || v.canRon) && v.seq !== priv?.seq) sound("offer");
    priv = v;
    render();
  });
  if (host) {
    state = hydrate((await get(path("secret"))).val());
    watch("commands", (v) => {
      commands = v || {};
      syncLive();
    });
  }
  setupLiveConsent();
  timer = setInterval(() => {
    table.renderInfo(view);
    process();
    liveTick();
  }, 500);
  render();
}
async function begin(next = false) {
  if (!host || busy) return;
  busy = true;
  try {
    let ps = next
      ? state.players
      : Object.entries(members)
          .filter(([, m]) => !m.spectator)
          .slice(0, meta.settings.size)
          .map(([id, m]) => ({ id, name: m.name, cpu: false }));
    if (!next && meta.settings.cpu)
      while (ps.length < meta.settings.size)
        ps.push({
          id: "cpu" + ps.length,
          name: [
            "",
            "あずき",
            "ミルク",
            "きなこ",
            "モカ",
            "ちゃい",
            "ラテ",
            "こむぎ",
          ][ps.length],
          cpu: true,
        });
    if (ps.length < 2) throw Error("2人以上必要です");
    const old = next && state.round < meta.settings.rounds ? state : null;
    const seq = state?.seq || 0;
    state = E.start(ps, meta.settings, old);
    state.seq = Math.max(seq + 1, state.seq);
    state.matchId = old?.matchId || "jara-" + room + "-" + state.seq;
    state.matchStartSeq = old?.matchStartSeq || state.seq;
    if (!old) {
      void liveLink.stop();
      bindLiveOwner(state.matchId, portalLink.profile?.uid || null);
    }
    await publish();
  } finally {
    busy = false;
  }
}
async function send(type) {
  if (!view || (type === "pon" && meta.settings.pon === false)) return;
  const seq = view.seq,
    isClaim = ["pon", "ron", "pass"].includes(type);
  if (isClaim) {
    if (pendingClaim === seq) return;
    pendingClaim = seq;
    render();
  }
  try {
    await update(path("commands/" + uid), { type, index: selected, seq });
  } catch (e) {
    if (pendingClaim === seq) pendingClaim = null;
    render();
    throw e;
  }
}
function leave() {
  inspect(false);
  revokeLive();
  liveScope++;
  liveConsentReady = false;
  liveConnected = false;
  portalLink.leave();
  void portalLink.refresh();
  document.body.classList.remove("playing");
  $("rulesMenu").open = false;
  cancelSounds();
  clearInterval(timer);
  unsubs.forEach((f) => f());
  unsubs = [];
  if (!view && !host) set(path("members/" + uid), null).catch(error);
  room = null;
  meta = null;
  members = {};
  view = null;
  priv = null;
  state = null;
  host = false;
  $("entry").hidden = false;
  $("room").hidden = true;
  const u = new URL(location.href);
  u.searchParams.delete("room");
  history.replaceState(null, "", u);
}
for (let i = 2; i <= 8; i++)
  $("size").append(new Option(i + "人", i, i === 4, i === 4));
$("name").value = localStorage.getItem("donjara-name") || "";
$("code").value = new URL(location.href).searchParams.get("room") || "";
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
$("quick").disabled = $("create").disabled = $("join").disabled = true;
async function refreshBeforeJoin() {
  await Promise.race([
    portalLink.refresh(),
    new Promise((resolve) => setTimeout(resolve, 1800)),
  ]);
}
$("create").onclick = safe(async () => {
  await refreshBeforeJoin();
  return enter(
    crypto.randomUUID().replaceAll("-", "").slice(0, 16),
    name(),
    true,
  );
});
$("join").onclick = safe(async () => {
  await refreshBeforeJoin();
  const c = $("code").value.trim();
  if (!/^[a-f0-9]{16}$/.test(c)) throw Error("部屋コードを確認してね");
  return enter(c, name());
});
$("start").onclick = safe(async () => {
  await refreshBeforeJoin();
  return begin();
});
$("next").onclick = safe(async () => {
  if (view?.round === view?.settings.rounds) await refreshBeforeJoin();
  return begin(true);
});
$("leave").onclick = leave;
$("share").onclick = safe(async () => {
  await navigator.clipboard.writeText(location.href);
  $("share").textContent = "コピー済";
  setTimeout(() => ($("share").textContent = "招待"), 1600);
});
for (const t of ["discard", "riichi", "tsumo", "ron", "pon", "pass"])
  $(t).onclick = safe(() => send(t));
$("quick").onclick = safe(async () => {
  unlock();
  $("cpu").checked = true;
  if (!$("name").value.trim()) $("name").value = "みりこ";
  await refreshBeforeJoin();
  await enter(
    crypto.randomUUID().replaceAll("-", "").slice(0, 16),
    name(),
    true,
  );
  // A cached secret read may finish before the initial members notification.
  if (!members[uid]) members = (await get(path("members"))).val() || {};
  if (!members[uid]) throw Error("参加者を確認できませんでした");
  await begin();
});
if ($("code").value) $("setup").open = true;
try {
  uid = (await signInAnonymously(auth)).user.uid;
  $("status").textContent = "接続済み";
  $("quick").disabled = $("create").disabled = $("join").disabled = false;
} catch (e) {
  $("status").textContent = "接続失敗";
  error(e);
  $("quick").disabled = $("create").disabled = $("join").disabled = true;
}

if (cloud) window.addEventListener("online", () => cloud.sync(true));
void portalLink.refresh();
window.addEventListener("focus", () => void portalLink.refresh());
window.addEventListener("pageshow", () => void portalLink.refresh());
window.addEventListener("online", () => void portalLink.refresh());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void portalLink.refresh();
});
setInterval(() => void portalLink.drain(), 30000);
