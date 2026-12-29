/* Portalis | Print layout for the flowchart maker. Loaded after flowchart.js.
   It only writes chart.print; nodes and edges of the flowchart are never changed. */
const PAPERS = { long: ["Long bond (8.5×13)", 612, 936], a4: ["A4", 595, 842], letter: ["Letter", 612, 792] };
const MARGIN = 36;

/* the flowchart with the print-only positions and sizes laid over it */
function printChart(chart) {
  const moved = chart.print.moved;
  const nodes = chart.nodes.map(n => ({ ...n, ...moved[n.id] }));
  const edges = chart.edges.map(edge => {
    const a = moved[edge.from], b = moved[edge.to];
    if (!edge.path || (!a && !b)) return { ...edge };
    const shift = id => {
      const was = chart.nodes.find(n => n.id === id), now = nodes.find(n => n.id === id);
      return [now.x - was.x, now.y - was.y, now.scale || 1];
    };
    const [ax, ay, as] = shift(edge.from), [bx, by, bs] = shift(edge.to);
    /* a hand-drawn line travels with its two ends; otherwise it is routed again */
    const together = ax === bx && ay === by && as === 1 && bs === 1;
    return { ...edge, path: together ? edge.path.map(([x, y]) => [x + ax, y + ay]) : null };
  });
  return { ...chart, nodes, edges };
}

const pageSize = print => {
  const [, w, h] = PAPERS[print.paper];
  return print.wide ? [h, w] : [w, h];
};
const centreOf = n => { const [w, h] = sizeOf(n); return [n.x + w / 2, n.y + h / 2]; };
const extent = nodes => ({
  x: Math.min(...nodes.map(n => n.x)), y: Math.min(...nodes.map(n => n.y)),
  r: Math.max(...nodes.map(n => n.x + sizeOf(n)[0])), b: Math.max(...nodes.map(n => n.y + sizeOf(n)[1])),
});

/* the parts no line joins to each other (they meet only through connector symbols), left to right */
function partsOf(chart) {
  const shapes = chart.nodes.filter(n => n.type !== "frame");
  const group = new Map(shapes.map(n => [n.id, n.id]));
  const root = id => group.get(id) === id ? id : root(group.get(id));
  chart.edges.forEach(e => { if (group.has(e.from) && group.has(e.to)) group.set(root(e.from), root(e.to)); });
  const all = Object.values(Object.groupBy(shapes, n => root(n.id)));
  const parts = all.filter(p => p.length > 1), loose = all.filter(p => p.length === 1).map(p => p[0]);
  if (!parts.length) return shapes.length ? [shapes] : [];
  /* a title or note with no line stays with the part nearest to it */
  loose.forEach(n => {
    const gap = part => Math.min(...part.map(m => Math.hypot(centreOf(m)[0] - centreOf(n)[0], centreOf(m)[1] - centreOf(n)[1])));
    parts.reduce((best, part) => gap(part) < gap(best) ? part : best).push(n);
  });
  return parts.sort((a, b) => extent(a).x - extent(b).x);
}

/* lines up centres that are nearly level and closes big gaps */
function lineUp(nodes, axis, edges) {
  const half = n => sizeOf(n)[axis] / 2;
  const lanes = [];
  [...nodes].sort((a, b) => centreOf(a)[axis] - centreOf(b)[axis]).forEach(n => {
    const c = centreOf(n)[axis];
    let lane = lanes[lanes.length - 1];
    if (!lane || c - lane.c > 30) lanes.push(lane = { c, half: 0, nodes: [] });
    lane.half = Math.max(lane.half, sizeOf(n)[axis] / 2);
    lane.nodes.push(n);
  });
  const out = new Map();
  let at = 0, prev = null;
  lanes.forEach(lane => {
    at = prev ? at + Math.min(lane.c - prev.c, prev.half + lane.half + 40) : lane.half;
    /* joined shapes that had room for a straight line keep it: 20 to leave one, 20 to enter the other */
    lane.nodes.forEach(n => edges.forEach(e => {
      const m = nodes.find(m => m.id !== n.id && out.has(m.id) && ((e.from === m.id && e.to === n.id) || (e.to === m.id && e.from === n.id)));
      if (!m) return;
      const room = half(m) + half(n) + 40;
      if (centreOf(n)[axis] - centreOf(m)[axis] >= room) at = Math.max(at, out.get(m.id) + half(m) + room);
    }));
    lane.nodes.forEach(n => out.set(n.id, at - half(n)));
    prev = lane;
  });
  return out;
}

