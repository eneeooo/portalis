/*
 * Portalis | Class schedule  (schedule.html)
 * Page script: schedule.js
 *
 * Weekly class timetable. Staff get an editor. It can also draw a
 * schedule wallpaper image on a canvas.
 *
 * Load order: this file runs after the scripts below (see schedule.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - assets/js/config.js
 *   - assets/js/core/common.js
 *   - assets/js/core/semester.js
 */

// PARSER START
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SHORT = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const KEYS = { subject: "subject", class: "subject", day: "day", days: "day", time: "time", room: "room", instructor: "instructor", teacher: "instructor" };

const isTba = s => !s || /^tba$/i.test(s.trim());
const hhmm = t => String(t).slice(0, 5);
const ALL_DAY_START = "00:00", ALL_DAY_END = "23:59";
function fmtRange(r) {
  if (!r.start) return "Time TBA";
  return r.start === ALL_DAY_START && r.end === ALL_DAY_END ? "All day" : fmtTime(r.start) + " - " + fmtTime(r.end);
}
const toMin = t => { const [h, m] = hhmm(t).split(":").map(Number); return h * 60 + m; };
function fmtTime(t) {
  const [h, m] = hhmm(t).split(":").map(Number);
  return ((h % 12) || 12) + ":" + String(m).padStart(2, "0") + " " + (h < 12 ? "AM" : "PM");
}

function parseDays(text) {
  if (isTba(text)) return [null];
  const out = [];
  for (const part of text.split(/\s*(?:,|\/|&|\+|\band\b)\s*/i).filter(Boolean)) {
    const i = SHORT.indexOf(part.slice(0, 3).toLowerCase());
    if (i < 0) throw new Error('Unknown day "' + part + '".');
    if (!out.includes(i + 1)) out.push(i + 1);
  }
  return out;
}

function parseClock(s) {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(?:([ap])\.?m\.?)?$/i.exec(s.trim());
  if (!m) throw new Error('Cannot read the time "' + s.trim() + '".');
  const c = { h: Number(m[1]), m: Number(m[2] || 0), mer: m[3] ? (m[3].toLowerCase() === "p" ? "pm" : "am") : null };
  if (c.m > 59) throw new Error('Cannot read the time "' + s.trim() + '".');
  if (c.mer ? (c.h < 1 || c.h > 12) : c.h > 23) throw new Error('Cannot read the time "' + s.trim() + '".');
  return c;
}
const minutes = (c, mer) => (mer ? (c.h % 12) + (mer === "pm" ? 12 : 0) : c.h) * 60 + c.m;
const clockText = min => String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0");

// "11:30 AM - 1:00 PM", "1:00 to 2:30 PM" (AM/PM may be written once, at the end). Returns { start, end } as HH:MM.
function parseRange(text) {
  if (isTba(text)) return { start: null, end: null };
  if (/^all[ -]?day$/i.test(text.trim())) return { start: ALL_DAY_START, end: ALL_DAY_END };
  const parts = text.split(/\s*(?:-|\u2013|\u2014|\bto\b)\s*/i);
  if (parts.length !== 2) throw new Error('Write the time as "start - end", for example 1:00 PM - 2:30 PM.');
  const s = parseClock(parts[0]), e = parseClock(parts[1]);
  const ambiguous = c => !c.mer && c.h >= 1 && c.h <= 12;
  let sMer = s.mer, eMer = e.mer;
  if (ambiguous(e) && !eMer) {
    if (!sMer) throw new Error("Add AM or PM to the time.");
    eMer = sMer;
  }
  if (ambiguous(s) && !sMer) sMer = eMer;
  let sm = minutes(s, sMer), em = minutes(e, eMer);
  if (sm >= em && !s.mer && ambiguous(s)) { sMer = sMer === "pm" ? "am" : "pm"; sm = minutes(s, sMer); }
  if (sm >= em && !e.mer && ambiguous(e) && eMer === "am") { eMer = "pm"; em = minutes(e, eMer); }
  if (sm >= em) throw new Error("The end time must be after the start time.");
  return { start: clockText(sm), end: clockText(em) };
}

