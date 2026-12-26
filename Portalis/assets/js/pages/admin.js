/*
 * Portalis | Admin  (admin.html)
 * Page script: admin.js
 *
 * Admin control room. One tab per job: Review queue, Notes, Users,
 * Suggestions, Subjects, Semester, Badges and Password resets. Each tab
 * button names the pane it shows in its data-pane attribute.
 *
 * Load order: this file runs after the scripts below (see admin.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - katex@0.16.11 (CDN)
 *   - assets/js/config.js
 *   - assets/js/core/common.js
 *   - assets/js/core/semester.js
 */

let ctx, notes = [], filter = "all";
const msg = document.getElementById("msg");
function err(t) { msg.className = "msg err"; msg.textContent = t; }
const PANES = ["queue", "notes", "users", "confessions", "suggestions", "subjects", "semester", "badges", "resets"];
function initials(name) {
  const words = String(name || "").replace(/,/g, " ").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}
function avatar(name, key) {
  const a = el("span", "admin-avatar", initials(name));
  let hash = 0;
  String(key || name || "").split("").forEach(ch => { hash = (hash * 31 + ch.charCodeAt(0)) % 360; });
  a.style.background = "hsl(" + hash + " 70% 82%)";
  a.setAttribute("aria-hidden", "true");
  return a;
}
const FEELINGS = { "in-love": "💕", happy: "😊", sad: "😢", anxious: "😰", grateful: "🙏", hopeful: "🌱", other: "💭" };
const showPane = initPanelTabs(PANES);
function ok(t) { msg.className = "msg ok"; msg.textContent = t; }
async function init() {
  ctx = await requireAuth(true);
  if (!ctx) return;
  renderBar(ctx, "admin");
  showPane((location.hash || "").slice(1));
  await loadUsers();
  badgeManager = createBadgeManager({
    panel: document.getElementById("badgePanel"),
    grid: document.getElementById("badgeGrid"),
    awardedBy: ctx.user.id,
    getUsers: () => adminUsers,
    notify: (text, isError) => { if (isError) err(text); else ok(text); },
    onCount: count => { document.getElementById("badgeCount").textContent = count || ""; }
  });
  await badgeManager.load();
  await loadConfessionLog();
  await loadSuggestions();
  await loadResetRequests();
  await loadNotes();
  await loadSubjects();
  await renderSemesterManager(document.getElementById("semesterManager"), (text, isError) => { if (isError) err(text); else ok(text); });
}

async function loadSubjects() {
  await renderSubjectManager(document.getElementById("subjectManager"), (text, isError) => { if (isError) err(text); else ok(text); });
  const { count } = await sb.from("subjects").select("id", { count: "exact", head: true });
  document.getElementById("subjCount").textContent = count || "";
}

let adminUsers = [], badgeManager;