const aligned = (nodes, edges) => {
  const xs = lineUp(nodes, 0, edges), ys = lineUp(nodes, 1, edges);
  return nodes.map(n => ({ ...n, x: xs.get(n.id), y: ys.get(n.id) }));
};

/* every way to cut the row of parts into "count" runs */
function splits(parts, count) {
  if (count === 1) return [[parts.flat()]];
  return parts.slice(0, parts.length - count + 1).flatMap((_, i) =>
    splits(parts.slice(i + 1), count - 1).map(rest => [parts.slice(0, i + 1).flat(), ...rest]));
}

/* puts what is on each page in the middle of that page; positions within a page stay as they are */
function centerPages(chart) {
  const print = chart.print, [W, H] = pageSize(print), { k } = print;
  const pages = Object.groupBy(printChart(chart).nodes, n => { const [x, y] = centreOf(n); return [Math.floor(x * k / W), Math.floor(y * k / H)].join(); });
  Object.entries(pages).forEach(([key, nodes]) => {
    const [i, j] = key.split(",").map(Number), b = extent(nodes);
    const dx = (i + .5) * W / k - (b.x + b.r) / 2, dy = (j + .5) * H / k - (b.y + b.b) / 2;
    nodes.forEach(n => { print.moved[n.id] = { ...print.moved[n.id], x: n.x + dx, y: n.y + dy }; });
  });
}

function arrange(chart) {
  const print = chart.print, [W, H] = pageSize(print), parts = partsOf(chart);
  print.pages = Math.max(1, Math.min(print.pages, parts.length));
  const scaleFor = nodes => { const b = extent(nodes); return Math.min((W - 2 * MARGIN) / (b.r - b.x), (H - 2 * MARGIN) / (b.b - b.y), 1); };
  /* keeps the split whose tightest page leaves the biggest symbols */
  const best = splits(parts, print.pages).map(split => {
    const pages = split.map(nodes => aligned(nodes, chart.edges));
    return { pages, k: Math.min(...pages.map(scaleFor)) };
  }).reduce((a, b) => b.k > a.k ? b : a);
  const k = best.k;
  Object.assign(print, { k, x: 0, y: 0, moved: {} });
  best.pages.forEach((nodes, i) => {
    const b = extent(nodes), dx = i * W / k + MARGIN / k - b.x, dy = MARGIN / k - b.y;
    nodes.forEach(n => { print.moved[n.id] = { x: n.x + dx, y: n.y + dy }; });
  });
  /* a section frame is redrawn around the shapes it held */
  chart.nodes.filter(n => n.type === "frame").forEach(f => {
    const held = chart.nodes.filter(n => {
      const [cx, cy] = centreOf(n);
      return n.type !== "frame" && cx > f.x && cx < f.x + f.w && cy > f.y && cy < f.y + f.h;
    }).map(n => ({ ...n, ...print.moved[n.id] }));
    if (!held.length) { print.moved[f.id] = { x: MARGIN / k, y: MARGIN / k }; return; }
    const b = extent(held);
    print.moved[f.id] = { x: b.x - 15, y: b.y - 45, w: b.r - b.x + 30, h: b.b - b.y + 60 };
  });
  centerPages(chart);
}

/* the layout a flowchart gets before the person has changed anything */
function firstLayout(chart) {
  chart.print = { paper: "long", wide: false, pages: 1 };
  arrange(chart);
}

