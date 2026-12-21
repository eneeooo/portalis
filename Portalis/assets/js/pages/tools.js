/*
 * Portalis | Tools  (tools.html)
 * Page script: tools.js
 *
 * Tools hub: a workbench with two tools, Split table bill and Group wheel
 * (the TOOLS list in this page's script).
 *
 * Load order: this file runs after the scripts below (see tools.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - assets/js/config.js
 *   - assets/js/core/common.js
 */

/* ---------- split table bill ----------
   The table is charged by the hour for as long as anyone is playing, and everyone starts together.
   Each stretch of time is split only among the players still playing during it,
   so a player who leaves early does not pay for the time after they left. */
function splitBill(rate, groups) {
  if (!Number.isFinite(rate) || rate <= 0) throw new Error("Enter the cost per hour.");
  if (groups.length === 0) throw new Error("Add at least one group of players.");
  groups.forEach((g, i) => {
    if (!Number.isInteger(g.players) || g.players < 1) throw new Error("Row " + (i + 1) + ": players must be a whole number, 1 or more.");
    if (!Number.isFinite(g.hours) || g.hours <= 0) throw new Error("Row " + (i + 1) + ": enter the minutes played.");
  });
  const marks = [...new Set(groups.map(g => g.hours))].sort((a, b) => a - b);
  let start = 0;
  const segments = marks.map(mark => {
    const present = groups.filter(g => g.hours >= mark).reduce((sum, g) => sum + g.players, 0);
    const hours = mark - start;
    const segment = { start, mark, hours, present, cost: rate * hours, each: rate * hours / present };
    start = mark;
    return segment;
  });
  const rows = groups.map(g => {
    const each = segments.filter(s => s.mark <= g.hours).reduce((sum, s) => sum + s.each, 0);
    return { players: g.players, hours: g.hours, each, total: each * g.players };
  });
  return { segments, rows, tableCost: rate * marks[marks.length - 1] };
}

const durationText = hours => {
  const total = Math.round(hours * 60), hr = Math.floor(total / 60), min = total % 60;
  return [hr ? hr + (hr === 1 ? " hr" : " hrs") : "", min ? min + " min" : ""].filter(Boolean).join(" ");
};
const peso = n => "\u20b1" + Math.round(n).toLocaleString("en-PH");

const PLAYER_CHIPS = [[1, "1 player"], [2, "2 players"], [3, "3 players"], [4, "4 players"]];
/* values are minutes */
const TIME_CHIPS = [[30, "30 min"], [60, "1 hr"], [90, "1½ hrs"], [120, "2 hrs"], [180, "3 hrs"], [240, "4 hrs"]];

