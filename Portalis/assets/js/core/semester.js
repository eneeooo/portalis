/* Portalis semesters, shared by Attendance, Schedule, Admin and Officer.
   Needs config.js and common.js first (sb, el).
   Table public.semesters: term "<year>-<semester>" (2-1 = 2nd Year, 1st Sem), start_date, is_current.
   Set up with migration_semesters.sql. */
const TERMS = ["1-1", "1-2", "2-1", "2-2", "3-1", "3-2", "4-1", "4-2"];
const ORDINAL = ["1st", "2nd", "3rd", "4th"];
const termLabel = t => ORDINAL[Number(t[0]) - 1] + " Year - " + ORDINAL[Number(t[2]) - 1] + " Sem";

async function loadSemesters() {
  const { data, error } = await sb.from("semesters").select("term,start_date,is_current").order("term");
  if (error) throw error;
  return data;
}
function currentTerm(rows) {
  const row = rows.find(r => r.is_current);
  if (!row) throw new Error("No current semester is set. An admin or officer can set it in the Semester tab.");
  return row.term;
}
/* The semester a date belongs to: the one with the latest start date on or before it. null if none. */
function termForDate(rows, iso) {
  let best = null;
  rows.forEach(r => { if (r.start_date && r.start_date <= iso && (!best || r.start_date > best.start_date)) best = r; });
  return best ? best.term : null;
}

