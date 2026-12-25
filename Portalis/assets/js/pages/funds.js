/*
 * Portalis | Class funds  (funds.html)
 * Page script: funds.js
 *
 * Class fund collections and balances. Staff get extra tabs and tools
 * (payments, roster, expenses).
 *
 * Load order: this file runs after the scripts below (see funds.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - xlsx-js-style@1.2.0 (CDN)
 *   - assets/js/config.js
 *   - assets/js/core/common.js
 */

let ctx, funds = [], periods = [], selectedFund = null, selectedFundId = null, selectedPeriod = null, roster = [], rosterCopyRows = [], weekStrip = null;
const NAME_SUFFIX_PATTERN = /(?:,\s*|\s+)(?:jr|sr|ii|iii|iv|v|vi|vii|viii|ix|x)\.?$/i;
const $ = id => document.getElementById(id);
function message(text, bad) { $("msg").className = "msg" + (bad ? " err" : " ok"); $("msg").textContent = text; }
async function init() {
  ctx = await requireAuth(); if (!ctx) return;
  renderBar(ctx, "funds");
  $("adminTools").style.display = ctx.isAdmin ? "block" : "none";
  $("adminRoster").style.display = ctx.isAdmin ? "block" : "none";
  $("expenseForm").style.display = ctx.isAdmin ? "block" : "none";
  $("fundAdminTabs").style.display = ctx.isAdmin ? "flex" : "none";
  $("expensePanel").style.display = ctx.isAdmin ? "none" : "block";
  $("fundViewCard").style.display = ctx.isAdmin ? "block" : "block";
  $("expenseDate").value = new Date().toISOString().slice(0, 10);
  await loadFunds();
}
function selectFundAdminTab(tab) {
  const toolsActive = tab === "tools";
  $("adminTools").style.display = toolsActive ? "block" : "none";
  $("expensePanel").style.display = toolsActive ? "none" : "block";
  $("fundViewCard").style.display = toolsActive ? "block" : "none";
  $("adminRoster").style.display = toolsActive && ctx.isAdmin ? "block" : "none";
  $("fundToolsTab").classList.toggle("on", toolsActive);
  $("fundExpensesTab").classList.toggle("on", !toolsActive);
}
$("fundToolsTab").onclick = () => selectFundAdminTab("tools");
$("fundExpensesTab").onclick = () => selectFundAdminTab("expenses");
async function loadFunds() {
  const { data, error } = await sb.from("funds").select("id,title,amount_per_period").order("created_at");
  if (error) { message(error.message, true); return; }
  funds = data || [];
  const pick = $("fundPick"); pick.innerHTML = "";
  funds.forEach(f => { const o = el("option", "", f.title); o.value = f.id; pick.appendChild(o); });
  if (!funds.length) {
    showEmpty($("summary"), "🪙", "No funds yet", ctx.isAdmin ? "Open “+ New fund” below to create the first one." : "Your officers haven't set up a fund yet.");
    $("roster").innerHTML = "";
    return;
  }
  selectedFund = funds.find(f => f.id === selectedFundId) || funds[0];
  selectedFundId = selectedFund.id;
  pick.value = selectedFund.id;
  await loadPeriods();
}
$("fundPick").onchange = async () => {
  selectedFund = funds.find(f => String(f.id) === $("fundPick").value);
  selectedFundId = selectedFund.id;
  await loadPeriods();
};
$("rosterSearch").oninput = applyRosterFilter;
$("rosterChips").onclick = event => {
  const chip = event.target.closest(".fund-chip");
  if (!chip) return;
  rosterFilter = chip.dataset.filter;
  document.querySelectorAll("#rosterChips .fund-chip").forEach(c => c.classList.toggle("on", c === chip));
  applyRosterFilter();
};
async function loadPeriods() {
  if (!selectedFund) return;
  const { data, error } = await sb.from("fund_periods").select("*").eq("fund_id", selectedFund.id).order("starts_on");
  if (error) { message(error.message, true); return; }
  periods = data || [];
  let visiblePeriods = periods;
  if (!ctx.isAdmin && periods.length) {
    const { data: unpaidIds, error: unpaidError } = await sb.rpc("get_my_unpaid_fund_periods", {
      p_fund_id: selectedFund.id
    });
    if (unpaidError) { message(unpaidError.message, true); return; }
    const unpaidPeriodIds = new Set((unpaidIds || []).map(row => String(row.period_id)));
    visiblePeriods = periods.filter(period => unpaidPeriodIds.has(String(period.id)));
  }
  // choose the selected period first so its chip is highlighted on the very first draw
  selectedPeriod = visiblePeriods.find(p => selectedPeriod && p.id === selectedPeriod.id) ||
    (ctx.isAdmin ? visiblePeriods[visiblePeriods.length - 1] : visiblePeriods[0]) || null;
  const box = $("periods"); box.innerHTML = "";
  weekStrip = selectedPeriod ? periodPicker(visiblePeriods) : null;
  if (!ctx.isAdmin && !visiblePeriods.length) {
    const none = el("div");
    showEmpty(none, periods.length ? "🎉" : "🗓️", periods.length ? "All caught up" : "No collection periods yet",
      periods.length ? "All available weeks are paid." : "Collection periods will show up here once they are added.");
    box.appendChild(none.firstChild);
  }
  $("deleteFund").disabled = selectedFund.title.trim().toLowerCase() === "class fund";
  selectedPeriod = visiblePeriods.find(p => selectedPeriod && p.id === selectedPeriod.id) ||
    (ctx.isAdmin ? visiblePeriods[visiblePeriods.length - 1] : visiblePeriods[0]) || null;
  if (selectedPeriod && ctx.isAdmin) await loadRoster();
  else if (ctx.isAdmin) {
    showEmpty($("summary"), "🗓️", "No collection periods yet", "Open “+ Add collection period” below to start collecting.");
    $("roster").innerHTML = "";
    await loadExpenses();
  } else await loadMyBalance();
}
/* One calendar card per collection week, like the attendance date strip; staff can also remove the chosen week. */
function periodPicker(list) {
  const today = manilaToday();
  const wrap = el("div", "week-picker");
  const strip = el("div", "week-strip");
  list.forEach(p => {
    const start = new Date(p.starts_on + "T12:00:00");
    const isNow = p.starts_on <= today && (!p.ends_on || p.ends_on >= today);
    const on = p.id === selectedPeriod.id;
    const card = el("button", "week-day" + (on ? " on" : "") + (isNow ? " today" : ""));
    card.type = "button";
    card.title = p.label;
    card.setAttribute("aria-pressed", String(on));
    card.append(
      el("span", "week-day-mon", start.toLocaleDateString("en-US", { month: "short" })),
      el("span", "week-day-num", String(start.getDate())),
      el("span", "week-day-name", periodWeekLabel(p.label))
    );
    card.onclick = () => { selectedPeriod = p; loadPeriods(); };
    strip.appendChild(card);
  });
  const chosen = el("div", "week-chosen");
  chosen.appendChild(el("strong", "", selectedPeriod.label));
  if (ctx.isAdmin) {
    const remove = el("button", "danger week-remove", "Remove week");
    remove.type = "button";
    remove.onclick = () => deletePeriod(selectedPeriod);
    chosen.appendChild(remove);
  }
  wrap.append(strip, chosen);
  return wrap;
}
/* Puts the week cards under the summary title and scrolls the chosen one into the middle. */
function showWeekStrip() {
  $("summary").appendChild(weekStrip);
  const strip = weekStrip.querySelector(".week-strip");
  const on = strip.querySelector(".on");
  strip.scrollLeft = on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2;
}
async function loadMyBalance() {
  $("roster").innerHTML = "";
  const [myBalanceResult, fundTotalResult] = await Promise.all([
    sb.rpc("get_my_fund_balance", { p_fund_id: selectedFund.id }),
    sb.rpc("get_fund_total_balance", { p_fund_id: selectedFund.id })
  ]);
  const error = myBalanceResult.error;
  if (error) { message(error.message, true); return; }
  const balance = Array.isArray(myBalanceResult.data) ? myBalanceResult.data[0] : myBalanceResult.data;
  const fundTotal = Array.isArray(fundTotalResult.data) ? fundTotalResult.data[0] : fundTotalResult.data;
  if (!balance) {
    showEmpty($("summary"), "🗓️", selectedFund.title + " has no collection periods yet", "Check back once your officers add one.");
    return;
  }
  $("summary").innerHTML = "";
  $("summary").appendChild(el("h3", "", "Your " + selectedFund.title + " balance"));
  if (weekStrip) showWeekStrip();
  const currentDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
  const periodState = selectedPeriod && selectedPeriod.starts_on > currentDate ? "Upcoming period: " : "Current period: ";
  const note = selectedPeriod
    ? periodState + selectedPeriod.label + " · ₱" + Number(selectedPeriod.amount_due).toFixed(2) + " due."
    : periods.length ? "All available weeks are paid." : "No collection periods have been added yet.";
  $("summary").appendChild(balanceTicket(balance, note));
  await loadExpenses(fundTotal ? fundTotal.total_collected : 0);
}
function safeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}
function nameWithoutSuffix(fullName) {
  return String(fullName || "").trim().replace(/\s+/g, " ").replace(NAME_SUFFIX_PATTERN, "").trim();
}
function surnameFromName(fullName) {
  const name = nameWithoutSuffix(fullName);
  if (!name) return "";
  if (name.includes(",")) return name.split(",", 1)[0].trim();
  const parts = name.split(" ");
  return parts[parts.length - 1] || name;
}
function compareBySurname(a, b) {
  const nameA = nameWithoutSuffix(a.full_name);
  const nameB = nameWithoutSuffix(b.full_name);
  const surnameComparison = surnameFromName(nameA)
    .localeCompare(surnameFromName(nameB), undefined, { sensitivity: "base" });
  if (surnameComparison) return surnameComparison;
  const nameComparison = nameA.localeCompare(nameB, undefined, { sensitivity: "base" });
  if (nameComparison) return nameComparison;
  return String(a.student_number || "")
    .localeCompare(String(b.student_number || ""), undefined, { numeric: true, sensitivity: "base" });
}
function peso(value) {
  return "₱" + safeNumber(value).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function manilaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function initialsOf(fullName) {
  const words = String(fullName || "").replace(/,/g, " ").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}
function avatarFor(fullName, key) {
  const avatar = el("span", "fund-avatar", initialsOf(fullName));
  let hash = 0;
  String(key || fullName || "").split("").forEach(ch => { hash = (hash * 31 + ch.charCodeAt(0)) % 360; });
  avatar.style.background = "hsl(" + hash + " 70% 82%)";
  avatar.setAttribute("aria-hidden", "true");
  return avatar;
}
function showEmpty(box, icon, title, text) {
  box.innerHTML = "";
  const wrap = el("div", "fund-empty");
  wrap.append(el("span", "fund-empty-icon", icon), el("strong", "", title));
  if (text) wrap.appendChild(el("span", "hint", text));
  box.appendChild(wrap);
}
/* A student's own balance as one ticket: amount due, status stamp, then credit and period. */
function balanceTicket(balance, note) {
  const owes = safeNumber(balance.outstanding) > 0.004;
  const ticket = el("div", "my-ticket " + (owes ? "due" : "paid"));

  const main = el("div", "my-ticket-main");
  const due = el("div", "my-ticket-due");
  due.append(
    el("span", "my-ticket-label", owes ? "You still need to pay" : "You're all caught up"),
    el("strong", "my-ticket-amount", peso(balance.outstanding))
  );
  const stamp = el("div", "fund-stamp " + (owes ? "due" : "paid"), owes ? "UNPAID" : "PAID UP");
  stamp.setAttribute("role", "status");
  main.append(due, stamp);

  const credit = el("div", "my-ticket-row");
  credit.append(el("span", "", "⭐ Advance credit"), el("strong", "", peso(balance.advance_credit)));

  ticket.append(main, credit, el("p", "my-ticket-note", note));
  return ticket;
}
/* One labelled bar; the percentage is the filled share of total. */
function statBar(label, done, total, text, tone) {
  const pct = total > 0 ? Math.max(0, Math.min(100, Math.round(done / total * 100))) : 0;
  const row = el("div", "stat-row " + tone);
  const head = el("div", "stat-head");
  head.append(el("span", "", label), el("strong", "", text + " \u00b7 " + pct + "%"));
  const track = el("div", "stat-track");
  track.setAttribute("role", "progressbar");
  track.setAttribute("aria-label", label);
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", "100");
  track.setAttribute("aria-valuenow", String(pct));
  const fill = el("i");
  fill.style.width = pct + "%";
  track.appendChild(fill);
  row.append(head, track);
  return row;
}
let rosterFilter = "all";
function applyRosterFilter() {
  const query = $("rosterSearch").value.trim().toLowerCase();
  let shown = 0;
  document.querySelectorAll("#roster tr").forEach(tr => {
    const match = (rosterFilter === "all" || tr.dataset.status === rosterFilter) && (!query || (tr.dataset.name || "").includes(query));
    tr.classList.toggle("is-hidden", !match);
    if (match) shown++;
  });
  $("rosterEmpty").hidden = shown > 0 || !document.querySelector("#roster tr");
}
async function loadExpenses(totalCollected) {
  if (!selectedFund) return 0;
  const { data, error } = await sb.from("fund_expenses")
    .select("id,description,amount,quantity,expense_date,created_at")
    .eq("fund_id", selectedFund.id)
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) { message(error.message, true); return 0; }
  const expenses = data || [];
  const expenseTotal = expense => safeNumber(expense.amount) * safeNumber(expense.quantity, 1);
  const total = expenses.reduce((sum, expense) => sum + expenseTotal(expense), 0);
  const box = $("expenses"); box.innerHTML = "";
  const sheet = el("div", "xp-card");
  const totals = el("div", "xp-totals");
  const figures = totalCollected === undefined ? [["Spent", total]]
    : [["Collected", totalCollected], ["Spent", total], ["Left", totalCollected - total]];
  figures.forEach(([label, value]) => {
    const cell = el("div", "xp-total " + label.toLowerCase());
    cell.append(el("small", "", label), el("strong", "", peso(value)));
    totals.appendChild(cell);
  });
  sheet.appendChild(totals);
  // share of the collected money that has been spent; no bar until something is collected
  if (totalCollected > 0) sheet.appendChild(statBar("Spent from collected", total, totalCollected, peso(total) + " of " + peso(totalCollected), "pink"));
  if (!expenses.length) sheet.appendChild(el("p", "xp-none", "No expenses yet."));
  expenses.forEach(expense => {
    const quantity = Math.max(1, Math.floor(safeNumber(expense.quantity, 1)));
    const when = new Date(expense.expense_date + "T12:00:00");
    const info = el("div", "xp-info");
    info.append(el("strong", "", expense.description), el("small", "",
      when.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + " \u00b7 " + quantity + " \u00d7 " + peso(expense.amount)));
    const row = el("div", "xp-row");
    row.append(info, el("strong", "xp-amount", peso(expenseTotal(expense))));
    if (ctx.isAdmin) {
      const remove = el("button", "xp-remove", "\u00d7");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove " + expense.description);
      remove.onclick = () => deleteExpense(expense);
      row.appendChild(remove);
    }
    sheet.appendChild(row);
  });
  box.appendChild(sheet);
  return total;
}
async function loadRoster() {
  if (!ctx.isAdmin || !selectedPeriod) return;
  const [periodResult, debtResult, myBalanceResult, expenseResult] = await Promise.all([
    sb.rpc("get_fund_roster", { p_period_id: selectedPeriod.id }),
    sb.rpc("get_fund_debt_summary", { p_fund_id: selectedFund.id }),
    sb.rpc("get_my_fund_balance", { p_fund_id: selectedFund.id }),
    sb.from("fund_expenses").select("amount,quantity").eq("fund_id", selectedFund.id)
  ]);
  if (periodResult.error || debtResult.error || myBalanceResult.error || expenseResult.error) {
    message((periodResult.error || debtResult.error || myBalanceResult.error || expenseResult.error).message, true);
    return;
  }
  roster = periodResult.data || [];
  const debtRows = debtResult.data || [];
  const expenseRows = expenseResult.data || [];
  const myBalance = Array.isArray(myBalanceResult.data) ? myBalanceResult.data[0] : myBalanceResult.data;
  const debtByUser = Object.fromEntries(debtRows.map(x => [x.user_id, x]));
  const grossTotalFunds = debtRows.reduce((sum, user) => sum + safeNumber(user.total_paid), 0);
  const totalExpenses = expenseRows.reduce((sum, expense) =>
    sum + safeNumber(expense.amount) * safeNumber(expense.quantity, 1), 0);
  const totalFunds = grossTotalFunds - totalExpenses;
  const debtors = debtRows.filter(x => Number(x.total_debt) > 0).length;
  const paidTowardDues = debtRows.reduce((sum, user) => sum + Math.max(0, safeNumber(user.total_paid) - safeNumber(user.advance_credit)), 0);
  const totalOwed = debtRows.reduce((sum, user) => sum + safeNumber(user.total_debt), 0);
  $("summary").innerHTML = "";
  $("summary").appendChild(el("h3", "", selectedFund.title + " payment summary"));
  showWeekStrip();
  const dues = paidTowardDues + totalOwed;
  const panel = el("div", "stat-panel");
  panel.append(
    statBar("Dues collected", paidTowardDues, dues, peso(paidTowardDues) + " of " + peso(dues), "green"),
    statBar("Still owed", totalOwed, dues, peso(totalOwed), "red"),
    statBar("Cash on hand", totalFunds, grossTotalFunds, peso(totalFunds) + " of " + peso(grossTotalFunds), "blue"),
    statBar("Students paid up", debtRows.length - debtors, debtRows.length, (debtRows.length - debtors) + " of " + debtRows.length, "pink")
  );
  const mine = el("p", "stat-mine");
  mine.append(
    el("span", "", "Your outstanding: " + peso(myBalance ? myBalance.outstanding : 0)),
    el("span", "", "Your advance credit: " + peso(myBalance ? myBalance.advance_credit : 0))
  );
  panel.appendChild(mine);
  $("summary").appendChild(panel);
  await loadExpenses(grossTotalFunds);
  const body = $("roster"); body.innerHTML = "";
  const counts = { all: 0, paid: 0, unpaid: 0 };
  rosterCopyRows = [...roster].sort(compareBySurname).map(student => {
    const debt = debtByUser[student.user_id];
    const state = student.is_paid ? "paid" : "unpaid";
    return { student, debt, state };
  });
  rosterCopyRows.forEach(({ student, debt, state }) => {
    counts.all++; counts[state]++;
    const tr = document.createElement("tr");
    tr.dataset.status = state;
    tr.dataset.name = ((student.full_name || "") + " " + (student.student_number || "")).toLowerCase();
    const studentCell = el("td", "ledger-student");
    const who = el("span", "ledger-who");
    who.append(staffAuthorName(student.full_name || "Student", null, student.user_id), el("small", "", student.student_number || "No student number"));
    studentCell.append(avatarFor(student.full_name, student.user_id), who);
    tr.append(
      studentCell,
      moneyCell("Total paid", peso(debt ? debt.total_paid : 0)),
      moneyCell("Advance", peso(debt ? debt.advance_credit : 0)),
      moneyCell("Outstanding", peso(debt ? debt.total_debt : 0), safeNumber(debt ? debt.total_debt : 0) > 0.004 ? "owes" : "")
    );
    const status = el("td", "ledger-status");
    const statusText = state === "paid" ? "Paid" : "Unpaid";
    const statusBadge = el("span", "fund-status " + state, state === "paid" ? "✓ Paid" : "✗ Unpaid");
    statusBadge.setAttribute("aria-label", statusText);
    statusBadge.title = statusText;
    status.appendChild(statusBadge);
    const button = el("button", "ledger-edit");
    button.type = "button";
    button.setAttribute("aria-label", "Edit total paid");
    button.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg><span>Edit</span>';
    button.onclick = () => editPayment(student, debt);
    status.appendChild(button);
    tr.appendChild(status); body.appendChild(tr);
  });
  $("rosterPeriod").textContent = selectedPeriod ? "Showing: " + selectedPeriod.label : "";
  document.querySelectorAll("#rosterChips .fund-chip").forEach(chip => { chip.querySelector("b").textContent = String(counts[chip.dataset.filter] || 0); });
  applyRosterFilter();
}
function moneyCell(label, value, extra) {
  const cell = el("td", "ledger-money" + (extra ? " " + extra : ""), value);
  cell.dataset.label = label;
  return cell;
}
async function copyRosterStatus(status) {
  const students = status === "all"
    ? rosterCopyRows
    : rosterCopyRows.filter(row => status === "paid" ? row.state === "paid" : row.state !== "paid");
  if (!students.length) {
    message(status === "all" ? "There are no students to copy for this period." : "There are no " + status + " students to copy for this period.", true);
    return;
  }
  const text = students.map(({ student, debt, state }) => {
    const name = student.full_name || "Student";
    if (state === "paid") {
      const advance = safeNumber(debt ? debt.advance_credit : 0);
      return name + " - Paid" + (advance > 0.004 ? " - Advance: " + peso(advance) : "");
    }
    return name + " - Unpaid: " + peso(debt ? debt.total_debt : 0);
  }).join("\n");
  try {
    await navigator.clipboard.writeText(text);
  } catch (error) {
    message("Could not copy the student list. Check clipboard permissions and try again.", true);
    return;
  }
  message("Copied " + students.length + (status === "all" ? " student(s)." : " " + status + " student(s)."), false);
}
/* Modal that replaces the browser prompt. Errors show inside it, so the typed amount is never lost. */
function editPayment(student, debt) {
  const paid = safeNumber(debt ? debt.total_paid : 0);
  const owed = safeNumber(debt ? debt.total_debt : 0);
  const name = student.full_name || "Student";

  const backdrop = el("div", "modal-backdrop");
  const form = el("form", "modal-card pay-modal");
  form.noValidate = true;
  form.setAttribute("role", "dialog");
  form.setAttribute("aria-modal", "true");
  form.setAttribute("aria-label", "Edit total paid for " + name);

  const head = el("div", "pay-head");
  const who = el("span", "ledger-who");
  who.append(el("strong", "", name), el("small", "", student.student_number || "No student number"));
  head.append(avatarFor(name, student.user_id), who);

  const stats = el("div", "pay-stats");
  [["Total paid", paid, ""], ["Outstanding", owed, owed > 0.004 ? "owes" : ""]].forEach(([label, value, cls]) => {
    const box = el("div", cls);
    box.append(el("small", "", label), el("strong", "", peso(value)));
    stats.appendChild(box);
  });

  const label = el("label", "", "Total amount received (" + selectedFund.title + ")");
  label.htmlFor = "payAmount";
  const field = el("div", "pay-field");
  const input = el("input");
  input.id = "payAmount";
  input.inputMode = "decimal";
  input.autocomplete = "off";
  input.value = paid.toFixed(2);
  field.append(el("span", "", "\u20b1"), input);

  const error = el("p", "msg err");
  error.setAttribute("role", "alert");
  const actions = el("div", "pay-actions");
  const cancel = el("button", "ghost", "Cancel");
  cancel.type = "button";
  const save = el("button", "", "Save");
  save.type = "submit";
  actions.append(cancel, save);

  form.append(head, stats, label, field, el("p", "hint", "The amount is applied to the oldest unpaid weeks first."), error, actions);
  backdrop.appendChild(form);

  let saving = false;
  const close = () => { if (saving) return; backdrop.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = event => { if (event.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  backdrop.onclick = event => { if (event.target === backdrop) close(); };
  cancel.onclick = close;
  form.onsubmit = async event => {
    event.preventDefault();
    const text = input.value.trim(), amount = Number(text);
    if (!/^\d+(?:\.\d{1,2})?$/.test(text) || amount > 99999999.99) {
      error.textContent = "Enter a valid amount with no more than two decimal places.";
      return;
    }
    error.textContent = "";
    saving = save.disabled = cancel.disabled = true;
    const result = await sb.rpc("set_fund_total_paid", {
      p_fund_id: selectedFund.id, p_user_id: student.user_id, p_total_paid: amount
    });
    saving = save.disabled = cancel.disabled = false;
    if (result.error) { error.textContent = result.error.message; return; }
    close();
    message("Payment updated. Weekly dues and any advance credit were recalculated.", false);
    await loadRoster();
  };

  document.body.appendChild(backdrop);
  input.select();
}
async function loadExportData() {
  const rows = [], pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await sb.rpc("get_fund_export", { p_fund_id: selectedFund.id })
      .range(offset, offset + pageSize - 1);
    if (error) { message(error.message, true); return null; }
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return rows;
}
function periodWeekLabel(label) {
  return label.replace(/\s*\([^)]*\)\s*$/, "").trim();
}
function currentManilaWeekStart() {
  const date = new Date(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date()) + "T12:00:00");
  const weekday = date.getDay();
  date.setDate(date.getDate() - ((weekday + 6) % 7));
  return date.toISOString().slice(0, 10);
}
function formatWeekHeader(period, index) {
  const shortDate = value => new Date(value + "T12:00:00").toLocaleDateString("en-US", {
    month: "short", day: "2-digit"
  }).replace(/^Sep /, "Sept ");
  return "Week " + (index + 1) + " (" + shortDate(period.starts_on) + "–" + shortDate(period.ends_on) + ")";
}
function buildFundXlsxRows(rows) {
  const periodsById = new Map();
  const studentsById = new Map();
  const currentWeekStart = currentManilaWeekStart();
  rows.forEach(row => {
    if (row.starts_on > currentWeekStart) return;
    if (!periodsById.has(row.period_label)) {
      periodsById.set(row.period_label, {
        id: row.period_label, label: row.period_label, starts_on: row.starts_on, ends_on: row.ends_on
      });
    }
    if (!studentsById.has(row.user_id)) {
      studentsById.set(row.user_id, {
        student_number: row.student_number,
        full_name: row.full_name,
        total_paid: Number(row.total_paid),
        total_due: Number(row.total_due),
        outstanding: Number(row.outstanding),
        advance_credit: Number(row.advance_credit),
        statuses: new Map()
      });
    }
    studentsById.get(row.user_id).statuses.set(row.period_label,
      row.is_paid ? "Paid" : "Unpaid");
  });
  const periods = Array.from(periodsById.values()).sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  const header = [
    "displayname", "student number",
    ...periods.map(formatWeekHeader),
    "Advance Payment"
  ];
  const studentRows = Array.from(studentsById.values())
    .sort(compareBySurname)
    .map(student => [
      student.full_name,
      student.student_number || "",
      ...periods.map(period => student.statuses.get(period.label) || "Unpaid"),
      Math.max(student.total_paid - periods.reduce((sum, period) => {
        const row = rows.find(item => item.period_label === period.label);
        return sum + Number(row ? row.amount_due : 0);
      }, 0), 0)
    ]);
  return [header, ...studentRows];
}
function exportXlsx(rows) {
  if (!window.XLSX) {
    message("The XLSX export library could not be loaded. Check your internet connection and try again.", true);
    return;
  }
  const values = buildFundXlsxRows(rows);
  const sheet = XLSX.utils.aoa_to_sheet(values);
  const border = {
    top: { style: "thin", color: { indexed: 64 } },
    bottom: { style: "thin", color: { indexed: 64 } },
    left: { style: "thin", color: { indexed: 64 } },
    right: { style: "thin", color: { indexed: 64 } }
  };
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  for (let column = 0; column <= range.e.c; column++) {
    const cell = sheet[XLSX.utils.encode_cell({ r: 0, c: column })];
    cell.s = {
      font: { name: "Aptos Narrow", bold: true, sz: 11 },
      fill: { patternType: "solid", fgColor: { rgb: "FFFF00" } },
      alignment: { horizontal: "center" },
      border
    };
  }
  for (let row = 1; row <= range.e.r; row++) {
    for (let column = 0; column <= range.e.c; column++) {
      const cell = sheet[XLSX.utils.encode_cell({ r: row, c: column })];
      if (cell) {
        cell.s = { border };
        if (column === range.e.c) cell.z = '"₱"#,##0.00';
      }
    }
  }
  sheet["!cols"] = [
    { wch: 26 },
    { wch: 15 },
    ...values[0].slice(2).map(() => ({ wch: 18 }))
  ];
  const workbook = XLSX.utils.book_new();
  const sheetName = selectedFund.title.replace(/[\\/?*[\]:]/g, " ").slice(0, 31).trim() || "Fund";
  XLSX.utils.book_append_sheet(workbook, sheet, sheetName);
  XLSX.writeFile(workbook, (selectedFund.title.replace(/[^a-z0-9_-]+/gi, "-") || "fund") + "-payments.xlsx");
  message("Whole-fund XLSX exported.", false);
}
function printReport(rows) {
  const report = $("fundPrint"); report.innerHTML = "";
  report.appendChild(el("h1", "", selectedFund.title + " · Payment report"));
  report.appendChild(el("p", "", "Generated " + new Date().toLocaleString()));
  const periodsByLabel = new Map();
  const studentsById = new Map();
  rows.forEach(row => {
    if (!periodsByLabel.has(row.period_label)) {
      periodsByLabel.set(row.period_label, {
        label: row.period_label,
        starts_on: row.starts_on
      });
    }
    if (!studentsById.has(row.user_id)) {
      studentsById.set(row.user_id, {
        student_number: row.student_number,
        full_name: row.full_name,
        total_due: Number(row.total_due),
        total_paid: Number(row.total_paid),
        outstanding: Number(row.outstanding),
        advance_credit: Number(row.advance_credit),
        statuses: new Map()
      });
    }
    studentsById.get(row.user_id).statuses.set(row.period_label,
      row.is_paid ? "Paid" : "Unpaid");
  });
  const periods = Array.from(periodsByLabel.values()).sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  const students = Array.from(studentsById.values())
    .sort(compareBySurname);
  const totals = students;
  const totalPaid = totals.reduce((sum, student) => sum + student.total_paid, 0);
  const totalAdvance = totals.reduce((sum, student) => sum + student.advance_credit, 0);
  const totalOutstanding = totals.reduce((sum, student) => sum + student.outstanding, 0);
  report.appendChild(el("p", "print-summary", "Total received: ₱" + totalPaid.toFixed(2) + " · Outstanding: ₱" + totalOutstanding.toFixed(2) + " · Advance credit: ₱" + totalAdvance.toFixed(2)));
  const table = document.createElement("table");
  const thead = document.createElement("thead"), head = document.createElement("tr");
  [
    "Student number", "Student name",
    ...periods.map(period => periodWeekLabel(period.label)),
    "Total paid", "Outstanding", "Advance credit", "Overall status"
  ].forEach(text => head.appendChild(el("th", "", text)));
  thead.appendChild(head); table.appendChild(thead);
  const tbody = document.createElement("tbody");
  students.forEach(student => {
    const tr = document.createElement("tr");
    tr.append(
      el("td", "", student.student_number || "—"),
      el("td", "", student.full_name || "Student")
    );
    periods.forEach(period => tr.appendChild(el("td", "", student.statuses.get(period.label) || "Unpaid")));
    tr.append(
      el("td", "", "₱" + student.total_paid.toFixed(2)),
      el("td", "", "₱" + student.outstanding.toFixed(2)),
      el("td", "", "₱" + student.advance_credit.toFixed(2)),
      el("td", "", student.total_due > 0 && student.outstanding === 0 ? "Paid" : "Unpaid")
    );
    tbody.appendChild(tr);
  });
  table.appendChild(tbody); report.appendChild(table);
  document.body.classList.add("fund-printing");
  window.addEventListener("afterprint", () => document.body.classList.remove("fund-printing"), { once: true });
  window.print();
}
$("addExpense").onclick = async () => {
  if (!selectedFund) return message("Choose a fund first.", true);
  const description = $("expenseDescription").value.trim();
  const rawAmount = $("expenseAmount").value.trim();
  const amount = Number(rawAmount);
  const rawQuantity = $("expenseQuantity").value.trim();
  const quantity = rawQuantity === "" ? 1 : Number(rawQuantity);
  const expense_date = $("expenseDate").value;
  if (!description || !expense_date || !Number.isFinite(amount) || amount <= 0 || amount > 99999999.99 || !/^\d+(?:\.\d{1,2})?$/.test(rawAmount)) {
    return message("Enter a description, valid date, and expense amount with no more than two decimal places.", true);
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) {
    return message("Quantity must be a whole number from 1 to 9999.", true);
  }
  const { error } = await sb.from("fund_expenses").insert({
    fund_id: selectedFund.id,
    description,
    amount,
    quantity,
    expense_date,
    recorded_by: ctx.user.id
  });
  if (error) { message(error.message, true); return; }
  $("expenseDescription").value = "";
  $("expenseAmount").value = "";
  $("expenseQuantity").value = "1";
  $("expenseDate").value = new Date().toISOString().slice(0, 10);
  message("Expense added. Available funds were recalculated.", false);
  await loadPeriods();
};
async function deleteExpense(expense) {
  if (!expense) return;
  const quantity = Math.max(1, Math.floor(safeNumber(expense.quantity, 1)));
  const total = safeNumber(expense.amount) * quantity;
  if (!confirm("Remove the ₱" + total.toFixed(2) + " expense \"" + expense.description + "\"?")) return;
  const { error } = await sb.from("fund_expenses").delete().eq("id", expense.id);
  if (error) { message(error.message, true); return; }
  message("Expense removed. Available funds were recalculated.", false);
  await loadPeriods();
}
$("exportXlsx").onclick = async () => {
  if (!selectedFund) return;
  const rows = await loadExportData();
  if (rows) exportXlsx(rows);
};
$("printFund").onclick = async () => {
  if (!selectedFund) return;
  const rows = await loadExportData();
  if (rows) printReport(rows);
};
$("copyPaid").onclick = () => copyRosterStatus("paid");
$("copyUnpaid").onclick = () => copyRosterStatus("unpaid");
$("copyAll").onclick = () => copyRosterStatus("all");
$("createFund").onclick = async () => {
  const title = $("fundTitle").value.trim();
  const label = $("firstPeriod").value.trim();
  const amount_per_period = Number($("fundAmount").value);
  if (!title || !label || !Number.isFinite(amount_per_period) || amount_per_period < 0) { message("Enter a title, first period, and valid amount.", true); return; }
  const { data, error } = await sb.from("funds").insert({ title, amount_per_period }).select().single();
  if (error) { message(error.message, true); return; }
  const { error: periodError } = await sb.from("fund_periods").insert({
    fund_id: data.id, label, starts_on: new Date().toISOString().slice(0, 10),
    ends_on: new Date().toISOString().slice(0, 10), amount_due: amount_per_period
  });
  if (periodError) { message(periodError.message, true); return; }
  $("fundTitle").value = ""; $("firstPeriod").value = "";
  message("Fund created.", false); selectedFundId = data.id; selectedPeriod = null; await loadFunds();
};
$("deleteFund").onclick = async () => {
  if (!selectedFund || selectedFund.title.trim().toLowerCase() === "class fund") return;
  if (!confirm("Permanently delete \"" + selectedFund.title + "\" and all its periods and payment records? This cannot be undone.")) return;
  const { error } = await sb.from("funds").delete().eq("id", selectedFund.id);
  if (error) { message(error.message, true); return; }
  selectedFundId = null;
  selectedPeriod = null;
  message("Fund and its related records deleted.", false);
  await loadFunds();
};
async function deletePeriod(period) {
  if (!selectedFund || !period) return;
  if (!confirm("Remove \"" + period.label + "\" from " + selectedFund.title + "? Any money already collected will be kept and reallocated across the remaining periods.")) return;
  const { error } = await sb.from("fund_periods").delete().eq("id", period.id);
  if (error) { message(error.message, true); return; }
  selectedPeriod = null;
  message("Collection period removed. Existing payments were kept and reallocated.", false);
  await loadPeriods();
}
$("addPeriod").onclick = async () => {
  if (!selectedFund) return message("Choose a fund first.", true);
  const label = $("periodLabel").value.trim(), starts_on = $("periodStart").value, ends_on = $("periodEnd").value;
  if (!label || !starts_on || !ends_on || ends_on < starts_on) return message("Enter a label and valid date range.", true);
  const { error } = await sb.from("fund_periods").insert({ fund_id: selectedFund.id, label, starts_on, ends_on, amount_due: selectedFund.amount_per_period });
  if (error) { message(error.message, true); return; }
  $("periodLabel").value = ""; $("periodStart").value = ""; $("periodEnd").value = "";
  selectedPeriod = null; await loadPeriods(); message("Collection period added.", false);
};
init();