function mountSplitTool(host) {
  const box = el("div", "tool-box");
  box.append(el("h3", "", "Split table bill"), el("p", "hint", "Drag chips into a card (they add up, so 30 min + 1 hr = 90 min), or onto \"+ Add players\" for a new card. Each card is one group of players who played the same hours."));

  /* chips you drag into the cards */
  const tray = el("div", "tool-tray");
  const makeTrayGroup = (title, kind, chips) => {
    const group = el("div", "tool-tray-group");
    group.appendChild(el("span", "tool-tray-title", title));
    chips.forEach(([value, text]) => {
      const chip = el("div", "tool-chip tool-chip-" + kind, text);
      chip.dataset.kind = kind;
      chip.dataset.value = String(value);
      chip.onpointerdown = event => startDrag(event, chip);
      group.appendChild(chip);
    });
    tray.appendChild(group);
  };
  makeTrayGroup("Players", "players", PLAYER_CHIPS);
  makeTrayGroup("Time played", "hours", TIME_CHIPS);

  const rateLabel = el("label", "", "Cost per hour (₱)");
  rateLabel.htmlFor = "toolRate";
  const rate = el("input", "tool-rate");
  rate.id = "toolRate";
  rate.type = "number"; rate.min = "0"; rate.step = "any"; rate.inputMode = "decimal"; rate.value = "84";

  const rowsBox = el("div", "tool-rows");
  const error = el("p", "msg err");
  const result = el("div");
  let rowCount = 0;

  const liveRows = () => [...rowsBox.querySelectorAll(".tool-row:not(.leaving)")];

  function addRow() {
    const row = el("div", "tool-row");
    const pCell = el("div"), hCell = el("div");
    const pLabel = el("label", "", "How many players");
    const hLabel = el("label", "", "Minutes played");
    const conv = el("span", "tool-conv");
    hLabel.appendChild(conv);
    const p = el("input", "tool-players"), h = el("input", "tool-hours");
    p.type = "number"; p.min = "1"; p.step = "1"; p.inputMode = "numeric";
    h.type = "number"; h.min = "1"; h.step = "1"; h.inputMode = "numeric";
    rowCount += 1;
    p.id = "toolP" + rowCount; h.id = "toolH" + rowCount;
    pLabel.htmlFor = p.id; hLabel.htmlFor = h.id;
    const remove = el("button", "ghost", "Remove");
    remove.type = "button";
    remove.onclick = () => {
      row.classList.add("leaving");
      recalc();
      setTimeout(() => row.remove(), 200);
    };
    pCell.append(pLabel, p); hCell.append(hLabel, h);
    row.append(pCell, hCell, remove);
    rowsBox.appendChild(row);
    return row;
  }

  const add = el("button", "tool-add", "+ Add players");
  add.type = "button";
  add.onclick = () => addRow();
  const actions = el("div", "tool-actions");
  actions.appendChild(add);

  function recalc() {
    const hadResult = result.childElementCount > 0;
    result.replaceChildren();
    error.textContent = "";
    const rows = liveRows();
    rows.forEach(row => {
      const minutes = Number(row.querySelector(".tool-hours").value);
      row.querySelector(".tool-conv").textContent = minutes >= 60 ? "= " + durationText(minutes / 60) : "";
    });
    const inputs = rows.flatMap(row => [row.querySelector(".tool-players"), row.querySelector(".tool-hours")]);
    if (inputs.every(input => input.value === "")) return; // nothing entered yet: no error, just wait
    let bill;
    try {
      const groups = rows.map(row => ({
        players: Number(row.querySelector(".tool-players").value),
        hours: Number(row.querySelector(".tool-hours").value) / 60
      }));
      bill = splitBill(Number(rate.value), groups);
    } catch (e) {
      error.textContent = e.message;
      return;
    }
    paintResult(result, bill, !hadResult);
  }

  /* ---------- dragging (pointer events, so it works with mouse and touch) ---------- */
  function dropTargetAt(x, y) {
    const hit = document.elementFromPoint(x, y);
    return hit && box.contains(hit) ? hit.closest(".tool-row:not(.leaving), .tool-add") : null;
  }

  function applyChip(chip, target) {
    const row = target === add ? addRow() : target;
    const input = row.querySelector(chip.dataset.kind === "players" ? ".tool-players" : ".tool-hours");
    input.value = String((Number(input.value) || 0) + Number(chip.dataset.value)); // chips add up
    input.classList.remove("pop");
    void input.offsetWidth; // restart the animation
    input.classList.add("pop");
    input.addEventListener("animationend", () => input.classList.remove("pop"), { once: true });
    recalc();
  }

  function startDrag(event, chip) {
    event.preventDefault();
    const ghost = chip.cloneNode(true);
    ghost.classList.add("tool-ghost");
    ghost.onpointerdown = null;
    document.body.appendChild(ghost);
    chip.classList.add("dragging");
    chip.setPointerCapture(event.pointerId);
    let hover = null;
    const move = e => {
      ghost.style.left = e.clientX + "px";
      ghost.style.top = e.clientY + "px";
      const target = dropTargetAt(e.clientX, e.clientY);
      if (target !== hover) {
        if (hover) hover.classList.remove("drop-hover");
        hover = target;
        if (hover) hover.classList.add("drop-hover");
      }
    };
    const finish = drop => {
      chip.removeEventListener("pointermove", move);
      chip.removeEventListener("pointerup", onUp);
      chip.removeEventListener("pointercancel", onCancel);
      ghost.remove();
      chip.classList.remove("dragging");
      if (hover) hover.classList.remove("drop-hover");
      if (drop && hover) applyChip(chip, hover);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    chip.addEventListener("pointermove", move);
    chip.addEventListener("pointerup", onUp);
    chip.addEventListener("pointercancel", onCancel);
    move(event);
  }

  box.append(tray, rateLabel, rate, rowsBox, actions, error, result);
  host.appendChild(box);
  rate.oninput = recalc;
  rowsBox.oninput = recalc;
  addRow();
}

function paintResult(result, bill, animate) {
  const card = el("div", "tool-result" + (animate ? " show" : ""));
  card.appendChild(el("h3", "", "Who pays what"));
  const grid = el("div", "tool-players-grid");
  const colors = ["#f6b8dc", "#b9f0b0", "#ffc17a", "#ffffff"];
  let number = 0;
  bill.rows.forEach((r, groupIndex) => {
    for (let i = 0; i < r.players; i++) {
      number += 1;
      const player = el("div", "player-card");
      player.style.setProperty("--c", colors[groupIndex % colors.length]);
      player.style.animationDelay = (number * 0.05) + "s";
      const head = el("div", "player-head");
      const who = el("div");
      who.append(el("div", "player-name", "Player " + number), el("div", "player-time", durationText(r.hours) + " played"));
      head.append(el("span", "player-icon", "🎱"), who);
      const pay = el("div", "player-pay");
      pay.append(el("span", "player-pay-label", "Pays"), el("span", "player-pay-amount", peso(r.each)));
      player.append(head, pay);
      grid.appendChild(player);
    }
  });
  card.appendChild(grid);
  card.appendChild(el("p", "tool-total", "Table cost: " + peso(bill.tableCost)));
  card.appendChild(el("p", "hint", "How it was split (rounded to whole pesos):"));
  const steps = el("ul", "tool-steps");
  bill.segments.forEach(s => {
    steps.appendChild(el("li", "",
      (s.start === 0 ? "First " : "Next ") + durationText(s.hours) + ": " + peso(s.cost) + " ÷ " + s.present + (s.present === 1 ? " player" : " players") + " = " + peso(s.each) + " each"));
  });
  card.appendChild(steps);
  result.appendChild(card);
}

/* ---------- spin the wheel: random groups ----------
   The result of each spin is picked first (unbiased random), then the wheel animates to land on it. */
const TAU = Math.PI * 2;
const WHEEL_COLORS = ["#f6b8dc", "#b9f0b0", "#ffc17a", "#fff3a0", "#b8d8f6"];
const SPEEDS = { slow: { ms: 6500, turns: 6 }, normal: { ms: 4200, turns: 5 }, fast: { ms: 2200, turns: 3 } };
const numberColor = n => WHEEL_COLORS[(n - 1) % WHEEL_COLORS.length];

/* roster names look like "Surname, Given Names M." : keep the given names, drop the middle initial */
function firstNameOf(fullName) {
  const given = fullName.includes(",") ? fullName.slice(fullName.indexOf(",") + 1) : fullName;
  const words = given.trim().split(/\s+/).filter(Boolean);
  while (words.length > 1 && /^([A-Za-z]|jr|sr)\.$/i.test(words[words.length - 1])) words.pop();
  if (words.length === 0) throw new Error("A name on the class list is empty.");
  return words.join(" ");
}

/* as even as possible: the first groups get one extra person when it does not divide evenly */
function evenSizes(people, groups) {
  const base = Math.floor(people / groups), extra = people % groups;
  return Array.from({ length: groups }, (_, i) => base + (i < extra ? 1 : 0));
}

/* by "size": value = people per group; leftover "small" = the last group is smaller, "spread" = even groups
   by "count": value = number of groups */
function groupSizes(people, by, value, leftover) {
  if (!Number.isInteger(people) || people < 2) throw new Error("Select at least 2 people.");
  if (by === "count") {
    if (!Number.isInteger(value) || value < 2 || value > people) throw new Error("Number of groups must be a whole number from 2 to " + people + ".");
    return evenSizes(people, value);
  }
  if (!Number.isInteger(value) || value < 1 || value >= people) throw new Error("People per group must be a whole number from 1 to " + (people - 1) + ".");
  const groups = Math.ceil(people / value);
  if (leftover === "spread") return evenSizes(people, groups);
  return Array.from({ length: groups }, (_, i) => i < groups - 1 ? value : people - value * (groups - 1));
}

function describeSizes(sizes) {
  const counts = new Map();
  sizes.forEach(size => counts.set(size, (counts.get(size) || 0) + 1));
  return [...counts].sort((a, b) => b[0] - a[0]).map(([size, n]) => n + (n === 1 ? " group" : " groups") + " of " + size).join(" and ");
}

const randomIndex = n => Math.floor(crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296 * n);

function mountWheelTool(host) {
  const box = el("div", "tool-box");
  box.append(el("h3", "", "Spin the wheel (random groups)"),
    el("p", "hint", "Tap a name to leave that person out, pick what each spin does, then build the wheel."));
  const body = el("div");
  const error = el("p", "msg err");
  box.append(body, error);
  host.appendChild(box);
  body.appendChild(el("p", "hint", "Loading the class list..."));
  sb.rpc("get_attendance_roster").then(({ data, error: loadError }) => {
    body.replaceChildren();
    if (loadError) { error.textContent = "Could not load the class list: " + loadError.message; return; }
    setup(data.map(r => ({ id: r.user_id, name: firstNameOf(r.display_name) })));
  });

  function setup(people) {
    const picked = new Set(people.map(p => p.id));
    const opts = { mode: "two", by: "size", leftover: "small", speed: "normal" };
    const chips = el("div", "wheel-chips");
    const count = el("p", "hint");
    const sizeLabel = el("label", "");
    sizeLabel.htmlFor = "wheelSize";
    const size = el("input", "tool-rate");
    size.id = "wheelSize"; size.type = "number"; size.min = "1"; size.step = "1"; size.inputMode = "numeric"; size.value = "5";
    const stage = el("div");

    /* one titled block of radio choices that writes into opts[key] */
    const choiceBlock = (key, title, choices, inline) => {
      const block = el("div", "wheel-opt");
      block.appendChild(el("p", "wheel-opt-title", title));
      const list = el("div", inline ? "wheel-choices inline" : "wheel-choices");
      choices.forEach(([value, label, hint]) => {
        const row = el("label", "wheel-choice");
        const input = document.createElement("input");
        input.type = "radio"; input.name = "wheel-" + key; input.checked = opts[key] === value;
        input.onchange = () => { opts[key] = value; if (key === "by") onGroupBy(); refresh(); };
        const text = el("span", "", label);
        if (hint) text.appendChild(el("small", "", hint));
        row.append(input, text);
        list.appendChild(row);
      });
      block.appendChild(list);
      return block;
    };

    const modeBlock = choiceBlock("mode", "What happens when you spin", [
      ["direct", "Members only", "Each spin picks a person and puts them in the next group."],
      ["two", "Members first, then group numbers", "Spin all the members into cards, then spin the group number of each card."],
      ["together", "Member, then their group", "Each spin picks a person, then a second wheel picks the group they join."]
    ]);
    const byBlock = choiceBlock("by", "Make groups by", [["size", "People per group"], ["count", "Number of groups"]], true);
    const leftoverBlock = choiceBlock("leftover", "Leftover people", [
      ["small", "Smaller last group", "Every group is full except the last."],
      ["spread", "Spread evenly", "Groups differ by at most one person."]
    ]);
    const speedBlock = choiceBlock("speed", "Spin speed", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]], true);

    function onGroupBy() {
      sizeLabel.textContent = opts.by === "size" ? "People per group" : "Number of groups";
      size.value = opts.by === "size" ? "5" : String(Math.max(2, Math.ceil(picked.size / 5)));
      leftoverBlock.style.display = opts.by === "size" ? "" : "none";
    }

    const refresh = () => {
      error.textContent = "";
      try {
        count.textContent = picked.size + " people \u2192 " + describeSizes(groupSizes(picked.size, opts.by, Number(size.value), opts.leftover));
      } catch (e) {
        count.textContent = picked.size + " people selected";
      }
    };
    people.forEach(person => {
      const chip = el("button", "wheel-chip", person.name);
      chip.type = "button";
      chip.setAttribute("aria-pressed", "true");
      chip.onclick = () => {
        if (picked.has(person.id)) picked.delete(person.id); else picked.add(person.id);
        chip.setAttribute("aria-pressed", String(picked.has(person.id)));
        refresh();
      };
      chips.appendChild(chip);
    });
    size.oninput = refresh;

    const build = el("button", "", "Build the wheel");
    build.type = "button";
    build.onclick = () => {
      error.textContent = "";
      try {
        const sizes = groupSizes(picked.size, opts.by, Number(size.value), opts.leftover);
        startStage(stage, people.filter(p => picked.has(p.id)), { mode: opts.mode, sizes, speed: opts.speed });
      } catch (e) {
        error.textContent = e.message;
      }
    };
    const actions = el("div", "tool-actions");
    actions.appendChild(build);
    onGroupBy();
    body.append(chips, count, modeBlock, byBlock, sizeLabel, size, leftoverBlock, speedBlock, actions, stage);
    refresh();
  }
}

