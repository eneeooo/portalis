/* Portalis | Flowchart maker (tools.html). Loaded before tools.js, which lists it in TOOLS. */
const ICON_FLOW = '<svg viewBox="0 0 104 104" width="104" height="104" aria-hidden="true"><path d="M52 30V42M52 72V80" stroke="#000" stroke-width="4"/><rect x="24" y="8" width="56" height="22" rx="11" fill="#c7ddff" stroke="#000" stroke-width="4"/><path d="M52 40L80 57L52 74L24 57Z" fill="#fff3a0" stroke="#000" stroke-width="4"/><rect x="24" y="80" width="56" height="18" fill="#c8edc2" stroke="#000" stroke-width="4"/></svg>';

const poly = pts => (w, h) => "M" + pts.map(([x, y]) => x * w + " " + y * h).join("L") + "Z";
const box = poly([[0, 0], [1, 0], [1, 1], [0, 1]]);
const ring = (w, h) => `M0 ${h / 2}a${w / 2} ${h / 2} 0 1 0 ${w} 0a${w / 2} ${h / 2} 0 1 0 ${-w} 0Z`;
const page = (w, h) => `M0 0H${w}V${h * .85}C${w * .75} ${h * .65} ${w * .55} ${h * 1.1} 0 ${h * .92}Z`;

/* key: [name, what it is for, path(w, h), width, height, fill] */
const SHAPES = {
  terminator: ["Start / End", "The beginning or the end of the flow.", (w, h) => `M${h / 2} 0H${w - h / 2}a${h / 2} ${h / 2} 0 0 1 0 ${h}H${h / 2}a${h / 2} ${h / 2} 0 0 1 0 ${-h}Z`, 140, 50, "#c7ddff"],
  process: ["Process", "An action or step, such as total = a + b.", box, 140, 60, "#c8edc2"],
  io: ["Input / Output", "Reading input or showing output.", poly([[.18, 0], [1, 0], [.82, 1], [0, 1]]), 140, 60, "#ffd3ad"],
  decision: ["Decision", "A question with branches, such as Yes or No.", poly([[.5, 0], [1, .5], [.5, 1], [0, .5]]), 140, 90, "#fff3a0"],
  predefined: ["Predefined process", "A method or routine defined somewhere else.", (w, h) => box(w, h) + `M14 0V${h}M${w - 14} 0V${h}`, 140, 60, "#c8edc2"],
  preparation: ["Preparation", "Setup, such as declaring a variable or a loop counter.", poly([[.18, 0], [.82, 0], [1, .5], [.82, 1], [.18, 1], [0, .5]]), 140, 60, "#ddc7ff"],
  manualInput: ["Manual input", "Data typed in by a person.", poly([[0, .3], [1, 0], [1, 1], [0, 1]]), 140, 60, "#ffd3ad"],
  manualOp: ["Manual operation", "A step done by hand.", poly([[0, 0], [1, 0], [.82, 1], [.18, 1]]), 140, 60, "#c8edc2"],
  document: ["Document", "A printed report or a single document.", page, 140, 70, "#f6b8dc"],
  documents: ["Multiple documents", "Several documents or reports.", (w, h) => `M12 8V0H${w}V${h * .7}H${w - 6}M6 14V8H${w - 6}V${h * .78}H${w - 12}M0 14H${w - 12}V${h * .88}C${w * .65} ${h * .72} ${w * .45} ${h * 1.1} 0 ${h * .94}Z`, 140, 80, "#f6b8dc"],
  database: ["Database", "Data kept in a database.", (w, h) => `M0 10C0 -3 ${w} -3 ${w} 10V${h - 10}C${w} ${h + 3} 0 ${h + 3} 0 ${h - 10}ZM0 10C0 23 ${w} 23 ${w} 10`, 110, 80, "#c7ddff"],
  storedData: ["Stored data", "Data saved for later use.", (w, h) => `M18 0H${w}Q${w - 36} ${h / 2} ${w} ${h}H18Q-18 ${h / 2} 18 0Z`, 140, 60, "#c7ddff"],
  internalStorage: ["Internal storage", "Data held in the computer's memory.", (w, h) => box(w, h) + `M16 0V${h}M0 14H${w}`, 110, 80, "#c7ddff"],
  display: ["Display", "Information shown on a screen.", (w, h) => `M0 ${h / 2}L24 0H${w - 24}Q${w + 14} ${h / 2} ${w - 24} ${h}H24Z`, 140, 60, "#ffd3ad"],
  delay: ["Delay", "A waiting period before the next step.", (w, h) => `M0 0H${w - h / 2}a${h / 2} ${h / 2} 0 0 1 0 ${h}H0Z`, 120, 60, "#ddc7ff"],
  connector: ["On-page connector", "Joins parts of the flow on the same page. Label it A, B, C.", ring, 50, 50, "#fff"],
  offPage: ["Off-page connector", "The flow continues on another page.", poly([[0, 0], [1, 0], [1, .6], [.5, 1], [0, .6]]), 60, 60, "#fff"],
  junction: ["Summing junction", "Several branches come together (all are needed).", (w, h) => ring(w, h) + `M${w * .15} ${h * .15}L${w * .85} ${h * .85}M${w * .85} ${h * .15}L${w * .15} ${h * .85}`, 50, 50, "#fff"],
  or: ["Or", "The flow splits or joins where any one branch applies.", (w, h) => ring(w, h) + `M${w / 2} 0V${h}M0 ${h / 2}H${w}`, 50, 50, "#fff"],
  merge: ["Merge", "Combines several paths into one.", poly([[0, 0], [1, 0], [.5, 1]]), 80, 60, "#ddc7ff"],
  comment: ["Comment", "A note that explains a step. It is not an action.", (w, h) => `M20 0H0V${h}H20`, 140, 60, "none"],
  text: ["Text", "Free text for titles and notes. It can have a border, fill, bold and bigger letters.", (w, h) => `M0 0H${w}V${h}H0Z`, 140, 40, "none"],
  frame: ["Section frame", "", (w, h) => `M0 0H${w}V${h}H0ZM0 34H${w}`, 360, 240, "none"],
  note: ["Sticky note", "", (w, h) => `M0 0H${w - 18}L${w} 18V${h}H0ZM${w - 18} 0V18H${w}`, 160, 100, "#fff3a0"],
  divider: ["Divider", "", (w, h) => `M0 ${h / 2}H${w}`, 300, 20, "none"],
};

/* what a shape shows: a Start / End set with a button reads "End", or "End: name" when it also has a name */
function shapeText(node) {
  if (!node.role) return node.text;
  const name = node.text.trim();
  return [SHAPES.terminator[0], "Start", "End", ""].includes(name) ? node.role : `${node.role}: ${name}`;
}

/* what a line shows: a Decision's answer can carry a comment, as in "No: user didn't verify" */
const lineLabel = edge => edge.text && edge.note ? `${edge.text}: ${edge.note}` : edge.text;

/* ready-made labels: [button name, short mark, type, settings] */
const BLOCKS = [
  ["Title", "T", "text", { text: "Flowchart title", size: 28, bold: true, isTitle: true }],
  ["Heading", "H", "text", { text: "Heading", size: 20, bold: true }],
  ["Name", "N", "text", { text: "Name:" }],
  ["Section", "S", "text", { text: "Section:" }],
  ["Date", "D", "text", { text: "Date: " + new Date().toLocaleDateString() }],
  ["Plain text", "Aa", "text", { text: "Text" }],
  ["Section frame", "▣", "frame", { w: 360, h: 240 }],
  ["Sticky note", "✎", "note", {}],
  ["Divider", "—", "divider", { text: "", w: 300 }],
];
const COLORS = [["White", "#ffffff"], ["Yellow", "#fff3a0"], ["Orange", "#ffd3ad"], ["Red", "#ff8f8f"], ["Pink", "#f6b8dc"], ["Purple", "#ddc7ff"], ["Blue", "#c7ddff"], ["Green", "#c8edc2"]];
const GUIDE = [
  ["Start and steps", "#c8edc2", ["terminator", "process", "predefined", "preparation", "manualOp", "delay"]],
  ["Choices and joins", "#fff3a0", ["decision", "merge", "junction", "or", "connector", "offPage", "comment"]],
  ["Input and output", "#ffd3ad", ["io", "manualInput", "display", "document", "documents"]],
  ["Data", "#c7ddff", ["database", "storedData", "internalStorage"]],
];

/* sidebar categories: a string is a SHAPES key, a number is a BLOCKS index; each appears once */
const CATEGORIES = [
  ["Basic Flowchart", ["terminator", "process", "decision"]],
  ["Connection Symbols", ["connector", "offPage", "junction", "or"]],
  ["Input / Output", ["io", "manualInput", "display", "document", "documents"]],
  ["Storage Symbols", ["database", "storedData", "internalStorage"]],
  ["Data Processing", ["predefined", "manualOp", "merge"]],
  ["Loop & Annotation", ["preparation", "comment"]],
  ["Specialized Symbols", ["delay"]],
  ["Titles & sections", [0, 1, 2, 3, 4, 5, 6, 7, 8]], // lettered items, kept apart from the symbols
];

