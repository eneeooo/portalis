/*
 * Portalis | Attendance  (attendance.html)
 * Page script: attendance.js
 *
 * Class attendance sheet with a semester/subject bar, a date pager and
 * totals. Exports to PDF/XLSX or prints through attendance-export.js.
 *
 * Load order: this file runs after the scripts below (see attendance.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - exceljs@4.4.0 (CDN)
 *   - jspdf@2.5.1 (CDN)
 *   - jspdf-autotable@3.8.2 (CDN)
 *   - assets/js/config.js
 *   - assets/js/core/common.js
 *   - assets/js/core/semester.js
 *   - assets/js/features/attendance-export.js
 */

/* Change these three lines for a new class. ACADEMIC_YEAR is the class's 1st-year school year;
   the school year of every later year is worked out from it. */
const SCHOOL = "UNIVERSIDAD DE MANILA";
const ACADEMIC_YEAR = "2026-2027";
const CLASS_LABEL = "BSIT-12";

const CYCLE = ["", "present", "absent", "late", "excused"];
const GLYPH = { present: "\u2713", absent: "X", late: "L", excused: "E", noprof: "-" };
const NAME = { present: "Present", absent: "Absent", late: "Late", excused: "Excused", noprof: "No prof" };
const $ = id => document.getElementById(id);

/* Every class date belongs to one term: "<year>-<semester>", e.g. "2-1" = 2nd Year, 1st Sem.
   TERMS, termLabel, loadSemesters, currentTerm and termForDate come from semester.js. */
function termAY(t) { const start = Number(ACADEMIC_YEAR.slice(0, 4)) + Number(t[0]) - 1; return start + "-" + (start + 1); }
function ayOf(list) { const a = termAY(list[0].term), b = termAY(list[list.length - 1].term); return a === b ? a : a + " to " + b; }

let ctx, canEdit = false, students = [], sessions = [], schedule = [], semesters = [], currentId = null, currentSubject = "", termFilter = null;
const marks = new Map();          // "sessionId:userId" -> status
const writeQueue = new Map();     // per-cell write chain so rapid clicks land in order
let pendingWrites = 0, reloadTimer = 0;

function message(text, bad) { $("msg").className = "msg" + (bad ? " err" : " ok"); $("msg").textContent = text; }
const keyOf = (s, u, subject) => s + ":" + subject + ":" + u;
const subjectName = name => name.replace(/\s*\([^)]*\)/g, "").trim();   // drops anything in parentheses
const subjectCode = name => name.split(",")[0].trim();           // "MST101, Living in the IT Era" -> "MST101"
const dayOfWeek = iso => dateObj(iso).getDay() || 7;             // 1 = Monday ... 7 = Sunday, same as class_schedule
function subjectsOn(session) {                                    // this semester's schedule, this weekday
  const day = dayOfWeek(session.session_date);
  return [...new Set(schedule.filter(r => r.term === session.term && r.day_of_week === day).map(r => r.subject))];
}
function updateNewTermNote() {
  const date = $("newDate").value;
  const term = date ? termForDate(semesters, date) : null;
  $("newTermNote").textContent = !date ? "" : term
    ? "This date goes to " + termLabel(term) + "."
    : "No semester starts on or before this date yet. An admin or officer can set the start dates in the Semester tab.";
}
const subjectsOfTerms = terms => [...new Set(schedule.filter(r => r.day_of_week && terms.includes(r.term)).map(r => r.subject))].sort();
/* Export subject list follows the chosen dates: the current semester for "all dates", otherwise the semester(s) those dates belong to. */
function subjectsForRange(v) {
  if (v === "all") return subjectsOfTerms([currentTerm(semesters)]);
  if (v === "current") return subjectsOfTerms(currentSession() ? [currentSession().term] : []);
  if (v[0] === "t") return subjectsOfTerms([v.slice(2)]);
  return subjectsOfTerms([...new Set(sessions.filter(x => x.session_date.startsWith(v.slice(2))).map(x => x.term))]);
}
function manilaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function dateObj(iso) { return new Date(iso + "T12:00:00"); }
function shortDate(iso) { return dateObj(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }); }
function longDate(iso) { return dateObj(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }); }
function weekday(iso) { return dateObj(iso).toLocaleDateString("en-US", { weekday: "short" }); }
function fullDate(iso) { return dateObj(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); }
function monthLabel(key) { return dateObj(key + "-01").toLocaleDateString("en-US", { month: "long", year: "numeric" }); }
function fullName(st) { return st.display_name; }
function initialsOf(name) {
  const words = String(name || "").replace(/,/g, " ").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}