/* one wheel on the page: a canvas and its pointer */
function makeWheelView(px, small) {
  const view = { px, items: [], rot: 0 };
  view.wrap = el("div", "wheel-wrap" + (small ? " wheel-wrap-small" : ""));
  view.canvas = document.createElement("canvas");
  view.canvas.width = px; view.canvas.height = px;
  view.canvas.setAttribute("role", "img");
  view.wrap.append(el("div", "wheel-pointer"), view.canvas);
  view.c = view.canvas.getContext("2d");
  return view;
}

function drawWheel(view, emptyText) {
  const { c, items } = view, R = 360, n = items.length, font = getComputedStyle(document.body).fontFamily;
  c.setTransform(view.px / 760, 0, 0, view.px / 760, 380 * view.px / 760, 380 * view.px / 760);
  c.clearRect(-380, -380, 760, 760);
  c.lineJoin = "round";
  if (n === 0) {
    c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fillStyle = "#fff"; c.fill();
    c.lineWidth = 8; c.strokeStyle = "#000"; c.stroke();
    c.fillStyle = "#000"; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = "700 52px " + font;
    c.fillText(emptyText, 0, 0);
    return;
  }
  const a = TAU / n;
  items.forEach((item, i) => {
    let color = item.color || WHEEL_COLORS[i % WHEEL_COLORS.length];
    if (!item.color && n > 1 && i === n - 1 && i % WHEEL_COLORS.length === 0) color = "#ffffff"; // keep the wrap-around slice different from the first
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, view.rot + i * a, view.rot + (i + 1) * a); c.closePath();
    c.fillStyle = color; c.fill();
    c.lineWidth = 3; c.strokeStyle = "#000"; c.stroke();
    c.save();
    c.rotate(view.rot + (i + 0.5) * a);
    c.fillStyle = "#000"; c.textAlign = "right"; c.textBaseline = "middle";
    let size = Math.min(36, a * R * 0.5);
    c.font = "700 " + size + "px " + font;
    while (c.measureText(item.label).width > R * 0.66 && size > 8) { size -= 1; c.font = "700 " + size + "px " + font; }
    c.fillText(item.label, R - 20, 0);
    c.restore();
  });
  c.beginPath(); c.arc(0, 0, R, 0, TAU); c.lineWidth = 8; c.strokeStyle = "#000"; c.stroke();
  c.beginPath(); c.arc(0, 0, 36, 0, TAU); c.fillStyle = "#fff"; c.fill(); c.lineWidth = 5; c.stroke();
}