/* palette hover: the brighter version of each usual fill; white and unfilled symbols get cyan */
const BRIGHT = { "#c7ddff": "#4d94ff", "#c8edc2": "#4ee03a", "#ffd3ad": "#ff9430", "#fff3a0": "#ffe100", "#f6b8dc": "#ff52b4", "#ddc7ff": "#a463ff", "#fff": "#33dcff", none: "#33dcff" };

/* a connector is filled by what it does: blue jumps, green is landed on */
const ROLE_FILL = { jump: "#c7ddff", land: "#c8edc2" };

const SIDES = { top: [.5, 0, 0, -1], right: [1, .5, 1, 0], bottom: [.5, 1, 0, 1], left: [0, .5, -1, 0] };

function svgEl(tag, attrs, parent) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  if (parent) parent.appendChild(node);
  return node;
}

function wrap(text, maxChars) {
  const lines = [""];
  text.split(/\s+/).forEach(word => {
    const last = lines[lines.length - 1];
    if (last && (last + " " + word).length > maxChars) lines.push(word);
    else lines[lines.length - 1] = last ? last + " " + word : word;
  });
  return lines;
}

function svgText(parent, text, x, y, maxChars, size = 14, extra = {}) {
  const lines = wrap(text, maxChars), step = size * 1.2;
  const t = svgEl("text", { "text-anchor": "middle", "font-family": "Arial, sans-serif", "font-size": size, fill: "#000", ...extra }, parent);
  lines.forEach((line, i) => { svgEl("tspan", { x, y: y + (i - (lines.length - 1) / 2) * step + size * .35 }, t).textContent = line; });
  return t;
}

const TEXT_WRAP = 24;
/* width and height of a shape; a Text box grows with its words */
function sizeOf(node) {
  const k = node.scale || 1; // only the print layout sets a scale
  return baseSize(node).map(v => v * k);
}

function baseSize(node) {
  if (node.type === "frame") return [node.w, node.h];
  if (node.type === "divider") return [node.w, 20];
  if (node.type !== "text") return SHAPES[node.type].slice(3, 5);
  const lines = wrap(node.text, TEXT_WRAP), longest = Math.max(...lines.map(l => l.length));
  const even = v => Math.ceil(v / 2) * 2;
  return [Math.max(40, even(longest * node.size * (node.bold ? .62 : .57) + 20)), even(lines.length * node.size * 1.2 + 14)];
}

/* the point a fraction "at" of the way along a line, kept clear of both ends */
function along(pts, at) {
  const parts = pts.slice(1).map((q, i) => ({ p: pts[i], q, len: Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]) }));
  const total = parts.reduce((sum, part) => sum + part.len, 0);
  let rest = Math.min(total - 20, Math.max(20, at * total));
  const part = parts.find(part => (rest -= part.len) <= 0) || parts[parts.length - 1];
  const t = 1 + rest / part.len;
  return { x: part.p[0] + (part.q[0] - part.p[0]) * t, y: part.p[1] + (part.q[1] - part.p[1]) * t, vertical: part.p[0] === part.q[0] };
}

/* how far along a line (0 to 1) the closest point to (x, y) is */
function nearestAt(pts, x, y) {
  let done = 0, best = { gap: Infinity, at: 0 };
  pts.slice(1).forEach((q, i) => {
    const p = pts[i], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy);
    if (!len) return;
    const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (len * len)));
    const gap = Math.hypot(x - p[0] - t * dx, y - p[1] - t * dy);
    if (gap < best.gap) best = { gap, at: done + t * len };
    done += len;
  });
  return best.at / done;
}

function shapeSvg(type, parent, w, h, fill = SHAPES[type][5]) {
  svgEl("path", { d: SHAPES[type][2](w, h), fill, stroke: "#000", "stroke-width": 2, "stroke-linejoin": "round" }, parent);
}

/* the line as it is drawn: it stops short of the shape it points at, so the arrow does not touch it */
const ARROW_GAP = 9; // clears the shape's border and its blue dot
const ARROW_ROOM = 30; // the least length of the last part, so the arrowhead never sits on a corner
/* moves a corner that is too close to the arrow further out; null when the line has no corner that can move */
function giveArrowRoom(pts, { at, way }) {
  const axis = way[0] ? 0 : 1, n = pts.length;
  if ((pts[n - 2][axis] - at[axis]) * way[axis] >= ARROW_ROOM) return pts;
  if (n < 4) return null;
  const moved = pts.map(p => [...p]);
  moved[n - 2][axis] = moved[n - 3][axis] = at[axis] + way[axis] * ARROW_ROOM;
  return tidy(moved);
}
function drawnPts(pts) {
  const [px, py] = pts[pts.length - 2], [x, y] = pts[pts.length - 1], length = Math.hypot(x - px, y - py);
  const t = Math.min(ARROW_GAP, length / 2) / length; // a very short last part keeps half its length
  return [...pts.slice(0, -1), [x - (x - px) * t, y - (y - py) * t]];
}

/* where a line leaves a shape, and the point 20 further out */
function portOf({ node, side }) {
  const [fx, fy, dx, dy] = SIDES[side], [w, h] = sizeOf(node), { x, y } = node;
  const at = [x + fx * w, y + fy * h];
  return { at, out: [at[0] + dx * 20, at[1] + dy * 20], way: [dx, dy], box: [x, y, x + w, y + h] };
}

/* drop repeated points, then the points in the middle of a straight run */
const tidy = pts => straighten(pts.filter((p, i) => !i || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]));

/* a line the person moved keeps all its corners; only the two ends follow their shapes */
function follow(path, from, to) {
  const pts = path.map(p => [...p]);
  const attach = (end, next, at) => {
    const keep = pts[end][1] === pts[next][1] ? 1 : 0; // the coordinate that keeps this part flat or upright
    pts[next][keep] = at[keep];
    pts[end] = [...at];
  };
  attach(0, 1, from);
  attach(pts.length - 1, pts.length - 2, to);
  return tidy(pts);
}

/* what one drag moves: the part under the pointer and the part next to it, so the line goes up, down, left and right */
function grab(pts, x, y) {
  const gap = i => {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    return Math.hypot(x - Math.max(Math.min(x1, x2), Math.min(x, Math.max(x1, x2))), y - Math.max(Math.min(y1, y2), Math.min(y, Math.max(y1, y2))));
  };
  const nearest = parts => parts.reduce((best, n) => gap(n) < gap(best) ? n : best);
  const i = nearest(pts.slice(1).map((_, n) => n));
  const beside = [i - 1, i + 1].filter(n => n >= 0 && n < pts.length - 1);
  const base = pts.map(p => [...p]);
  /* short stubs stay on both ports, so every part in between is free to move */
  const stub = (from, to) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]), t = Math.min(20, length / 2) / length;
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  };
  const last = stub(base[base.length - 1], base[base.length - 2]);
  base.splice(-1, 0, last, [...last]);
  const first = stub(base[0], base[1]);
  base.splice(1, 0, first, [...first]);
  /* an upright part moves along x, a flat one along y */
  const moves = (beside.length ? [i, nearest(beside)] : [i]).map(n => [n + 2, pts[n][0] === pts[n + 1][0] ? 0 : 1]);
  return { base, moves, start: [x, y] };
}

/* a route depends only on its two ports, so lines whose shapes did not move are not searched again */
const routes = new Map();
function route(a, b) {
  const s = portOf(a), t = portOf(b), key = [a.side, s.box, b.side, t.box].join();
  if (!routes.has(key)) {
    if (routes.size > 2000) routes.clear(); // dragging leaves old positions behind
    routes.set(key, search(s, t));
  }
  return routes.get(key);
}

