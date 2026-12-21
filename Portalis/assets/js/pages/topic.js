/*
 * Portalis | Topic (one reviewer topic)  (topic.html)
 * Page script: topic.js
 *
 * One reviewer topic with a Reviewer / Quiz switch: the reviewer text,
 * the quiz and the ranking.
 *
 * Load order: this file runs after the scripts below (see topic.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - katex@0.16.11 (CDN)
 *   - assets/js/config.js
 *   - assets/js/core/common.js
 */

const topicId = Number(new URLSearchParams(location.search).get("id"));
let ctx, topic, questions = [], attempts = [], rankings = [], cur = null, answers = {}, saveTimer = null, advanceTimer = null, advanceSeconds = 0, currentQuestionIndex = 0;
const msg = document.getElementById("msg");
const quiz = document.getElementById("quiz");

function err(t) { msg.className = "msg err"; msg.textContent = t; }
function clearMsg() { msg.className = "msg"; msg.textContent = ""; }

async function init() {
  ctx = await requireAuth();
  if (!ctx) return;
  renderBar(ctx, "reviewers");
  if (!topicId) { location.href = "reviewer.html"; return; }

  const { data: t, error } = await sb.from("topics").select("*, subjects(code,title)").eq("id", topicId).single();
  if (error || !t) { document.getElementById("title").textContent = "Topic not found"; return; }
  topic = t;
  document.getElementById("subject").textContent = t.subjects.code + " \u00b7 " + t.subjects.title;
  document.getElementById("title").textContent = t.title;
  document.title = "Portalis - " + t.title;
  if (ctx.isAdmin) {
    const m = document.getElementById("manageLink");
    m.href = "manage.html?topic=" + t.id;
    m.style.display = "inline-block";
  }
  const rev = document.getElementById("reviewer");
  rev.classList.add("reviewer-card");
  rev.dataset.tone = String(topicId % 4);
  rev.appendChild(t.reviewer.trim() ? renderRich(t.reviewer) : el("p", "hint", "No reviewer text yet."));

  await loadQuiz();
  if (questions.length) {
    const cta = el("div", "tp-cta");
    cta.appendChild(el("span", "", "Done reading? Test yourself with " + questions.length + (questions.length === 1 ? " question." : " questions.")));
    const go = el("button", "", "Take the quiz \u2192");
    go.onclick = () => { showTab("quiz"); window.scrollTo(0, 0); };
    cta.appendChild(go);
    rev.appendChild(cta);
  }
  document.getElementById("tabRev").onclick = () => showTab("rev");
  document.getElementById("tabQuiz").onclick = () => showTab("quiz");
  showTab(location.hash === "#quiz" ? "quiz" : "rev");
}

function showTab(which) {
  document.getElementById("tabRev").classList.toggle("on", which === "rev");
  document.getElementById("tabQuiz").classList.toggle("on", which === "quiz");
  document.getElementById("reviewer").style.display = which === "rev" ? "block" : "none";
  quiz.style.display = which === "quiz" ? "" : "none";
  clearMsg();
}

async function loadQuiz() {
  const [q, a, leaderboard] = await Promise.all([
    sb.from("questions").select("id,qtype,prompt,options,position").eq("topic_id", topicId).order("position").order("id"),
    sb.from("attempts").select("*").eq("topic_id", topicId).eq("user_id", ctx.user.id).order("attempt_no"),
    sb.rpc("quiz_leaderboard", { p_topic: topicId })
  ]);
  if (q.error || a.error || leaderboard.error) { err((q.error || a.error || leaderboard.error).message); return; }
  questions = q.data; attempts = a.data; rankings = leaderboard.data || [];
  renderMeta();
  renderHome();
}

/* quick facts under the title + question count on the Quiz tab */
function renderMeta() {
  const box = document.getElementById("meta");
  box.replaceChildren();
  document.getElementById("tabQuiz").textContent = questions.length ? "Quiz (" + questions.length + ")" : "Quiz";
  const done = attempts.filter(a => a.status === "submitted");
  if (questions.length) box.appendChild(el("span", "pill", questions.length + (questions.length === 1 ? " question" : " questions")));
  if (done.length) {
    const best = done.reduce((m, x) => (x.score > m.score ? x : m), done[0]);
    box.appendChild(el("span", "pill done", "Best " + best.score + "/" + best.total));
  }
  if (attempts.some(a => a.status === "in_progress")) box.appendChild(el("span", "pill draft", "Draft saved"));
}

function rankingAvatar(name, url) {
  if (url) {
    const image = el("img", "rank-avatar");
    image.src = url;
    image.alt = "";
    return image;
  }
  const initials = (name || "Student").split(/\s+/).map(part => part.charAt(0)).join("").slice(0, 2).toUpperCase();
  return el("span", "rank-avatar rank-avatar-fallback", initials);
}

