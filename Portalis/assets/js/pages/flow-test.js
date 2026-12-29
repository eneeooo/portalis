/* Portalis | Flow tester for the flowchart maker. Loaded after flowchart.js.
   testFlow() walks every path of a chart; mountTester() shows the log and draws the trace.
   It follows the lines only: it does not calculate the values written in the shapes. */
const NOT_STEPS = ["frame", "divider", "text", "note", "comment"];
const SPLITS = ["decision", "or", "preparation"]; // the symbols that may have more than one way out
const MAX_RUNS = 100, MAX_STEPS = 20000;
const STEP_MS = 700; // the dot: time for one line at speed 1×

/* a taken branch is colored before the dot goes along it, and the dot rests in each symbol it enters */
const leadOf = step => step.choice ? .5 : 0;
const REST = .6;
const runLength = run => run.steps.slice(1, run.stop + 1).reduce((sum, step) => sum + leadOf(step) + 1, 0) + Math.max(0, run.stop - 1) * REST;

/* the words the person typed in a shape; the symbol's own name stands in when there are none */
const typed = n => { const text = n.text.trim().replace(/\s+/g, " "); return text === SHAPES[n.type][0] ? "" : text; };
const label = n => n.role ? shapeText(n) : typed(n) || SHAPES[n.type][0];

/* names each path by where it ends up; paths with the same ending are numbered */
function nameRuns(runs, byId) {
  const seen = new Map();
  runs.forEach(run => {
    let ending = "Straight to End"; // the last thing that happens: a worded step, or else the last answer
    for (let i = run.steps.length - 1; i > 0; i--) {
      const n = byId.get(run.steps[i].id);
      if (n.type !== "terminator" && !SPLITS.includes(n.type) && typed(n)) { ending = typed(n); break; }
      if (run.steps[i].choice) { ending = `${label(byId.get(run.steps[i - 1].id))} ${run.steps[i].choice}`; break; }
    }
    run.title = run.error ? `Breaks at ${label(byId.get(run.steps[run.stop].id))}` : ending;
    const count = (seen.get(run.title) || 0) + 1;
    seen.set(run.title, count);
    if (count > 1) run.title += ` #${count}`;
  });
}

const isLink = n => n.type === "connector" || n.type === "offPage";
const sameLetter = (a, b) => a.type === b.type && a.text.trim().toLowerCase() === b.text.trim().toLowerCase();
/* how each connector with a matching letter behaves: "jump" leaves from it, "land" receives it, "unused" was not
   chosen, "none" has nowhere to land, "many" still needs one place to be chosen */
function linksOf(nodes, edges) {
  const hasIn = new Set(edges.map(e => e.to)), hasOut = new Set(edges.map(e => e.from));
  const links = nodes.filter(isLink), roles = new Map();
  links.forEach(first => {
    const group = links.filter(n => sameLetter(n, first));
    if (group[0] !== first) return;
    const jumpers = group.filter(n => hasIn.has(n.id) && !hasOut.has(n.id));
    const outs = group.filter(n => hasOut.has(n.id)), marked = outs.filter(n => n.landing);
    const choices = marked.length ? marked : outs, target = choices.length === 1 ? choices[0] : null;
    jumpers.forEach(n => roles.set(n.id, target ? { kind: "jump", to: target.id } : { kind: outs.length ? "many" : "none" }));
    const loose = outs.filter(n => !hasIn.has(n.id)); // only lines out, so it is there to be landed on
    if (target) {
      if (jumpers.length || target.landing) roles.set(target.id, { kind: "land" });
      loose.filter(n => n !== target).forEach(n => roles.set(n.id, { kind: "unused" }));
    } else if (jumpers.length || loose.length > 1) outs.forEach(n => roles.set(n.id, { kind: "many" }));
  });
  return roles;
}