let confessionLog = [];
async function loadConfessionLog() {
  const note = document.getElementById("clogMsg");
  const { data, error } = await sb.rpc("admin_confession_log");
  if (error) {
    confessionLog = [];
    note.style.display = "";
    note.className = "msg err";
    note.textContent = /function|schema cache|does not exist|could not find/i.test(error.message)
      ? "The confession log is not set up yet. Run migration_confession_log.sql in the Supabase SQL Editor."
      : error.message;
  } else {
    note.style.display = "none";
    confessionLog = data || [];
  }
  renderConfessionLog();
}
let clogState = "all";
function renderConfessionLog() {
  const body = document.getElementById("clog");
  const empty = document.getElementById("clogEmpty");
  document.getElementById("clogCount").textContent = confessionLog.length ? confessionLog.length : "";
  body.innerHTML = "";
  empty.style.display = confessionLog.length ? "none" : "";
  const counts = { all: confessionLog.length, live: 0, deleted: 0 };
  confessionLog.forEach(r => {
    const isDeleted = !!r.deleted_at;
    counts[isDeleted ? "deleted" : "live"]++;
    const tr = document.createElement("tr");
    tr.dataset.state = isDeleted ? "deleted" : "live";
    tr.dataset.search = ((r.author_name || "") + " " + (r.student_number || "") + " " + (r.content || "")).toLowerCase();
    const feelingKey = String(r.feeling || "other");
    tr.dataset.feeling = feelingKey;
    const feeling = el("td", "");
    feeling.appendChild(el("span", "admin-feeling feeling-" + feelingKey, (FEELINGS[feelingKey] || FEELINGS.other) + " " + feelingKey.replace(/-/g, " ")));
    const who = el("td", "");
    const whoText = el("div", "admin-who-text");
    whoText.appendChild(el("span", "", r.author_name || "Unknown student"));
    if (r.student_number) whoText.appendChild(el("small", "", r.student_number));
    who.appendChild(whoText);
    const posted = el("td", "");
    const dates = el("div", "admin-who-text");
    dates.appendChild(el("span", "", new Date(r.posted_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })));
    if (isDeleted) dates.appendChild(el("small", "clog-deleted", "Deleted " + new Date(r.deleted_at).toLocaleDateString([], { dateStyle: "medium" })));
    posted.appendChild(dates);
    tr.append(el("td", "clog-text", r.content), feeling, who, posted);
    body.appendChild(tr);
  });
  document.querySelectorAll("#clogChips .admin-chip").forEach(chip => { chip.querySelector("b").textContent = String(counts[chip.dataset.state] || 0); });
  applyConfessionFilter();
}
function applyConfessionFilter() {
  const q = document.getElementById("clogSearch").value.trim().toLowerCase();
  const feeling = document.getElementById("clogFeeling").value;
  let shown = 0;
  document.querySelectorAll("#clog tr").forEach(tr => {
    const match = (clogState === "all" || tr.dataset.state === clogState) && (!feeling || tr.dataset.feeling === feeling) && (!q || tr.dataset.search.includes(q));
    tr.classList.toggle("is-hidden", !match);
    if (match) shown++;
  });
  document.getElementById("clogNoMatch").hidden = shown > 0 || !confessionLog.length;
}
document.getElementById("clogSearch").oninput = applyConfessionFilter;
document.getElementById("clogFeeling").onchange = applyConfessionFilter;
document.getElementById("clogChips").onclick = event => {
  const chip = event.target.closest(".admin-chip");
  if (!chip) return;
  clogState = chip.dataset.state;
  document.querySelectorAll("#clogChips .admin-chip").forEach(c => c.classList.toggle("on", c === chip));
  applyConfessionFilter();
};
document.getElementById("clogToggle").onclick = () => {
  const box = document.getElementById("clogBox");
  const button = document.getElementById("clogToggle");
  box.hidden = !box.hidden;
  document.getElementById("clogVeil").classList.toggle("open", !box.hidden);
  button.textContent = box.hidden ? "Show log" : "Hide log";
  button.setAttribute("aria-expanded", box.hidden ? "false" : "true");
};