/* Admin / Officer "Semester" panel: pick the current semester and set each semester's start date. */
async function renderSemesterManager(root, notify) {
  notify = notify || function () {};
  if (!document.getElementById("semStyle")) {
    const style = document.createElement("style");
    style.id = "semStyle";
    style.textContent = [
      ".sem-card { border: 3px solid #000; background: #fff; color: #000; box-shadow: 5px 5px 0 #000; padding: 14px 16px; margin: 0 0 22px; }",
      ".sem-card h3 { margin: 0 0 6px; }",
      ".sem-now { font-size: 22px; font-weight: bold; margin: 0 0 6px; }",
      ".sem-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 12px; }",
      ".sem-row select { width: auto; min-width: 220px; margin: 0; }",
      ".sem-row button { margin: 0; }",
      ".sem-scroll { overflow-x: auto; margin-top: 10px; }",
      ".sem-table { width: 100%; border-collapse: collapse; }",
      ".sem-table th, .sem-table td { border: 2px solid #000; padding: 8px 10px; text-align: left; }",
      ".sem-table th { background: #e2e5eb; color: #000; }",
      ".sem-table td { background: var(--term); color: #000; vertical-align: middle; }",
      ".sem-table th:last-child, .sem-table td:last-child { text-align: center; }",
      ".sem-table tr.sem-current td { font-weight: bold; }",
      ".sem-table input { margin: 0; width: 100%; min-width: 150px; box-sizing: border-box; }",
      ".sem-table tr.sem-current input { font-weight: normal; }",
      ".sem-table tr.sem-done td { color: #6b7080; }",
      ".sem-table tr.sem-done input { background: #f4f5f8; color: #8a8f99; border-color: #8a8f99; }"
    ].join("\n");
    document.head.appendChild(style);
  }
  root.replaceChildren();
  let rows;
  try { rows = await loadSemesters(); } catch (e) {
    root.appendChild(el("p", "msg err", /semesters|schema cache|does not exist|could not find/i.test(e.message)
      ? "Semesters are not set up yet. Run migration_semesters.sql in the Supabase SQL Editor."
      : e.message));
    return;
  }
  /* each row takes the color of that semester's Perfect badge */
  const { data: badges, error: badgeError } = await sb.from("badges").select("auto_term,color").eq("auto_rule", "no_absent");
  if (badgeError) { root.appendChild(el("p", "msg err", badgeError.message)); return; }
  const colors = new Map(badges.map(b => [b.auto_term, b.color]));
  const reload = () => renderSemesterManager(root, notify);
  const current = rows.find(r => r.is_current);

  /* ---- current semester ---- */
  const cur = el("section", "sem-card");
  cur.appendChild(el("h3", "", "Current semester"));
  cur.appendChild(el("p", "sem-now", current ? termLabel(current.term) : "Not set"));
  cur.appendChild(el("p", "hint", "The Schedule page opens on the current semester and Attendance shows it first. Change it when a new semester starts."));
  const pick = document.createElement("select");
  pick.setAttribute("aria-label", "Semester");
  TERMS.forEach(t => { const o = el("option", "", termLabel(t)); o.value = t; pick.appendChild(o); });
  pick.value = current ? current.term : TERMS[0];
  const setBtn = el("button", "", "Set as current semester");
  setBtn.type = "button";
  setBtn.onclick = async () => {
    setBtn.disabled = true;
    const { error } = await sb.rpc("set_current_semester", { p_term: pick.value });
    if (error) { setBtn.disabled = false; notify(error.message, true); return; }
    notify(termLabel(pick.value) + " is now the current semester.");
    await reload();
  };
  const curRow = el("div", "sem-row");
  curRow.append(pick, setBtn);
  cur.appendChild(curRow);
  root.appendChild(cur);

  /* ---- start dates ---- */
  const dates = el("section", "sem-card");
  dates.appendChild(el("h3", "", "Semester start dates"));
  dates.appendChild(el("p", "hint", "A class date added on Attendance goes to the semester with the latest start date on or before it. Dates already added keep their semester."));
  const table = el("table", "sem-table");
  const head = document.createElement("tr");
  ["Year and semester", "Starts", "Status"].forEach(t => head.appendChild(el("th", "", t)));
  const thead = document.createElement("thead");
  thead.appendChild(head);
  const tbody = document.createElement("tbody");
  const inputs = [];
  rows.forEach(r => {
    const tr = document.createElement("tr");
    tr.style.setProperty("--term", colors.get(r.term));
    tr.appendChild(el("td", "", termLabel(r.term)));
    const input = document.createElement("input");
    input.type = "date";
    input.value = r.start_date || "";
    input.setAttribute("aria-label", "Start of " + termLabel(r.term));
    inputs.push({ row: r, input });
    const td = document.createElement("td");
    td.appendChild(input);
    tr.appendChild(td);
    const status = document.createElement("td");
    if (r.is_current) { tr.className = "sem-current"; status.textContent = "Current"; }
    else if (current && TERMS.indexOf(r.term) < TERMS.indexOf(current.term)) { tr.className = "sem-done"; status.textContent = "Finished"; }
    tr.appendChild(status);
    tbody.appendChild(tr);
  });
  table.append(thead, tbody);
  const scroll = el("div", "sem-scroll");
  scroll.appendChild(table);
  dates.appendChild(scroll);
  const saveBtn = el("button", "", "Save start dates");
  saveBtn.type = "button";
  saveBtn.onclick = async () => {
    const set = inputs.filter(x => x.input.value);
    for (let i = 1; i < set.length; i++) {
      if (set[i].input.value <= set[i - 1].input.value) {
        notify(termLabel(set[i].row.term) + " must start after " + termLabel(set[i - 1].row.term) + ".", true);
        return;
      }
    }
    const changed = inputs.filter(x => (x.input.value || null) !== x.row.start_date);
    if (!changed.length) { notify("No changes to save."); return; }
    saveBtn.disabled = true;
    const results = await Promise.all(changed.map(x => sb.from("semesters").update({ start_date: x.input.value || null }).eq("term", x.row.term)));
    const bad = results.find(r => r.error);
    if (bad) { saveBtn.disabled = false; notify(bad.error.message, true); return; }
    notify("Start dates saved.");
    await reload();
  };
  const saveRow = el("div", "sem-row");
  saveRow.appendChild(saveBtn);
  dates.appendChild(saveRow);
  root.appendChild(dates);
}