function testFlow(chart) {
  const nodes = chart.nodes.filter(n => !NOT_STEPS.includes(n.type));
  const byId = new Map(nodes.map(n => [n.id, n]));
  const edges = chart.edges.filter(e => byId.has(e.from) && byId.has(e.to));
  const out = new Map(nodes.map(n => [n.id, []])), into = new Map(nodes.map(n => [n.id, 0]));
  edges.forEach(e => { out.get(e.from).push({ to: e.to, edge: e }); into.set(e.to, into.get(e.to) + 1); });
  /* a connector with no line out continues at the one connector with the same letter that has a line out */
  const links = linksOf(nodes, edges);
  links.forEach((link, id) => {
    if (link.kind !== "jump") return;
    out.get(id).push({ to: link.to, edge: null });
    into.set(link.to, into.get(link.to) + 1);
  });

  const name = n => `${SHAPES[n.type][0]} “${shapeText(n).trim() || "no text"}”`;
  const problems = [], broken = new Map(); // broken: the shapes where a running path has to stop
  const problem = (node, message, fix, stops = true) => {
    const full = node ? `${name(node)} ${message}` : message;
    problems.push({ id: node?.id, message: full, fix });
    if (node && stops) broken.set(node.id, full);
  };
  const ends = nodes.filter(n => n.type === "terminator" && n.role !== "Start" && into.get(n.id) && !out.get(n.id).length);
  const starts = nodes.filter(n => n.type === "terminator" && n.role !== "End" && !into.get(n.id) && out.get(n.id).length);

  /* the shapes that have some way to an End */
  const canEnd = new Set(ends.map(n => n.id));
  for (let grew = true; grew;) {
    grew = false;
    nodes.forEach(n => {
      if (!canEnd.has(n.id) && out.get(n.id).some(way => canEnd.has(way.to))) { canEnd.add(n.id); grew = true; }
    });
  }
  const reached = new Set(starts.map(n => n.id));
  reached.forEach(id => out.get(id).forEach(way => reached.add(way.to))); // a Set also visits what is added while looping

  if (!starts.length) problem(null, "There is no Start.", "Add a Start / End symbol and draw a line out of it, with no line going into it.");
  if (starts.length > 1) problem(null, `There are ${starts.length} Starts.`, "Keep one Start so the flow has one beginning.");
  if (!ends.length) problem(null, "There is no End.", "Add a Start / End symbol with a line going into it and none going out.");
  nodes.forEach(n => {
    const ways = out.get(n.id), coming = into.get(n.id);
    if (!coming && !ways.length) return problem(n, "is not joined to anything.", "Draw a line to it, or delete it.");
    if (starts.length && !reached.has(n.id)) problem(n, "is never reached from Start.", "Draw a line that leads to it.");
    if (n.type === "terminator" && coming && ways.length) problem(n, "has lines both in and out.", "A Start only has lines out, an End only has lines in.");
    if (n.role === "Start" && coming) problem(n, "is set to Start but has a line going into it.", "Remove that line, or tap the shape and set it as End.");
    if (n.role === "End" && ways.length) problem(n, "is set to End but has a line going out.", "Remove that line, or tap the shape and set it as Start.");
    if (links.get(n.id)?.kind === "many" && !ways.length) problem(n, "has more than one place to land.", "Tap the connector to land on and choose Land here.");
    else if (!ways.length && n.type !== "terminator") {
      problem(n, "is a dead end.", isLink(n) ? "Give another connector the same label and draw a line out of that one." : "Draw a line from it to the next step or to End.");
    }
    if (n.type === "decision" && ways.length === 1) problem(n, "has only one way out.", "Add the other branch, such as No.");
    if (ways.length > 1 && !SPLITS.includes(n.type) && !isLink(n)) problem(n, "splits into several lines.", "Only a Decision should split. Use one, or remove the extra line.");
    if (n.type === "decision" && ways.length > 1) {
      const labels = ways.map(way => (way.edge?.text || "").trim().toLowerCase());
      if (labels.includes("")) problem(n, "has a branch with no label.", "Tap the line and choose Yes, No or Maybe.");
      else if (labels.some(text => !["yes", "no", "maybe"].includes(text))) problem(n, "has a branch that is not Yes, No or Maybe.", "Tap the line and choose Yes, No or Maybe.");
      else if (new Set(labels).size < labels.length) problem(n, "has two branches with the same label.", "Give each branch its own label.");
    }
    if (ends.length && ways.length && reached.has(n.id) && !canEnd.has(n.id)) problem(n, "can never reach an End.", "Its lines go round forever or stop early. Add a way out to End.", false); // the path breaks further on);
  });

  const choiceOf = way => way.edge?.text.trim() || `to ${name(byId.get(way.to))}`;
  const keyOf = way => way.edge ? way.edge.id : way.to; // stays the same when the chart is tested again

  /* every path from every Start; in one path each branch is taken once, so a loop runs and then leaves */
  const runs = [];
  let budget = MAX_STEPS, capped = false;
  function walk(id, path, used, seen) {
    if (runs.length >= MAX_RUNS || budget-- <= 0) { capped = true; return; }
    const node = byId.get(id), ways = out.get(id), here = [...path];
    const finish = (result, note) => runs.push({ steps: here, result, note });
    if (!ways.length) {
      return node.type === "terminator" ? finish("end", `Landed on ${name(node)}.`) : finish("stuck", `Stopped at ${name(node)}: no line goes out of it.`);
    }
    const key = id + ":" + used.size, free = ways.length > 1 ? ways.filter(way => !used.has(way)) : ways;
    if (seen.has(key) || !free.length) {
      /* a repeat of a loop that does have an exit is already covered by another path */
      if (!canEnd.has(id)) finish("loop", `Goes round forever at ${name(node)}: there is no way to an End.`);
      return;
    }
    free.forEach(way => {
      const branch = ways.length > 1;
      const choice = branch ? choiceOf(way) : "";
      walk(way.to, [...here, { id: way.to, edge: way.edge, choice }], branch ? new Set(used).add(way) : used, new Set(seen).add(key));
    });
  }
  starts.forEach(n => walk(n.id, [{ id: n.id, edge: null, choice: "" }], new Set(), new Set()));
  runs.forEach(run => {
    let at = run.steps.findIndex(s => broken.has(s.id));
    if (at < 0 && run.result !== "end") at = run.steps.length - 1;
    run.stop = at < 0 ? run.steps.length - 1 : at;
    run.error = at < 0 ? null : broken.get(run.steps[at].id) || run.note;
  });
  nameRuns(runs, byId);

  /* the path the person's answers lead along; "ask" is the next shape that still needs an answer */
  function answer(answers) {
    let id = starts[0].id, used = 0;
    const steps = [{ id, edge: null, choice: "" }];
    const finish = error => {
      const run = { steps, stop: steps.length - 1, error };
      nameRuns([run], byId);
      return run;
    };
    for (;;) {
      if (broken.has(id)) return finish(broken.get(id));
      const ways = out.get(id);
      if (!ways.length) return finish(null);
      if (!canEnd.has(id)) return finish(`${name(byId.get(id))} can never reach an End.`); // also stops a loop that asks nothing
      let way = ways[0], choice = "";
      if (ways.length > 1) {
        way = ways.find(w => keyOf(w) === answers[used]);
        if (!way) return { steps, ask: { id, ways: ways.map(w => ({ key: keyOf(w), text: choiceOf(w) })) } };
        choice = choiceOf(way);
        used++;
      }
      id = way.to;
      steps.push({ id, edge: way.edge, choice });
    }
  }
  /* the last worded step before step i, so a question such as "Aligned?" says what it follows */
  const after = (steps, i) => {
    for (let j = i - 1; j >= 0; j--) {
      const n = byId.get(steps[j].id);
      if (!["decision", "connector", "offPage", "terminator"].includes(n.type) && typed(n)) return typed(n);
    }
    return "";
  };
  return { problems, runs, capped, after, answer: starts.length === 1 ? answer : null, name: id => name(byId.get(id)), label: id => label(byId.get(id)) };
}