function renderRanking() {
  const section = el("section", "card leaderboard");
  section.appendChild(el("h2", "", "Quiz ranking"));
  const current = rankings.find(row => row.is_me);
  const summary = el("div", "rank-summary");
  summary.appendChild(rankingAvatar(ctx.profile.full_name, ctx.profile.avatar_url));
  const identity = el("div", "rank-identity");
  identity.appendChild(el("strong", "", ctx.profile.full_name || "You"));
  identity.appendChild(el("span", "rank-score", current
    ? "Your best: " + current.score + "/" + current.total + " · Rank #" + current.rank_position
    : "Not ranked yet — submit a quiz to join."));
  if (current) {
    const meter = el("div", "rank-meter");
    const fill = el("span", "rank-meter-fill");
    fill.style.width = current.percentage + "%";
    fill.setAttribute("role", "progressbar");
    fill.setAttribute("aria-valuemin", "0");
    fill.setAttribute("aria-valuemax", "100");
    fill.setAttribute("aria-valuenow", String(current.percentage));
    fill.setAttribute("aria-label", "Your best quiz score: " + current.percentage + "%");
    meter.appendChild(fill);
    identity.appendChild(meter);
  }
  summary.appendChild(identity);
  section.appendChild(summary);

  if (!rankings.length) {
    section.appendChild(el("p", "hint", "No submitted scores yet. Be the first to take this quiz."));
    return section;
  }
  const list = el("ol", "rank-list");
  rankings.forEach(row => {
    const item = el("li", "rank-row" + (row.is_me ? " rank-row-self" : "") + (row.rank_position <= 3 ? " rank-top-" + row.rank_position : ""));
    item.appendChild(el("span", "rank-position", "#" + row.rank_position));
    item.appendChild(rankingAvatar(row.full_name, row.avatar_url));
    const details = el("div", "rank-details");
    const top = el("div", "rank-row-top");
    top.append(el("strong", "", row.full_name || "Student"), el("span", "rank-score", row.score + "/" + row.total));
    const meter = el("div", "rank-meter");
    const fill = el("span", "rank-meter-fill");
    fill.style.width = row.percentage + "%";
    fill.setAttribute("role", "progressbar");
    fill.setAttribute("aria-valuemin", "0");
    fill.setAttribute("aria-valuemax", "100");
    fill.setAttribute("aria-valuenow", String(row.percentage));
    fill.setAttribute("aria-label", (row.full_name || "Student") + " scored " + row.percentage + "%");
    meter.appendChild(fill);
    details.append(top, meter);
    item.appendChild(details);
    list.appendChild(item);
  });
  section.appendChild(list);
  return section;
}