/* each page as laid out, plus one picture of all of them; no guides or stamp */
function printFiles(chart, artwork) {
  if (!chart.print?.pages) firstLayout(chart);
  const laid = printChart(chart), { k } = chart.print, [W, H] = pageSize(chart.print);
  const cellOf = n => { const [w, h] = sizeOf(n); return [Math.floor((n.x + w / 2) * k / W), Math.floor((n.y + h / 2) * k / H)]; };
  const pages = [...new Set(laid.nodes.filter(n => n.type !== "frame").map(n => cellOf(n).join()))]
    .map(key => key.split(",").map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const { defs, content } = artwork(laid);
  const cut = (i, j, across, down) => {
    const w = across * W, h = down * H;
    const out = svgEl("svg", { xmlns: "http://www.w3.org/2000/svg", width: w, height: h, viewBox: `${i * W / k} ${j * H / k} ${w / k} ${h / k}` });
    out.append(defs.cloneNode(true), content.cloneNode(true));
    return { w, h, text: new XMLSerializer().serializeToString(out) };
  };
  const is = pages.map(p => p[0]), js = pages.map(p => p[1]), i = Math.min(...is), j = Math.min(...js);
  return { pages: pages.map(([a, b]) => cut(a, b, 1, 1)), whole: cut(i, j, Math.max(...is) - i + 1, Math.max(...js) - j + 1) };
}

/* artwork(layout) returns the drawn <g> and its <defs> */
function openPrintLayout({ chart, artwork, save, download }) {
  if (!chart.nodes.length) { alert("Add a symbol first."); throw new Error("Flowchart is empty."); }
  let editing = true, picked = new Set(), drag = null, art, outside = false;
  let view = null, selecting = false; // view: screen pixels per chart unit, and the top-left corner shown
  const past = [], touches = new Map();
  const paper = () => pageSize(chart.print);
  if (!chart.print?.pages) {
    firstLayout(chart);
    save();
  }

  const dialog = el("dialog", "print-lab"), bar = el("div", "print-bar"), tools = el("div", "print-bar print-panel");
  const badge = el("strong", "print-badge"), note = el("span", "print-note");
  badge.setAttribute("role", "status");
  const svg = svgEl("svg", { class: "print-page" });
  const button = (text, run, when, host = bar) => {
    const b = el("button", null, text);
    b.type = "button";
    b.onclick = run;
    b.dataset.when = when;
    host.appendChild(b);
    return b;
  };
  const change = run => { past.push(JSON.stringify(chart.print)); run(); save(); render(); };
  const realign = () => { arrange(chart); picked.clear(); view = null; };
  const choice = (key, name, entries) => {
    const box = el("select");
    box.setAttribute("aria-label", name);
    box.append(...entries.map(([value, text]) => new Option(text, value)));
    box.onchange = () => change(() => { chart.print[key] = key === "pages" ? Number(box.value) : box.value; realign(); });
    tools.appendChild(box);
    return box;
  };

  const top = el("div", "print-top"), dock = el("div", "print-dock");
  top.append(badge);
  const toggle = button("☰ Tools", () => { tools.hidden = !tools.hidden; render(); }, "edit");
  const count = choice("pages", "Number of pages", partsOf(chart).slice(0, 6).map((_, i) => [i + 1, i ? `${i + 1} pages` : "1 page"]));
  const sheet = choice("paper", "Paper size", Object.entries(PAPERS).map(([key, [name]]) => [key, name]));
  const match = () => { count.value = chart.print.pages; sheet.value = chart.print.paper; };
  match();
  button("Auto align", () => change(realign), "edit", tools);
  button("Center", () => change(() => { centerPages(chart); view = null; }), "edit", tools);
  button("Rotate page", () => change(() => { chart.print.wide = !chart.print.wide; realign(); }), "edit", tools);
  button("Undo", () => { if (past.length) { chart.print = JSON.parse(past.pop()); match(); save(); render(); } }, "edit", tools);
  const area = button("Select area", () => { selecting = !selecting; tools.hidden = true; render(); }, "edit", tools);
  button("Show pages", () => { view = wholeView(); tools.hidden = true; render(); }, "edit", tools);
  tools.hidden = true;
  const done = button("✓ Done", () => {
    if (outside) { note.textContent = "Move the red items inside a dashed border first."; return; }
    editing = false;
    tools.hidden = true;
    picked.clear();
    render();
  }, "edit");
  button("✎ Edit", () => { editing = true; render(); }, "ready");
  for (const type of ["pdf", "png", "svg"]) button(type.toUpperCase(), () => download(type, printFiles(chart, artwork)), "ready");
  const close = button("✕", () => dialog.close(), "always");
  close.setAttribute("aria-label", "Close");
  toggle.className = "print-yellow";
  done.className = "print-green";
  close.className = "print-pink";

  /* which page a shape sits on, and the pages that have something on them */
  const cellOf = n => {
    const [W, H] = paper(), { k } = chart.print, [w, h] = sizeOf(n);
    return [Math.floor((n.x + w / 2) * k / W), Math.floor((n.y + h / 2) * k / H)];
  };
  const cells = nodes => [...new Set(nodes.filter(n => n.type !== "frame").map(n => cellOf(n).join()))]
    .map(key => key.split(",").map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const inside = n => {
    const [W, H] = paper(), { k } = chart.print, [w, h] = sizeOf(n), [i, j] = cellOf(n), m = MARGIN - 1;
    return n.x * k >= i * W + m && n.y * k >= j * H + m && (n.x + w) * k <= (i + 1) * W - m && (n.y + h) * k <= (j + 1) * H - m;
  };
  /* the pages, with room left for the floating buttons */
  const wholeView = () => {
    const [W, H] = paper(), { k } = chart.print, list = cells(printChart(chart).nodes);
    const is = list.map(c => c[0]), js = list.map(c => c[1]);
    const x = Math.min(...is) * W / k, y = Math.min(...js) * H / k;
    const w = (Math.max(...is) + 1) * W / k - x, h = (Math.max(...js) + 1) * H / k - y;
    const s = Math.min((svg.clientWidth - 16) / w, (svg.clientHeight - 130) / h);
    return { s, x: x + (w - svg.clientWidth / s) / 2, y: y + (h - svg.clientHeight / s) / 2 };
  };
  /* cx, cy: the screen point inside the canvas that stays still */
  const zoom = (factor, cx, cy) => {
    const next = Math.min(4, Math.max(.05, view.s * factor));
    view = { s: next, x: view.x + cx / view.s - cx / next, y: view.y + cy / view.s - cy / next };
    render();
  };

  function render() {
    const laid = printChart(chart), { k } = chart.print, [W, H] = paper();
    art = artwork(laid);
    view ||= wholeView();
    area.setAttribute("aria-pressed", String(selecting));
    toggle.setAttribute("aria-expanded", String(!tools.hidden));
    outside = laid.nodes.some(n => n.type !== "frame" && !inside(n));
    svg.setAttribute("viewBox", `${view.x} ${view.y} ${svg.clientWidth / view.s} ${svg.clientHeight / view.s}`);
    svg.replaceChildren(art.defs);
    const pages = cells(laid.nodes);
    pages.forEach(([i, j], index) => {
      const x = i * W / k, y = j * H / k;
      svgEl("rect", { x, y, width: W / k, height: H / k, fill: "#fff", stroke: "#000", "stroke-width": 2 / view.s }, svg);
      if (!editing) return;
      svgEl("rect", { x: x + MARGIN / k, y: y + MARGIN / k, width: (W - 2 * MARGIN) / k, height: (H - 2 * MARGIN) / k, fill: "none", stroke: "#06c", "stroke-width": 1.5 / view.s, "stroke-dasharray": `${6 / view.s} ${4 / view.s}` }, svg);
      svgEl("text", { x: x + 8 / view.s, y: y + 16 / view.s, "font-size": 13 / view.s, fill: "#06c" }, svg).textContent = `Page ${index + 1} of ${pages.length}`;
    });
    svg.appendChild(art.content);
    if (editing) {
      for (const n of laid.nodes) {
        const [w, h] = sizeOf(n), bad = n.type !== "frame" && !inside(n);
        if (bad || picked.has(n.id)) svgEl("rect", { x: n.x, y: n.y, width: w, height: h, fill: "none", stroke: bad ? "#d00" : "#06c", "stroke-width": 2 / view.s, "pointer-events": "none" }, svg);
      }
      if (picked.size) {
        const b = bounds(laid.nodes.filter(n => picked.has(n.id)));
        svgEl("rect", { x: b.r - 12 / view.s, y: b.b - 12 / view.s, width: 24 / view.s, height: 24 / view.s, fill: "#06c", class: "print-grip" }, svg);
      }
    }
    badge.textContent = editing ? "✎ Edit mode" : "✔ Ready to download";
    dialog.classList.toggle("print-ready", !editing);
    bar.querySelectorAll("[data-when]").forEach(b => { b.hidden = b.dataset.when !== "always" && b.dataset.when !== (editing ? "edit" : "ready"); });
    note.textContent = outside ? "Red items are outside a page border." : `Text prints at about ${Math.round(14 * k * 10) / 10} pt`;
  }

  const bounds = nodes => ({
    x: Math.min(...nodes.map(n => n.x)), y: Math.min(...nodes.map(n => n.y)),
    r: Math.max(...nodes.map(n => n.x + sizeOf(n)[0])), b: Math.max(...nodes.map(n => n.y + sizeOf(n)[1])),
  });
  const point = e => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return [p.x, p.y];
  };
  /* a section frame takes along everything whose centre is inside it */
  const members = (frame, nodes) => nodes.filter(n => {
    const [w, h] = sizeOf(n), [fw, fh] = sizeOf(frame), cx = n.x + w / 2, cy = n.y + h / 2;
    return n === frame || (cx > frame.x && cx < frame.x + fw && cy > frame.y && cy < frame.y + fh);
  });

  svg.onpointerdown = e => {
    svg.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size > 1) { drag = null; return; }
    tools.hidden = true;
    const pan = () => { drag = { pan: true, x: e.clientX, y: e.clientY }; };
    if (!editing) return pan();
    const nodes = printChart(chart).nodes, from = point(e);
    const grip = e.target.classList.contains("print-grip");
    const id = Number(e.target.closest("[data-id]")?.dataset.id);
    const hit = nodes.find(n => n.id === id);
    if (!grip && !hit) {
      picked.clear();
      if (selecting) drag = { from, box: true }; else pan();
      render();
      return;
    }
    if (hit && !picked.has(hit.id)) picked = new Set((hit.type === "frame" ? members(hit, nodes) : [hit]).map(n => n.id));
    const items = nodes.filter(n => picked.has(n.id));
    drag = { from, grip, items, area: bounds(items), before: JSON.stringify(chart.print) };
    render();
  };
  const pinch = () => {
    const [a, b] = [...touches.values()], r = svg.getBoundingClientRect();
    return { x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top, gap: Math.hypot(a[0] - b[0], a[1] - b[1]) };
  };
  svg.onpointermove = e => {
    if (touches.size === 2 && touches.has(e.pointerId)) {
      const before = pinch();
      touches.set(e.pointerId, [e.clientX, e.clientY]);
      const after = pinch();
      view.x -= (after.x - before.x) / view.s;
      view.y -= (after.y - before.y) / view.s;
      zoom(after.gap / before.gap, after.x, after.y);
      return;
    }
    if (!drag) return;
    if (drag.pan) {
      view.x -= (e.clientX - drag.x) / view.s;
      view.y -= (e.clientY - drag.y) / view.s;
      Object.assign(drag, { x: e.clientX, y: e.clientY });
      render();
      return;
    }
    const [px, py] = point(e), [fx, fy] = drag.from;
    if (drag.box) {
      const l = Math.min(px, fx), t = Math.min(py, fy), r = Math.max(px, fx), b = Math.max(py, fy);
      picked = new Set(printChart(chart).nodes.filter(n => {
        const [w, h] = sizeOf(n);
        return n.x >= l && n.y >= t && n.x + w <= r && n.y + h <= b;
      }).map(n => n.id));
      render();
      svgEl("rect", { x: l, y: t, width: r - l, height: b - t, fill: "#06c2", stroke: "#06c" }, svg);
      return;
    }
    const { area } = drag;
    const f = drag.grip ? Math.max(.3, (area.r - area.x + px - fx) / (area.r - area.x)) : 1;
    const dx = drag.grip ? 0 : Math.round((px - fx) / 5) * 5, dy = drag.grip ? 0 : Math.round((py - fy) / 5) * 5;
    if (f === 1 && !dx && !dy) return;
    drag.items.forEach(n => {
      chart.print.moved[n.id] = { ...chart.print.moved[n.id], x: area.x + (n.x - area.x) * f + dx, y: area.y + (n.y - area.y) * f + dy, scale: (n.scale || 1) * f };
    });
    render();
  };
  svg.onpointerup = svg.onpointercancel = e => {
    touches.delete(e.pointerId);
    if (drag?.before && drag.before !== JSON.stringify(chart.print)) { past.push(drag.before); save(); }
    if (drag?.box) selecting = false;
    drag = null;
    render();
  };
  svg.addEventListener("wheel", e => {
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    zoom(Math.exp(-Math.max(-20, Math.min(20, e.deltaY)) * .01), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  dock.append(note, tools, bar);
  dialog.append(svg, top, dock);
  dialog.onclose = () => { document.body.classList.remove("flow-locked"); dialog.remove(); };
  document.body.classList.add("flow-locked"); // hides the page's own scrollbar behind the editor
  document.body.appendChild(dialog);
  dialog.showModal();
  render();
}