async function loadUsers() {
  const { data, error } = await sb.rpc("get_admin_users");
  const body = document.getElementById("users");
  body.innerHTML = "";
  if (error) { err(error.message); return; }
  const titleOrder = ["President", "Vice President", "Secretary", "Treasurer", "Auditor", "PRO"];
  const rank = user => {
    if (user.role === "admin") return 0;
    const titleIndex = titleOrder.indexOf(profileTitle(user));
    if (titleIndex !== -1) return titleIndex + 1;
    return user.role === "officer" ? titleOrder.length + 1 : titleOrder.length + 2;
  };
  data.sort((a, b) => rank(a) - rank(b));
  adminUsers = data;
  adminUsersTotal = data.length;
  document.getElementById("usersCount").textContent = data.length ? data.length : "";
  const roleCounts = { all: data.length, admin: 0, officer: 0, user: 0 };
  data.forEach(u => { roleCounts[u.role] = (roleCounts[u.role] || 0) + 1; });
  document.querySelectorAll("#roleChips .admin-chip").forEach(chip => { chip.querySelector("b").textContent = String(roleCounts[chip.dataset.role] || 0); });
  data.forEach(u => {
    const tr = document.createElement("tr");
    tr.dataset.role = u.role;
    tr.dataset.search = ((u.full_name || "") + " " + (u.student_number || "") + " " + (u.email || "")).toLowerCase();
    const tdRole = document.createElement("td");
    const actionCell = document.createElement("td");
    const actions = el("div", "user-actions");
    const sel = el("select", "role-select");
    sel.setAttribute("aria-label", "Role for " + (u.full_name || u.email || "user"));
    sel.dataset.role = u.role;
    ["user", "officer", "admin"].forEach(r => {
      const roleLabels = { user: "Student", officer: "Officer", admin: "Admin" };
      const o = el("option", "", roleLabels[r]);
      o.value = r;
      if (u.role === r) o.selected = true;
      sel.appendChild(o);
    });
    if (u.id === ctx.user.id) sel.disabled = true; // can't demote yourself
    sel.onchange = async () => {
      const nextRole = sel.value;
      const roleName = role => ({ user: "Student", officer: "Officer", admin: "Admin" })[role] || role;
      if (!confirm("Change " + (u.full_name || u.email || "this account") + "'s role from " + roleName(u.role) + " to " + roleName(nextRole) + "?")) {
        sel.value = u.role;
        return;
      }
      sel.disabled = true;
      const { error } = await sb.from("profiles").update({ role: sel.value }).eq("id", u.id);
      sel.disabled = u.id === ctx.user.id;
      if (error) {
        sel.value = u.role;
        err(error.message);
      } else {
        u.role = nextRole;
        sel.dataset.role = nextRole;
        tr.dataset.role = nextRole;
        ok("Role updated.");
        applyUserFilter();
      }
    };
    const reset = el("button", "ghost small user-action-circle reset-user-password-button", "↻");
    reset.setAttribute("aria-label", "Reset password for " + (u.full_name || u.student_number || "user"));
    reset.disabled = u.role === "admin";
    reset.title = reset.disabled ? "Admins cannot be reset from this page." : "Set this account's password to @Default.";
    reset.onclick = async () => {
      if (u.role === "admin") return;
      const label = [u.full_name, u.student_number].filter(Boolean).join(" · ") || "this account";
      if (!confirm("Reset " + label + "'s password to @Default? Their current password will stop working. Tell them to change it after signing in.")) return;
      reset.disabled = true;
      try {
        const { data, error } = await sb.rpc("admin_reset_student_password", { p_user_id: u.id });
        if (error) {
          err(error.message + (/admin_reset_student_password|schema cache|function/i.test(error.message)
            ? " Run migration_admin_reset_password.sql in the Supabase SQL Editor, then reload this page."
            : ""));
          return;
        }
        if (data !== true) {
          err("The database did not confirm that the password was reset.");
          return;
        }
        ok(label + "'s password is now @Default. Ask them to change it after signing in.");
      } catch (resetError) {
        err(resetError.message || "Could not reset this password.");
      } finally {
        reset.disabled = false;
      }
    };
    actions.appendChild(reset);
    const remove = el("button", "danger small user-action-circle delete-user-button", "×");
    remove.setAttribute("aria-label", "Delete user " + (u.full_name || u.student_number || ""));
    remove.disabled = u.id === ctx.user.id;
    remove.title = remove.disabled ? "You cannot delete the currently signed-in admin account." : "Permanently delete this account and its Portalis data.";
    remove.onclick = async () => {
      if (u.id === ctx.user.id) return;
      const label = [u.full_name, u.student_number, u.email].filter(Boolean).join(" · ") || u.id;
      if (!confirm("Permanently delete " + label + " and all associated Portalis data? This cannot be undone.")) return;
      remove.disabled = true;
      const { data, error } = await sb.functions.invoke("admin-delete-user", { body: { userId: u.id } });
      if (error) {
        let detail = error.message || "Could not delete this user.";
        if (error.context instanceof Response) {
          try {
            const response = await error.context.clone().json();
            if (response.error) detail = response.error;
          } catch {
            detail = error.message || "Could not read the deletion function response.";
          }
        }
        if (/not found|404/i.test(detail)) {
          detail += " Deploy the latest admin-delete-user Edge Function, then reload this page.";
        } else if (error.name === "FunctionsFetchError") {
          detail += " Check that admin-delete-user is deployed in the same Supabase project.";
        }
        err(detail);
        remove.disabled = false;
        return;
      }
      ok(data && data.warning
        ? data.warning
        : "User and associated Portalis data deleted.");
      await Promise.all([loadUsers(), loadSuggestions(), loadNotes()]);
    };
    actions.appendChild(remove);
    actionCell.appendChild(actions);
    tdRole.appendChild(sel);
    const shownEmail = u.email || "Not set";
    const nameCell = el("td", "admin-student-name");
    nameCell.append(avatar(u.full_name, u.id), el("span", "admin-name-text", u.full_name || "—"));
    tr.append(
      el("td", "admin-student-number", u.student_number || "—"),
      nameCell,
      el("td", "", shownEmail),
      el("td", "", profileTitle(u)),
      tdRole,
      actionCell
    );
    body.appendChild(tr);
  });
  applyUserFilter();
}
let adminUsersTotal = 0, userRole = "all";
function applyUserFilter() {
  const q = document.getElementById("userSearch").value.trim().toLowerCase();
  let shown = 0;
  document.querySelectorAll("#users tr").forEach(tr => {
    const match = (userRole === "all" || tr.dataset.role === userRole) && (!q || tr.dataset.search.includes(q));
    tr.classList.toggle("is-hidden", !match);
    if (match) shown++;
  });
  document.getElementById("usersEmpty").hidden = shown > 0 || !adminUsersTotal;
}
document.getElementById("userSearch").oninput = applyUserFilter;
document.getElementById("roleChips").onclick = event => {
  const chip = event.target.closest(".admin-chip");
  if (!chip) return;
  userRole = chip.dataset.role;
  document.querySelectorAll("#roleChips .admin-chip").forEach(c => c.classList.toggle("on", c === chip));
  applyUserFilter();
};