/* right-angled route between two ports that goes around both shapes */
function search(s, t) {
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const dirOf = ([x, y]) => DIRS.findIndex(d => d[0] === x && d[1] === y);
  s.dir = dirOf(s.way);
  t.dir = dirOf(t.way);
  t.out = [t.at[0] + t.way[0] * ARROW_ROOM, t.at[1] + t.way[1] * ARROW_ROOM];
  /* ports that face each other too close for both stubs share the gap, so the stubs never pass each other and loop.
     Off to one side and very close, they keep full stubs instead, so the arrow has room after the last corner */
  const gap = (t.at[0] - s.at[0]) * s.way[0] + (t.at[1] - s.at[1]) * s.way[1];
  const straight = (t.at[0] - s.at[0]) * s.way[1] === (t.at[1] - s.at[1]) * s.way[0];
  if (t.dir === (s.dir + 2) % 4 && gap > 0 && gap < 20 + ARROW_ROOM && (straight || gap >= ARROW_ROOM + 6)) {
    const near = straight ? gap / 2 : gap - ARROW_ROOM; // what the source's end keeps
    [[s, near], [t, gap - near]].forEach(([p, stub]) => { p.out = [p.at[0] + p.way[0] * stub, p.at[1] + p.way[1] * stub]; });
  }
  const holds = ([l, u, r, d], [x, y]) => x > l && x < r && y > u && y < d;
  /* shapes placed so close that they cover a line's end cannot be avoided */
  const walls = [s.box, t.box].map(([l, u, r, d]) => [l - 10, u - 10, r + 10, d + 10]).filter(w => !holds(w, s.out) && !holds(w, t.out));
  const lanes = i => [...new Set([s.out[i], t.out[i], (s.out[i] + t.out[i]) / 2, ...[s.box, t.box].flatMap(box => [box[i] - 20, box[i + 2] + 20])])].sort((m, n) => m - n);
  const xs = lanes(0), ys = lanes(1);
  const crosses = ([x1, y1], [x2, y2]) => walls.some(([l, u, r, d]) => Math.min(x1, x2) < r && Math.max(x1, x2) > l && Math.min(y1, y2) < d && Math.max(y1, y2) > u);
  /* shortest path on the lane grid; every turn costs extra */
  const queue = [{ i: xs.indexOf(s.out[0]), j: ys.indexOf(s.out[1]), dir: s.dir, cost: 0, path: [s.out] }];
  const seen = new Set();
  while (queue.length) {
    queue.sort((m, n) => m.cost - n.cost);
    const { i, j, dir, cost, path, done } = queue.shift();
    if (done) return straighten([s.at, ...path, t.at]);
    const key = i + "," + j + "," + dir;
    if (seen.has(key)) continue;
    seen.add(key);
    if (xs[i] === t.out[0] && ys[j] === t.out[1] && dir !== t.dir) queue.push({ i, j, dir, path, done: true, cost: cost + (dir === (t.dir + 2) % 4 ? 0 : 30) });
    DIRS.forEach(([dx, dy], next) => {
      const x = xs[i + dx], y = ys[j + dy];
      if (x === undefined || y === undefined || next === (dir + 2) % 4 || crosses([xs[i], ys[j]], [x, y])) return;
      queue.push({ i: i + dx, j: j + dy, dir: next, path: [...path, [x, y]], cost: cost + Math.abs(x - xs[i]) + Math.abs(y - ys[j]) + (next === dir ? 0 : 30) });
    });
  }
  return [s.at, s.out, t.out, t.at]; // the two ports sit on top of each other
}

/* drop the points in the middle of a straight run */
const straighten = pts => pts.filter((p, i) => {
  const a = pts[i - 1], b = pts[i + 1];
  return !a || !b || !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
});

/* asks before something is removed; resolves to true only for the action button */
function askConfirm(heading, message, action) {
  const dialog = el("dialog", "flow-modal"), form = el("form");
  form.method = "dialog"; // a button press closes the dialog and becomes its returnValue
  const cancel = el("button", null, "Cancel"), ok = el("button", "flow-modal-danger", action);
  cancel.value = "cancel";
  ok.value = "ok";
  const actions = el("div", "flow-modal-actions");
  actions.append(cancel, ok);
  const icon = el("span", "flow-modal-icon", "🗑️");
  icon.setAttribute("aria-hidden", "true");
  const title = el("h2", null, heading), text = el("p", null, message);
  title.id = "flowModalTitle";
  dialog.setAttribute("aria-labelledby", title.id);
  form.append(icon, title, text, actions);
  dialog.appendChild(form);
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); }; // click outside
  document.body.appendChild(dialog);
  dialog.showModal(); // Esc closes it, and Cancel gets the focus
  return new Promise(resolve => {
    dialog.onclose = () => { dialog.remove(); resolve(dialog.returnValue === "ok"); };
  });
}

/* lists the files that were read; resolves to the ones left ticked, or none on Cancel */
function pickImports(items) {
  const dialog = el("dialog", "flow-modal"), form = el("form"), list = el("div", "flow-modal-list");
  form.method = "dialog";
  const row = (text, note) => {
    const line = el("label", "flow-modal-row"), box = el("input");
    box.type = "checkbox";
    box.checked = true;
    line.append(box, el("span", null, text));
    if (note) line.appendChild(el("small", null, note));
    return { line, box };
  };
  const all = row("Select all"), rows = items.map(item => row(item.title, item.old ? "Replaces" : "New"));
  const cancel = el("button", null, "Cancel"), ok = el("button", "flow-modal-go", "Import");
  cancel.value = "cancel";
  ok.value = "ok";
  const refresh = () => {
    const count = rows.filter(r => r.box.checked).length;
    all.box.checked = count === rows.length;
    ok.disabled = !count;
  };
  all.box.onchange = () => { rows.forEach(r => { r.box.checked = all.box.checked; }); refresh(); };
  rows.forEach(r => { r.box.onchange = refresh; });
  list.append(...rows.map(r => r.line));
  const actions = el("div", "flow-modal-actions");
  actions.append(cancel, ok);
  form.append(el("h2", null, "Import flowcharts"), el("p", null, "Replaced flowcharts cannot be brought back."), all.line, list, actions);
  dialog.appendChild(form);
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  document.body.appendChild(dialog);
  dialog.showModal();
  return new Promise(resolve => {
    dialog.onclose = () => { dialog.remove(); resolve(dialog.returnValue === "ok" ? items.filter((_, i) => rows[i].box.checked) : []); };
  });
}

const flowIcon = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON_EXPAND = flowIcon("M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5");
const ICON_SHRINK = flowIcon("M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5");
const EDIT_ICONS = {
  "Lasso": "M12 4c5 0 9 2.500 9 6s-4 6-9 6-9-2.500-9-6 4-6 9-6zM7 15c-2 2-1 5 2 6",
  "Undo": "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  "Delete": "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6",
  "Clear all": "M4 15 14 5l6 6-9 9H8zM9 10l6 6M11 20h9",
  "Center": "M12 3v4M12 17v4M3 12h4M17 12h4M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z",
};