// Returns [{ num, errors: [], rows: [{ day, start, end, subject, room, instructor }] }]
function parseSchedule(text) {
  const blocks = text.split(/\r?\n[ \t]*\r?\n/).map(b => b.trim()).filter(Boolean);
  return blocks.map((block, i) => {
    const item = { num: i + 1, errors: [], rows: [] };
    const f = {};
    block.split(/\r?\n/).forEach(line => {
      if (!line.trim()) return;
      const m = /^\s*([A-Za-z]+)\s*:\s*(.*)$/.exec(line);
      const key = m && KEYS[m[1].toLowerCase()];
      if (!key) { item.errors.push('Line not understood: "' + line.trim() + '".'); return; }
      if (key in f) { item.errors.push("\"" + m[1] + ":\" is written twice."); return; }
      f[key] = m[2].trim();
    });
    if (!f.subject) item.errors.push("Subject is required.");
    else if (f.subject.length > 120) item.errors.push("Subject is longer than 120 characters.");
    if ((f.room || "").length > 60) item.errors.push("Room is longer than 60 characters.");
    if ((f.instructor || "").length > 80) item.errors.push("Instructor is longer than 80 characters.");
    let days = [null], range = { start: null, end: null };
    try { days = parseDays(f.day || ""); } catch (e) { item.errors.push(e.message); }
    try { range = parseRange(f.time || ""); } catch (e) { item.errors.push(e.message); }
    if (!item.errors.length) {
      days.forEach(day => item.rows.push({ day, start: range.start, end: range.end, subject: f.subject, room: f.room || "", instructor: f.instructor || "" }));
    }
    return item;
  });
}

function rowOrder(a, b) {
  return (a.day || 99) - (b.day || 99) || String(a.start || "99").localeCompare(String(b.start || "99")) || a.subject.localeCompare(b.subject);
}

// The same format, written back out so the current schedule can be edited as text.
function serialize(rows) {
  return rows.slice().sort(rowOrder).map(r => {
    const lines = ["Subject: " + r.subject, "Day: " + (r.day ? DAYS[r.day - 1] : "TBA"), "Time: " + (r.start ? fmtRange(r) : "TBA")];
    if (r.room) lines.push("Room: " + r.room);
    if (r.instructor) lines.push("Instructor: " + r.instructor);
    return lines.join("\n");
  }).join("\n\n");
}
// PARSER END

// ---------------------------------------------------------------- countdown
// Seconds left before a class starts (or ends) -> the label and look of the small timer on a class card.
// state: "upcoming" (plain), "soon" (15 min or less, amber), "urgent" (1 min or less, red), "live", "done".
const SOON_SECONDS = 15 * 60, URGENT_SECONDS = 60;
function span(totalSec) {
  const min = Math.ceil(totalSec / 60);
  return min >= 60 ? Math.floor(min / 60) + "h" + (min % 60 ? " " + (min % 60) + "m" : "") : min + " min";
}
function countdownFor(nowSec, startMin, endMin) {
  const toStart = startMin * 60 - nowSec, toEnd = endMin * 60 - nowSec;
  if (toEnd <= 0) return { state: "done", text: "Class done" };
  if (toStart <= 0) return { state: "live", text: "In progress \u00b7 " + span(toEnd) + " left" };
  if (toStart <= URGENT_SECONDS) return { state: "urgent", text: "Starts in " + (toStart >= 60 ? "1 min" : toStart + "s") };
  return { state: toStart <= SOON_SECONDS ? "soon" : "upcoming", text: "Starts in " + span(toStart) };
}