function avatarEl(student) {
  const a = el("span", "att-avatar", initialsOf(fullName(student)));
  let hash = 0;
  String(student.user_id || fullName(student)).split("").forEach(ch => { hash = (hash * 31 + ch.charCodeAt(0)) % 360; });
  a.style.background = "hsl(" + hash + " 70% 82%)";
  a.setAttribute("aria-hidden", "true");
  return a;
}
function rateOf(c) {
  const denom = c.present + c.late + c.absent;
  return denom ? Math.round((c.present + c.late) / denom * 100) : null;
}
function fillRate(td, c) {
  const pct = rateOf(c);
  td.className = "att-total att-rate " + (pct === null ? "" : pct >= 90 ? "good" : pct >= 75 ? "ok" : "low");
  td.replaceChildren();
  const wrap = el("div", "att-rate-wrap");
  const bar = el("span", "att-rate-bar");
  const fill = document.createElement("i");
  fill.style.width = (pct === null ? 0 : pct) + "%";
  bar.appendChild(fill);
  wrap.append(bar, el("span", "att-rate-text", pct === null ? "\u2014" : pct + "%"));
  td.title = pct === null ? "No attendance recorded yet" : pct + "% of marked dates attended (excused not counted)";
  td.appendChild(wrap);
}
function markedOn(session) {
  let n = 0;
  subjectsOn(session).forEach(subject => students.forEach(st => { if (marks.get(keyOf(session.id, st.user_id, subject))) n++; }));
  return n;
}
let attFilter = "all";
function applyFilter() {
  const q = $("attSearch").value.trim().toLowerCase();
  let shown = 0, total = 0;
  document.querySelectorAll("#sheet tbody tr").forEach(tr => {
    total++;
    const ok = (attFilter === "all" || tr.dataset.status === attFilter) && (!q || (tr.dataset.name || "").includes(q));
    tr.classList.toggle("att-hide", !ok);
    if (ok) shown++;
  });
  $("filterCount").textContent = total && shown !== total ? "Showing " + shown + " of " + total : "";
  $("filterBar").style.display = total ? "" : "none";
}
function friendly(error) {
  const text = (error && error.message) || String(error);
  if (/semesters|class_schedule\.term/i.test(text)) {
    return "Semesters are not set up yet. Run migration_semesters.sql in the Supabase SQL Editor, then refresh. (" + text + ")";
  }
  if (/attendance_records\.subject|column .*\bsubject\b|class_schedule/i.test(text)) {
    return "Subject attendance is not set up yet. Run migration_attendance_subjects.sql (and migration_class_schedule.sql if the schedule is missing) in the Supabase SQL Editor, then refresh. (" + text + ")";
  }
  if (/attendance_sessions\.term|column .*\bterm\b/i.test(text)) {
    return "Semesters are not set up yet. Run migration_attendance_terms.sql in the Supabase SQL Editor, then refresh. (" + text + ")";
  }
  if (/function .*get_attendance_roster|attendance_(sessions|records)|schema cache|does not exist/i.test(text)) {
    return "Attendance is not set up yet. Run migration_attendance_presence.sql and then migration_memories_and_updates.sql in the Supabase SQL Editor, then refresh. (" + text + ")";
  }
  return text;
}
const currentSession = () => sessions.find(s => s.id === currentId) || null;
const shown = () => termFilter === "all" ? sessions : sessions.filter(s => s.term === termFilter);
const currentIndex = () => shown().findIndex(s => s.id === currentId);

async function init() {
  ctx = await requireAuth(); if (!ctx) return;
  renderBar(ctx, "attendance");
  canEdit = ctx.isAdmin;
  $("staffTools").style.display = canEdit ? "block" : "none";
  $("intro").textContent = canEdit
    ? "You can mark attendance as an " + (ctx.role === "admin" ? "admin" : "officer") + ". Everyone else can only view the sheet."
    : "BSIT-12 class attendance. This sheet is view-only; admins and officers record attendance.";
  $("newDate").value = manilaToday();
  await loadAll();
  subscribeLive();
}

async function fetchAllRecords() {
  const rows = [], size = 1000;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await sb.from("attendance_records")
      .select("session_id,user_id,subject,status")
      .order("session_id").order("user_id").order("subject")
      .range(offset, offset + size - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < size) break;
  }
  return rows;
}