/* the Test button, the log panel on the canvas, and the trace of the chosen path */
function mountTester({ getChart, redraw, focus, track, center }) {
  let report = null, chosen = -1, frame = 0; // chosen: a path's number, "own" for the person's answers, or -1 for the list
  let answers = []; // the branch picked each time the person's path reaches a split
  let mode = null; // "auto" or "manual"; null shows the choice between the two
  let at = 0, running = false, speed = .75, following = false; // "at" is how far the run has played, in line times
  let dotPlace = null, play = null; // where the dot is, and the Start button of the open scenario
  const open = el("button", "flow-test-open"), panel = el("div", "flow-test");
  open.type = "button";
  open.innerHTML = flowIcon("M7 4l13 8-13 8z");
  open.title = "Test every path of the flowchart";
  open.setAttribute("aria-label", open.title);
  panel.hidden = true;
  const tip = el("div", "flow-ask-tip"); // stands in for the Manual panel while it is hidden
  tip.hidden = true;
  let tucked = false;
  const button = (text, run, cls) => {
    const b = el("button", cls, text);
    b.type = "button";
    b.onclick = run;
    return b;
  };
  const toggle = on => {
    panel.hidden = !on;
    panel.parentElement.classList.toggle("flow-testing", on); // the other canvas buttons make way for the test
    running = false;
    open.hidden = on;
    chosen = -1;
    mode = null;
    tucked = false;
    report = on ? testFlow(getChart()) : null;
    if (on) list();
    else pin();
    redraw();
  };
  open.onclick = () => toggle(true);

  const current = () => {
    if (chosen !== "own") return report?.runs[chosen];
    const run = report.answer?.(answers);
    return run?.ask ? undefined : run; // an edit to the chart can leave a split without an answer
  };

  const mark = run => `${run.error ? "✗" : "✓"} ${run.title}`;
  const tone = run => run.error ? "flow-test-bad" : "flow-test-good";
  const stepText = (run, i) => (run.steps[i].choice ? `took “${run.steps[i].choice}” → ` : "") + report.name(run.steps[i].id);

  /* shows one scenario, or the list of them when "index" is -1 */
  function choose(index) {
    chosen = index;
    at = 0;
    running = false;
    list();
    panel.scrollTop = 0;
    redraw();
  }

  /* the header stays at the top while the panel scrolls, so the test can always be closed */
  function header(title) {
    const head = el("div", "flow-test-head");
    const icon = (path, name, run) => dress(button("", run), path, name);
    if (mode) head.append(icon("back", "Back to Auto or Manual", () => openTab(null)));
    head.append(el("strong", null, title));
    if (mode === "manual" && report.answer) head.append(icon("hide", "Hide", () => tuck(true)));
    head.append(icon("close", "Close the test", () => toggle(false)));
    return head;
  }

  /* opens the Auto or the Manual tab, or the choice between them */
  function openTab(next) {
    mode = next;
    tucked = false;
    list();
    panel.scrollTop = 0;
  }

  const PATHS = {
    back: "M15 5l-7 7 7 7", play: "M7 4l13 8-13 8z", pause: "M8 5v14M16 5v14", again: "M4 4v6h6M5 10a8 8 0 1 1 0 6",
    follow: "M12 3v4M12 17v4M3 12h4M17 12h4M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z", close: "M6 6l12 12M18 6 6 18",
    hide: "M3 3l18 18M10 5h2c6 0 10 7 10 7l-3 4M6 6.500C3.500 8.500 2 12 2 12s4 7 10 7c1.500 0 3-.400 4-1",
    paths: "M5 3v6c0 4 7 2 7 7v5M19 3v6c0 4-7 2-7 7", hand: "M9 12V5a1.500 1.500 0 0 1 3 0v5l6 1.500V16l-2 5h-6l-5-7 2-1.500z",
    yes: "M4 13l5 5L20 6", no: "M6 6l12 12M18 6 6 18", undo: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  };
  const SPEEDS = [.25, .5, .75, 1, 2, 3];
  /* gives a button its icon, and its name for screen readers and the tooltip */
  const dress = (b, icon, name) => {
    b.innerHTML = flowIcon(PATHS[icon]);
    b.title = name;
    b.setAttribute("aria-label", name);
    return b;
  };
  const playLook = run => dress(play, ...running ? ["pause", "Pause"] : at >= runLength(run) && at ? ["again", "Run again"] : ["play", "Start"]);

  /* one row of icons: back, Start, Follow dot, speed, close */
  function toolbar(run) {
    play = button("", () => {
      running = !running;
      if (running && at >= runLength(run)) at = 0;
      playLook(run);
      redraw();
    }, "flow-test-play");
    playLook(run);
    const follow = dress(button("", () => {
      following = !following;
      follow.setAttribute("aria-pressed", String(following));
      if (following) track(...dotPlace);
    }), "follow", "Follow dot");
    follow.setAttribute("aria-pressed", String(following));
    const pace = button(`${speed}×`, () => {
      speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
      pace.textContent = `${speed}×`;
    });
    pace.title = "Speed of the dot";
    const bar = el("div", "flow-test-bar");
    bar.append(dress(button("", () => choose(-1)), "back", "Back"), play, follow, pace, dress(button("", () => toggle(false)), "close", "Close the test"));
    return bar;
  }

  /* the shape Manual is asking about, or where the path ends once every decision is picked */
  function asking() {
    const path = report.answer(answers), id = path.ask ? path.ask.id : path.steps[path.steps.length - 1].id;
    return { path, id };
  }

  /* hides the Manual panel so the flowchart can be seen, or brings it back */
  function tuck(on) {
    tucked = on;
    list();
    if (on) center(asking().id);
    redraw();
  }

  /* the question tag shows only while the Manual panel is hidden */
  function pin() {
    tip.hidden = panel.hidden || !tucked || mode !== "manual" || chosen !== -1;
  }

  function fillTip() {
    const { path, id } = asking(), before = path.ask && report.after(path.steps, path.steps.length - 1);
    const text = el("div");
    if (before) text.append(el("small", null, `After “${before}”`));
    text.append(el("strong", null, path.ask ? report.label(id) : "All decisions picked"), button("Show", () => tuck(false)));
    const flag = el("div", "flow-ask-flag");
    flag.append(el("b", null, "?"), text);
    tip.replaceChildren(flag);
  }

  function list() {
    const run = current();
    panel.classList.toggle("flow-test-manual", !run && mode === "manual");
    panel.classList.toggle("flow-test-tucked", !run && mode === "manual" && tucked);
    if (mode === "manual" && tucked && chosen === -1) fillTip();
    panel.classList.toggle("flow-test-one", !!run);
    panel.classList.toggle("flow-test-menu", !run && !mode);
    if (run) detail(run);
    else if (!mode) menu();
    else if (mode === "manual") manual();
    else auto();
    pin();
  }

  function auto() {
    const { problems, runs, capped } = report;
    const passed = runs.filter(r => !r.error).length;
    const summary = el("p", "flow-test-summary", `${runs.length} path${runs.length === 1 ? "" : "s"} tried: ${passed} passed, ${runs.length - passed} failed. ${problems.length} problem${problems.length === 1 ? "" : "s"}.`);
    const meter = el("div", "flow-test-meter"), fill = el("i");
    fill.style.width = (runs.length ? passed / runs.length * 100 : 0) + "%";
    meter.append(fill);
    panel.replaceChildren(header("Auto scenarios"), summary, meter);
    if (capped) panel.append(el("p", "flow-test-bad", "Too many paths: only the first ones are listed."));

    panel.append(el("h4", null, "What is wrong"));
    if (!problems.length) panel.append(el("p", "flow-test-good", "Nothing found in the shapes and lines."));
    problems.forEach(p => {
      const item = button("", () => p.id && focus(p.id), "flow-test-item flow-test-bad");
      item.append(el("b", null, p.message), el("span", null, p.fix));
      panel.append(item);
    });

    panel.append(el("h4", null, "Choose a scenario"));
    runs.forEach((r, i) => {
      const item = button("", () => choose(i), `flow-test-item ${r.error ? "flow-test-fail" : "flow-test-pass"}`);
      item.append(el("b", tone(r), mark(r)), el("span", null, `${r.steps.length} steps`));
      panel.append(item);
    });
  }

  /* a button with an icon beside its words */
  const worded = (icon, run, cls, ...words) => {
    const b = button("", run, cls);
    b.innerHTML = flowIcon(PATHS[icon]);
    b.append(...words);
    return b;
  };

  function menu() {
    const row = el("div", "flow-test-modes");
    const choice = (tab, icon, name, hint) => worded(icon, () => openTab(tab), null, el("b", null, name), el("small", null, hint));
    row.append(choice("auto", "paths", "Auto scenarios", "Tries every path"), choice("manual", "hand", "Manual", "You answer each question"));
    panel.replaceChildren(header("Flow test"), row);
  }

  const answerTone = text => ({ yes: "flow-test-yes", no: "flow-test-no" })[text.toLowerCase()] || "";

  /* the person picks every decision before the run starts; a loop asks again on each round */
  function manual() {
    panel.replaceChildren(header("Manual"));
    if (!report.answer) return panel.append(el("p", "flow-test-bad", "Manual needs exactly one Start."));
    const path = report.answer(answers), card = el("div", "flow-test-card");
    const change = next => {
      answers = next;
      list();
      panel.scrollTop = 0;
    };
    if (path.ask) {
      const before = report.after(path.steps, path.steps.length - 1), row = el("div", "flow-test-ask");
      /* Yes is always on the left, so it is never pressed by habit in the wrong place */
      const ways = [...path.ask.ways].sort((a, b) => (b.text.toLowerCase() === "yes") - (a.text.toLowerCase() === "yes"));
      row.append(...ways.map(way => {
        const press = () => change([...answers, way.key]), tone = answerTone(way.text);
        return tone ? worded(way.text.toLowerCase(), press, tone, way.text) : button(way.text, press);
      }));
      card.append(el("small", null, `Question ${answers.length + 1}`));
      if (before) card.append(el("span", "flow-test-after", `After “${before}”`));
      card.append(el("strong", null, report.label(path.ask.id)), row);
    } else {
      card.append(el("strong", null, "All decisions picked"), worded("play", () => choose("own"), "flow-test-use", "Use these decisions"));
    }
    panel.append(card);
    if (!answers.length) return;
    const top = el("div", "flow-test-history"), rows = el("ol", "flow-test-answers");
    top.append(el("h4", null, "Your answers"), worded("undo", () => change(answers.slice(0, -1)), null, "Undo"));
    path.steps.forEach((s, i) => {
      if (!s.choice) return;
      const before = report.after(path.steps, i - 1), row = el("li");
      row.append(el("span", null, `${before ? before + " · " : ""}${report.label(path.steps[i - 1].id)}`), el("b", answerTone(s.choice), s.choice));
      rows.append(row);
    });
    panel.append(top, rows);
  }

  /* one scenario: a bookmark with the step the dot is on, and the icons at the bottom; the rest is canvas */
  function detail(run) {
    const bookmark = el("div", "flow-test-step");
    bookmark.append(el("small"), el("span"));
    const name = el("p", `flow-test-name ${tone(run)}`, run.error ? `${mark(run)}: ${run.error}` : mark(run));
    const foot = el("div", "flow-test-foot");
    foot.append(name, toolbar(run));
    panel.replaceChildren(bookmark, foot);
  }

  /* the trace of the chosen path, on top of the drawing: route line, step numbers, stopping outline, moving dot */
  function paint(content, ptsOf) {
    cancelAnimationFrame(frame);
    pin();
    const run = current();
    const nodeById = id => getChart().nodes.find(n => n.id === id);
    if (!tip.hidden) { // outlines the shape the question tag is about
      const n = nodeById(asking().id), [w, h] = sizeOf(n);
      svgEl("rect", { class: "flow-ask-mark", x: n.x - 8, y: n.y - 8, width: w + 16, height: h + 16, rx: 6 }, content);
    }
    if (!run) return;
    const trace = svgEl("g", { class: "flow-trace", "pointer-events": "none" }, content);
    /* invisible copies of the path's lines, only for placing the dot */
    const lines = run.steps.map(s => s.edge && svgEl("path", { d: "M" + drawnPts(ptsOf(s.edge)).join("L"), fill: "none" }, trace));
    const visits = new Map();
    run.steps.forEach((s, i) => visits.set(s.id, [...visits.get(s.id) || [], i + 1]));
    visits.forEach((numbers, id) => {
      const n = nodeById(id), text = numbers.join(", "), width = Math.max(20, text.length * 7 + 10);
      svgEl("rect", { x: n.x - 10, y: n.y - 10, width, height: 20, rx: 10, fill: "#fff", stroke: "#3d566e", "stroke-width": 1.5 }, trace);
      svgText(trace, text, n.x - 10 + width / 2, n.y, 99, 11, { fill: "#3d566e" });
    });
    const end = nodeById(run.steps[run.stop].id), [w, h] = sizeOf(end);
    const color = run.error ? "#c62828" : "#16a34a";
    svgEl("rect", { x: end.x - 8, y: end.y - 8, width: w + 16, height: h + 16, rx: 6, fill: "none", stroke: color, "stroke-width": 3, "stroke-dasharray": "7 4" }, trace);
    svgText(trace, run.error ? "breaks here" : "lands here", end.x + w / 2, end.y + h + 20, 99, 12, { fill: color, "font-weight": "bold" });

    /* a colored copy of each line, drawn over its black one as the dot takes it: red for No, green for the rest */
    const paints = run.steps.map((s, i) => {
      if (!lines[i]) return null;
      const no = s.choice.toLowerCase() === "no";
      const line = svgEl("path", { d: lines[i].getAttribute("d"), class: no ? "flow-red" : "flow-green" }, trace);
      const length = line.getTotalLength();
      line.style.strokeDasharray = length;
      return { line, length, no, word: content.querySelector(`g[data-id="${s.edge.id}"] > text`) };
    });
    /* "done" is how much of the line leading to step i is colored; the arrowhead turns last */
    const fill = (i, done) => {
      const paint = paints[i];
      if (!paint) return;
      paint.line.style.strokeDashoffset = paint.length * (1 - done);
      paint.line.style.visibility = done ? "visible" : "hidden";
      if (done === 1) paint.line.setAttribute("marker-end", `url(#flowArrow${paint.no ? "Red" : "Green"})`);
      else paint.line.removeAttribute("marker-end");
      if (done) {
        paint.word?.classList.add("flow-lit");
        paint.word?.classList.toggle("flow-no", paint.no);
      }
    };

    const dot = svgEl("g", { class: "flow-dot" }, trace);
    svgEl("circle", { class: "flow-dot-halo", r: 15 }, dot);
    svgEl("circle", { class: "flow-dot-core", r: 9 }, dot);
    const sign = svgText(dot, "", 0, 0, 9, 13, { fill: "#fff", "font-weight": "bold" });
    const enter = svgEl("path", { fill: "none" }, trace); // flashes around the symbol the dot has just entered
    let entered = -1;
    const centre = i => {
      const n = nodeById(run.steps[i].id), [w, h] = sizeOf(n);
      return [n.x + w / 2, n.y + h / 2];
    };
    const mix = (p, q, part) => [p[0] + (q[0] - p[0]) * part, p[1] + (q[1] - p[1]) * part];
    const gap = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
    /* the way from step i to the next: out of its symbol, along the line, into the next one (the last stays at the edge).
       A jump between connectors has no line, so the dot glides straight across */
    const leg = i => {
      const line = lines[i + 1], from = centre(i), to = centre(i + 1);
      if (!line) return { from, to, total: 0 };
      const length = line.getTotalLength(), point = d => { const p = line.getPointAtLength(d); return [p.x, p.y]; };
      const start = point(0), end = point(length), a = gap(from, start), b = i + 1 < run.stop ? gap(end, to) : 0;
      return { from, to, start, end, point, length, a, b, total: a + length + b };
    };
    const spot = (i, t) => {
      if (!run.stop) return centre(0);
      const way = leg(i);
      if (!way.total) return mix(way.from, way.to, t);
      const d = t * way.total;
      if (d < way.a) return mix(way.from, way.start, d / way.a);
      if (d <= way.a + way.length || !way.b) return way.point(Math.min(way.length, d - way.a));
      return mix(way.end, way.to, (d - way.a - way.length) / way.b);
    };
    const move = (i, t, now = t > .5 ? i + 1 : i) => {
      dotPlace = spot(i, t);
      dot.setAttribute("transform", `translate(${dotPlace})`);
      const [count, text] = panel.querySelector(".flow-test-step").children; // only the step the dot is on
      count.textContent = `Step ${now + 1} of ${run.steps.length}`;
      text.textContent = stepText(run, now);
    };
    const flash = i => {
      if (entered === i) return;
      entered = i;
      if (i < 0) return enter.removeAttribute("class");
      const n = nodeById(run.steps[i].id), [w, h] = baseSize(n);
      enter.setAttribute("d", SHAPES[n.type][2](w, h));
      enter.setAttribute("transform", `translate(${n.x} ${n.y}) scale(${n.scale || 1})`);
      enter.setAttribute("class", "flow-enter");
      trace.insertBefore(enter, dot); // putting it back starts the animation again
    };
    const arrive = () => {
      if (run.stop) move(run.stop - 1, 1); else move(0, 0);
      dot.classList.remove("flow-dot-in");
      flash(run.stop);
      dot.classList.add(run.error ? "flow-dot-bad" : "flow-dot-good");
      sign.firstChild.textContent = run.error ? "✗" : "✓";
    };
    /* puts the dot where "at" says; the result shows once it has arrived */
    const show = () => {
      let left = at, now = -1, t = 0, inside = -1;
      paints.forEach(paint => paint?.word?.classList.remove("flow-lit"));
      for (let i = 0; i < run.stop; i++) {
        const lead = leadOf(run.steps[i + 1]), time = lead + 1 + (i + 1 < run.stop ? REST : 0);
        const travel = Math.max(0, Math.min(1, left - lead));
        let done = lead ? left / lead : 0;
        if (!lead && lines[i + 1]) {
          const way = leg(i);
          done = (travel * way.total - way.a) / way.length; // the color follows the dot
        }
        fill(i + 1, Math.max(0, Math.min(1, done)));
        if (now < 0 && left < time) {
          now = i;
          t = travel;
          if (left - lead >= 1) inside = i + 1;
          else if (left < lead) inside = i;
        }
        left -= time;
      }
      if (now < 0) return arrive();
      dot.classList.toggle("flow-dot-in", inside >= 0);
      flash(inside);
      move(now, t, inside >= 0 ? inside : undefined);
    };
    if (running && matchMedia("(prefers-reduced-motion: reduce)").matches) {
      at = runLength(run);
      running = false;
      playLook(run);
    }
    const total = runLength(run);
    at = Math.min(at, total);
    if (at || running) show(); else { paints.forEach((paint, i) => fill(i, 0)); move(0, 0); } // a path that breaks at the Start still waits for Start
    if (!running) return;
    if (following) track(...dotPlace);
    let last;
    const tick = now => {
      if (!dot.isConnected) return;
      at = Math.min(total, at + Math.max(0, now - (last ?? now)) * speed / STEP_MS);
      last = now;
      show();
      if (following) track(...dotPlace);
      if (at < total) { frame = requestAnimationFrame(tick); return; }
      running = false;
      playLook(run);
    };
    frame = requestAnimationFrame(tick);
  }

  /* after any change to the chart, test it again */
  function refresh() {
    if (panel.hidden) return;
    report = testFlow(getChart());
    if (chosen >= report.runs.length || (chosen === "own" && !current())) chosen = -1;
    list();
  }

  return { open, panel, tip, paint, refresh };
}