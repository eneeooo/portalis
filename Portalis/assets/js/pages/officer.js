/*
 * Portalis | Officer desk  (officer.html)
 * Page script: officer.js
 *
 * Officer desk. One tab per job: Review queue, All notes, Subjects, Semester
 * and Badges. Officers get the same tab layout as the admin page, but not the
 * admin-only tabs (users and roles, suggestions, reset requests, and so on).
 *
 * Load order: this file runs after the scripts below (see officer.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - katex@0.16.11 (CDN)
 *   - assets/js/config.js
 *   - assets/js/core/common.js
 *   - assets/js/core/semester.js
 *   - assets/js/core/tabs.js
 *   - assets/js/features/badge-manager.js
 */

let ctx, notes = [], filter = "all";
const msg = document.getElementById("msg");
function err(text) { msg.className = "msg err"; msg.textContent = text; }
function ok(text) { msg.className = "msg ok"; msg.textContent = text; }
const notify = (text, isError) => { if (isError) err(text); else ok(text); };

const PANES = ["queue", "notes", "subjects", "semester", "badges"];
const showPane = initPanelTabs(PANES);

async function init() {
  ctx = await requireAuth();
  if (!ctx) return;
  if (ctx.role !== "officer") { location.href = "dashboard.html"; return; }
  renderBar(ctx, "officer");
  showPane((location.hash || "").slice(1));
  await loadNotes();
  await loadSubjects();
  await renderSemesterManager(document.getElementById("semesterManager"), notify);
  await loadBadges();
}

async function loadSubjects() {
  await renderSubjectManager(document.getElementById("subjectManager"), notify);
  const { count } = await sb.from("subjects").select("id", { count: "exact", head: true });
  document.getElementById("subjCount").textContent = count || "";
}

async function loadBadges() {
  const { data: users, error } = await sb.rpc("get_admin_users");
  if (error) { err(error.message); return; }
  const badgeManager = createBadgeManager({
    panel: document.getElementById("badgePanel"),
    grid: document.getElementById("badgeGrid"),
    awardedBy: ctx.user.id,
    getUsers: () => users,
    notify,
    onCount: count => { document.getElementById("badgeCount").textContent = count || ""; }
  });
  await badgeManager.load();
}

async function loadNotes() {
  const { data, error } = await sb.from("notes").select("*").order("created_at", { ascending: false });
  if (error) { err(error.message); return; }
  try {
    const titles = await loadStaffAuthorTitles(data.map(note => note.user_id));
    notes = data.map(note => ({ ...note, staff_title: titles[note.user_id] }));
  } catch (titleError) {
    err(titleError.message);
    return;
  }
  render();
}

async function setStatus(note, status, reason) {
  const { error } = await sb.from("notes").update({ status, reject_reason: reason || null }).eq("id", note.id);
  if (error) { err(error.message); return; }
  note.status = status;
  note.reject_reason = reason || null;
  ok(status === "approved" ? "Approved. It is now on the public board." : "Rejected.");
  render();
}

async function setPriority(note, priority) {
  const { error } = await sb.from("notes").update({ priority }).eq("id", note.id);
  if (error) { err(error.message); return; }
  note.priority = priority;
  render();
}

async function saveNote(note, changes) {
  const { error } = await sb.from("notes").update(changes).eq("id", note.id);
  if (error) { err(error.message); return false; }
  Object.assign(note, changes);
  ok("Note updated.");
  render();
  return true;
}

async function saveSubnotes(note, subnotes) {
  const { error } = await sb.from("notes").update({ subnotes }).eq("id", note.id);
  if (error) { err(error.message); return; }
  note.subnotes = subnotes;
  render();
}

function reviewActions(note) {
  const actions = [];
  if (note.status !== "approved") {
    const approve = el("button", "", "Approve");
    approve.onclick = () => setStatus(note, "approved");
    actions.push(approve);
  }
  if (note.status !== "rejected") {
    const reject = el("button", "ghost", note.status === "approved" ? "Unpublish" : "Reject");
    reject.onclick = () => {
      const reason = prompt("Reason (optional, the author will see it):", "");
      if (reason === null) return;
      setStatus(note, "rejected", reason.trim());
    };
    actions.push(reject);
  }
  const remove = el("button", "ghost", "Delete");
  remove.onclick = async () => {
    if (!confirm("Delete this note permanently?")) return;
    const { error } = await sb.from("notes").delete().eq("id", note.id);
    if (error) err(error.message);
    else {
      notes = notes.filter(item => item.id !== note.id);
      render();
    }
  };
  actions.push(remove);
  return actions;
}

function render() {
  const pending = notes.filter(note => note.status === "pending").sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  document.getElementById("qcount").textContent = pending.length ? pending.length : "";
  document.getElementById("notesCount").textContent = notes.length ? notes.length : "";
  const queue = document.getElementById("queue");
  queue.innerHTML = "";
  document.getElementById("qempty").style.display = pending.length ? "none" : "block";
  pending.forEach(note => queue.appendChild(noteCard(note, {
    showStatus: true,
    canPrioritize: true,
    onPriority: setPriority,
    canEdit: true,
    onSubs: saveSubnotes,
    actions: [noteEditAction(note, saveNote), ...reviewActions(note)]
  })));

  const filters = document.getElementById("filters");
  filters.innerHTML = "";
  [["all", "All"], ["pending", "Pending"], ["approved", "Approved"], ["rejected", "Rejected"]].forEach(([status, label]) => {
    const count = status === "all" ? notes.length : notes.filter(note => note.status === status).length;
    const button = el("button", "fbtn" + (filter === status ? " active" : ""), label + " (" + count + ")");
    button.onclick = () => { filter = status; render(); };
    filters.appendChild(button);
  });

  const board = document.getElementById("board");
  board.innerHTML = "";
  notes
    .filter(note => filter === "all" || note.status === filter)
    .sort((a, b) => ORDER.indexOf(a.priority) - ORDER.indexOf(b.priority))
    .forEach(note => board.appendChild(noteCard(note, {
      showStatus: true,
      canPrioritize: true,
      onPriority: setPriority,
      canEdit: true,
      onSubs: saveSubnotes,
      actions: [noteEditAction(note, saveNote), ...reviewActions(note)]
    })));
}

init();