(async function () {
  const $ = id => document.getElementById(id);
  const ctx = await requireAuth();
  if (!ctx) return;
  renderBar(ctx, "schedule");
  const staff = !!ctx.isAdmin;   // admins and officers only; everyone else can only view

  const EXAMPLE = [
    "Subject: ITE113, Intermediate Programming", "Day: Tuesday, Friday", "Time: 10:30 AM - 1:30 PM", "Room: M306", "Instructor: Mr. Cruz", "",
    "Subject: UID102, University Identity 2", "Day: TBA", "Time: TBA", "",
    "Subject: Free time", "Day: Saturday", "Time: All day"
  ].join("\n");
  const TEMPLATE = "Subject: \nDay: \nTime: \nRoom: \nInstructor: ";

  let sections = [];
  let section = "";
  let semesters = [];
  let term = "";
  let rows = [];
  let checked = null;   // rows from the last successful "Check schedule"

  const msg = $("msg");
  function say(text, isError) { msg.className = "msg" + (isError ? " err" : ""); msg.textContent = text || ""; }
  function todayDow() {
    const name = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "Asia/Manila" }).format(new Date());
    return DAYS.indexOf(name) + 1;
  }

  function nowManilaMinutes() {
    const parts = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Manila" }).formatToParts(new Date());
    const get = type => Number(parts.find(p => p.type === type).value);
    return get("hour") * 60 + get("minute");
  }
  function nowManilaSeconds() {
    const parts = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone: "Asia/Manila" }).formatToParts(new Date());
    const get = type => Number(parts.find(p => p.type === type).value);
    return get("hour") * 3600 + get("minute") * 60 + get("second");
  }

  async function loadSections() {
    const { data, error } = await sb.from("schedule_sections").select("name").order("name");
    if (error) throw error;
    sections = data.map(r => r.name);
    const saved = localStorage.getItem("portalis.schedule.section");
    section = sections.includes(section) ? section : (sections.includes(saved) ? saved : (sections[0] || ""));
    const select = $("secSelect");
    select.replaceChildren();
    sections.forEach(name => { const o = el("option", "", name); o.value = name; select.appendChild(o); });
    select.value = section;
  }
  function updateTermUi() {
    const now = currentTerm(semesters);
    const select = $("termSelect");
    select.replaceChildren();
    TERMS.forEach(t => { const o = el("option", "", termLabel(t) + (t === now ? " (current)" : "")); o.value = t; select.appendChild(o); });
    select.value = term;
    if (staff) {
      $("makeCurrentBtn").disabled = term === now;
      $("makeCurrentBtn").textContent = term === now ? "This is the current semester" : "Make this the current semester";
    }
  }
  async function loadTerms() {
    semesters = await loadSemesters();
    if (!term) term = currentTerm(semesters);
    updateTermUi();
  }
  async function loadRows() {
    rows = [];
    if (!section) return;
    const { data, error } = await sb.from("class_schedule").select("day_of_week,start_time,end_time,subject,room,instructor").eq("section", section).eq("term", term);
    if (error) throw error;
    rows = data.map(r => ({ day: r.day_of_week, start: r.start_time ? hhmm(r.start_time) : null, end: r.end_time ? hhmm(r.end_time) : null, subject: r.subject, room: r.room || "", instructor: r.instructor || "" })).sort(rowOrder);
  }

  // ---------------------------------------------------------------- view
  function paintCountdown(node) {
    const { state, text } = countdownFor(nowManilaSeconds(), Number(node.dataset.start), Number(node.dataset.end));
    const changed = node.dataset.state && node.dataset.state !== state;
    node.dataset.state = state;
    node.className = "sched-countdown cd-" + state;
    node.textContent = text;
    return changed;
  }
  // Only today's timed classes get a countdown; "All day" and TBA classes have nothing to count to.
  function classCard(r, isNow, withCountdown) {
    const card = el("div", "sched-item" + (isNow ? " now" : ""));
    card.appendChild(el("div", "sched-time", fmtRange(r)));
    card.appendChild(el("div", "sched-subject", r.subject));
    const meta = [r.room, r.instructor].filter(Boolean).join(" · ");
    if (meta) card.appendChild(el("div", "sched-meta", meta));
    if (withCountdown && r.start && !(r.start === ALL_DAY_START && r.end === ALL_DAY_END)) {
      const timer = el("div", "sched-countdown");
      timer.dataset.start = toMin(r.start);
      timer.dataset.end = toMin(r.end);
      paintCountdown(timer);
      card.appendChild(timer);
    }
    return card;
  }
  // Runs every second: refreshes the timers, and redraws the board when a class starts or ends.
  function tickCountdowns() {
    let changed = false;
    document.querySelectorAll(".sched-countdown").forEach(node => { if (paintCountdown(node)) changed = true; });
    if (changed) renderView();
  }
  function renderView() {
    const board = $("board");
    board.replaceChildren();
    $("wpMenu").hidden = !rows.length;
    if (!section) { board.appendChild(el("p", "hint", staff ? "No section yet. Use + New section." : "No schedule yet.")); return; }
    if (!rows.length) board.appendChild(el("p", "hint", "No schedule for " + termLabel(term) + " yet." + (staff ? " Press Edit schedule to add it." : "")));
    const grid = el("div", "sched-grid");
    const today = todayDow();
    const nowMin = nowManilaMinutes();
    const isNow = r => r.day === today && r.start && nowMin >= toMin(r.start) && nowMin < toMin(r.end);
    DAYS.forEach((name, i) => {
      const col = el("section", "sched-day" + (i + 1 === today ? " today" : ""));
      col.appendChild(el("h3", "", name));
      const list = rows.filter(r => r.day === i + 1);
      if (!list.length) col.appendChild(el("p", "hint sched-none", "No class"));
      list.forEach(r => col.appendChild(classCard(r, isNow(r), i + 1 === today)));
      grid.appendChild(col);
    });
    board.appendChild(grid);
    const tba = rows.filter(r => !r.day);
    if (tba.length) {
      const box = el("section", "sched-day sched-tba");
      box.appendChild(el("h3", "", "TBA"));
      tba.forEach(r => box.appendChild(classCard(r)));
      board.appendChild(box);
    }
  }

  // ---------------------------------------------------------------- wallpaper
  // Drawn on a 720-wide layout, then scaled so the whole week fits the device screen in one image.
  const WP = { w: 720, pad: 56, bg: "#f6f3ee", ink: "#1a1a1a", muted: "#8a857d", line: "#e2ded6", font: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' };
  const WP_COLORS = ["#c98b73", "#7d98b5", "#7ea08a", "#2f5d4a", "#d7b45a", "#b0646f", "#6fa3a8", "#9f83b8", "#9aa27a"];

  // Days with identical classes share one block (Mon + Thu -> "MON · THU"); TBA classes go last.
  function wallpaperGroups() {
    const groups = [];
    DAYS.forEach((_, i) => {
      const list = rows.filter(r => r.day === i + 1);
      const sig = JSON.stringify(list.map(r => [r.start, r.end, r.subject, r.room, r.instructor]));
      const g = groups.find(x => x.sig === sig);
      if (g) g.days.push(i); else groups.push({ sig, days: [i], list });
    });
    const tba = rows.filter(r => !r.day);
    if (tba.length) groups.push({ days: null, list: tba });
    return groups;
  }
  const groupHeight = g => g.list.length ? 58 + 76 * g.list.length : 120;

  function splitSubject(subject) {
    const m = /^([A-Za-z]{2,5}\s?\d{2,4}[A-Za-z]?)\s*,\s*(.+)$/.exec(subject);
    return m ? { code: m[1], name: m[2] } : { code: "", name: subject };
  }
  function fit(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
    return t.trimEnd() + "…";
  }

  function drawWallpaper(ctx, W, H) {
    const groups = wallpaperGroups();
    const contentH = 33 + groups.reduce((n, g) => n + groupHeight(g), 0) + 20;
    const topMargin = H * 0.08, bottomMargin = H * 0.05;
    const scale = Math.min(W / WP.w, (H - topMargin - bottomMargin) / contentH);
    const colors = new Map();
    rows.forEach(r => { if (!colors.has(r.subject)) colors.set(r.subject, WP_COLORS[colors.size % WP_COLORS.length]); });

    ctx.fillStyle = WP.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate((W - WP.w * scale) / 2, topMargin);
    ctx.scale(scale, scale);
    ctx.textBaseline = "middle";
    const left = WP.pad, right = WP.w - WP.pad;

    let y = 33;
    groups.forEach(g => {
      const label = g.days ? g.days.map(i => DAYS[i].slice(0, 3).toUpperCase()).join(" · ") : "TBA";
      ctx.textAlign = "left";
      ctx.font = "700 14px " + WP.font;
      ctx.letterSpacing = "1px";
      ctx.fillStyle = WP.muted;
      ctx.fillText(label, left, y);
      const labelW = ctx.measureText(label).width;
      ctx.letterSpacing = "0px";
      ctx.fillStyle = WP.line;
      ctx.fillRect(left + labelW + 16, y - 0.5, right - left - labelW - 16, 1);

      if (!g.list.length) {
        ctx.font = "400 18px " + WP.font;
        ctx.fillStyle = "#b5b0a7";
        ctx.fillText("free day", left, y + 46);
      }
      g.list.forEach((r, i) => {
        const top = y + 35 + 76 * i;
        ctx.fillStyle = colors.get(r.subject);
        ctx.beginPath();
        ctx.roundRect(left, top, 5, 56, 2.5);
        ctx.fill();

        const { code, name } = splitSubject(r.subject);
        const side = [code, r.room].filter(Boolean).join(" · ");
        const textX = left + 24;
        ctx.font = "400 16px " + WP.font;
        const sideW = ctx.measureText(side).width;
        ctx.textAlign = "right";
        ctx.fillStyle = WP.muted;
        ctx.fillText(side, right, top + 39);

        ctx.textAlign = "left";
        ctx.font = "500 22px " + WP.font;
        ctx.fillStyle = WP.ink;
        ctx.fillText(fit(ctx, name, right - textX), textX, top + 11);
        ctx.font = "400 16px " + WP.font;
        ctx.fillStyle = WP.muted;
        const when = fmtRange(r).replace(" - ", " – ") + (r.instructor ? " · " + r.instructor : "");
        ctx.fillText(fit(ctx, when, right - sideW - 16 - textX), textX, top + 39);
      });
      y += groupHeight(g);
    });
    ctx.restore();
  }

  // Exact screen resolution. Phones are always portrait; computers keep their screen shape.
  function screenSize() {
    const dpr = window.devicePixelRatio || 1;
    let W = Math.round(screen.width * dpr), H = Math.round(screen.height * dpr);
    if (matchMedia("(pointer: coarse)").matches && W > H) [W, H] = [H, W];
    return { W, H };
  }

  function downloadWallpaper(ext) {
    const { W, H } = screenSize();
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    drawWallpaper(canvas.getContext("2d"), W, H);
    canvas.toBlob(blob => {
      if (!blob) { say("Could not create the image on this device.", true); return; }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "schedule-" + section.replace(/[^\w-]+/g, "-") + "." + ext;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, ext === "png" ? "image/png" : "image/jpeg", 0.95);
  }
  function closeWpMenu() { $("wpOptions").hidden = true; $("wpToggle").setAttribute("aria-expanded", "false"); }
  $("wpToggle").onclick = e => {
    e.stopPropagation();
    $("wpOptions").hidden = !$("wpOptions").hidden;
    // open toward the side that has room, so the options never leave the screen
    $("wpOptions").classList.toggle("wp-right", $("wpToggle").getBoundingClientRect().left + $("wpOptions").offsetWidth > window.innerWidth - 8);
    $("wpToggle").setAttribute("aria-expanded", String(!$("wpOptions").hidden));
  };
  $("wpOptions").onclick = e => {
    const pick = e.target.closest("[data-ext]");
    if (pick) downloadWallpaper(pick.dataset.ext);
  };
  document.addEventListener("click", closeWpMenu);
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeWpMenu(); });

  // ---------------------------------------------------------------- edit (staff)
  function renderPreview(items) {
    const box = $("preview");
    box.replaceChildren();
    items.forEach(item => {
      const card = el("div", "ev-preview-item" + (item.errors.length ? " bad" : ""));
      card.appendChild(el("span", "ev-preview-num", "Class " + item.num));
      if (item.errors.length) {
        const ul = el("ul", "ev-errors");
        item.errors.forEach(e => ul.appendChild(el("li", "", e)));
        card.appendChild(ul);
      } else {
        const r = item.rows[0];
        card.appendChild(el("div", "sched-line", r.subject));
        const days = item.rows.map(x => x.day ? DAYS[x.day - 1] : "TBA").join(", ");
        card.appendChild(el("div", "sched-line hint", days + " · " + fmtRange(r) + (r.room ? " · " + r.room : "") + (r.instructor ? " · " + r.instructor : "")));
      }
      box.appendChild(card);
    });
  }
  function resetCheck() { checked = null; $("saveRow").hidden = true; }
  function openEditor() {
    say("");
    $("editorTitle").textContent = "Edit schedule: " + section + ", " + termLabel(term);
    $("schedText").value = serialize(rows);
    $("exampleBox").textContent = EXAMPLE;
    $("preview").replaceChildren();
    resetCheck();
    $("editor").hidden = false;
    $("editBtn").hidden = true;
    $("secSelect").disabled = true;
    $("termSelect").disabled = true;
    $("staffBar").hidden = true;
  }
  function closeEditor() {
    $("editor").hidden = true;
    $("editBtn").hidden = !section;
    $("secSelect").disabled = false;
    $("termSelect").disabled = false;
    $("staffBar").hidden = false;
  }

  async function run(fn) {
    try { await fn(); } catch (e) {
      const text = String((e && e.message) || e);
      say(/semesters|class_schedule\.term|save_class_schedule/i.test(text)
        ? (staff ? "Semesters aren't set up yet. Run migration_semesters.sql in the Supabase SQL editor, then reload this page." : "The schedule isn't available yet.")
        : /schedule_sections|class_schedule|does not exist|schema cache|relation/i.test(text)
        ? (staff ? "The schedule isn't set up yet. Run migration_class_schedule.sql in the Supabase SQL editor, then reload this page." : "The schedule isn't available yet.")
        : text, true);
    }
  }
  async function refresh() { await loadRows(); renderView(); if (staff) $("editBtn").hidden = !section; }

  $("secSelect").onchange = () => run(async () => {
    section = $("secSelect").value;
    localStorage.setItem("portalis.schedule.section", section);
    say("");
    await refresh();
  });

  $("termSelect").onchange = () => run(async () => {
    term = $("termSelect").value;
    updateTermUi();
    say("");
    await refresh();
  });

  if (staff) {
    $("makeCurrentBtn").onclick = () => run(async () => {
      const { error } = await sb.rpc("set_current_semester", { p_term: term });
      if (error) throw error;
      semesters = await loadSemesters();
      updateTermUi();
      say(termLabel(term) + " is now the current semester.");
    });
    $("editBtn").onclick = openEditor;
    $("editorClose").onclick = closeEditor;
    $("schedText").oninput = resetCheck;
    $("useExample").onclick = () => { $("schedText").value = EXAMPLE; resetCheck(); };
    $("templateBtn").onclick = () => {
      const t = $("schedText");
      t.value = (t.value.trim() ? t.value.replace(/\s*$/, "") + "\n\n" : "") + TEMPLATE;
      resetCheck(); t.focus();
    };
    $("clearBtn").onclick = () => { $("schedText").value = ""; $("preview").replaceChildren(); resetCheck(); };
    $("checkBtn").onclick = () => {
      const items = parseSchedule($("schedText").value);
      renderPreview(items);
      const bad = items.filter(i => i.errors.length).length;
      const count = items.reduce((n, i) => n + i.rows.length, 0);
      if (!items.length) { resetCheck(); say("Nothing to check. Add at least one class.", true); return; }
      say("");
      if (bad) { resetCheck(); say("Fix the " + bad + " class" + (bad > 1 ? "es" : "") + " marked in red, then check again.", true); return; }
      checked = items.flatMap(i => i.rows);
      $("saveHint").textContent = count + " class slot" + (count > 1 ? "s" : "") + " ready. Saving replaces the whole " + termLabel(term) + " schedule of " + section + ".";
      $("saveRow").hidden = false;
    };
    $("saveBtn").onclick = () => run(async () => {
      if (!checked) throw new Error("Check the schedule first.");
      const payload = checked.map(r => ({ day: r.day, start: r.start, end: r.end, subject: r.subject, room: r.room, instructor: r.instructor }));
      const { error } = await sb.rpc("save_class_schedule", { p_section: section, p_term: term, p_rows: payload });
      if (error) throw error;
      rows = checked.slice().sort(rowOrder);
      closeEditor();
      renderView();
      say("Schedule saved.");
    });
    $("addSecBtn").onclick = () => run(async () => {
      const name = (prompt("New section name (example: BSIT-13):") || "").trim();
      if (!name) return;
      if (sections.includes(name)) throw new Error("That section already exists.");
      const { error } = await sb.from("schedule_sections").insert({ name });
      if (error) throw error;
      section = name;
      localStorage.setItem("portalis.schedule.section", name);
      await loadSections();
      await refresh();
      say("Section added. Press Edit schedule to add its classes.");
    });
    $("delSecBtn").onclick = () => run(async () => {
      if (!section) return;
      if (!confirm("Delete section " + section + " and its whole schedule?")) return;
      const { error } = await sb.from("schedule_sections").delete().eq("name", section);
      if (error) throw error;
      section = "";
      await loadSections();
      await refresh();
      say("Section deleted.");
    });
  } else {
    $("editBtn").remove(); $("staffBar").remove(); $("editor").remove();
  }

  await run(async () => { await loadTerms(); await loadSections(); await refresh(); });
  setInterval(renderView, 60000);
  setInterval(tickCountdowns, 1000);
})();