async function loadSuggestions() {
  const box = document.getElementById("suggestions");
  const { data, error } = await sb.from("suggestions").select("id,user_id,content,created_at").order("created_at", { ascending: false });
  if (error) { err(error.message); return; }
  box.innerHTML = "";
  document.getElementById("sugCount").textContent = data.length ? data.length : "";
  if (!data.length) {
    const none = el("div", "admin-empty");
    none.append(el("span", "admin-empty-icon", "💡"), el("strong", "", "No suggestions yet"), el("span", "hint", "Ideas from students will show up here."));
    box.appendChild(none);
    return;
  }
  const { data: profiles, error: profileError } = await sb.from("profiles").select("id,full_name,student_number,role").in("id", data.map(x => x.user_id));
  if (profileError) { err(profileError.message); return; }
  const byId = Object.fromEntries(profiles.map(x => [x.id, x]));
  data.forEach(s => {
    const item = el("div", "suggestion-item");
    const p = byId[s.user_id] || {};
    const header = el("div", "suggestion-header");
    header.append(el("b", "suggestion-name", p.full_name || "Student"));
    const title = staffTitle(p);
    if (title) header.appendChild(el("span", "staff-title-card", title));
    header.appendChild(el("span", "suggestion-student-number", p.student_number || "No student number"));
    const content = el("p", "suggestion-content", s.content);
    const footer = el("div", "suggestion-footer");
    footer.appendChild(el("small", "suggestion-date", fmtDate(s.created_at)));
    const remove = el("button", "ghost small", "Delete");
    remove.onclick = async () => {
      if (!confirm("Delete this suggestion?")) return;
      const { error } = await sb.from("suggestions").delete().eq("id", s.id);
      if (error) err(error.message); else loadSuggestions();
    };
    footer.appendChild(remove);
    item.append(header, content, footer);
    box.appendChild(item);
  });
}