/* is the point inside the lasso loop? */
function inLoop([x, y], loop) {
  return loop.reduce((inside, [x1, y1], i) => {
    const [x2, y2] = loop[(i || loop.length) - 1];
    return (y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1 ? !inside : inside;
  }, false);
}

function mountFlowchartTool(host) {
  let chart = { nodes: [], edges: [], next: 1 };
  let charts = [], current = null, saveTimer = 0, saveQueue = Promise.resolve();
  let selected = null, drag = null, past = [];
  const view = { x: 0, y: 0, k: 1 }; // scroll position and zoom of the endless page
  const touches = new Map();
  let lassoOn = false, many = new Set(); // shapes caught by the lasso

  const root = el("div", "tool-box");
  const head = el("div", "flow-head"), status = el("span", "flow-status");
  status.setAttribute("role", "status");
  head.append(el("h3", null, "Flowchart maker"));
  root.append(head, el("p", "hint", "Drag a symbol onto the page. Drag from a blue dot to another shape to draw a line. Tap a shape or line to edit its text (a Decision’s lines are marked Yes, No or Maybe, with an optional comment), drag any part of a line to move it, and drag a line’s label along it or across to the other side. Drag empty space to move around, and scroll to zoom."));
  const palette = el("div", "flow-palette"), bar = el("div", "flow-bar");
  const textBox = el("label", "flow-text"), caption = el("span"), label = el("input");
  label.maxLength = 200;
  textBox.append(caption, label);
  label.onkeydown = e => { if (e.key === "Enter") label.blur(); };
  /* a Decision's line is marked Yes, No or Maybe, and pressing the chosen one again removes the mark */
  /* a Start / End is set the same way, and can still be named in the text box */
  const choiceRow = (title, key, words) => {
    const row = el("div", "flow-branch");
    row.append(el("span", null, title), ...words.map(word => {
      const b = el("button", null, word);
      b.type = "button";
      b.onclick = () => {
        const item = find(selected);
        remember();
        item[key] = item[key] === word ? "" : word;
        save();
        select(item.id);
      };
      return b;
    }));
    /* shows the row for "item", or hides it when there is none */
    const show = item => {
      row.hidden = !item;
      row.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(!!item && item[key] === b.textContent)));
    };
    return { row, show };
  };
  const branch = choiceRow("Label on this line", "text", ["Yes", "No", "Maybe"]);
  branch.row.classList.add("flow-three");
  const isDecisionLine = edge => nodeById(edge.from).type === "decision";
  const role = choiceRow("Set as", "role", ["Start", "End"]);
  /* one connector per letter can be chosen as the place the others jump to */
  const landing = el("div", "flow-branch flow-landing"), landNote = el("span"), landButton = el("button", null, "Land here ◎");
  landButton.type = "button";
  landButton.onclick = () => {
    const node = nodeById(selected);
    remember();
    node.landing = !node.landing;
    save();
    select(node.id);
  };
  landing.append(landNote, landButton);
  const showLanding = links => {
    const node = selected && nodeById(selected);
    landing.hidden = !node || !isLink(node);
    if (landing.hidden) return;
    const kind = links.get(node.id)?.kind;
    colors.hidden = kind in ROLE_FILL; // the role decides the color
    const leads = n => chart.edges.some(e => e.from === n.id);
    const taken = chart.nodes.some(n => n !== node && n.landing && sameLetter(n, node) && leads(n));
    /* a marked connector can only be unmarked; jumps and other connectors with a taken letter get no button */
    landing.hidden = !node.landing && (taken || kind === "jump");
    landButton.textContent = node.landing ? "Remove mark" : "Land here ◎";
    landButton.disabled = !node.landing && !leads(node);
    landNote.textContent = node.landing ? "Jumps with this letter land here"
      : leads(node) ? "Where jumps with this letter go" : "Draw a line out of it to land here";
  };
  const styles = el("div", "flow-style"), toggles = [];
  const styleButton = (text, change, kinds = "text") => {
    const b = el("button", null, text);
    b.type = "button";
    b.onclick = () => {
      const node = nodeById(selected);
      remember();
      restyle(node, change(node));
      save();
      select(node.id);
    };
    b.dataset.for = kinds;
    styles.appendChild(b);
    return b;
  };
  [["border", "Border"], ["bold", "Bold"]].forEach(([key, name]) => toggles.push([key, styleButton(name, n => ({ [key]: !n[key] }))]));
  styleButton("A−", n => ({ size: Math.max(10, n.size - 2) }));
  styleButton("A+", n => ({ size: Math.min(48, n.size + 2) }));
  styleButton("Narrower", n => ({ w: Math.max(100, n.w - 40) }), "frame divider");
  styleButton("Wider", n => ({ w: n.w + 40 }), "frame divider");
  styleButton("Shorter", n => ({ h: Math.max(80, n.h - 40) }), "frame");
  styleButton("Taller", n => ({ h: n.h + 40 }), "frame");
  /* fill color of the selected shape; null brings back its usual color */
  const colors = el("div", "flow-colors");
  colors.dataset.for = Object.keys(SHAPES).filter(type => type !== "divider").join(" ");
  const paint = color => {
    const node = nodeById(selected);
    remember();
    if (color) node.color = color; else delete node.color;
    save();
    select(node.id);
  };
  [["Usual color", null], ...COLORS].forEach(([name, color]) => {
    const b = el("button", null, color ? "" : "↺");
    b.type = "button";
    b.title = name;
    b.setAttribute("aria-label", name);
    if (color) b.style.setProperty("--swatch", color);
    b.onclick = () => paint(color);
    colors.appendChild(b);
  });
  const custom = el("input");
  custom.type = "color";
  custom.title = "Any color";
  custom.setAttribute("aria-label", custom.title);
  custom.onchange = () => paint(custom.value);
  colors.appendChild(custom);
  styles.appendChild(colors);
  const cloud = el("div", "flow-cloud"), picker = el("select"), title = el("input");
  picker.setAttribute("aria-label", "My flowcharts");
  title.setAttribute("aria-label", "Flowchart name");
  title.maxLength = 80;
  head.append(status);
  const svg = svgEl("svg", { class: "flow-canvas" });

  const tester = mountTester({
    getChart: () => chart,
    redraw: () => draw(),
    track: (x, y) => { // keeps the test dot in the middle of the part of the canvas the test panel leaves free
      if (view.k < 1) zoom(1 / view.k);
      view.x = svg.clientWidth / 2 - x * view.k;
      view.y = svg.clientHeight / 2 - y * view.k;
      moveView();
    },
    center: id => centerOn(id),
    focus: id => { // brings the faulty shape to the middle of the canvas and selects it
      centerOn(id);
      select(id);
    },
  });
  function centerOn(id) {
    const n = nodeById(id), [w, h] = sizeOf(n);
    view.x = svg.clientWidth / 2 - (n.x + w / 2) * view.k;
    view.y = svg.clientHeight / 2 - (n.y + h / 2) * view.k;
    moveView();
  }
  const nodeById = id => chart.nodes.find(n => n.id === id);
  const find = id => nodeById(id) || chart.edges.find(e => e.id === id);
  const save = () => {
    status.textContent = "Unsaved changes…";
    tester.refresh(); // every change to the chart passes through here
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 900);
  };
  const remember = () => past.push(JSON.stringify(chart));
  const point = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left - view.x) / view.k, (e.clientY - r.top - view.y) / view.k]; };
  const snap = v => Math.round(v / 10) * 10;
  /* the CENTER goes on the grid, because the dots sit at the middle of each side: shapes of any size then line up */
  const place = (node, left, top) => {
    const [w, h] = sizeOf(node);
    return { x: snap(left + w / 2) - w / 2, y: snap(top + h / 2) - h / 2 };
  };

  /* charts saved or exported before centers were snapped have shapes between grid lines */
  const align = () => chart.nodes.forEach(n => {
    if (n.fill) n.color = "#fff3a0"; // the earlier yellow-only Fill button
    delete n.fill;
    if (n.type === "text" && n.size === 28 && n.bold) n.isTitle = true; // titles made before they were marked
    Object.assign(n, place(n, n.x, n.y));
  });

  const ptsOf = edge => {
    const a = { node: nodeById(edge.from), side: edge.fromSide }, b = { node: nodeById(edge.to), side: edge.toSide };
    const end = portOf(b);
    return (edge.path && giveArrowRoom(follow(edge.path, portOf(a).at, end.at), end)) || route(a, b);
  };
  /* applies a text or style change; a Text box changes size, so it stays centred where it was */
  function restyle(node, change) {
    const [w, h] = sizeOf(node), cx = node.x + w / 2, cy = node.y + h / 2;
    Object.assign(node, change);
    const [nw, nh] = sizeOf(node);
    Object.assign(node, place(node, cx - nw / 2, cy - nh / 2));
  }

  /* the chart takes its name from the oldest Title on the canvas; without one, the name box is free to type in */
  function nameFromCanvas() {
    const first = chart.nodes.find(n => n.isTitle);
    title.readOnly = !!first;
    title.title = first ? "Named after the first Title on the page" : "";
    if (first?.text.trim()) title.value = first.text.trim().slice(0, title.maxLength);
  }

  /* the name the flowchart is saved under, in the cloud and in every downloaded file */
  const chartName = () => title.value.trim() || "Untitled flowchart";

  /* puts the drawing and the grid where the scroll position and zoom say */
  function applyView(content) {
    content.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${view.k})`);
    svg.style.backgroundPosition = `${view.x}px ${view.y}px`;
    svg.style.backgroundSize = `${20 * view.k}px ${20 * view.k}px`;
  }

  /* panning and zooming change no shape or line, so the existing drawing is moved, not rebuilt */
  function moveView() {
    applyView(svg.querySelector(":scope > g"));
    hover();
  }

  function draw(editing = true, into = svg) {
    if (editing) nameFromCanvas(); // a drawing made for export must not rename the open flowchart
    into.replaceChildren();
    const defs = svgEl("defs", {}, into);
    /* sized in page units, so the black, green and red arrowheads match whatever the line width */
    [["flowArrow", "#000"], ["flowArrowGreen", "#16a34a"], ["flowArrowRed", "#c62828"]].forEach(([id, fill]) => {
      const marker = svgEl("marker", { id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 18, markerHeight: 18, markerUnits: "userSpaceOnUse", orient: "auto" }, defs);
      svgEl("path", { d: "M0 0L10 5L0 10Z", fill }, marker);
    });
    const content = svgEl("g", {}, into);
    if (editing) applyView(content);
    const labels = svgEl("g", {}); // added after the shapes, so a label can always be grabbed
    const back = svgEl("g", {}, content); // section frames sit behind the lines and shapes
    chart.edges.forEach(edge => {
      const pts = ptsOf(edge);
      const g = svgEl("g", { "data-id": edge.id }, content), line = pts.join(" ");
      if (editing) svgEl("polyline", { points: line, fill: "none", stroke: edge.id === selected ? "#8ec5ff" : "transparent", "stroke-width": 14 }, g);
      svgEl("polyline", { points: drawnPts(pts).join(" "), fill: "none", stroke: "#000", "stroke-width": 2, "marker-end": "url(#flowArrow)" }, g);
      const shown = lineLabel(edge);
      if (shown) {
        const top = svgEl("g", { "data-id": edge.id }, labels);
        const spot = along(pts, edge.at ?? .5); // the middle until the label is slid somewhere else
        const lift = 14 + (wrap(shown, 20).length - 1) * 8.4; // a longer label moves away, so it never covers its line
        const text = spot.vertical
          ? svgText(top, shown, spot.x + (edge.flip ? -8 : 8), spot.y, 20, 14, { "text-anchor": edge.flip ? "end" : "start" })
          : svgText(top, shown, spot.x, spot.y + (edge.flip ? lift : -lift), 20);
        if (editing) {
          text.setAttribute("data-label", "");
          text.setAttribute("pointer-events", "bounding-box"); // the gaps between letters count too
        }
      }
    });
    const links = linksOf(chart.nodes, chart.edges);
    chart.nodes.forEach(n => {
      const [w, h] = baseSize(n);
      const g = svgEl("g", { "data-id": n.id, transform: `translate(${n.x} ${n.y}) scale(${n.scale || 1})` }, n.type === "frame" ? back : content);
      if (n.type === "frame") {
        /* only the title bar and the border can be grabbed, so the inside stays free */
        svgEl("rect", { width: w, height: 34, fill: n.color || "#c7ddff" }, g);
        svgEl("path", { d: SHAPES.frame[2](w, h), fill: "none", stroke: "#000", "stroke-width": 2 }, g);
        svgText(g, n.text, w / 2, 17, Math.floor(w / 9), 15, { "font-weight": "bold" });
      } else if (n.type === "divider") {
        if (editing) svgEl("rect", { width: w, height: h, fill: "transparent" }, g);
        svgEl("path", { d: SHAPES.divider[2](w, h), stroke: "#000", "stroke-width": 4 }, g);
      } else if (n.type === "text") {
        const box = svgEl("path", { d: SHAPES.text[2](w, h), fill: n.color || "transparent", stroke: n.border ? "#000" : "none", "stroke-width": 2 }, g);
        if (editing && !n.border && !n.color) box.setAttribute("pointer-events", "all");
        svgText(g, n.text, w / 2, h / 2, TEXT_WRAP, n.size, { "font-weight": n.bold ? "bold" : "normal" });
      } else {
        shapeSvg(n.type, g, w, h, ROLE_FILL[links.get(n.id)?.kind] || n.color);
        svgText(g, shapeText(n), w / 2, h / 2, Math.max(4, Math.floor(w / 9)));
      }
      if (!editing) return;
      if (n.id === selected || many.has(n.id)) svgEl("rect", { x: -5, y: -5, width: w + 10, height: h + 10, fill: "none", stroke: "#06c", "stroke-dasharray": "5 4" }, g);
      if (n.type === "frame" || n.type === "divider") return;
      Object.entries(SIDES).forEach(([side, [fx, fy]]) => svgEl("circle", { cx: fx * w, cy: fy * h, r: 6, fill: "#06c", "data-port": side }, g));
    });
    content.appendChild(labels);
    if (editing) {
      linkTags(content, links);
      showLanding(links);
    }
    if (editing) tester.paint(content, ptsOf);
    release.hidden = !lassoOn && !many.size;
    if (editing) hover();
    return content;
  }

  /* a tag warns about a connector that is unused or cannot continue; jumps and landings show by their color */
  function linkTags(content, links) {
    const TAGS = { none: ["! no landing", "#c62828"], many: ["! pick landing", "#c62828"], unused: ["not used", "#6b7280"] };
    links.forEach((link, id) => {
      if (link.kind in ROLE_FILL) return;
      const n = nodeById(id), [text, color] = TAGS[link.kind], width = text.length * 6 + 12;
      const tag = svgEl("g", { "pointer-events": "none" }, content), x = n.x + sizeOf(n)[0] - 8, y = n.y - 12;
      svgEl("rect", { x, y, width, height: 17, rx: 8.5, fill: color }, tag);
      svgText(tag, text, x + width / 2, y + 8.5, 99, 10, { fill: "#fff", "font-weight": "bold" });
    });
  }

  /* puts the options above the selection, or below it when there is no room; hidden while dragging */
  function hover() {
    pop.hidden = (!selected && !many.size) || !!drag?.moved;
    if (pop.hidden) return;
    const node = selected && nodeById(selected);
    let box;
    if (selected && !node) {
      const edge = find(selected), spot = along(ptsOf(edge), edge.at ?? .5);
      box = [spot.x, spot.y - 24, spot.x, spot.y + 10];
    } else {
      const boxes = (node ? [node] : [...many].map(nodeById)).map(n => [n.x, n.y, n.x + sizeOf(n)[0], n.y + sizeOf(n)[1]]);
      box = [0, 1, 2, 3].map(i => (i < 2 ? Math.min : Math.max)(...boxes.map(b => b[i])));
    }
    const [left, top, right, bottom] = box.map((v, i) => v * view.k + (i % 2 ? view.y : view.x));
    const fit = (v, room) => Math.max(8, Math.min(v, room - 8));
    const above = top - pop.offsetHeight - 16;
    pop.style.left = fit((left + right - pop.offsetWidth) / 2, svg.clientWidth - pop.offsetWidth) + "px";
    pop.style.top = fit(above >= 8 ? above : bottom + 16, svg.clientHeight - pop.offsetHeight) + "px";
  }

  function setLasso(on) {
    lassoOn = on;
    editBox.querySelector('[aria-label="Lasso"]').setAttribute("aria-pressed", String(on));
    svg.classList.toggle("flow-lasso", on);
  }

  function select(id) {
    selected = id;
    many = new Set();
    label.disabled = !id;
    const node = id && nodeById(id), edge = id && !node && find(id);
    const decision = !!edge && isDecisionLine(edge);
    label.value = !id ? "" : decision ? edge.note || "" : find(id).text;
    label.placeholder = decision ? "e.g. user didn’t verify" : edge ? "Line name" : "";
    caption.textContent = !id ? "Select a shape or line to add text" : node ? "Text on " + SHAPES[node.type][0] : decision ? "Comment (optional)" : "Name of this line";
    textBox.hidden = decision && !edge.text; // a comment needs Yes, No or Maybe first
    branch.show(decision ? edge : null);
    role.show(node && node.type === "terminator" ? node : null);
    const kind = node && node.type;
    styles.hidden = !kind;
    [...styles.children].forEach(b => { b.hidden = !b.dataset.for.split(" ").includes(kind); });
    if (kind === "text") toggles.forEach(([key, b]) => b.setAttribute("aria-pressed", String(node[key])));
    draw();
  }

  function addNode(type, x, y, preset = {}) {
    remember();
    const node = { id: chart.next++, type, text: SHAPES[type][0] };
    if (type === "text") Object.assign(node, { size: 16, border: false, bold: false });
    Object.assign(node, preset);
    const [w, h] = sizeOf(node);
    Object.assign(node, place(node, x - w / 2, y - h / 2));
    chart.nodes.push(node);
    save();
    select(node.id);
  }

  /* see-through copy of the shape being dragged from the palette, at the current zoom */
  function makeGhost(type, preset) {
    const node = { type, text: SHAPES[type][0], size: 16, ...preset };
    const [w, h] = sizeOf(node);
    const ghost = svgEl("svg", { class: "flow-ghost", viewBox: `-4 -4 ${w + 8} ${h + 8}`, width: (w + 8) * view.k, height: (h + 8) * view.k }, stage);
    shapeSvg(type, ghost, w, h, node.color);
    svgText(ghost, node.text, w / 2, h / 2, Math.max(4, Math.floor(w / 9)));
    /* over the canvas it snaps to where it will land, elsewhere it follows the pointer */
    ghost.follow = e => {
      const over = svg.contains(document.elementFromPoint(e.clientX, e.clientY));
      let x = e.clientX - w * view.k / 2, y = e.clientY - h * view.k / 2;
      if (over) {
        const [px, py] = point(e), spot = place(node, px - w / 2, py - h / 2), r = svg.getBoundingClientRect();
        x = r.left + view.x + spot.x * view.k;
        y = r.top + view.y + spot.y * view.k;
      }
      ghost.style.transform = `translate(${x - 4 * view.k}px, ${y - 4 * view.k}px)`;
      ghost.classList.toggle("over", over);
    };
    return ghost;
  }

  function paletteItem(host, name, type, preset, mark) {
    const item = el("button", "flow-symbol");
    item.type = "button";
    item.title = name; // the name stays readable where only the icon shows
    item.setAttribute("aria-label", name);
    if (mark) item.appendChild(el("b", "flow-mark", mark));
    else {
      const [, , , w, h, fill] = SHAPES[type];
      item.style.setProperty("--bright", BRIGHT[fill]);
      shapeSvg(type, svgEl("svg", { viewBox: `-4 -4 ${w + 8} ${h + 8}`, width: 56, height: 34 }, item), w, h);
    }
    item.appendChild(el("span", null, name));
    const addToView = () => addNode(type, (svg.clientWidth / 2 - view.x) / view.k, (svg.clientHeight / 2 - view.y) / view.k, preset);
    let from, ghost;
    item.onpointerdown = e => {
      item.setPointerCapture(e.pointerId);
      from = [e.clientX, e.clientY];
    };
    item.onpointermove = e => {
      if (!item.hasPointerCapture(e.pointerId)) return;
      if (!ghost && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 5) return; // a tap shows no ghost
      ghost ||= makeGhost(type, preset);
      ghost.follow(e);
    };
    item.onlostpointercapture = () => { // after a drop, and when a touch turns into a scroll
      ghost?.remove();
      ghost = null;
    };
    item.onpointerup = e => {
      const target = document.elementFromPoint(e.clientX, e.clientY);
      if (svg.contains(target)) addNode(type, ...point(e), preset);
      else if (item.contains(target)) addToView();
    };
    item.onclick = e => { if (e.detail === 0) addToView(); }; // keyboard
    host.appendChild(item);
  }
  const shelf = el("div", "flow-shelf");
  CATEGORIES.forEach(([name, entries]) => {
    const section = el("div", "flow-cat"), list = el("div", "flow-palette");
    entries.forEach(entry => {
      if (typeof entry === "string") return paletteItem(list, SHAPES[entry][0], entry, {});
      const [label, mark, type, preset] = BLOCKS[entry];
      paletteItem(list, label, type, preset, mark);
    });
    section.append(el("span", "flow-cat-name", name), list);
    shelf.appendChild(section);
  });
  /* the strip above the canvas scrolls sideways, so a mouse wheel moves it sideways too */
  shelf.addEventListener("wheel", e => {
    if (shelf.scrollWidth <= shelf.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    shelf.scrollLeft += e.deltaY;
  }, { passive: false });
  /* an arrow at each end moves the strip; it is disabled when there is nothing more on that side */
  const strip = el("div", "flow-strip");
  const [back, forward] = [[-1, "Previous symbols", "M15 5l-7 7 7 7"], [1, "Next symbols", "M9 5l7 7-7 7"]].map(([way, name, path]) => {
    const b = el("button", "flow-arrow");
    b.type = "button";
    b.title = name;
    b.setAttribute("aria-label", name);
    b.innerHTML = flowIcon(path);
    b.onclick = () => shelf.scrollBy({ left: way * shelf.clientWidth * 0.8, behavior: "smooth" });
    return b;
  });
  const arrows = () => {
    back.disabled = shelf.scrollLeft <= 1;
    forward.disabled = shelf.scrollLeft >= shelf.scrollWidth - shelf.clientWidth - 1;
  };
  shelf.addEventListener("scroll", arrows);
  new ResizeObserver(arrows).observe(shelf);
  /* full screen and full window only: folds the symbols away to free the canvas */
  const collapse = el("button", "flow-collapse");
  collapse.type = "button";
  const collapseLook = closed => {
    collapse.innerHTML = flowIcon(closed ? "M4 4h7v7H4zM17.500 4a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7zM12 14l5 7H7z" : "M6 9l6 6 6-6");
    collapse.title = closed ? "Show symbols" : "Hide symbols";
    collapse.setAttribute("aria-label", collapse.title);
    collapse.setAttribute("aria-expanded", String(!closed));
  };
  collapseLook(false);
  collapse.onclick = () => collapseLook(strip.classList.toggle("flow-collapsed"));
  strip.append(collapse, back, shelf, forward);

  /* cx, cy: the point of the canvas that stays still while zooming */
  function zoom(factor, cx = svg.clientWidth / 2, cy = svg.clientHeight / 2) {
    const k = Math.min(3, Math.max(0.25, view.k * factor));
    view.x = cx - (cx - view.x) * k / view.k;
    view.y = cy - (cy - view.y) * k / view.k;
    view.k = k;
    percent.textContent = Math.round(k * 100) + "%";
    moveView();
  }
  /* middle point and spread of two fingers */
  const pinch = () => {
    const [a, b] = [...touches.values()], r = svg.getBoundingClientRect();
    return { x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top, gap: Math.hypot(a[0] - b[0], a[1] - b[1]) };
  };

  svg.onpointerdown = e => {
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size > 1) {
      svg.setPointerCapture(e.pointerId);
      drag = null;
      return;
    }
    const g = e.target.closest("[data-id]");
    if (!g) {
      if (!many.size) select(null); // moving the canvas keeps the lassoed shapes
      svg.setPointerCapture(e.pointerId);
      if (lassoOn) {
        drag = { loop: [point(e)] };
        return;
      }
      drag = { pan: true, x: e.clientX - view.x, y: e.clientY - view.y };
      return;
    }
    const id = Number(g.dataset.id), node = nodeById(id), side = e.target.dataset.port;
    svg.setPointerCapture(e.pointerId);
    if (side) {
      const [x, y] = point(e);
      drag = { from: id, side, x, y };
      return;
    }
    if (many.has(id)) { // drag every caught shape together
      const [x, y] = point(e);
      const lines = chart.edges.filter(edge => edge.path && many.has(edge.from) && many.has(edge.to)).map(edge => ({ edge, path: edge.path }));
      drag = { group: [...many].map(nodeById).map(node => ({ node, x: node.x, y: node.y })), lines, x, y, before: JSON.stringify(chart) };
      return;
    }
    select(id);
    if (e.target.closest("[data-label]")) { // select() redraws, but e.target is still the text that was pressed
      drag = { edge: find(id), before: JSON.stringify(chart) };
    } else if (!node) {
      const edge = find(id);
      drag = { line: edge, ...grab(ptsOf(edge), ...point(e)), x: e.clientX, y: e.clientY, before: JSON.stringify(chart) };
    }
    if (node) {
      const [x, y] = point(e);
      drag = { node, dx: x - node.x, dy: y - node.y, before: JSON.stringify(chart) };
    }
  };
  svg.onpointermove = e => {
    if (touches.size === 2 && touches.has(e.pointerId)) {
      const before = pinch();
      touches.set(e.pointerId, [e.clientX, e.clientY]);
      const after = pinch();
      view.x += after.x - before.x;
      view.y += after.y - before.y;
      zoom(after.gap / before.gap, after.x, after.y);
      return;
    }
    if (!drag) return;
    if (drag.line && !drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return; // a tap only selects
    drag.moved = true;
    const [x, y] = point(e);
    if (drag.pan) {
      view.x = e.clientX - drag.x;
      view.y = e.clientY - drag.y;
      moveView();
    } else if (drag.loop) {
      drag.loop.push([x, y]);
      svgEl("polygon", { points: drag.loop.join(" "), fill: "#06c2", stroke: "#06c", "stroke-width": 2, "stroke-dasharray": "6 4" }, draw());
    } else if (drag.line) {
      const { base, moves, start } = drag, pts = base.map(p => [...p]);
      moves.forEach(([i, axis]) => { pts[i][axis] = pts[i + 1][axis] = snap(base[i][axis] + [x, y][axis] - start[axis]); });
      drag.line.path = tidy(pts);
      if (drag.line.path.length < 3) delete drag.line.path; // dragged back to straight
      draw();
    } else if (drag.group) {
      /* whole grid steps, so shapes that were lined up stay lined up */
      drag.group.forEach(item => Object.assign(item.node, { x: item.x + snap(x - drag.x), y: item.y + snap(y - drag.y) }));
      drag.lines.forEach(({ edge, path }) => { edge.path = path.map(([px, py]) => [px + snap(x - drag.x), py + snap(y - drag.y)]); });
      draw();
    } else if (drag.edge) {
      const pts = ptsOf(drag.edge);
      drag.edge.at = nearestAt(pts, x, y); // the label slides along its line
      const spot = along(pts, drag.edge.at);
      drag.edge.flip = spot.vertical ? x < spot.x : y > spot.y; // and takes the pointer's side
      draw();
    } else if (drag.node) {
      Object.assign(drag.node, place(drag.node, x - drag.dx, y - drag.dy));
      draw();
    } else {
      const content = draw();
      svgEl("line", { x1: drag.x, y1: drag.y, x2: x, y2: y, stroke: "#06c", "stroke-width": 2, "stroke-dasharray": "6 4", "pointer-events": "none" }, content);
    }
  };
  svg.onpointerup = e => {
    touches.delete(e.pointerId);
    if (!drag) return;
    if (drag.loop) {
      many = new Set(chart.nodes.filter(n => inLoop([n.x + sizeOf(n)[0] / 2, n.y + sizeOf(n)[1] / 2], drag.loop)).map(n => n.id));
      setLasso(false); // the loop is done: dragging empty space moves the canvas again
      caption.textContent = many.size ? many.size + " shapes selected: drag one to move them all" : "The lasso caught no shapes";
      draw();
    } else if (drag.node || drag.edge || drag.line || drag.group) {
      if (JSON.stringify(chart) !== drag.before) past.push(drag.before);
      save();
    } else if (!drag.pan) {
      const [x, y] = point(e);
      const to = chart.nodes.find(n => n.id !== drag.from && n.type !== "frame" && n.type !== "divider" && x >= n.x - 10 && y >= n.y - 10 && x <= n.x + sizeOf(n)[0] + 10 && y <= n.y + sizeOf(n)[1] + 10);
      if (to) {
        const [w, h] = sizeOf(to);
        const gap = s => Math.hypot(x - to.x - SIDES[s][0] * w, y - to.y - SIDES[s][1] * h);
        const toSide = Object.keys(SIDES).sort((a, b) => gap(a) - gap(b))[0];
        remember();
        chart.edges.push({ id: chart.next++, from: drag.from, fromSide: drag.side, to: to.id, toSide, text: "" });
        save();
      }
      draw();
    }
    drag = null;
    hover();
  };

  svg.onpointercancel = e => { touches.delete(e.pointerId); drag = null; hover(); };
  svg.addEventListener("wheel", e => {
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    zoom(Math.exp(-Math.max(-20, Math.min(20, e.deltaY)) * 0.01), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  label.onfocus = remember;
  label.oninput = () => {
    const node = nodeById(selected);
    if (node) restyle(node, { text: label.value });
    else {
      const edge = find(selected);
      edge[isDecisionLine(edge) ? "note" : "text"] = label.value;
    }
    save();
    draw();
  };

  const group = title => {
    const box = el("div", "flow-group");
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", title);
    const row = el("div", "flow-buttons");
    box.append(el("span", "flow-group-title", title), row);
    bar.appendChild(box);
    return (text, run, cls) => {
      const b = el("button", cls, text);
      b.type = "button";
      b.onclick = run;
      row.appendChild(b);
    };
  };
  const downloads = group("Download"), files = group("File"), edits = group("Edit"), zooms = group("Zoom");
  const download = (blob, name) => {
    const a = el("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  /* draws another version of the chart with the same painter, then puts the flowchart back */
  function artwork(shown) {
    const own = chart;
    chart = shown;
    const sheet = svgEl("svg", {}); // never on the page, so the canvas behind is left as it is
    const content = draw(false, sheet);
    chart = own;
    return { content, defs: sheet.querySelector("defs") };
  }
  async function raster({ w, h, text }) {
    const img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(text);
    await img.decode();
    const canvas = el("canvas");
    const sharp = Math.min(3, Math.sqrt(16e6 / (w * h))); // phones cannot make larger canvases
    canvas.width = w * sharp;
    canvas.height = h * sharp;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
  async function imageBlob(type, { pages, whole }) {
    if (type === "svg") return new Blob([whole.text], { type: "image/svg+xml" });
    if (type === "png") {
      const canvas = await raster(whole);
      return new Promise(resolve => canvas.toBlob(resolve));
    }
    const shape = p => [[p.w, p.h], p.w > p.h ? "landscape" : "portrait"];
    const pdf = new window.jspdf.jsPDF({ unit: "pt", format: shape(pages[0])[0], orientation: shape(pages[0])[1] });
    for (const [index, page] of pages.entries()) {
      if (index) pdf.addPage(...shape(page));
      pdf.addImage((await raster(page)).toDataURL("image/png"), "PNG", 0, 0, page.w, page.h, undefined, "FAST");
    }
    return pdf.output("blob");
  }
  const exportPage = async (type, files) => download(await imageBlob(type, files), `${chartName()}.${type}`);
  /* one saved flowchart as a file of the chosen type; a copy is laid out, so the saved one is not changed */
  const fileBlob = async (data, type) => type === "json"
    ? new Blob([JSON.stringify(data)], { type: "application/json" })
    : imageBlob(type, printFiles(structuredClone(data), artwork));
  /* an image needs at least one symbol */
  const drawable = (data, type) => type === "json" || data.nodes.some(n => n.type !== "frame");

  async function exportAll(type) {
    await flush(); // puts the open flowchart's latest edits in the list
    const zip = new window.JSZip(), used = new Set(), ready = charts.filter(c => drawable(c.data, type));
    if (!ready.length) { alert("Add a symbol first."); throw new Error("All flowcharts are empty."); }
    for (const c of ready) {
      const base = c.title.replace(/[\\/]/g, "-"); // a slash would make a folder in the zip
      let name = `${base}.${type}`;
      for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n}).${type}`; // same titles must not overwrite
      used.add(name.toLowerCase());
      zip.file(name, await fileBlob(c.data, type));
    }
    download(await zip.generateAsync({ type: "blob" }), "flowcharts.zip");
    if (ready.length < charts.length) status.textContent = `Exported ${ready.length}. Skipped ${charts.length - ready.length} empty.`;
  }

  function openExport() {
    const dialog = el("dialog", "flow-modal"), form = el("form");
    form.method = "dialog";
    const field = (name, options) => {
      const label = el("label", "flow-modal-field", name), select = el("select");
      select.append(...options.map(([value, text]) => new Option(text, value)));
      label.appendChild(select);
      return { label, select };
    };
    const which = field("Flowcharts", [["one", "This flowchart"], ["all", "Export all (zip)"]]);
    const type = field("File type", ["json", "png", "svg", "pdf"].map(t => [t, t.toUpperCase()]));
    const cancel = el("button", null, "Cancel"), ok = el("button", "flow-modal-go", "Export");
    cancel.value = "cancel";
    ok.value = "ok";
    const actions = el("div", "flow-modal-actions");
    actions.append(cancel, ok);
    form.append(el("h2", null, "Export"), which.label, type.label, actions);
    dialog.appendChild(form);
    dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
    dialog.onclose = async () => {
      dialog.remove();
      if (dialog.returnValue !== "ok") return;
      const kind = type.select.value;
      if (which.select.value === "all") return exportAll(kind);
      if (!drawable(chart, kind)) { alert("Add a symbol first."); throw new Error("Flowchart is empty."); }
      download(await fileBlob(chart, kind), `${chartName()}.${kind}`);
    };
    document.body.appendChild(dialog);
    dialog.showModal();
  }
  downloads("Print layout", () => openPrintLayout({ chart, artwork, save, download: exportPage }), "flow-main");
  files("Export", openExport);
  const file = el("input");
  file.type = "file";
  file.accept = ".json,.zip";
  file.hidden = true;
  file.onchange = async () => {
    const picked = file.files[0];
    if (/\.zip$/i.test(picked.name)) {
      file.value = "";
      return importZip(picked);
    }
    const next = JSON.parse(await picked.text());
    if (!Array.isArray(next.nodes) || !Array.isArray(next.edges)) { alert("That is not a flowchart file."); throw new Error("Invalid flowchart file."); }
    remember();
    chart = next;
    align();
    file.value = "";
    save();
    select(null);
  };
  files("Import", () => file.click());
  edits("Lasso", () => {
    setLasso(!lassoOn);
    select(null);
  });
  edits("Undo", () => { if (!past.length) return;
    const old = JSON.parse(past.pop());
    chart = { ...old, print: chart.print || old.print }; // undo here leaves the print layout alone
    save();
    select(null); });
  edits("Delete", () => {
    const gone = selected ? [selected] : [...many];
    if (!gone.length) return;
    remember();
    chart.nodes = chart.nodes.filter(n => !gone.includes(n.id));
    chart.edges = chart.edges.filter(e => ![e.id, e.from, e.to].some(id => gone.includes(id)));
    save();
    select(null);
  }, "flow-risk");
  edits("Clear all", async () => {
    if (!await askConfirm("Clear the page?", "Every shape and line will be removed. You can bring them back with Undo.", "Clear all")) return;
    remember();
    chart = { nodes: [], edges: [], next: 1 };
    save();
    select(null);
  }, "flow-risk");
  edits("Center", () => {
    if (!chart.nodes.length) view.x = view.y = 0;
    else {
      const b = draw(false).getBBox();
      view.x = svg.clientWidth / 2 - (b.x + b.width / 2) * view.k;
      view.y = svg.clientHeight / 2 - (b.y + b.height / 2) * view.k;
    }
    draw();
  });

  zooms("−", () => zoom(1 / 1.2));
  zooms("100%", () => zoom(1 / view.k));
  zooms("+", () => zoom(1.2));
  const percent = bar.lastChild.querySelectorAll("button")[1];
  /* the Download and File buttons stay hidden behind one icon */
  const stash = el("div", "flow-downloads"), opener = el("button"), drop = el("div", "flow-drop");
  opener.type = "button";
  opener.innerHTML = flowIcon("M12 4v11M7 10l5 5 5-5M5 20h14");
  opener.setAttribute("aria-label", "Download, export or import"); // no title: its tooltip would cover the menu
  drop.append(bar.querySelector('[aria-label="Download"]'), bar.querySelector('[aria-label="File"]'));
  stash.append(opener, drop);
  drop.onclick = () => document.activeElement.blur(); // a clicked button keeps focus, which would hold the choices open
  bar.prepend(stash);
  cloud.append(bar); // the download icon shares the top row
  const editBox = bar.querySelector('[aria-label="Edit"]'); // lives on the canvas
  /* the Edit buttons show an icon; the word is their tooltip and screen reader name */
  bar.querySelectorAll('[aria-label="Edit"] button').forEach(b => {
    const text = b.textContent;
    b.title = text;
    b.setAttribute("aria-label", text);
    b.innerHTML = flowIcon(EDIT_ICONS[text]);
  });

  /* ---------- saved flowcharts (one private list per account) ---------- */
  const COLUMNS = "id,title,data,updated_at";
  const fail = (what, error) => { status.textContent = what + ": " + error.message; throw error; };
  const listCharts = () => {
    picker.replaceChildren(...charts.map(c => new Option(c.title, c.id)));
    picker.value = current.id;
  };
  function show(saved) {
    current = saved;
    chart = structuredClone(saved.data);
    align();
    past = [];
    title.value = saved.title;
    listCharts();
    tester.refresh();
    select(null);
    status.textContent = "Saved " + new Date(saved.updated_at).toLocaleString();
    if (title.value !== saved.title) save(); // the canvas title differs from the stored name
  }
  function flush() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    const saved = current;
    saved.title = chartName();
    saved.data = structuredClone(chart);
    const draft = { title: saved.title, data: saved.data, updated_at: new Date().toISOString() };
    listCharts();
    saveQueue = saveQueue.then(async () => {
      const { error } = await sb.from("flowcharts").update(draft).eq("id", saved.id).select("id").single();
      if (current !== saved) return;
      status.textContent = error ? "Could not save: " + error.message : saveTimer ? "Unsaved changes…" : "Saved " + new Date(draft.updated_at).toLocaleString();
    });
    return saveQueue;
  }
  async function create() {
    const { data, error } = await sb.from("flowcharts").insert({}).select(COLUMNS).single();
    if (error) fail("Could not create", error);
    charts.unshift(data);
    show(data);
  }
  async function load() {
    root.inert = true;
    status.textContent = "Loading…";
    const { data, error } = await sb.from("flowcharts").select(COLUMNS).order("updated_at", { ascending: false });
    if (error) fail("Could not load", error);
    charts = data;
    if (charts.length) show(charts[0]); else await create();
    root.inert = false;
  }
  /* saves the chosen flowcharts of a zip: a flowchart with the same title is replaced, any other is added */
  async function importZip(picked) {
    const reject = message => { alert(message); throw new Error(message); };
    const sources = [];
    for (const entry of Object.values((await window.JSZip.loadAsync(picked)).files)) {
      if (!entry.dir) sources.push([entry.name, await entry.async("string")]);
    }
    /* every file is checked before anything is written */
    const incoming = sources.map(([name, text]) => {
      const data = JSON.parse(text);
      if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)) reject(`${name} is not a flowchart file.`);
      const heading = data.nodes.find(n => n.isTitle)?.text.trim() || name.replace(/\.json$/i, "");
      return { title: heading.slice(0, title.maxLength), data };
    });
    await flush(); // a waiting autosave must not overwrite what is imported
    incoming.forEach(item => { item.old = charts.find(c => c.title === item.title); });
    const chosen = await pickImports(incoming);
    if (!chosen.length) return;
    /* only the ticked files have to be free of clashing names */
    chosen.forEach(item => {
      if (chosen.filter(other => other.title === item.title).length > 1) reject(`Two of the files are named "${item.title}". Import one of them.`);
      if (charts.filter(c => c.title === item.title).length > 1) reject(`You have more than one flowchart named "${item.title}". Rename or delete the extra one first.`);
    });
    const replaced = chosen.filter(item => item.old).length;
    root.inert = true;
    try {
      for (const { title: name, data, old } of chosen) {
        const draft = { title: name, data, updated_at: new Date().toISOString() };
        const table = sb.from("flowcharts");
        const query = old ? table.update(draft).eq("id", old.id) : table.insert(draft);
        const { data: saved, error } = await query.select(COLUMNS).single();
        if (error) fail(`Could not import "${name}"`, error);
        if (old) Object.assign(old, saved);
        else charts.unshift(saved);
      }
    } finally {
      show(current);
      root.inert = false;
    }
    status.textContent = `Imported ${chosen.length}: ${replaced} replaced, ${chosen.length - replaced} added.`;
  }
  picker.onchange = async () => {
    const next = charts.find(c => c.id === picker.value);
    await flush();
    show(next);
  };
  title.oninput = save;
  const cloudButton = (text, run, cls) => {
    const b = el("button", cls, text);
    b.type = "button";
    b.onclick = run;
    return b;
  };
  cloud.append(picker, title,
    cloudButton("Save", flush, "flow-main"),
    cloudButton("New", async () => { await flush(); await create(); }),
    cloudButton("Delete chart", async () => {
      if (!await askConfirm("Delete this chart?", '"' + current.title + '" will be deleted for good.', "Delete chart")) return;
      clearTimeout(saveTimer);
      await saveQueue;
      const { error } = await sb.from("flowcharts").delete().eq("id", current.id);
      if (error) fail("Could not delete", error);
      charts = charts.filter(c => c !== current);
      if (charts.length) show(charts[0]); else await create();
    }, "flow-risk"));
  document.addEventListener("visibilitychange", () => { if (document.hidden && saveTimer) flush(); });

  const guide = el("details", "flow-guide");
  guide.appendChild(el("summary", null, "Symbol guide"));
  GUIDE.forEach(([title, color, types]) => {
    const section = el("section"), cards = el("div", "flow-cards");
    section.style.setProperty("--tint", color);
    types.forEach(type => {
      const [name, use, , w, h] = SHAPES[type], card = el("article");
      shapeSvg(type, svgEl("svg", { viewBox: `-4 -4 ${w + 8} ${h + 8}`, width: 72, height: 44 }, card), w, h);
      card.append(el("h5", null, name), el("p", null, use));
      cards.appendChild(card);
    });
    section.append(el("h4", null, title), cards);
    guide.appendChild(section);
  });
  const tip = el("p", "flow-tip"), sample = svgEl("svg", { viewBox: "0 0 72 20", width: 72, height: 20, "aria-hidden": "true" }, tip);
  svgEl("path", { d: "M2 10H60", stroke: "#000", "stroke-width": 2 }, sample);
  svgEl("path", { d: "M58 4L70 10L58 16Z", fill: "#000" }, sample);
  tip.append(el("strong", null, "Flowline"), el("span", null, "The arrow shows the order of the steps."));
  guide.appendChild(tip);
  [["jump", "Blue connector", "It jumps: the flow leaves here and continues at the green connector with the same letter."],
    ["land", "Green connector", "It is the landing: jumps with the same letter arrive here and follow its line."]].forEach(([kind, name, why]) => {
    const row = el("p", "flow-tip");
    shapeSvg("connector", svgEl("svg", { viewBox: "-2 -2 54 54", width: 72, height: 28, "aria-hidden": "true" }, row), 50, 50, ROLE_FILL[kind]);
    row.append(el("strong", null, name), el("span", null, why));
    guide.appendChild(row);
  });

  const stage = el("div", "flow-stage"), full = el("button", "flow-full");
  full.type = "button";
  const labelFull = on => {
    full.innerHTML = on ? ICON_SHRINK : ICON_EXPAND;
    full.title = on ? "Exit full screen" : "Full screen";
    full.setAttribute("aria-label", full.title);
  };
  labelFull(false);
  full.onclick = () => document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen();
  const wide = el("button", "flow-wide-button");
  wide.type = "button";
  const expanded = () => {
    const on = document.fullscreenElement === stage || stage.classList.contains("flow-wide");
    const zoomBox = percent.closest(".flow-group");
    stage.append(zoomBox); // always on the canvas, under the two window buttons
    if (on) stage.append(strip); // in full screen and full window the symbols sit along the bottom of the canvas
    else stage.before(strip);
  };
  /* full window fills the browser tab only; the address bar and taskbar stay visible */
  const setWide = on => {
    stage.classList.toggle("flow-wide", on);
    document.body.classList.toggle("flow-locked", on);
    wide.innerHTML = flowIcon(on ? "M3 5h18v14H3zM8 12h8" : "M3 5h18v14H3zM3 9h18");
    wide.title = on ? "Leave full window" : "Full window";
    wide.setAttribute("aria-label", wide.title);
    expanded();
  };
  wide.onclick = () => setWide(!stage.classList.contains("flow-wide"));
  stage.tabIndex = -1;
  stage.onkeydown = e => { if (e.key === "Escape" && stage.classList.contains("flow-wide")) setWide(false); };
  stage.onfullscreenchange = () => {
    const on = document.fullscreenElement === stage;
    if (on && stage.classList.contains("flow-wide")) setWide(false);
    labelFull(on);
    wide.hidden = on;
    expanded();
  };
  const release = el("button", "flow-release"); // shown while the lasso or its selection is active
  release.type = "button";
  release.innerHTML = flowIcon("M6 6l12 12M18 6 6 18");
  release.title = "Release the lasso";
  release.setAttribute("aria-label", release.title);
  release.hidden = true;
  release.onclick = () => { setLasso(false); select(null); };
  /* the options of whatever is selected float right next to it */
  const pop = el("div", "flow-pop"), remove = el("button", "flow-pop-delete");
  remove.type = "button";
  remove.innerHTML = flowIcon(EDIT_ICONS["Delete"]) + "<span>Delete</span>";
  remove.onclick = () => editBox.querySelector('[aria-label="Delete"]').click();
  pop.hidden = true;
  pop.append(branch.row, textBox, role.row, landing, styles, remove);
  editBox.prepend(tester.open);
  stage.append(svg, full, wide, release, editBox, tester.panel, tester.tip, pop);
  const work = el("div", "flow-work");
  work.append(strip, stage);
  root.append(cloud, file, work, guide);
  setWide(false);
  host.appendChild(root);
  select(null);
  load();
}