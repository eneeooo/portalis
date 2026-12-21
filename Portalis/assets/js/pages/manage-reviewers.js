/*
 * Portalis | Manage reviewers  (manage.html)
 * Page script: manage-reviewers.js
 *
 * Reviewer and quiz editor in three steps: 1 choose a topic, 2 write the
 * reviewer, 3 add quiz questions (type one, bulk paste or auto-generate).
 *
 * Load order: this file runs after the scripts below (see manage.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - katex@0.16.11 (CDN)
 *   - assets/js/config.js
 *   - assets/js/core/common.js
 */

let ctx, subjects = [], topics = [], current = null, students = {}, parsed = [], generated = [];
const PAPERS = ["#f6b8dc", "#cde8ff", "#cdeec7", "#e3d6ff", "#ffc17a"];
const BULK_EXAMPLE = "Q: What is the capital of the Philippines?\nA) Cebu\nB) Manila\nC) Davao\nAnswer: B\n\nQ: Keyword used to declare an integer in Java?\nAnswer: int\n\nQ: Java is a programming language.\nAnswer: True";
const msg = document.getElementById("msg");
const $ = id => document.getElementById(id);
function err(t) { msg.className = "msg err"; msg.textContent = t; window.scrollTo(0, 0); }
function ok(t) { msg.className = "msg ok"; msg.textContent = t; }
function clearMsg() { msg.className = "msg"; msg.textContent = ""; }

/* ---------- reviewer editor: toolbar, live preview, formatting guide ---------- */
const editors = {};
const STARTER = [
  "# Topic title",
  "A short summary in one or two lines. ==Highlight== the **most important** idea.",
  "",
  "## Key terms",
  "Term one - its meaning in one sentence",
  "Term two: its meaning in one sentence",
  "",
  "## Main points",
  "- First point",
  "  - Sub-point",
  "- Second point",
  "",
  "> Tip: a shortcut or trick for remembering this",
  "> Warning: a common mistake",
  "Example: a worked example goes here",
  "",
  "| Item | Description |",
  "|---|---|",
  "| A | first |",
  "| B | second |",
  "",
  "## Flowchart",
  "```flow",
  "(Start)",
  "[Do the first step]",
  "<Is it done?>",
  "  yes: (End)",
  "  no: back to Do the first step",
  "```",
  ""
].join("\n");
const FLOW_STARTER = "```flow\n(Start)\n/Read a number/\n<Is it even?>\n  yes: [Print even]\n  no: [Print odd]\n(End)\n```";
const GUIDE = [
  ["Headings", "# Big heading\n## Section\n### Sub-section"],
  ["Text styles", "**bold** *italic* ++underline++ ~~strike~~ `code`"],
  ["Highlighters", "==yellow== ==g:green== ==b:blue== ==p:pink== ==o:orange== ==r:red=="],
  ["Bullets", "- bullet\n  - sub-bullet (indent 2 spaces)\n- another"],
  ["Numbered", "1. first\n2. second"],
  ["Checklist", "- [ ] to review\n- [x] done"],
  ["Term card", "Algorithm - a step-by-step procedure\nVariable: a named storage location"],
  ["Example", "Example: 2 + 2 = 4"],
  ["Callouts", "> plain note\n> Note: extra information\n> Tip: a shortcut\n> Warning: a common mistake\n> Remember: must memorize\n> Formula: $a^2+b^2=c^2$"],
  ["Table", "| Term | Meaning |\n|---|---|\n| CPU | the brain |"],
  ["Flowchart", FLOW_STARTER],
  ["Code block", "```java\nint x = 5;\n```"],
  ["Divider", "---"],
  ["Plain line", "~ Note: stays a normal line, not a card"],
  ["Math", "$x^2$ inline, or $$\\frac{a}{b}$$ on its own line"]
];

