/*
 * Portalis | Reviewers  (reviewer.html)
 * Page script: reviewers.js
 *
 * Reviewers shelf: overview (progress + continue), search and filter, and
 * subjects grouped by year and semester.
 *
 * Load order: this file runs after the scripts below (see reviewer.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - assets/js/config.js
 *   - assets/js/core/common.js
 *   - assets/js/core/semester.js
 */

const CLASS_LABEL = "BSIT-12";
const PAPERS = ["#fff3a0", "#f6b8dc", "#cde8ff", "#cdeec7"];
const $ = id => document.getElementById(id);

async function init() {
  const ctx = await requireAuth();
  if (!ctx) return;
  renderBar(ctx, "reviewers");
  const msg = $("msg");

  const [t, a, sr, gr, sem] = await Promise.all([
    sb.from("topics").select("id,subject_id,title").order("created_at"),
    sb.from("attempts").select("topic_id,status,score,total").eq("user_id", ctx.user.id),
    sb.from("subjects").select("id,code,title,group_id").order("position").order("code"),
    sb.from("subject_groups").select("id,name").order("position").order("id"),
    sb.from("semesters").select("term,is_current")
  ]);
  const failed = t.error || a.error || sr.error || gr.error || sem.error;
  if (failed) { msg.className = "msg err"; msg.textContent = failed.message; return; }

  // The current semester is the one an admin or officer set in the Semester tab (see semester.js).
  let term;
  try { term = currentTerm(sem.data); } catch (e) { msg.className = "msg err"; msg.textContent = e.message; return; }
  // Its subjects are the ones in the class schedule for that semester. Schedule lines look like "ITE113, Intermediate Programming".
  const sc = await sb.from("class_schedule").select("subject").eq("section", CLASS_LABEL).eq("term", term);
  if (sc.error) { msg.className = "msg err"; msg.textContent = sc.error.message; return; }
  const codeOf = text => text.split(",")[0].replace(/\s+/g, "").toUpperCase();
  const currentCodes = new Set(sc.data.map(r => codeOf(r.subject)));

  const topics = t.data, attempts = a.data, groups = gr.data, subjects = sr.data;
  $("empty").style.display = topics.length ? "none" : "block";

  if (ctx.isAdmin) {
    const link = el("a", "btn ghost", "Manage reviewers");
    link.href = "manage.html";
    $("manageLink").style.display = "";
    $("manageLink").appendChild(link);
  }

  /* ---------- per-topic status ---------- */
  const statusOf = id => {
    const tries = attempts.filter(x => x.topic_id === id);
    const done = tries.filter(x => x.status === "submitted");
    if (done.length) {
      const best = done.reduce((m, x) => (x.score > m.score ? x : m), done[0]);
      return { kind: "done", best: best, count: done.length };
    }
    if (tries.some(x => x.status === "in_progress")) return { kind: "draft" };
    return { kind: "new" };
  };

  /* ---------- overview: progress note, plus a note to continue a saved draft ---------- */
  const currentSubs = subjects.filter(x => currentCodes.has(codeOf(x.code)));
  const pastSubs = subjects.filter(x => !currentCodes.has(codeOf(x.code)));
  const currentIds = new Set(currentSubs.map(x => x.id));
  const shownTopics = topics.filter(x => currentIds.has(x.subject_id));
  const allSubjectIds = new Set(subjects.map(x => x.id));
  const draftTopic = shownTopics.find(x => statusOf(x.id).kind === "draft")
    || topics.find(x => allSubjectIds.has(x.subject_id) && statusOf(x.id).kind === "draft");
  if (shownTopics.length || draftTopic) $("overview").style.display = "";
  if (shownTopics.length) {
    const states = shownTopics.map(x => statusOf(x.id).kind);
    const doneN = states.filter(s => s === "done").length;
    const draftN = states.filter(s => s === "draft").length;
    const overview = $("overview");

    const progress = el("div", "rvx-progress");
    const big = el("div", "rvx-big", String(doneN));
    big.appendChild(el("small", "", "of " + shownTopics.length + " topics finished \u00b7 " + termLabel(term)));
    const track = el("div", "rvx-track");
    const fill = document.createElement("i");
    fill.style.width = Math.round(doneN / shownTopics.length * 100) + "%";
    track.appendChild(fill);
    progress.append(big, track, el("div", "rvx-legend",
      draftN + (draftN === 1 ? " draft saved" : " drafts saved") + " \u00b7 " + (shownTopics.length - doneN - draftN) + " not started"));
    overview.appendChild(progress);
  }
  if (topics.some(x => allSubjectIds.has(x.subject_id))) {
    const overview = $("overview");
    if (draftTopic) {
      const subject = subjects.find(s => s.id === draftTopic.subject_id);
      const resume = el("a", "rvx-resume");
      resume.href = "topic.html?id=" + draftTopic.id + "#quiz";
      resume.append(
        el("b", "", "Continue quiz"),
        el("strong", "", draftTopic.title),
        el("span", "", (subject ? subject.code + " \u00b7 " : "") + "pick up where you left off \u2192")
      );
      overview.appendChild(resume);
      if (shownTopics.length) overview.classList.add("has-resume");
    }
    $("tools").style.display = "";
  }

  /* ---------- sections: the current semester first, older semesters tucked into a drawer ---------- */
  const sections = [{ name: "Current semester \u00b7 " + termLabel(term), subs: currentSubs, past: false }];
  groups.slice().reverse().forEach(g => sections.push({ name: g.name, subs: pastSubs.filter(x => x.group_id === g.id), past: true }));
  const loose = pastSubs.filter(x => !groups.some(g => g.id === x.group_id));
  if (loose.length) sections.push({ name: "Other subjects", subs: loose, past: true });

  let subjectIndex = 0;
  const container = $("subjects");
  const sectionEls = [];
  const entries = [];
  const pastDrawer = el("details", "rvx-past");
  const pastBody = el("div", "rvx-past-body");
  let active = null;

  /* ---------- opened folder: pop-up with the bond paper inside ---------- */
  let modal = null;
  function buildModal(e) {
    const root = el("div", "rvx-modal");
    root.style.setProperty("--paper", e.paper);
    const backdrop = el("div", "rvx-backdrop");
    backdrop.onclick = closeActive;
    const dialog = el("div", "rvx-open");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", e.sub.title + " topics");

    const sheet = el("div", "rvx-sheet");
    if (!e.mine.length) sheet.appendChild(el("p", "hint", "No topics yet."));
    else {
      const ol = el("ol", "rvx-topics");
      e.mine.forEach((tp, i) => {
        const st = e.states[i];
        const li = el("li");
        li.style.setProperty("--i", i);
        const link = el("a", "rvx-topic " + st.kind);
        link.href = "topic.html?id=" + tp.id;
        const text = el("span", "rvx-ttl");
        text.appendChild(el("strong", "", tp.title));
        if (st.kind === "done") text.appendChild(el("span", "pill done", "Best " + st.best.score + "/" + st.best.total + " \u00b7 " + st.count + (st.count === 1 ? " try" : " tries")));
        else if (st.kind === "draft") text.appendChild(el("span", "pill draft", "Draft saved"));
        else text.appendChild(el("span", "pill", "Not started"));
        link.append(el("span", "rvx-num", String(i + 1).padStart(2, "0")), text, el("span", "rvx-go", "\u2192"));
        li.appendChild(link);
        ol.appendChild(li);
      });
      sheet.appendChild(ol);
    }

    const info = el("div", "rvx-info");
    info.append(el("h3", "", e.sub.title), el("span", "rvx-meta", e.mine.length
      ? e.mine.length + (e.mine.length === 1 ? " topic" : " topics") + ", " + e.doneCount + " finished"
      : "No topics yet"));
    const close = el("button", "rvx-close", "\u2715 Close");
    close.type = "button";
    close.onclick = closeActive;
    const front = el("div", "of-front");
    front.append(info, close);

    const back = el("div", "of-back");
    back.append(sheet, front);
    dialog.append(el("span", "of-tab", e.sub.code), back);
    root.append(backdrop, dialog);
    root.close = close;
    return root;
  }
  function closeActive() {
    if (!active) return;
    const f = active.folder;
    f.classList.remove("open");
    f.setAttribute("aria-expanded", "false");
    modal.remove();
    modal = null;
    active = null;
    document.body.style.overflow = "";
    f.focus();
  }
  function openEntry(e) {
    active = e;
    e.folder.classList.add("open");
    e.folder.setAttribute("aria-expanded", "true");
    modal = buildModal(e);
    document.body.appendChild(modal);
    document.body.style.overflow = "hidden";
    modal.close.focus();
  }
  document.addEventListener("keydown", ev => { if (ev.key === "Escape") closeActive(); });

  sections.forEach(sec => {
    const folders = [];
    sec.subs.forEach(sub => {
      const mine = topics.filter(x => x.subject_id === sub.id);
      if (!mine.length && !ctx.isAdmin) return;
      const n = subjectIndex++;
      const states = mine.map(tp => statusOf(tp.id));
      const doneCount = states.filter(s => s.kind === "done").length;

      const folder = el("button", "rvx-folder");
      folder.type = "button";
      folder.style.setProperty("--paper", PAPERS[n % 4]);
      folder.setAttribute("aria-expanded", "false");
      folder.setAttribute("aria-haspopup", "dialog");

      const info = el("span", "rvx-info");
      info.appendChild(el("h3", "", sub.title));
      info.appendChild(el("span", "rvx-meta", mine.length
        ? mine.length + (mine.length === 1 ? " topic" : " topics") + ", " + doneCount + " finished"
        : "No topics yet"));
      if (mine.length) {
        const pips = el("div", "rvx-pips");
        pips.setAttribute("aria-hidden", "true");
        states.forEach(s => pips.appendChild(el("i", s.kind === "new" ? "" : s.kind)));
        info.appendChild(pips);
      }
      const front = el("span", "fld-front");
      front.appendChild(info);
      front.appendChild(el("span", "rvx-chev", "\u25BE"));
      folder.append(el("span", "fld-sheet s2"), el("span", "fld-sheet s1"), el("span", "fld-tab", sub.code), front);
      folders.push({ folder: folder, sub: sub, mine: mine, states: states, doneCount: doneCount, paper: PAPERS[n % 4] });
    });
    if (!folders.length) return;
    const wrap = el("section", "rvx-group");
    if (sec.name) {
      const headRow = el("div", "rvx-group-head");
      headRow.appendChild(el("h3", "rvx-group-title", sec.name));
      wrap.appendChild(headRow);
    }
    const grid = el("div", "rvx-grid");
    const secObj = { name: sec.name, node: wrap, past: sec.past };
    folders.forEach(f => {
      grid.appendChild(f.folder);
      const entry = Object.assign(f, { sec: secObj, hay: (f.sub.code + " " + f.sub.title).toLowerCase(), groupName: sec.name });
      f.folder.onclick = () => openEntry(entry);
      entries.push(entry);
    });
    wrap.appendChild(grid);
    (sec.past ? pastBody : container).appendChild(wrap);
    sectionEls.push(secObj);
  });
  if (!entries.some(e => !e.sec.past)) {
    const note = el("div", "rvx-empty");
    note.style.display = "block";
    note.append(el("b", "", "Nothing for this semester yet"), currentCodes.size
      ? "No reviewer topics for " + termLabel(term) + " yet."
      : "No schedule is set for " + termLabel(term) + ". An admin or officer can add it in Schedule.");
    container.prepend(note);
  }
  if (entries.some(e => e.sec.past)) {
    const n = entries.filter(e => e.sec.past).length;
    const sum = el("summary", "");
    sum.append("Previous semesters", el("small", "", n + (n === 1 ? " subject" : " subjects") + ", still open to study"), el("span", "rvx-chev", "\u25BE"));
    pastDrawer.append(sum, pastBody);
    container.appendChild(pastDrawer);
  }

  /* ---------- search ---------- */
  const search = $("search");
  function applyFilter() {
    const query = search.value.trim().toLowerCase();
    let shown = 0;
    entries.forEach(e => {
      const hit = !query || e.hay.includes(query) || e.mine.some(tp => tp.title.toLowerCase().includes(query));
      e.folder.hidden = !hit;
      if (hit) shown++;
    });
    sectionEls.forEach(x => {
      x.node.hidden = !entries.some(e => e.sec === x && !e.folder.hidden);
    });
    // a search opens the previous-semesters drawer when it finds something there, and puts it back afterwards
    const pastHit = entries.some(e => e.sec.past && !e.folder.hidden);
    pastDrawer.hidden = !!query && !pastHit;
    if (query && pastHit && !pastDrawer.open) { pastDrawer.open = true; pastDrawer.dataset.auto = "1"; }
    if (!query && pastDrawer.dataset.auto) { pastDrawer.open = false; delete pastDrawer.dataset.auto; }
    $("nomatch").hidden = shown > 0 || !entries.length;
  }
  search.addEventListener("input", applyFilter);
}
init();