async function loadAll() {
  try {
    const [rosterRes, sessionRes, scheduleRes, semesterRows, records] = await Promise.all([
      sb.rpc("get_attendance_roster"),
      sb.from("attendance_sessions").select("id,session_date,label,term").order("session_date"),
      sb.from("class_schedule").select("term,day_of_week,subject").eq("section", CLASS_LABEL).order("start_time"),
      loadSemesters(),
      fetchAllRecords()
    ]);
    if (rosterRes.error) throw rosterRes.error;
    if (sessionRes.error) throw sessionRes.error;
    if (scheduleRes.error) throw scheduleRes.error;
    students = rosterRes.data || [];
    sessions = sessionRes.data || [];
    schedule = scheduleRes.data || [];
    semesters = semesterRows;
    marks.clear();
    records.forEach(r => marks.set(keyOf(r.session_id, r.user_id, r.subject), r.status));
    if (termFilter === null) termFilter = currentTerm(semesters);
    if (termFilter !== "all" && !shown().length) termFilter = "all";
    if (!currentSession()) {
      const today = manilaToday(), list = shown();
      const pick = list.find(s => s.session_date === today) || list[list.length - 1] || null;
      currentId = pick ? pick.id : null;
    }
    render();
    updateNewTermNote();
  } catch (error) {
    message(friendly(error), true);
  }
}

function subscribeLive() {
  const refresh = () => {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => { if (pendingWrites === 0) loadAll(); else refresh(); }, 600);
  };
  try {
    sb.channel("attendance-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "attendance_records" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "attendance_sessions" }, refresh)
      .subscribe();
  } catch (_) { /* live updates are optional */ }
}

function monthsList() { return [...new Set(sessions.map(s => s.session_date.slice(0, 7)))].sort(); }

function renderTermPicker() {
  const pick = $("termPick");
  pick.replaceChildren();
  const all = el("option", "", "All semesters"); all.value = "all"; pick.appendChild(all);
  TERMS.forEach(t => {
    const list = sessions.filter(s => s.term === t);
    if (!list.length) return;
    const o = el("option", "", termLabel(t) + " \u00b7 starts " + fullDate(list[0].session_date) + " \u00b7 " + list.length + (list.length === 1 ? " date" : " dates"));
    o.value = t;
    pick.appendChild(o);
  });
  pick.value = termFilter;
}

function countsFor(userId, list, subject) {
  const c = { present: 0, late: 0, absent: 0, excused: 0, noprof: 0 };
  list.forEach(s => { const m = marks.get(keyOf(s.id, userId, subject)); if (m) c[m]++; });
  return c;
}
function presentOn(session, subject) {
  let n = 0;
  students.forEach(st => { const m = marks.get(keyOf(session.id, st.user_id, subject)); if (m === "present" || m === "late") n++; });
  return n;
}

function renderPager() {
  renderTermPicker();
  const list = shown();
  const pick = $("datePick");
  pick.replaceChildren();
  list.forEach(s => {
    const o = el("option", "", longDate(s.session_date) + (s.label ? " \u00b7 " + s.label : ""));
    o.value = String(s.id);
    pick.appendChild(o);
  });
  if (currentId !== null) pick.value = String(currentId);
  const i = currentIndex();
  $("prevDate").disabled = i <= 0;
  $("nextDate").disabled = i < 0 || i >= list.length - 1;
  pick.disabled = !list.length;
  $("dateCount").textContent = list.length ? (i + 1) + " of " + list.length : "";
  $("pager").style.display = sessions.length ? "" : "none";

  const strip = $("dateStrip");
  strip.replaceChildren();
  const todayIso = manilaToday();
  list.forEach(s => {
    const isCurrent = s.id === currentId;
    const chip = el("button", "att-day" + (isCurrent ? " on" : "") + (s.session_date === todayIso ? " today" : ""));
    chip.type = "button";
    chip.append(
      el("span", "att-day-wd", weekday(s.session_date)),
      el("span", "att-day-num", String(dateObj(s.session_date).getDate())),
      el("span", "att-day-mon", dateObj(s.session_date).toLocaleDateString("en-US", { month: "short" }))
    );
    const marked = markedOn(s), slots = students.length * subjectsOn(s).length;
    chip.appendChild(el("i", "att-day-dot" + (slots && marked >= slots ? " dot-full" : marked ? " dot-part" : "")));
    chip.title = longDate(s.session_date) + " \u00b7 " + termLabel(s.term) + (s.label ? " \u00b7 " + s.label : "") + " \u2014 " + marked + " of " + slots + " marked";
    chip.setAttribute("aria-label", chip.title);
    chip.setAttribute("aria-pressed", isCurrent ? "true" : "false");
    chip.onclick = () => { currentId = s.id; render(); };
    strip.appendChild(chip);
  });
  const active = strip.querySelector(".att-day.on");
  if (active) strip.scrollLeft = Math.max(0, active.offsetLeft - strip.clientWidth / 2 + active.offsetWidth / 2);

  const tools = $("dateTools");
  tools.replaceChildren();
  const s = currentSession();
  if (canEdit && s) {
    if (currentSubject) {
      const allBtn = el("button", "att-mini", "\u2713 Mark all present");
      allBtn.type = "button";
      allBtn.title = "Mark everyone who is still blank as present on this date";
      allBtn.onclick = () => markAllPresent(s);
      const noProf = el("button", "att-mini", "- No prof");
      noProf.type = "button";
      noProf.title = "There was no professor: mark everyone - on this date";
      noProf.onclick = () => markNoProf(s);
      tools.append(allBtn, noProf);
    }
    const del = el("button", "att-mini att-mini-danger", "\u2715 Remove this date");
    del.type = "button";
    del.onclick = () => removeDate(s);
    tools.appendChild(del);
  }
}