function buildEditor(mountId, taId, minHeight, opts) {
  opts = opts || {};
  const mount = $(mountId);
  mount.className = "rv-editor";
  mount.dataset.view = "write";

  const ta = document.createElement("textarea");
  ta.id = taId;
  ta.style.minHeight = minHeight + "px";
  ta.placeholder = "# Heading\n- bullet point\nAlgorithm - a step-by-step procedure for solving a problem";

  /* text helpers (execCommand keeps Ctrl+Z working) */
  const replace = (s, e, text) => {
    ta.focus(); ta.setSelectionRange(s, e);
    let done = false;
    try { done = typeof document.execCommand === "function" && document.execCommand("insertText", false, text); } catch (_) { done = false; }
    if (!done) {
      ta.setRangeText(text, s, e, "end");
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
  };
  const wrap = (before, after, filler) => () => {
    const s = ta.selectionStart, e = ta.selectionEnd, chosen = ta.value.slice(s, e) || filler;
    replace(s, e, before + chosen + after);
    ta.setSelectionRange(s + before.length, s + before.length + chosen.length);
  };
  const STRIP = /^(\s*)(?:#{1,3}\s+|[-*\u2022]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+|>\s?)/;
  const prefix = (mark, numbered) => () => {
    const v = ta.value, s = ta.selectionStart;
    let e = ta.selectionEnd;
    if (e > s && v.charAt(e - 1) === "\n") e--;
    const ls = v.lastIndexOf("\n", s - 1) + 1;
    let le = v.indexOf("\n", e); if (le < 0) le = v.length;
    const rows = v.slice(ls, le).split("\n");
    const markerOf = ln => { const m = ln.match(STRIP); return m ? m[0].slice(m[1].length) : ""; };
    const filled = rows.filter(r => r.trim());
    const toggleOff = filled.length > 0 && filled.every(r => numbered ? /^\d/.test(markerOf(r)) : markerOf(r) === mark);
    let n = 0;
    const out = rows.map(ln => {
      if (!ln.trim()) return ln;
      const m = ln.match(STRIP);
      const indent = m ? m[1] : ln.match(/^\s*/)[0];
      const bare = ln.slice(m ? m[0].length : indent.length);
      if (toggleOff) return indent + bare;
      n++;
      return indent + (numbered ? n + ". " : mark) + bare;
    });
    const joined = out.join("\n");
    replace(ls, le, joined);
    ta.setSelectionRange(ls, ls + joined.length);
  };
  const block = (text, from, len) => () => {
    const v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    const lead = s > 0 && v.charAt(s - 1) !== "\n" ? "\n" : "";
    const tail = e < v.length && v.charAt(e) !== "\n" ? "\n" : "";
    replace(s, e, lead + text + tail);
    const a = s + lead.length + (from || 0);
    ta.setSelectionRange(a, a + (len || 0));
  };

  /* toolbar */
  const bar = el("div", "rv-toolbar");
  const group = (label) => { const g = el("div", "rv-group"); g.setAttribute("role", "group"); g.setAttribute("aria-label", label); bar.appendChild(g); return g; };
  const tool = (g, label, title, fn, cls) => {
    const b = el("button", "rv-tool" + (cls ? " " + cls : ""), label);
    b.type = "button"; b.title = title; b.setAttribute("aria-label", title);
    b.onmousedown = ev => ev.preventDefault();
    b.onclick = fn;
    g.appendChild(b);
    return b;
  };
  let g = group("Headings");
  tool(g, "H1", "Big heading", prefix("# "), "rv-h");
  tool(g, "H2", "Section heading", prefix("## "), "rv-h");
  tool(g, "H3", "Sub-section heading", prefix("### "), "rv-h");
  g = group("Text style");
  tool(g, "B", "Bold (Ctrl+B)", wrap("**", "**", "bold text"), "rv-b");
  tool(g, "I", "Italic (Ctrl+I)", wrap("*", "*", "italic text"), "rv-i");
  tool(g, "U", "Underline (Ctrl+U)", wrap("++", "++", "underlined text"), "rv-u");
  tool(g, "S", "Strikethrough", wrap("~~", "~~", "struck text"), "rv-s");
  tool(g, "</>", "Inline code", wrap("`", "`", "code"), "rv-c");
  g = group("Highlighters");
  [["y", "Yellow", ""], ["g", "Green", "g:"], ["b", "Blue", "b:"], ["p", "Pink", "p:"], ["o", "Orange", "o:"], ["r", "Red", "r:"]].forEach(c => {
    tool(g, "\u00a0", c[1] + " highlighter", wrap("==" + c[2], "==", "highlight"), "rv-sw hl-" + c[0]);
  });
  g = group("Lists");
  tool(g, "\u2022", "Bullet list (Tab indents a sub-bullet)", prefix("- "));
  tool(g, "1.", "Numbered list", prefix("", true));
  tool(g, "\u2611", "Checklist", prefix("- [ ] "));
  g = group("Blocks");
  tool(g, "Term", "Term card (Term - definition)", block("Term - definition", 0, 4));
  tool(g, "Example", "Example sticky note", block("Example: ", 9, 0));
  const callouts = el("select", "rv-select");
  callouts.setAttribute("aria-label", "Insert a callout");
  [["", "Callout..."], ["Note", "Note"], ["Tip", "Tip"], ["Warning", "Warning"], ["Remember", "Remember"], ["Formula", "Formula"]].forEach(o => {
    const opt = el("option", "", o[1]); opt.value = o[0]; callouts.appendChild(opt);
  });
  callouts.onchange = () => {
    const kind = callouts.value; callouts.value = "";
    if (!kind) return;
    const head = "> " + kind + ": ";
    block(head + "text", head.length, 4)();
  };
  g.appendChild(callouts);
  tool(g, "Table", "Table", block("| Column 1 | Column 2 |\n|---|---|\n| cell | cell |", 2, 8));
  tool(g, "Flow", "Flowchart (one step per line)", block(FLOW_STARTER, 9, 5));
  tool(g, "Code", "Code block", block("```java\ncode here\n```", 8, 9));
  tool(g, "\u2015", "Divider line", block("---"));
  tool(g, "\u03a3", "Math (KaTeX)", wrap("$", "$", "x^2"));
  g = group("Template");
  tool(g, "Starter", "Insert a starter layout showing every block", block(STARTER), "rv-starter");

  /* panes */
  const tabs = el("div", "rv-viewtabs");
  const bWrite = el("button", "rv-viewtab on", "Write");
  const bPrev = el("button", "rv-viewtab", "Preview");
  [bWrite, bPrev].forEach(b => { b.type = "button"; tabs.appendChild(b); });
  const setView = v => {
    mount.dataset.view = v;
    bWrite.classList.toggle("on", v === "write");
    bPrev.classList.toggle("on", v === "preview");
  };
  bWrite.onclick = () => setView("write");
  bPrev.onclick = () => { refresh(); setView("preview"); };

  const split = el("div", "rv-split");
  const writePane = el("div", "rv-pane rv-write");
  writePane.append(el("div", "rv-pane-title", "Write"), ta);
  const prevPane = el("div", "rv-pane rv-prev");
  const preview = el("div", "rv-preview reviewer-card");
  prevPane.append(el("div", "rv-pane-title", "Live preview (what students see)"), preview);
  split.append(writePane, prevPane);

  const stats = el("p", "hint rv-stats");

  /* formatting guide (rendered with the real renderer) */
  const help = el("details", "rv-help");
  help.appendChild(el("summary", "", "Formatting guide - everything you can type"));
  help.addEventListener("toggle", () => {
    if (!help.open || help.dataset.built) return;
    help.dataset.built = "1";
    const wrapEl = el("div", "scroll");
    const table = el("table", "rv-guide");
    const head = document.createElement("tr");
    ["", "Type this", "You get"].forEach(h => head.appendChild(el("th", "", h)));
    table.appendChild(head);
    GUIDE.forEach(row => {
      const tr = document.createElement("tr");
      const code = el("pre", "rv-guide-code"); code.textContent = row[1];
      const out = el("td", "rv-guide-out"); out.appendChild(renderRich(row[1]));
      const type = el("td"); type.appendChild(code);
      tr.append(el("th", "", row[0]), type, out);
      table.appendChild(tr);
    });
    wrapEl.appendChild(table);
    help.appendChild(wrapEl);
    help.appendChild(el("p", "hint", "Tip: lines like \"Word: meaning\" or \"Word - meaning\" turn into term cards and can also generate quiz questions. Start a line with ~ to stop that."));
    help.appendChild(el("p", "hint", "Flowchart shapes: (Start) = rounded end, [Step] = box, <Question?> = diamond, /Input/ = parallelogram, {int x = 1;} = hexagon (initialization), ((A)) = on-page connector (circle), [[A]] = off-page connector (pentagon). Under a diamond, indent one line per answer (yes: ... / no: ...). Write back to Step name to loop back."));
  });

  mount.append(tabs, bar, split, stats, help);

  /* behaviour */
  const refresh = () => {
    preview.innerHTML = "";
    const text = ta.value;
    if (text.trim()) preview.appendChild(renderRich(text));
    else preview.appendChild(el("p", "hint", "Your formatted reviewer shows up here as you type."));
    const words = (text.trim().match(/\S+/g) || []).length;
    const terms = extractPairs(text).length;
    stats.textContent = words + " word" + (words === 1 ? "" : "s") + " \u00b7 " + terms + " term card" + (terms === 1 ? "" : "s") + " (quiz-ready)";
  };
  let timer;
  ta.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 150);
    if (opts.onInput) opts.onInput();
  });
  ta.addEventListener("keydown", ev => {
    const mod = ev.ctrlKey || ev.metaKey;
    if (mod && !ev.shiftKey && !ev.altKey) {
      const k = ev.key.toLowerCase();
      const hot = { b: wrap("**", "**", "bold text"), i: wrap("*", "*", "italic text"), u: wrap("++", "++", "underlined text") }[k];
      if (hot) { ev.preventDefault(); hot(); return; }
      if (k === "s" && opts.onSave) { ev.preventDefault(); opts.onSave(); return; }
    }
    if (ev.key === "Tab" && !mod && !ev.altKey) {
      const v = ta.value, s = ta.selectionStart, ls = v.lastIndexOf("\n", s - 1) + 1;
      let le = v.indexOf("\n", s); if (le < 0) le = v.length;
      const ln = v.slice(ls, le);
      if (!/^\s*(?:[-*\u2022]|\d+[.)])\s/.test(ln)) return;   // elsewhere Tab keeps moving focus
      ev.preventDefault();
      if (ev.shiftKey) {
        const cut = (ln.match(/^ {1,2}/) || [""])[0].length;
        if (cut) { replace(ls, ls + cut, ""); const p = Math.max(ls, s - cut); ta.setSelectionRange(p, p); }
      } else { replace(ls, ls, "  "); ta.setSelectionRange(s + 2, s + 2); }
    }
  });

  mount.insertBefore(el("p", "hint rv-lead", "Type on the left, see the finished notes on the right. Use the toolbar or the formatting guide below."), mount.firstChild);
  refresh();
  return { ta: ta, refresh: refresh };
}

