import { scene } from "./porcelain.js";
import { E } from "./engine.js?v=12";
import { tiles } from "./tiles.js?v=04";
const $ = (id) => document.getElementById(id);

export function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
const sprite = new Image();
sprite.onload = () => document.documentElement.classList.add("cat-sheet-ready");
sprite.src = "./nyanjara-tiles.webp?v=04";
function tile(i, click) {
  const e = el(click ? "button" : "span", null, "tile");
  const art = el("span", null, "cat-art");
  art.style.backgroundPosition =
    ((i % 4) * 100) / 3 + "% " + (Math.floor(i / 4) * 100) / 3 + "%";
  const img = el("img");
  img.src =
    "data:image/svg+xml;charset=utf-8," + encodeURIComponent(tiles[i].svg);
  img.alt = E.animals[i];
  art.append(img);
  e.append(art, el("small", E.animals[i]));
  if (click) e.onclick = click;
  return e;
}
// Both the isolated preview and Firebase use the same hand, score and table rendering.
export function createTable(sound, select) {
  function draw({
    view,
    priv,
    uid,
    host,
    room,
    selected,
    pendingClaim = null,
    ranking,
  }) {
    const ponEnabled = view.settings.pon !== false;
    $("pon").hidden = !ponEnabled;
    const p = view.players || [],
      my = p.find((x) => x.id === uid),
      hand = priv?.seq === view.seq ? Object.values(priv.hand || {}) : [],
      melds = Object.values(view.melds?.[uid] || {}).map((m) => ({
        ...m,
        tiles: Object.values(m.tiles || {}),
      }));
    const seatOrder = my
      ? [...p.slice(p.indexOf(my) + 1), ...p.slice(0, p.indexOf(my) + 1)]
      : p;
    $("table").dataset.seats = String(p.length);
    $("players").replaceChildren(
      ...seatOrder.map((x) => {
        const i = p.indexOf(x);
        const current = i === view.turn && view.phase === "turn",
          card = el(
            "div",
            null,
            "player" + (current ? " active" : "") + (x.id === uid ? " me" : ""),
          );
        const avatar = el("span", null, "player-avatar");
        avatar.setAttribute("aria-hidden", "true");
        avatar.style.backgroundPosition =
          ((i % 4) * 100) / 3 + "% " + (Math.floor(i / 4) * 100) / 3 + "%";
        const body = el("div", null, "player-body"),
          name = el("div", x.name, "player-name"),
          score = el("div", view.scores[x.id] + " 点", "player-score"),
          tags = el("div", null, "player-tags");
        card.title =
          x.name +
          "： " +
          view.scores[x.id] +
          "点" +
          (x.id === uid ? "（自分）" : "") +
          (view.ready?.[x.id] ? "・リーチ" : "") +
          (current ? "・手番" : "");
        if (view.ready?.[x.id]) tags.append(el("span", "リーチ", "tag reach"));
        if (current) tags.append(el("span", "手番", "tag turn"));
        body.append(name, score, tags);
        card.append(avatar, body);
        return card;
      }),
    );
    renderInfo(view);
    $("rivers").replaceChildren(
      ...seatOrder.map((x) => {
        const current = p[view.turn]?.id === x.id && view.phase === "turn",
          r = el(
            "div",
            null,
            "river" +
              (current ? " river-active" : "") +
              (x.id === uid ? " river-me" : ""),
          ),
          head = el("div", null, "river-head"),
          name = el(
            "span",
            x.name + (x.id === uid ? "（自分）" : ""),
            "river-name",
          ),
          discard = Object.values(view.rivers?.[x.id] || {}),
          meldList = Object.values(view.melds?.[x.id] || {}),
          content = el("div", null, "river-content"),
          t = el("div", null, "tiles");
        name.title = x.name;
        head.append(name, el("span", discard.length + "枚", "river-count"));
        r.append(head);
        discard.forEach((i, j) => {
          const a = tile(i);
          if (j === discard.length - 1) a.classList.add("last-discard");
          t.append(a);
        });
        content.append(t);
        if (meldList.length) {
          const meldArea = el("div", null, "river-melds");
          for (const m of meldList) {
            const row = el("div", null, "meld");
            row.append(el("span", "ポン", "meld-tag"));
            Object.values(m.tiles || {}).forEach((i) => row.append(tile(i)));
            meldArea.append(row);
          }
          content.append(meldArea);
        }
        r.append(content);
        r.dataset.discards = String(discard.length);
        r.dataset.melds = String(meldList.length);
        return r;
      }),
    );
    $("handHint").textContent =
      view.phase === "end"
        ? "対局終了"
        : !my
          ? "観戦中"
          : view.phase === "turn" && p[view.turn].id === uid
            ? "あなたの番！"
            : "順番を待ってね";
    $("hand").replaceChildren(
      ...hand.map((x, i) => {
        const t = tile(x, () => {
          sound("pick");
          select(i);
        });
        t.title = E.animals[x];
        t.setAttribute("aria-pressed", String(i === selected));
        t.setAttribute(
          "aria-label",
          E.animals[x] + (i === selected ? " 選択中" : ""),
        );
        if (i === selected) t.classList.add("selected");
        if (
          view.phase === "turn" &&
          view.players[view.turn].id === uid &&
          !view.afterPon &&
          i === hand.length - 1
        )
          t.classList.add("drawn");
        return t;
      }),
    );
    $("ownMelds").replaceChildren(
      ...melds.map((m) => {
        const row = el("div", null, "meld");
        row.append(el("span", "ポン", "meld-tag"));
        m.tiles.forEach((i) => row.append(tile(i)));
        return row;
      }),
    );
    const turn =
        my &&
        view.phase === "turn" &&
        p[view.turn].id === uid &&
        hand.length + melds.length * 3 === E.HAND,
      valid =
        turn &&
        selected >= 0 &&
        selected < hand.length &&
        (!view.ready?.[uid] || selected === hand.length - 1);
    $("discard").disabled = !valid;
    $("riichi").disabled =
      !valid ||
      !!view.ready?.[uid] ||
      !!melds.length ||
      !E.waits(
        hand.filter((_, i) => i !== selected),
        melds,
      ).length;
    $("tsumo").disabled = !turn || view.afterPon || !E.role(hand, melds);
    const claim = priv?.seq === view.seq && view.phase === "claim",
      available = claim && pendingClaim !== view.seq;
    $("ron").disabled = !(available && priv.canRon);
    $("pon").disabled = !(ponEnabled && available && priv.canPon);
    $("pass").disabled = !(available && (priv.canRon || priv.canPon));
    $("ron").classList.toggle("offer", !$("ron").disabled);
    $("pon").classList.toggle("offer", !$("pon").disabled);
    $("tsumo").classList.toggle("offer", !$("tsumo").disabled);
    $("claimNotice").hidden = !(claim && (priv.canRon || priv.canPon));
    $("claimNotice").textContent = claim
      ? pendingClaim === view.seq
        ? "回答済み・ほかの人を待っています"
        : E.animals[view.claim?.tile] +
          "： " +
          [priv.canRon ? "ロン" : null, priv.canPon ? "ポン" : null]
            .filter(Boolean)
            .join(" / ") +
          " できます！"
      : "";
    $("next").hidden = !host || view.phase !== "end";
    $("next").textContent =
      view.round >= view.settings.rounds ? "新しい対戦" : "次の対局";
    $("result").replaceChildren();
    if (view.result) {
      $("result").append(
        el(
          "div",
          view.result.winner
            ? view.result.from
              ? "ロン！"
              : "ツモ！"
            : "流局",
          "result-title",
        ),
      );
      $("result").append(
        el(
          "p",
          (p.find((x) => x.id === view.result.winner)?.name || "") +
            " " +
            view.result.name +
            " " +
            view.result.points +
            "点" +
            (view.result.riichiBonus
              ? "（リーチ +" + view.result.riichiBonus + "点）"
              : "") +
            (view.result.bonus
              ? "（完全自力 +" + view.result.bonus + "点）"
              : ""),
        ),
      );
      Object.values(view.result.hand || {}).forEach((i) =>
        $("result").append(tile(i)),
      );
      if (view.round === view.settings.rounds) {
        const leaders = p.filter(
          (x) => view.scores[x.id] === Math.max(...Object.values(view.scores)),
        );
        $("result").append(
          el(
            "p",
            "総合優勝　" +
              leaders.map((x) => x.name).join("・") +
              "　" +
              view.scores[leaders[0].id] +
              "点",
          ),
        );
        if (ranking !== undefined) {
          const rank = el("p", ranking, "portal-result");
          rank.id = "portalResult";
          $("result").append(rank);
        }
      }
    }
    const waits =
      hand.length + melds.length * 3 === 10
        ? E.waits(hand, melds)
        : valid
          ? E.waits(
              hand.filter((_, i) => i !== selected),
              melds,
            )
          : [];
    const hint = $("waits");
    hint.replaceChildren();
    if (waits.length && view.phase !== "end" && !claim) {
      hint.append(
        valid ? "捨てた後の待ち" : "待ち牌",
        ...waits.map((i) => tile(i)),
      );
    }
    $("handHint").textContent = valid
      ? E.animals[hand[selected]] + " を選択中"
      : $("handHint").textContent;
    const key = room + "-" + view.seq;
    $("table").classList.toggle("crowd", p.length > 4);
    $("table").classList.toggle("finished", !!view.result);
    scene(view, seatOrder, uid, key);
    if ($("table").dataset.step !== key) {
      $("table").dataset.step = key;
      const event = Object.values(view.events || {}).find((x) =>
        ["ron", "pon", "tsumo", "riichi"].includes(x.type),
      );
      if (event) {
        const seat =
          $("players").children[seatOrder.findIndex((x) => x.id === event.id)]
            ?.dataset.pos;
        if (seat && seat !== "bottom" && seatOrder.length <= 4)
          reaction(seat, event.type === "pon" ? "！" : "★");
        const pop = el(
          "div",
          { ron: "ロン！", pon: "ポン！", tsumo: "ツモ！", riichi: "リーチ！" }[
            event.type
          ],
          "burst",
        );
        $("game").append(pop);
        setTimeout(() => pop.remove(), 1050);
      }
    }
  }
  function renderInfo(view) {
    if (!view) return;
    const title = "第 " + view.round + " 局 / " + view.settings.rounds + " 局";
    const message =
      view.log +
      (view.deadline
        ? " ｜ " +
          Math.max(0, Math.ceil((view.deadline - Date.now()) / 1000)) +
          "秒"
        : "");
    const info = $("info");
    const count = "残り " + view.remaining + " 枚";
    if (info.textContent !== title + count)
      info.replaceChildren(el("b", title), el("span", count));
    if ($("log").textContent !== message) $("log").textContent = message;
  }
  function reaction(pos, glyph) {
    const target = $("kittens").querySelector('[data-cat="' + pos + '"]');
    if (!target) return;
    const mark = el("span", glyph, "feeling");
    mark.setAttribute("aria-hidden", "true");
    target.replaceChildren(mark);
    setTimeout(() => mark.remove(), 1250);
  }
  for (const button of $("kittens").children) {
    button.onclick = () => {
      const pos = button.dataset.cat;
      reaction(pos, "♥");
      sound("pet-" + pos);
    };
  }
  function inspect(open) {
    $("table").classList.toggle("inspect", open);
    $("inspect").textContent = open ? "卓に戻る" : "捨て牌";
    $("inspect").setAttribute("aria-expanded", String(open));
  }
  $("inspect").onclick = () => {
    $("rulesMenu").open = false;
    inspect(!$("table").classList.contains("inspect"));
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      inspect(false);
      $("rulesMenu").open = false;
    }
  });
  $("rulesMenu").ontoggle = () => {
    if ($("rulesMenu").open) inspect(false);
  };
  return { draw, renderInfo, inspect };
}