async function loadResetRequests() {
  const box = document.getElementById("resetRequests");
  const { data, error } = await sb.from("password_reset_requests").select("id,student_number,created_at").order("created_at", { ascending: false });
  if (error) {
    err(error.message + (/password_reset_requests|schema cache|does not exist/i.test(error.message)
      ? " Run migration_password_reset_requests.sql in the Supabase SQL Editor, then reload this page."
      : ""));
    return;
  }
  box.innerHTML = "";
  document.getElementById("resetCount").textContent = data.length ? data.length : "";
  if (!data.length) {
    const none = el("div", "admin-empty");
    none.append(el("span", "admin-empty-icon", "🔑"), el("strong", "", "No reset requests"), el("span", "hint", "Password reset requests from the login page will show up here."));
    box.appendChild(none);
    return;
  }
  const { data: profiles, error: profileError } = await sb.from("profiles").select("id,full_name,student_number,role").in("student_number", data.map(x => x.student_number));
  if (profileError) { err(profileError.message); return; }
  const byNumber = Object.fromEntries(profiles.map(x => [x.student_number, x]));
  data.forEach(r => {
    const account = byNumber[r.student_number];
    const item = el("div", "suggestion-item");
    const header = el("div", "suggestion-header");
    header.append(el("b", "suggestion-name", account ? (account.full_name || "No name") : "Unknown student"), el("span", "suggestion-student-number", r.student_number));
    const match = el("p", "suggestion-content", account
      ? "Role: " + account.role
      : "No account has this student number.");
    const footer = el("div", "suggestion-footer");
    footer.appendChild(el("small", "suggestion-date", fmtDate(r.created_at)));
    const reset = el("button", "small", "Reset to @Default");
    reset.disabled = !account || account.role === "admin";
    reset.onclick = async () => {
      if (!confirm("Reset " + account.full_name + "'s password to @Default? Their current password will stop working.")) return;
      reset.disabled = true;
      const { data: done, error: resetError } = await sb.rpc("admin_reset_student_password", { p_user_id: account.id });
      if (resetError || done !== true) { reset.disabled = false; err(resetError ? resetError.message : "The database did not confirm that the password was reset."); return; }
      const { error: deleteError } = await sb.from("password_reset_requests").delete().eq("id", r.id);
      if (deleteError) err(deleteError.message); else ok(account.full_name + "'s password is now @Default. Tell them to change it after signing in.");
      loadResetRequests();
    };
    const dismiss = el("button", "ghost small", "Dismiss");
    dismiss.onclick = async () => {
      if (!confirm("Dismiss this request?")) return;
      const { error: deleteError } = await sb.from("password_reset_requests").delete().eq("id", r.id);
      if (deleteError) err(deleteError.message); else loadResetRequests();
    };
    footer.append(reset, dismiss);
    item.append(header, match, footer);
    box.appendChild(item);
  });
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

async function setStatus(n, status, reason) {
  const { error } = await sb.from("notes").update({ status: status, reject_reason: reason || null }).eq("id", n.id);
  if (error) { err(error.message); return; }
  n.status = status; n.reject_reason = reason || null;
  ok(status === "approved" ? "Approved. It is now on the public board." : "Rejected.");
  render();
}

async function setPriority(n, priority) {
  const { error } = await sb.from("notes").update({ priority }).eq("id", n.id);
  if (error) { err(error.message); return; }
  n.priority = priority;
  render();
}

async function saveNote(n, changes) {
  const { error } = await sb.from("notes").update(changes).eq("id", n.id);
  if (error) { err(error.message); return false; }
  Object.assign(n, changes);
  ok("Note updated.");
  render();
  return true;
}

async function saveSubnotes(n, subnotes) {
  const { error } = await sb.from("notes").update({ subnotes }).eq("id", n.id);
  if (error) { err(error.message); return; }
  n.subnotes = subnotes;
  render();
}

function reviewActions(n) {
  const list = [];
  if (n.status !== "approved") {
    const a = el("button", "", "Approve");
    a.onclick = () => setStatus(n, "approved");
    list.push(a);
  }
  if (n.status !== "rejected") {
    const r = el("button", "ghost", n.status === "approved" ? "Unpublish" : "Reject");
    r.onclick = () => {
      const reason = prompt("Reason (optional, the author will see it):", "");
      if (reason === null) return;
      setStatus(n, "rejected", reason.trim());
    };
    list.push(r);
  }
  const d = el("button", "ghost", "Delete");
  d.onclick = async () => {
    if (!confirm("Delete this note permanently?")) return;
    const { error } = await sb.from("notes").delete().eq("id", n.id);
    if (error) err(error.message);
    else { notes = notes.filter(x => x.id !== n.id); render(); }
  };
  list.push(d);
  return list;
}

function render() {
  const pend = notes.filter(n => n.status === "pending").sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  document.getElementById("qcount").textContent = pend.length ? pend.length : "";
  document.getElementById("notesCount").textContent = notes.length ? notes.length : "";
  const queue = document.getElementById("queue");
  queue.innerHTML = "";
  document.getElementById("qempty").style.display = pend.length ? "none" : "block";
  pend.forEach(n => queue.appendChild(noteCard(n, {
    showStatus: true,
    canPrioritize: true,
    onPriority: setPriority,
    canEdit: true,
    onSubs: saveSubnotes,
    actions: [noteEditAction(n, saveNote), ...reviewActions(n)]
  })));

  const box = document.getElementById("filters");
  box.innerHTML = "";
  [["all", "All"], ["pending", "Pending"], ["approved", "Approved"], ["rejected", "Rejected"]].forEach(f => {
    const count = f[0] === "all" ? notes.length : notes.filter(n => n.status === f[0]).length;
    const b = el("button", "fbtn" + (filter === f[0] ? " active" : ""), f[1] + " (" + count + ")");
    b.onclick = () => { filter = f[0]; render(); };
    box.appendChild(b);
  });
  const board = document.getElementById("board");
  board.innerHTML = "";
  notes
    .filter(n => filter === "all" || n.status === filter)
    .sort((a, b) => ORDER.indexOf(a.priority) - ORDER.indexOf(b.priority))
    .forEach(n => board.appendChild(noteCard(n, {
      showStatus: true,
      canPrioritize: true,
      onPriority: setPriority,
      canEdit: true,
      onSubs: saveSubnotes,
      actions: [noteEditAction(n, saveNote), ...reviewActions(n)]
    })));
}

init();