async function init() {
  ctx = await requireAuth();
  if (!ctx) return;
  if (!ctx.isAdmin) { location.href = "dashboard.html"; return; }
  renderBar(ctx, "manage");
  const { data: ps, error: profileError } = await sb.from("profiles").select("id,full_name,student_number");
  if (profileError) return err(profileError.message);
  (ps || []).forEach(p => { students[p.id] = p; });
  editors.new = buildEditor("newEditor", "newReviewer", 220);
  editors.ed = buildEditor("edEditor", "edReviewer", 360, { onInput: updateDirty, onSave: () => $("saveTopic").click() });
  $("edTitle").addEventListener("input", updateDirty);
  buildOptionInputs();
  await loadBase();
  const pre = Number(new URLSearchParams(location.search).get("topic"));
  if (pre) selectTopic(pre);
}

async function loadBase() {
  const [s, t] = await Promise.all([
    sb.from("subjects").select("*").order("code"),
    sb.from("topics").select("*").order("created_at")
  ]);
  if (s.error || t.error) { err((s.error || t.error).message); return; }
  subjects = s.data; topics = t.data;

  const ns = $("newSubject");
  ns.innerHTML = "";
  subjects.forEach(x => { const o = el("option", "", x.code + " - " + x.title); o.value = x.id; ns.appendChild(o); });

  const pick = $("topicPick");
  pick.innerHTML = "";
  const first = el("option", "", "-- choose a topic --"); first.value = ""; pick.appendChild(first);
  subjects.forEach(sub => {
    const mine = topics.filter(t => t.subject_id === sub.id);
    if (!mine.length) return;
    const g = document.createElement("optgroup");
    g.label = sub.code + " - " + sub.title;
    mine.forEach(t => { const o = el("option", "", t.title); o.value = t.id; g.appendChild(o); });
    pick.appendChild(g);
  });
  if (current) pick.value = current.id;
  if (!topics.length) $("newPanel").open = true;
  renderBoard();
}