function goTo(delta) {
  const list = shown(), i = currentIndex() + delta;
  if (i < 0 || i >= list.length) return;
  currentId = list[i].id;
  render();
}

function renderSubjectBar(session) {
  const chips = $("subjectChips");
  chips.replaceChildren();
  const subjects = session ? subjectsOn(session) : [];
  $("subjectBar").style.display = subjects.length ? "" : "none";
  subjects.map(x => [x, subjectCode(x)]).forEach(([value, text]) => {
    const chip = el("button", "att-chip" + (value === currentSubject ? " on" : ""), text);
    chip.type = "button";
    chip.title = subjectName(value);
    chip.setAttribute("aria-pressed", String(value === currentSubject));
    chip.onclick = () => { currentSubject = value; render(); };
    chips.appendChild(chip);
  });
}

function render() {
  const session = currentSession();
  const todays = session ? subjectsOn(session) : [];
  if (!todays.includes(currentSubject)) currentSubject = todays[0] || "";
  renderPager();
  renderSubjectBar(session);
  renderStats(session);
  const table = $("sheet");
  table.replaceChildren();
  $("filterBar").style.display = "none";
  $("empty").style.display = session ? "none" : "block";
  $("empty").textContent = canEdit
    ? "No class dates yet. Add the first date above to start recording attendance."
    : "No attendance has been recorded yet.";
  if (!students.length) { $("empty").style.display = "block"; $("empty").textContent = "No students found for this class."; return; }
  if (!session) return;
  if (!currentSubject) { $("empty").style.display = "block"; $("empty").textContent = "No subjects are scheduled on this day, so there is no attendance to record."; return; }

  const today = manilaToday();
  const thead = document.createElement("thead");
  const hr = document.createElement("tr");
  hr.appendChild(el("th", "att-name-col", "STUDENT NAME"));
  const th = el("th", "att-date" + (session.session_date === today ? " today" : ""));
  th.appendChild(el("span", "att-date-main", shortDate(session.session_date)));
  th.appendChild(el("span", "att-date-sub", weekday(session.session_date) + (session.label ? " \u00b7 " + session.label : "") + (currentSubject ? " \u00b7 " + subjectCode(currentSubject) : "")));
  hr.appendChild(th);
  [["P", "Present"], ["L", "Late"], ["A", "Absent"], ["E", "Excused"]].forEach(([short, full]) => {
    const t = el("th", "att-total", short); t.title = full + (termFilter === "all" ? " (all dates)" : " (" + termLabel(termFilter) + ")"); hr.appendChild(t);
  });
  const rateTh = el("th", "att-total att-rate", "%");
  rateTh.title = "Attendance rate: present + late out of present + late + absent (excused not counted)";
  hr.appendChild(rateTh);
  thead.appendChild(hr);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  students.forEach((student, i) => {
    const tr = el("tr", student.user_id === ctx.user.id ? "att-me" : "");
    tr.dataset.name = fullName(student).toLowerCase();
    tr.dataset.status = marks.get(keyOf(session.id, student.user_id, currentSubject)) || "none";
    const nameCell = el("th", "att-name-col");
    nameCell.scope = "row";
    const who = el("button", "att-who");
    who.type = "button";
    who.title = "View profile";
    who.append(el("span", "att-no", (i + 1) + "."), avatarEl(student), el("span", "att-student", fullName(student)));
    who.onclick = () => openMemberProfile(student.user_id, student);
    nameCell.appendChild(who);
    tr.appendChild(nameCell);
    tr.appendChild(markCell(session, student));
    const c = countsFor(student.user_id, shown(), currentSubject);
    [c.present, c.late, c.absent, c.excused].forEach((n, idx) => tr.appendChild(el("td", "att-total" + (idx === 2 && n ? " att-total-bad" : ""), String(n))));
    const rateTd = document.createElement("td");
    fillRate(rateTd, c);
    tr.appendChild(rateTd);
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);

  const tfoot = document.createElement("tfoot");
  const fr = document.createElement("tr");
  fr.appendChild(el("th", "att-name-col", "Total present (incl. late)"));
  fr.appendChild(el("td", "att-foot-count", String(presentOn(session, currentSubject))));
  const blank = el("td", "att-total", "");
  blank.colSpan = 5;
  fr.appendChild(blank);
  tfoot.appendChild(fr);
  table.appendChild(tfoot);
  applyFilter();
}

function paintCell(node, status) {
  node.className = node.className.replace(/\bst-\w+\b/g, "").trim() + (status ? " st-" + status : "");
  node.textContent = GLYPH[status] || "";
}

function markCell(session, student) {
  const status = marks.get(keyOf(session.id, student.user_id, currentSubject)) || "";
  const label = fullName(student) + ", " + shortDate(session.session_date) + (currentSubject ? " (" + subjectCode(currentSubject) + ")" : "") + ": " + (NAME[status] || "not recorded");
  if (!canEdit) {
    const td = el("td", "att-cell" + (status ? " st-" + status : ""), GLYPH[status] || "");
    td.title = label;
    return td;
  }
  const td = el("td", "att-cell-td");
  const button = el("button", "att-cell" + (status ? " st-" + status : ""), GLYPH[status] || "");
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.onclick = () => {
    const current = marks.get(keyOf(session.id, student.user_id, currentSubject)) || "";
    const next = CYCLE[(CYCLE.indexOf(current) + 1) % CYCLE.length];
    setMark(session, student, next, button);
  };
  td.appendChild(button);
  return td;
}

function setMark(session, student, next, button) {
  const subject = currentSubject;
  const key = keyOf(session.id, student.user_id, subject);
  const previous = marks.get(key) || "";
  if (next) marks.set(key, next); else marks.delete(key);
  paintCell(button, next);
  const rowEl = button.closest("tr");
  if (rowEl) rowEl.dataset.status = next || "none";
  button.title = fullName(student) + ", " + shortDate(session.session_date) + ": " + (NAME[next] || "not recorded");
  refreshTotalsOnly();
  pendingWrites++;
  const chain = (writeQueue.get(key) || Promise.resolve()).then(async () => {
    const result = next
      ? await sb.from("attendance_records").upsert({ session_id: session.id, user_id: student.user_id, subject: subject, status: next }, { onConflict: "session_id,user_id,subject" })
      : await sb.from("attendance_records").delete().eq("session_id", session.id).eq("user_id", student.user_id).eq("subject", subject);
    if (result.error) {
      if (previous) marks.set(key, previous); else marks.delete(key);
      paintCell(button, previous);
      if (rowEl) rowEl.dataset.status = previous || "none";
      refreshTotalsOnly();
      message("Could not save: " + friendly(result.error), true);
    }
  }).finally(() => { pendingWrites--; });
  writeQueue.set(key, chain);
}

function refreshTotalsOnly() {
  const rows = document.querySelectorAll("#sheet tbody tr");
  rows.forEach((tr, i) => {
    const c = countsFor(students[i].user_id, shown(), currentSubject);
    const cells = tr.querySelectorAll("td.att-total");
    [c.present, c.late, c.absent, c.excused].forEach((n, idx) => {
      if (cells[idx]) { cells[idx].textContent = String(n); cells[idx].classList.toggle("att-total-bad", idx === 2 && n > 0); }
    });
    const rateCell = tr.querySelector("td.att-rate");
    if (rateCell) fillRate(rateCell, c);
  });
  const session = currentSession();
  const foot = document.querySelector("#sheet tfoot .att-foot-count");
  if (foot && session) foot.textContent = String(presentOn(session, currentSubject));
  renderStats(session);
}

function renderStats(session) {
  const box = $("stats");
  box.replaceChildren();
  if (!students.length || !currentSubject) return;
  const list = shown();
  const me = countsFor(ctx.user.id, list, currentSubject);
  const attended = me.present + me.late;
  const recorded = attended + me.absent + me.excused;
  let classMarked = 0, classAttended = 0;
  students.forEach(st => { const c = countsFor(st.user_id, list, currentSubject); classAttended += c.present + c.late; classMarked += c.present + c.late + c.absent; });
  const card = (label, value, note, tone, icon, pct) => {
    const c = el("div", "att-stat tone-" + tone + (pct !== undefined ? " has-ring" : ""));
    if (pct !== undefined) {
      const text = el("div", "att-stat-text");
      text.appendChild(el("span", "att-stat-label", label));
      if (note) text.appendChild(el("span", "att-stat-note", note));
      const ring = el("div", "att-ring");
      ring.style.setProperty("--pct", String(pct));
      ring.setAttribute("role", "img");
      ring.setAttribute("aria-label", label + ": " + value);
      ring.appendChild(el("span", "", value));
      c.append(text, ring);
    } else {
      c.append(el("span", "att-stat-icon", icon), el("span", "att-stat-label", label), el("strong", "att-stat-value", value));
      if (note) c.appendChild(el("span", "att-stat-note", note));
    }
    box.appendChild(c);
  };
  card("Current semester", termLabel(currentTerm(semesters)), "set by an admin or officer", "pink", "\ud83c\udf93");
  const meetings = list.filter(x => subjectsOn(x).includes(currentSubject));
  card("Class dates", String(meetings.length), subjectCode(currentSubject) + " \u00b7 " + (termFilter === "all" ? "recorded so far" : termLabel(termFilter)), "blue", "\ud83d\udcc5");
  if (session) card("Present on " + shortDate(session.session_date), presentOn(session, currentSubject) + " / " + students.length, "present or late", "green", "\u2705");
  card("Class attendance rate", classMarked ? Math.round(classAttended / classMarked * 100) + "%" : "\u2014", (termFilter === "all" ? "all dates" : termLabel(termFilter)) + ", excused not counted", "yellow", "", classMarked ? Math.round(classAttended / classMarked * 100) : 0);
  if (students.some(s => s.user_id === ctx.user.id)) {
    card("Your attendance", recorded ? attended + " / " + recorded : "\u2014", recorded ? "present or late, " + (termFilter === "all" ? "all dates" : termLabel(termFilter)) : "nothing recorded yet", "pink", "\ud83d\ude4b");
    card("Your absences", String(me.absent), me.excused ? me.excused + " excused" : (termFilter === "all" ? "all dates" : termLabel(termFilter)), "orange", "\u26a0\ufe0f");
  }
}

async function markAllPresent(session) {
  const subject = currentSubject;
  const missing = students.filter(st => !marks.get(keyOf(session.id, st.user_id, subject)));
  if (!missing.length) { message("Everyone already has a mark for " + shortDate(session.session_date) + ".", false); return; }
  pendingWrites++;
  const { error } = await sb.from("attendance_records").upsert(
    missing.map(st => ({ session_id: session.id, user_id: st.user_id, subject: subject, status: "present" })),
    { onConflict: "session_id,user_id,subject" }
  );
  pendingWrites--;
  if (error) { message("Could not save: " + friendly(error), true); return; }
  missing.forEach(st => marks.set(keyOf(session.id, st.user_id, subject), "present"));
  render();
  message(missing.length + " student(s) marked present for " + shortDate(session.session_date) + ". Click the absentees to mark them.", false);
}

async function markNoProf(session) {
  const subject = currentSubject;
  if (students.some(st => marks.get(keyOf(session.id, st.user_id, subject))) && !confirm("Replace the existing marks for " + shortDate(session.session_date) + " with - (no prof)?")) return;
  pendingWrites++;
  const { error } = await sb.from("attendance_records").upsert(
    students.map(st => ({ session_id: session.id, user_id: st.user_id, subject: subject, status: "noprof" })),
    { onConflict: "session_id,user_id,subject" }
  );
  pendingWrites--;
  if (error) { message("Could not save: " + friendly(error), true); return; }
  students.forEach(st => marks.set(keyOf(session.id, st.user_id, subject), "noprof"));
  render();
  message("No prof recorded for " + shortDate(session.session_date) + ".", false);
}

async function removeDate(session) {
  if (!confirm("Remove " + shortDate(session.session_date) + " and every mark recorded for it? This cannot be undone.")) return;
  const { error } = await sb.from("attendance_sessions").delete().eq("id", session.id);
  if (error) { message(friendly(error), true); return; }
  message("Date removed.", false);
  currentId = null;
  await loadAll();
}

$("addDate").onclick = async () => {
  const date = $("newDate").value;
  if (!date) { message("Pick a date first.", true); return; }
  const label = $("newLabel").value.trim() || null;
  const term = termForDate(semesters, date);
  if (!term) { message("No semester starts on or before " + shortDate(date) + ". An admin or officer can set the start dates in the Semester tab.", true); return; }
  const { data, error } = await sb.from("attendance_sessions").insert({ session_date: date, label, term }).select("id").single();
  if (error) {
    message(/duplicate|unique/i.test(error.message) ? shortDate(date) + " is already on the sheet." : friendly(error), true);
    return;
  }
  $("newLabel").value = "";
  currentId = data.id;
  if (termFilter !== "all") termFilter = term;
  message(shortDate(date) + " added to " + termLabel(term) + ". Mark attendance by clicking the cells.", false);
  await loadAll();
};

$("newDate").oninput = updateNewTermNote;
$("attSearch").oninput = applyFilter;
$("attChips").onclick = event => {
  const chip = event.target.closest(".att-chip");
  if (!chip) return;
  attFilter = chip.dataset.filter;
  document.querySelectorAll("#attChips .att-chip").forEach(c => c.classList.toggle("on", c === chip));
  applyFilter();
};
$("prevDate").onclick = () => goTo(-1);
$("nextDate").onclick = () => goTo(1);
$("datePick").onchange = () => { currentId = Number($("datePick").value); render(); };
$("termPick").onchange = () => {
  termFilter = $("termPick").value;
  const list = shown();
  if (!list.some(s => s.id === currentId)) currentId = (list.find(s => s.session_date === manilaToday()) || list[list.length - 1]).id;
  render();
};

/* ---------------- export / print ---------------- */
/* School logos live in the assets/images/logos/ folder (replace the PNG files to change them). */
const LOGO_FILES = { left: "assets/images/logos/logo-um.png", right: "assets/images/logos/logo-ccs.png" };
let logoCache = null;
function readLogo(url) {
  return fetch(url).then(r => { if (!r.ok) throw new Error("missing"); return r.blob(); }).then(blob => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve({ dataUrl: reader.result, w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
      img.onerror = () => reject(new Error("bad image"));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(blob);
  }));
}
async function loadLogos() {
  if (logoCache) return logoCache;
  const result = {};
  for (const side of ["left", "right"]) {
    try { result[side] = await readLogo(LOGO_FILES[side]); } catch (_) { result[side] = null; }
  }
  logoCache = (result.left || result.right) ? result : null;
  return logoCache;
}

function buildModel(list, rangeLabel, subject) {
  return {
    school: SCHOOL, academicYear: ayOf(list), className: CLASS_LABEL, rangeLabel: rangeLabel,
    generated: new Date(),
    dates: list.map(s => ({ iso: s.session_date, short: shortDate(s.session_date), weekday: weekday(s.session_date), label: s.label || "" })),
    rows: students.map((st, i) => ({
      no: i + 1, name: fullName(st),
      marks: list.map(s => marks.get(keyOf(s.id, st.user_id, subject)) || ""),
      counts: countsFor(st.user_id, list, subject)
    })),
    presentByDate: list.map(s => presentOn(s, subject))
  };
}

function openExportDialog() {
  if (!students.length) { message("There is nothing to export yet.", true); return; }
  const dialog = el("div", "modal-backdrop");
  const box = el("form", "modal-card export-card");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.appendChild(el("h2", "", "Export attendance"));

  box.appendChild(el("p", "export-label", "Format"));
  const formats = el("div", "export-formats");
  let chosen = "pdf";
  [["pdf", "PDF", "Download, long bond"], ["xlsx", "XLSX", "Excel workbook"], ["print", "Print", "Open print dialog"]].forEach(([id, title, sub]) => {
    const b = el("button", "export-format" + (id === chosen ? " on" : ""));
    b.type = "button";
    b.setAttribute("aria-pressed", String(id === chosen));
    b.append(el("strong", "", title), el("small", "", sub));
    b.onclick = () => {
      chosen = id;
      formats.querySelectorAll(".export-format").forEach(x => { x.classList.remove("on"); x.setAttribute("aria-pressed", "false"); });
      b.classList.add("on"); b.setAttribute("aria-pressed", "true");
    };
    formats.appendChild(b);
  });
  box.appendChild(formats);

  box.appendChild(el("p", "export-label", "Subject"));
  const what = document.createElement("select");
  const ALL = "*all*";
  const allOption = el("option", "", "All subjects (detailed record)"); allOption.value = ALL; what.appendChild(allOption);
  box.appendChild(what);

  box.appendChild(el("p", "export-label", "Dates to include"));
  const range = document.createElement("select");
  const opts = [["all", "All recorded dates"], ["current", "Only the date shown now"]];
  TERMS.filter(t => sessions.some(s => s.term === t)).forEach(t => opts.push(["t:" + t, termLabel(t)]));
  monthsList().slice().reverse().forEach(m => opts.push(["m:" + m, monthLabel(m)]));
  opts.forEach(([v, t]) => { const o = el("option", "", t); o.value = v; range.appendChild(o); });
  range.value = termFilter === "all" ? "all" : "t:" + termFilter;
  box.appendChild(range);
  function fillSubjects() {
    const keep = what.value || currentSubject;
    what.replaceChildren(allOption);
    subjectsForRange(range.value).forEach(x => { const o = el("option", "", subjectName(x)); o.value = x; what.appendChild(o); });
    what.value = [...what.options].some(o => o.value === keep) ? keep : ALL;
  }
  range.onchange = fillSubjects;
  fillSubjects();

  const logoLabel = el("label", "export-check");
  const logoBox = document.createElement("input");
  logoBox.type = "checkbox";
  logoBox.checked = true;
  logoLabel.append(logoBox, document.createTextNode(" Include the school logos"));
  box.appendChild(logoLabel);

  const status = el("p", "msg");
  const cancel = el("button", "ghost", "Cancel"); cancel.type = "button";
  const go = el("button", "", "Export"); go.type = "submit";
  const actions = el("div", "edit-note-actions");
  actions.append(cancel, go);
  box.append(status, actions);
  const close = () => { dialog.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  cancel.onclick = close;
  dialog.onclick = e => { if (e.target === dialog) close(); };

  box.onsubmit = async event => {
    event.preventDefault();
    const v = range.value, key = v.slice(2);
    const subject = what.value;
    const base = v === "all" ? sessions
      : v === "current" ? sessions.filter(x => x.id === currentId)
      : v[0] === "t" ? sessions.filter(x => x.term === key)
      : sessions.filter(x => x.session_date.startsWith(key));
    const detailed = subject === ALL;
    const rangeText = v === "all" ? "" : v === "current" ? (base.length ? longDate(base[0].session_date) : "") : v[0] === "t" ? termLabel(key) : monthLabel(key);
    const models = (detailed ? subjectsForRange(v) : [subject])
      .map(sub => ({ sub, list: base.filter(x => subjectsOn(x).includes(sub)) }))
      .filter(x => x.list.length)
      .map(x => {
        const m = buildModel(x.list, detailed ? rangeText : [subjectName(x.sub), rangeText].filter(Boolean).join(" - "), x.sub);
        if (detailed) { m.subjectTitle = subjectName(x.sub); m.sheetName = subjectCode(x.sub); }
        return m;
      });
    if (!models.length) { status.className = "msg err"; status.textContent = detailed ? "There are no class dates in that range." : subjectName(subject) + " has no class dates in that range."; return; }
    const stem = detailed ? { className: CLASS_LABEL, rangeLabel: ["All subjects", rangeText].filter(Boolean).join(" ") } : models[0];
    go.disabled = true;
    try {
      if (logoBox.checked) {
        const logos = await loadLogos();
        models.forEach(m => { m.logos = logos; });
        if (!logos) { status.className = "msg"; status.textContent = "Logos were not found, exporting without them..."; }
      }
      if (chosen === "pdf") {
        if (!window.jspdf) throw new Error("The PDF library could not be loaded. Check your internet connection.");
        AttendanceExport.toPdf(models, window.jspdf.jsPDF).save(AttendanceExport.fileStem(stem) + ".pdf");
      } else if (chosen === "xlsx") {
        if (!window.ExcelJS) throw new Error("The XLSX library could not be loaded. Check your internet connection.");
        const buffer = await AttendanceExport.toXlsxBuffer(models, window.ExcelJS);
        const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = AttendanceExport.fileStem(stem) + ".xlsx";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      } else {
        const target = $("attPrint");
        target.replaceChildren(...models.map(m => AttendanceExport.toPrintNode(m, document)));
        document.body.classList.add("att-printing");
        window.addEventListener("afterprint", () => document.body.classList.remove("att-printing"), { once: true });
        close();
        setTimeout(() => window.print(), 250);
        return;
      }
      close();
      message("Attendance exported as " + chosen.toUpperCase() + ".", false);
    } catch (error) {
      status.className = "msg err";
      status.textContent = error.message || String(error);
    } finally {
      go.disabled = false;
    }
  };
  dialog.appendChild(box);
  document.body.appendChild(dialog);
  go.focus();
}
$("exportBtn").onclick = openExportDialog;
init();