/* ---------- quiz home: tries, history, start / continue / retry ---------- */
function renderHome() {
  quiz.className = "quiz-home";
  quiz.innerHTML = "";
  const card = el("div", "card tp-start");
  if (!questions.length) {
    card.appendChild(el("p", "", "No quiz for this topic yet."));
    quiz.append(card, renderRanking());
    return;
  }
  const done = attempts.filter(a => a.status === "submitted");
  const draft = attempts.find(a => a.status === "in_progress");

  card.appendChild(el("h2", "", "Quiz time"));
  card.appendChild(el("p", "hint", "Your answers save automatically, so you can leave and continue later."));
  const tile = (value, label) => {
    const t = el("div", "tp-tile");
    t.append(el("b", "", value), el("span", "", label));
    return t;
  };
  const tiles = el("div", "tp-tiles");
  const best = done.length ? done.reduce((m, x) => (x.score > m.score ? x : m), done[0]) : null;
  tiles.append(
    tile(String(questions.length), questions.length === 1 ? "question" : "questions"),
    tile(String(done.length), done.length === 1 ? "try" : "tries"),
    tile(best ? best.score + "/" + best.total : "\u2013", "best")
  );
  card.appendChild(tiles);
  if (draft) card.appendChild(el("span", "pill draft tp-draft", "Draft saved"));

  let label;
  if (draft) {
    const n = Object.values(draft.answers || {}).filter(v => String(v).trim() !== "").length;
    label = "Continue quiz (" + n + "/" + questions.length + " answered)";
  } else label = done.length ? "Retry quiz" : "Start quiz";
  const go = el("button", "tp-go", label);
  go.onclick = startQuiz;
  card.appendChild(go);
  quiz.append(card, renderRanking());

  if (done.length) {
    const tries = el("div", "card tp-tries");
    tries.appendChild(el("h3", "", "Your tries"));
    const wrap = el("div", "scroll");
    const table = document.createElement("table");
    const head = document.createElement("tr");
    ["Try", "Score", "Date", ""].forEach(h => head.appendChild(el("th", "", h)));
    const thead = document.createElement("thead"); thead.appendChild(head);
    table.appendChild(thead);
    const tb = document.createElement("tbody");
    done.slice().reverse().forEach(a => {
      const tr = document.createElement("tr");
      tr.appendChild(el("td", "", "#" + a.attempt_no));
      tr.appendChild(el("td", "", a.score + "/" + a.total));
      tr.appendChild(el("td", "", fmtDate(a.submitted_at)));
      const td = document.createElement("td");
      const rv = el("button", "ghost small", "Review");
      rv.style.marginTop = "0";
      rv.onclick = () => renderResult({ score: a.score, total: a.total, results: a.results }, a.attempt_no);
      td.appendChild(rv);
      tr.appendChild(td);
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    wrap.appendChild(table);
    tries.appendChild(wrap);
    quiz.appendChild(tries);
  }
}

async function startQuiz() {
  clearMsg();
  const { data, error } = await sb.rpc("start_attempt", { p_topic: topicId });
  if (error) { err(error.message); return; }
  cur = Array.isArray(data) ? data[0] : data;
  answers = cur.answers || {};
  const firstUnanswered = questions.findIndex(q => !String(answers[q.id] || "").trim());
  currentQuestionIndex = firstUnanswered < 0 ? questions.length - 1 : firstUnanswered;
  renderForm();
}

/* ---------- taking the quiz (answers autosave to your account) ---------- */
function answeredCount() {
  return questions.filter(q => String(answers[q.id] || "").trim() !== "").length;
}

function renderForm() {
  quiz.className = "quiz-taking";
  quiz.innerHTML = "";
  const head = el("div", "card qhead");
  head.appendChild(el("h2", "", "Try #" + cur.attempt_no));
  head.appendChild(el("p", "hint", "Your answers save automatically. You can leave and continue later."));
  const track = el("div", "qtrack");
  track.appendChild(document.createElement("i"));
  head.appendChild(track);
  const map = el("div", "qmap");
  questions.forEach((_, i) => {
    const dot = el("button", "qdot", String(i + 1));
    dot.type = "button";
    dot.setAttribute("aria-label", "Go to question " + (i + 1));
    dot.onclick = () => showQuestion(i);
    map.appendChild(dot);
  });
  head.appendChild(map);
  quiz.appendChild(head);

  const q = questions[currentQuestionIndex];
  if (!q) return;
  const card = el("div", "card qcard");
  card.appendChild(el("p", "notebook-count", "Question " + (currentQuestionIndex + 1) + " of " + questions.length));
  card.appendChild(el("h3", "", q.prompt));
  if (q.qtype === "mcq") {
    const opts = el("div", "opts");
    (q.options || []).forEach(o => {
      const lab = document.createElement("label");
      const r = document.createElement("input");
      r.type = "radio"; r.name = "q" + q.id; r.value = o;
      r.checked = answers[q.id] === o;
      r.onchange = () => {
        answers[q.id] = o;
        changed();
        clearInterval(advanceTimer);
        advanceSeconds = 0;
        if (currentQuestionIndex < questions.length - 1) {
          const answeredIndex = currentQuestionIndex;
          advanceSeconds = 3;
          updateProgress();
          advanceTimer = setInterval(() => {
            advanceSeconds -= 1;
            if (advanceSeconds <= 0) {
              clearInterval(advanceTimer);
              advanceTimer = null;
              advanceSeconds = 0;
              if (currentQuestionIndex === answeredIndex && answers[q.id] === o) showQuestion(answeredIndex + 1);
              return;
            }
            updateProgress();
          }, 1000);
        }
      };
      lab.append(r, el("span", "", o));
      opts.appendChild(lab);
    });
    card.appendChild(opts);
  } else {
    const inp = document.createElement("input");
    inp.type = "text"; inp.placeholder = "Type your answer";
    inp.value = answers[q.id] || "";
    inp.oninput = () => { answers[q.id] = inp.value; changed(); };
    inp.onkeydown = event => {
      if (event.key === "Enter" && inp.value.trim() && currentQuestionIndex < questions.length - 1) {
        event.preventDefault();
        showQuestion(currentQuestionIndex + 1);
      }
    };
    card.appendChild(inp);
  }
  renderMath(card);
  quiz.appendChild(card);

  const bar = el("div", "stickybar");
  const info = el("span", "", "");
  info.id = "progress";
  const state = el("span", "savestate", "");
  state.id = "savestate";
  const left = el("div"); left.append(info, document.createTextNode("  "), state);
  const btns = el("div");
  const prev = el("button", "ghost", "Previous");
  prev.disabled = currentQuestionIndex === 0;
  prev.onclick = () => showQuestion(currentQuestionIndex - 1);
  btns.appendChild(prev);
  if (currentQuestionIndex < questions.length - 1) {
    const next = el("button", "ghost", "Next question");
    next.onclick = () => showQuestion(currentQuestionIndex + 1);
    btns.appendChild(next);
  } else {
    const sub = el("button", "", "Submit quiz");
    sub.onclick = submit;
    btns.appendChild(sub);
  }
  const exit = el("button", "ghost", "Save & exit");
  exit.onclick = async () => { await saveNow(); await loadQuiz(); };
  btns.appendChild(exit);
  bar.append(left, btns);
  quiz.appendChild(bar);
  updateProgress();
}

function showQuestion(index) {
  if (index < 0 || index >= questions.length) return;
  clearInterval(advanceTimer);
  advanceTimer = null;
  advanceSeconds = 0;
  const scrollPosition = window.scrollY;
  currentQuestionIndex = index;
  renderForm();
  window.scrollTo(0, scrollPosition);
}

function updateProgress() {
  const fill = document.querySelector(".qtrack i");
  if (fill) fill.style.width = Math.round(answeredCount() / questions.length * 100) + "%";
  document.querySelectorAll(".qmap .qdot").forEach((dot, i) => {
    dot.classList.toggle("ans", String(answers[questions[i].id] || "").trim() !== "");
    dot.classList.toggle("cur", i === currentQuestionIndex);
    if (i === currentQuestionIndex) dot.setAttribute("aria-current", "step"); else dot.removeAttribute("aria-current");
  });
  const p = document.getElementById("progress");
  if (p) p.textContent = "Question " + (currentQuestionIndex + 1) + " of " + questions.length + " · " + answeredCount() + " answered" + (advanceSeconds ? " · Next in " + advanceSeconds + "s" : "");
}
function setState(t) { const s = document.getElementById("savestate"); if (s) s.textContent = t; }

function changed() {
  updateProgress();
  setState("Saving...");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 700);
}

async function saveNow() {
  clearTimeout(saveTimer);
  if (!cur) return true;
  const { error } = await sb.rpc("save_answers", { p_attempt: cur.id, p_answers: answers });
  if (error) { setState("Could not save: " + error.message); return false; }
  setState("Saved \u2713");
  return true;
}

async function submit() {
  const left = questions.length - answeredCount();
  if (left > 0 && !confirm(left + " question(s) are unanswered. Submit anyway?")) return;
  if (!(await saveNow())) return;
  const { data, error } = await sb.rpc("submit_quiz", { p_attempt: cur.id });
  if (error) { err(error.message); return; }
  const no = cur.attempt_no;
  cur = null;
  const { data: leaderboard, error: leaderboardError } = await sb.rpc("quiz_leaderboard", { p_topic: topicId });
  if (leaderboardError) err("Quiz submitted, but ranking could not be refreshed: " + leaderboardError.message);
  else rankings = leaderboard || [];
  renderResult(data, no, true);
}

/* ---------- results ---------- */
function renderResult(r, tryNo, justSubmitted) {
  quiz.className = "quiz-result";
  quiz.innerHTML = "";
  window.scrollTo(0, 0);
  const card = el("div", "card tp-result");
  card.appendChild(el("h2", "", "Try #" + tryNo + " result"));
  const pct = r.total ? Math.round((r.score / r.total) * 100) : 0;
  const score = el("p", "score", r.score + "/" + r.total);
  score.dataset.grade = pct >= 75 ? "great" : pct >= 50 ? "ok" : "low";
  card.appendChild(score);
  card.appendChild(el("p", "hint", pct + "% correct" + (pct < 100 ? ". Read the reviewer again and retry to improve." : ". Perfect!")));
  const retry = el("button", "", "Retry quiz");
  retry.onclick = async () => { await loadQuiz(); startQuiz(); };
  const back = el("button", "ghost", "Back");
  back.onclick = async () => { await loadQuiz(); };
  const rev = el("button", "ghost", "Read reviewer");
  rev.onclick = () => showTab("rev");
  card.append(retry, document.createTextNode(" "), rev, document.createTextNode(" "), back);
  quiz.appendChild(card);
  quiz.appendChild(renderRanking());

  (r.results || []).forEach((x, i) => {
    const d = el("div", "res" + (x.ok ? "" : " bad"));
    d.appendChild(el("b", "", (x.ok ? "\u2713 Correct" : "\u2717 Wrong")));
    d.appendChild(document.createTextNode((i + 1) + ". " + x.prompt));
    if (!x.ok) {
      const given = el("div");
      given.append(el("b", "", "Your answer: "), document.createTextNode(String(x.given).trim() || "(blank)"));
      const correct = el("div");
      correct.append(el("b", "", "Correct answer: "), document.createTextNode(x.correct));
      d.append(given, correct);
    } else {
      const answer = el("div");
      answer.append(el("b", "", "Answer: "), document.createTextNode(x.correct));
      d.appendChild(answer);
    }
    renderMath(d);
    quiz.appendChild(d);
  });
}

init();