/* topic board: every topic as a button, grouped by subject */
function renderBoard() {
  const board = $("topicBoard");
  board.innerHTML = "";
  const q = $("topicSearch").value.trim().toLowerCase();
  let shown = 0;
  subjects.forEach((sub, i) => {
    const mine = topics.filter(t => t.subject_id === sub.id);
    if (!mine.length) return;
    const subjectHit = !q || (sub.code + " " + sub.title).toLowerCase().includes(q);
    const vis = mine.filter(t => subjectHit || t.title.toLowerCase().includes(q));
    if (!vis.length) return;
    const row = el("div", "rvm-subject");
    row.style.setProperty("--paper", PAPERS[i % PAPERS.length]);
    const head = el("div", "rvm-subject-head");
    head.append(el("span", "code", sub.code), el("span", "rvm-subject-name", sub.title));
    const chips = el("div", "rvm-chips");
    vis.forEach(t => {
      const b = el("button", "rvm-topic-btn" + (current && current.id === t.id ? " on" : ""), t.title);
      b.type = "button";
      b.onclick = () => requestSelect(t.id, true);
      chips.appendChild(b);
      shown++;
    });
    row.append(head, chips);
    board.appendChild(row);
  });
  if (!shown) board.appendChild(el("p", "hint", topics.length ? "No topics match that search." : "No topics yet. Open a new topic below to get started."));
}
$("topicSearch").addEventListener("input", renderBoard);
function isDirty() {
  return !!current && ($("edReviewer").value !== (current.reviewer || "") || $("edTitle").value.trim() !== current.title);
}
function updateDirty() { $("dirty").textContent = isDirty() ? "Unsaved changes" : ""; }
window.addEventListener("beforeunload", e => { if (isDirty()) { e.preventDefault(); e.returnValue = ""; } });
async function requestSelect(v, scroll) {
  if (current && v === current.id) { if (scroll) $("editor").scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (isDirty() && !confirm("You have unsaved changes. Discard them?")) { if (current) $("topicPick").value = current.id; return; }
  if (v) {
    await selectTopic(v);
    if (scroll) $("editor").scrollIntoView({ behavior: "smooth", block: "start" });
  } else { current = null; $("editor").style.display = "none"; updateDirty(); renderBoard(); }
}
$("topicPick").onchange = e => requestSelect(Number(e.target.value));

/* ---------- create / edit / delete topic ---------- */
$("createTopic").onclick = async () => {
  clearMsg();
  const title = $("newTitle").value.trim();
  if (!title) return err("Give the topic a title.");
  const { data, error } = await sb.from("topics").insert({
    subject_id: Number($("newSubject").value), title: title, reviewer: $("newReviewer").value
  }).select().single();
  if (error) return err(error.message);
  $("newTitle").value = ""; $("newReviewer").value = ""; editors.new.refresh();
  await loadBase();
  await selectTopic(data.id);
  ok("Topic created. Now add quiz questions below.");
};

async function selectTopic(id) {
  current = topics.find(t => t.id === id);
  if (!current) return;
  $("topicPick").value = id;
  renderBoard();
  $("editor").style.display = "block";
  $("edTitle").value = current.title;
  $("edReviewer").value = current.reviewer || "";
  editors.ed.refresh(); updateDirty();
  $("previewLink").href = "topic.html?id=" + id;
  $("bPreview").innerHTML = ""; $("gPreview").innerHTML = ""; parsed = []; generated = [];
  await Promise.all([loadQuestions(), loadResults()]);
}

$("saveTopic").onclick = async () => {
  clearMsg();
  const title = $("edTitle").value.trim();
  if (!title) return err("Title cannot be empty.");
  const { error } = await sb.from("topics").update({ title: title, reviewer: $("edReviewer").value }).eq("id", current.id);
  if (error) return err(error.message);
  current.title = title; current.reviewer = $("edReviewer").value;
  await loadBase();
  updateDirty();
  ok("Saved.");
};

$("delTopic").onclick = async () => {
  if (!confirm("Delete this topic, its questions, and all student tries? This cannot be undone.")) return;
  const { error } = await sb.from("topics").delete().eq("id", current.id);
  if (error) return err(error.message);
  current = null; $("editor").style.display = "none"; updateDirty();
  await loadBase();
  ok("Topic deleted.");
};

/* ---------- add questions ---------- */
document.querySelectorAll(".tab[data-mode]").forEach(b => {
  b.onclick = () => {
    document.querySelectorAll(".tab[data-mode]").forEach(x => x.classList.toggle("on", x === b));
    ["manual", "bulk", "gen"].forEach(m => { $("mode-" + m).style.display = m === b.dataset.mode ? "block" : "none"; });
  };
});

async function addItems(items) {
  clearMsg();
  const { data, error } = await sb.rpc("add_questions", { p_topic: current.id, p_items: items });
  if (error) { err(error.message); return false; }
  ok(data + " question(s) added.");
  await loadQuestions();
  return true;
}

// manual
function buildOptionInputs() {
  const box = $("mOptions");
  box.innerHTML = "";
  for (let i = 0; i < 4; i++) {
    const row = el("div", "optrow");
    const r = document.createElement("input");
    r.type = "radio"; r.name = "mCorrect"; r.value = i; r.id = "mc" + i;
    if (i === 0) r.checked = true;
    const lab = el("label", "", String.fromCharCode(65 + i));
    lab.htmlFor = "mc" + i;
    const t = document.createElement("input");
    t.type = "text"; t.id = "mo" + i; t.placeholder = "Option " + String.fromCharCode(65 + i);
    row.append(r, lab, t);
    box.appendChild(row);
  }
}
$("mType").onchange = () => {
  const kind = $("mType").value;
  $("mMcq").style.display = kind === "mcq" ? "block" : "none";
  $("mTf").style.display = kind === "tf" ? "block" : "none";
  $("mId").style.display = kind === "identification" ? "block" : "none";
};
$("mAdd").onclick = async () => {
  const prompt = $("mPrompt").value.trim();
  if (!prompt) return err("Type the question.");
  let item;
  if ($("mType").value === "mcq") {
    const opts = [];
    let correct = null;
    const sel = Number(document.querySelector('input[name="mCorrect"]:checked').value);
    for (let i = 0; i < 4; i++) {
      const v = $("mo" + i).value.trim();
      if (!v) continue;
      opts.push(v);
      if (i === sel) correct = v;
    }
    if (opts.length < 2) return err("Enter at least 2 options.");
    if (correct === null) return err("The ticked option is blank. Tick one that has text.");
    item = { qtype: "mcq", prompt: prompt, options: opts, answer: correct };
  } else if ($("mType").value === "tf") {
    // saved as a two-option multiple choice, so no database change is needed
    const picked = document.querySelector('input[name="mTfAnswer"]:checked');
    item = { qtype: "mcq", prompt: prompt, options: ["True", "False"], answer: picked ? picked.value : "True" };
  } else {
    const a = $("mAnswer").value.trim();
    if (!a) return err("Enter the correct answer.");
    item = { qtype: "identification", prompt: prompt, options: [], answer: a };
  }
  if (await addItems([item])) {
    $("mPrompt").value = ""; $("mAnswer").value = "";
    for (let i = 0; i < 4; i++) $("mo" + i).value = "";
    $("mc0").checked = true;
    $("mtfTrue").checked = true;
  }
};

// bulk
$("bExample").onclick = () => {
  const box = $("bText");
  box.value = box.value.trim() ? box.value.replace(/\s*$/, "\n\n") + BULK_EXAMPLE : BULK_EXAMPLE;
  box.focus();
};
$("bParse").onclick = () => {
  clearMsg();
  const r = parseBulk($("bText").value);
  parsed = r.items;
  const box = $("bPreview");
  box.innerHTML = "";
  box.appendChild(el("p", "hint", r.items.length + " question(s) ready" + (r.errors.length ? ", " + r.errors.length + " problem(s):" : ".")));
  if (r.errors.length) {
    const ul = el("ul", "errlist");
    r.errors.forEach(e => ul.appendChild(el("li", "", e)));
    box.appendChild(ul);
  }
  r.items.forEach((q, i) => box.appendChild(previewRow(q, i + 1)));
  if (r.items.length) {
    const save = el("button", "", "Save " + r.items.length + " question(s)");
    save.onclick = async () => { if (await addItems(parsed)) { $("bText").value = ""; box.innerHTML = ""; parsed = []; } };
    box.appendChild(save);
  }
};

// generate
$("gRun").onclick = () => {
  clearMsg();
  const text = $("edReviewer").value;
  const pairs = extractPairs(text);
  const box = $("gPreview");
  box.innerHTML = "";
  if (pairs.length < 2) { box.appendChild(el("p", "hint", "Found " + pairs.length + " 'Term - definition' line(s). Add at least 2 to the reviewer text first.")); return; }
  generated = generateQuestions(text, $("gStyle").value, Number($("gCount").value) || 10);
  if (!generated.length) { box.appendChild(el("p", "hint", "Could not build questions from that text.")); return; }
  box.appendChild(el("p", "hint", "Found " + pairs.length + " terms. Untick any you do not want:"));
  generated.forEach((q, i) => {
    const row = previewRow(q, i + 1);
    const cb = document.createElement("input");
    cb.type = "checkbox"; cb.checked = true; cb.dataset.i = i;
    cb.style.marginRight = "10px";
    row.insertBefore(cb, row.firstChild);
    box.appendChild(row);
  });
  const save = el("button", "", "Save selected");
  save.onclick = async () => {
    const picked = Array.from(box.querySelectorAll("input[type=checkbox]:checked")).map(c => generated[Number(c.dataset.i)]);
    if (!picked.length) return err("Nothing selected.");
    if (await addItems(picked)) { box.innerHTML = ""; generated = []; }
  };
  const again = el("button", "ghost", "Generate again");
  again.onclick = () => $("gRun").click();
  box.append(save, document.createTextNode(" "), again);
};

function previewRow(q, n) {
  const row = el("div", "qrow");
  const body = el("div", "qbody");
  const isTf = q.qtype === "mcq" && q.options.length === 2 && q.options[0] === "True" && q.options[1] === "False";
  const kind = q.qtype !== "mcq" ? ["id", "Identification"] : isTf ? ["tf", "True or False"] : ["mcq", "Multiple choice"];
  const qhead = el("div", "rvm-qhead");
  qhead.append(el("span", "rvm-qnum", String(n)), el("span", "rvm-qtype " + kind[0], kind[1]));
  body.append(qhead, el("div", "rvm-qprompt", q.prompt));
  if (q.qtype === "mcq") {
    const ul = el("ul", "");
    q.options.forEach(o => ul.appendChild(el("li", o === q.answer ? "key" : "", (o === q.answer ? "\u2713 " : "") + o)));
    body.appendChild(ul);
  } else body.appendChild(el("div", "rvm-ans", "Answer: " + q.answer));
  row.appendChild(body);
  return renderMath(row);
}

/* ---------- existing questions ---------- */
async function loadQuestions() {
  const { data: qs, error } = await sb.from("questions").select("*").eq("topic_id", current.id).order("position").order("id");
  if (error) return err(error.message);
  const keys = {};
  if (qs.length) {
    const { data: ks } = await sb.from("question_keys").select("*").in("question_id", qs.map(q => q.id));
    (ks || []).forEach(k => { keys[k.question_id] = k.answer; });
  }
  $("qCount").textContent = qs.length;
  const list = $("qList");
  list.innerHTML = "";
  if (!qs.length) list.appendChild(el("p", "hint", "No questions yet."));
  qs.forEach((q, i) => {
    const row = previewRow({ qtype: q.qtype, prompt: q.prompt, options: q.options || [], answer: keys[q.id] || "" }, i + 1);
    const del = el("button", "ghost small rvm-del", "Delete");
    del.onclick = async () => {
      if (!confirm("Delete this question?")) return;
      const { error } = await sb.from("questions").delete().eq("id", q.id);
      if (error) err(error.message); else loadQuestions();
    };
    row.appendChild(del);
    list.appendChild(row);
  });
}

/* ---------- results ---------- */
async function loadResults() {
  const { data, error } = await sb.from("attempts").select("*").eq("topic_id", current.id).order("updated_at", { ascending: false });
  const body = $("results");
  body.innerHTML = "";
  if (error) return err(error.message);
  const chart = $("resultsChart");
  chart.innerHTML = "";
  const submitted = data.filter(a => a.status === "submitted");
  const tiles = $("resultsStats");
  tiles.innerHTML = "";
  const avg = submitted.length ? Math.round(submitted.reduce((s, a) => s + (a.total ? a.score / a.total * 100 : 0), 0) / submitted.length) : null;
  [["Students", new Set(data.map(a => a.user_id)).size, "#cde8ff"], ["Submitted", submitted.length, "#cdeec7"], ["In progress", data.length - submitted.length, "#fff3a0"], ["Average score", avg === null ? "-" : avg + "%", "#f6b8dc"]].forEach(t => {
    const tile = el("div", "rvm-tile");
    tile.style.setProperty("--t", t[2]);
    tile.append(el("b", "", String(t[1])), el("span", "", t[0]));
    tiles.appendChild(tile);
  });
  if (submitted.length) {
    const groups = {};
    submitted.forEach(a => {
      const group = groups[a.attempt_no] || (groups[a.attempt_no] = { count: 0, percent: 0 });
      group.count += 1;
      group.percent += a.total ? (a.score / a.total) * 100 : 0;
    });
    const maxCount = Math.max(...Object.values(groups).map(x => x.count), 1);
    chart.appendChild(el("h3", "", "Students completing each attempt"));
    Object.keys(groups).map(Number).sort((a, b) => a - b).forEach(no => {
      const group = groups[no];
      const row = el("div", "chart-row");
      row.appendChild(el("span", "", "Try #" + no));
      const track = el("div", "bar-track");
      const fill = el("div", "bar-fill");
      fill.style.width = (group.count / maxCount * 100) + "%";
      track.appendChild(fill);
      row.append(track, el("span", "", group.count + " student(s)"));
      row.title = "Average score: " + Math.round(group.percent / group.count) + "%";
      chart.appendChild(row);
    });
    chart.appendChild(el("p", "hint", "Bar length shows student count; hover a bar for average score."));
  } else chart.appendChild(el("p", "hint", "No submitted quiz attempts to graph yet."));
  if (!data.length) {
    const tr = document.createElement("tr");
    const td = el("td", "", "No one has tried this quiz yet.");
    td.colSpan = 6; tr.appendChild(td); body.appendChild(tr);
    return;
  }
  data.forEach(a => {
    const tr = document.createElement("tr");
    const student = students[a.user_id] || {};
    tr.append(
      el("td", "", student.student_number || "—"),
      el("td", "", student.full_name || "Student"),
      el("td", "", "#" + a.attempt_no),
      el("td", "", a.status === "submitted" ? "Submitted" : "In progress"),
      el("td", "", a.status === "submitted" ? a.score + "/" + a.total : "-"),
      el("td", "", fmtDate(a.updated_at))
    );
    body.appendChild(tr);
  });
}

init();