let wheelRun = 0; // bumped on every rebuild so an old spin stops quietly

/* mode "direct": each spin puts a person in the next numbered group.
   mode "two": step 1 deals the spun members into blank cards (card 1, card 2, ... then round again), step 2 spins a group number for each card.
   mode "together": each person is spun, then a second wheel spins the group they join. */
function startStage(stage, chosen, { mode, sizes, speed }) {
  const run = ++wheelRun;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const twoStep = mode === "two", together = mode === "together";
  const remaining = chosen.slice();   // still on the members wheel
  const cards = sizes.map((size, i) => ({ members: [], size, number: twoStep ? null : i + 1 }));
  const freeNumbers = twoStep ? cards.map((card, i) => i + 1) : []; // group numbers not given to a card yet
  let busy = false, dealCursor = 0;

  const peopleWheel = makeWheelView(760, false);
  const numberWheel = mode === "direct" ? null : makeWheelView(together ? 520 : 760, together);
  const drawing = () => remaining.length > 0;
  const finished = () => remaining.length === 0 && freeNumbers.length === 0;
  const openCards = () => cards.filter(card => card.members.length < card.size);
  const nextBlank = () => cards.find(card => card.number === null);

  const step = el("p", "wheel-sub");
  const banner = el("p", "wheel-banner");
  banner.setAttribute("role", "status");
  const spinBtn = el("button", "wheel-btn wheel-btn-spin");
  const allBtn = el("button", "wheel-btn wheel-btn-all");
  const instantBtn = el("button", "wheel-btn wheel-btn-instant", "Instant spin");
  const againBtn = el("button", "wheel-btn wheel-btn-again", "Start over");
  const copyBtn = el("button", "wheel-btn wheel-btn-copy", "Copy groups");
  [spinBtn, allBtn, instantBtn, againBtn, copyBtn].forEach(b => { b.type = "button"; });
  const actions = el("div", "tool-actions");
  actions.append(spinBtn, allBtn, instantBtn, againBtn, copyBtn);
  const groupsBox = el("div", "wheel-groups");

  function drawCards() {
    groupsBox.replaceChildren();
    const ordered = twoStep && finished() ? cards.slice().sort((a, b) => a.number - b.number) : cards;
    const current = twoStep ? (drawing() ? null : nextBlank()) : together ? null : openCards()[0];
    ordered.forEach(card => {
      const full = card.members.length === card.size;
      const view = el("div", "player-card wheel-group" + (card === current ? " current" : ""));
      view.style.setProperty("--c", card.number === null ? "#ffffff" : numberColor(card.number));
      const head = el("div", "player-head");
      const who = el("div");
      who.append(el("div", "player-name", card.number === null ? "Group ?" : "Group " + card.number),
        el("div", "player-time", card.members.length + " of " + card.size + (full ? " - full" : "")));
      head.append(el("span", "player-icon", card.number === null ? "?" : String(card.number)), who);
      const list = el("div", "wheel-members");
      card.members.forEach(person => list.appendChild(el("div", "wheel-member", person.name)));
      view.append(head, list);
      groupsBox.appendChild(view);
    });
  }

  /* redraw both wheels and fix what is shown for the current step */
  function redraw() {
    peopleWheel.items = remaining.map(p => ({ label: p.name }));
    drawWheel(peopleWheel, "All drawn");
    if (numberWheel) {
      numberWheel.items = (twoStep ? freeNumbers : openCards().map(card => card.number)).map(k => ({ label: "Group " + k, color: numberColor(k) }));
      drawWheel(numberWheel, "All grouped");
    }
    if (twoStep) {
      peopleWheel.wrap.style.display = drawing() ? "" : "none";
      numberWheel.wrap.style.display = drawing() ? "none" : "";
      step.textContent = finished() ? "" : drawing() ? "Step 1: spin the members" : "Step 2: spin the group numbers";
    } else if (together) {
      step.textContent = finished() ? "" : "Spin a member, then their group";
    }
    spinBtn.textContent = twoStep ? (drawing() ? "Spin member" : "Spin group number") : "Spin";
    allBtn.textContent = twoStep ? (drawing() ? "Spin all members" : "Spin all numbers") : "Spin all";
    drawCards();
  }

  function setBusy(value) {
    busy = value;
    spinBtn.disabled = allBtn.disabled = instantBtn.disabled = busy || finished();
    copyBtn.hidden = !finished();
  }

  function animate(view, to, ms) {
    return new Promise(resolve => {
      const from = view.rot;
      if (ms === 0) { view.rot = to; redraw(); resolve(); return; }
      const t0 = performance.now();
      const frame = now => {
        const t = Math.min(1, (now - t0) / ms);
        view.rot = from + (to - from) * (1 - Math.pow(1 - t, 3));
        drawWheel(view, "");
        if (t < 1 && run === wheelRun) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    });
  }

  /* spin a wheel so that slice `index` ends under the pointer */
  async function turn(view, index, fast) {
    const a = TAU / view.items.length;
    const aim = -Math.PI / 2 - (index + 0.5 + (Math.random() - 0.5) * 0.7) * a; // land anywhere inside the slice
    const delta = (((aim - view.rot) % TAU) + TAU) % TAU;
    const turns = reduced ? 0 : fast ? 2 : SPEEDS[speed].turns;
    await animate(view, view.rot + turns * TAU + delta, reduced ? 0 : fast ? 1100 : SPEEDS[speed].ms);
    view.rot = ((view.rot % TAU) + TAU) % TAU;
  }

  const pause = ms => new Promise(r => setTimeout(r, reduced ? 0 : ms));

  /* two steps: deal like cards, one person to each card in turn, skipping cards that are full */
  function deal(person) {
    const open = openCards();
    const card = twoStep ? open.find(c => cards.indexOf(c) >= dealCursor) || open[0] : open[0];
    card.members.push(person);
    dealCursor = (cards.indexOf(card) + 1) % cards.length;
    return card;
  }

  async function spinOnce(fast) {
    if (drawing()) {
      const winner = randomIndex(remaining.length);
      await turn(peopleWheel, winner, fast);
      if (run !== wheelRun) return false;
      const person = remaining.splice(winner, 1)[0];
      if (together) {
        banner.textContent = person.name + " is drawn. Which group?";
        redraw();
        await pause(fast ? 150 : 500);
        const open = openCards(), pick = randomIndex(open.length);
        await turn(numberWheel, pick, fast);
        if (run !== wheelRun) return false;
        open[pick].members.push(person);
        banner.textContent = person.name + " \u2192 Group " + open[pick].number;
      } else if (twoStep) {
        deal(person);
        banner.textContent = drawing() ? person.name + " is drawn (" + (chosen.length - remaining.length) + " of " + chosen.length + ")" : "Everyone is drawn. Now spin each card's group number.";
      } else {
        const card = deal(person);
        banner.textContent = person.name + " \u2192 Group " + card.number;
      }
    } else {
      const card = nextBlank(), pick = randomIndex(freeNumbers.length);
      banner.textContent = "Which group number for this card?";
      await turn(numberWheel, pick, fast);
      if (run !== wheelRun) return false;
      card.number = freeNumbers.splice(pick, 1)[0];
      banner.textContent = card.members.map(p => p.name).join(", ") + " \u2192 Group " + card.number;
    }
    redraw();
    return true;
  }

  spinBtn.onclick = async () => {
    setBusy(true);
    await spinOnce(false);
    if (run === wheelRun) setBusy(false);
  };
  allBtn.onclick = async () => {
    setBusy(true);
    const wasDrawing = drawing();
    // with two steps, "Spin all" finishes only the step you are on
    while (!finished() && (!twoStep || drawing() === wasDrawing) && await spinOnce(true)) await pause(350);
    if (run === wheelRun) setBusy(false);
  };
  instantBtn.onclick = () => {
    if (drawing()) {
      while (remaining.length) {
        const person = remaining.splice(randomIndex(remaining.length), 1)[0];
        if (together) { const open = openCards(); open[randomIndex(open.length)].members.push(person); } else deal(person);
      }
      banner.textContent = twoStep ? "Everyone is drawn. Now spin each card's group number." : "Everyone is grouped.";
    } else {
      while (freeNumbers.length) nextBlank().number = freeNumbers.splice(randomIndex(freeNumbers.length), 1)[0];
      banner.textContent = "Everyone is grouped.";
    }
    redraw();
    setBusy(false);
  };
  againBtn.onclick = () => startStage(stage, chosen, { mode, sizes, speed });
  copyBtn.onclick = async () => {
    const text = cards.slice().sort((a, b) => a.number - b.number)
      .map(card => "Group " + card.number + "\n" + card.members.map((p, k) => (k + 1) + ". " + p.name).join("\n")).join("\n\n");
    await navigator.clipboard.writeText(text);
    banner.textContent = "Groups copied.";
  };

  const left = el("div", "wheel-left");
  left.append(step, peopleWheel.wrap);
  if (numberWheel) left.appendChild(numberWheel.wrap);
  left.append(banner, actions);
  const layout = el("div", "wheel-stage");
  layout.append(left, groupsBox);
  stage.replaceChildren(layout);
  redraw();
  setBusy(false);
}

/* drawings of the tools that lie on the bench (static, trusted markup) */
const ICON_POOL = '<svg viewBox="0 0 140 104" width="140" height="104" aria-hidden="true" focusable="false"><line x1="8" y1="98" x2="84" y2="30" stroke="#000" stroke-width="12" stroke-linecap="round"/><line x1="8" y1="98" x2="84" y2="30" stroke="#e0a45f" stroke-width="7" stroke-linecap="round"/><line x1="74" y1="39" x2="84" y2="30" stroke="#4a90e2" stroke-width="7" stroke-linecap="round"/><circle cx="104" cy="46" r="27" fill="#000" stroke="#000" stroke-width="3"/><circle cx="104" cy="46" r="11" fill="#fff"/><text x="104" y="51" text-anchor="middle" font-size="14" font-weight="700" fill="#000" font-family="sans-serif">8</text><circle cx="68" cy="82" r="17" fill="#fff3a0" stroke="#000" stroke-width="3"/><circle cx="68" cy="82" r="7" fill="#fff" stroke="#000" stroke-width="2"/></svg>';
const ICON_WHEEL = '<svg viewBox="0 0 104 104" width="104" height="104" aria-hidden="true" focusable="false"><path d="M52 52L52.0 14.0A38 38 0 0 1 84.9 33.0Z" fill="#f6b8dc" stroke="#000" stroke-width="3" stroke-linejoin="round"/><path d="M52 52L84.9 33.0A38 38 0 0 1 84.9 71.0Z" fill="#b9f0b0" stroke="#000" stroke-width="3" stroke-linejoin="round"/><path d="M52 52L84.9 71.0A38 38 0 0 1 52.0 90.0Z" fill="#ffc17a" stroke="#000" stroke-width="3" stroke-linejoin="round"/><path d="M52 52L52.0 90.0A38 38 0 0 1 19.1 71.0Z" fill="#fff3a0" stroke="#000" stroke-width="3" stroke-linejoin="round"/><path d="M52 52L19.1 71.0A38 38 0 0 1 19.1 33.0Z" fill="#b8d8f6" stroke="#000" stroke-width="3" stroke-linejoin="round"/><path d="M52 52L19.1 33.0A38 38 0 0 1 52.0 14.0Z" fill="#ffffff" stroke="#000" stroke-width="3" stroke-linejoin="round"/><circle cx="52" cy="52" r="38" fill="none" stroke="#000" stroke-width="5"/><circle cx="52" cy="52" r="8" fill="#fff" stroke="#000" stroke-width="4"/><path d="M42 3h20l-10 17z" fill="#000"/></svg>';

/* ---------- tool list: add a new tool by adding one entry here ---------- */
const TOOLS = [
  { id: "split", tab: "Split table bill", icon: ICON_POOL, mount: mountSplitTool },
  { id: "wheel", tab: "Group wheel", icon: ICON_WHEEL, mount: mountWheelTool }
];

async function init() {
  const ctx = await requireAuth();
  if (!ctx) return;
  renderBar(ctx, "tools");
  const bench = document.getElementById("toolBench");
  const host = document.getElementById("toolHost");
  const TILTS = [-5, 4, -3, 6], DROPS = [0, 18, 6, 22]; // tools are laid down at slightly different angles and heights
  const buttons = TOOLS.map((tool, i) => {
    const item = el("button", "bench-tool");
    item.type = "button";
    item.style.setProperty("--tilt", TILTS[i % TILTS.length] + "deg");
    item.style.setProperty("--dy", DROPS[i % DROPS.length] + "px");
    item.style.setProperty("--i", String(i));
    const art = el("span", "bench-art");
    art.innerHTML = tool.icon;
    item.append(art, el("span", "bench-label", tool.tab));
    item.onclick = () => show(tool);
    bench.appendChild(item);
    return item;
  });
  const show = tool => {
    buttons.forEach((item, i) => {
      const on = TOOLS[i] === tool;
      item.classList.toggle("on", on);
      item.setAttribute("aria-pressed", String(on));
    });
    host.replaceChildren();
    tool.mount(host);
  };
}

init();
