/*
 * Portalis | Memories  (memories.html)
 * Page script: memories.js
 *
 * Class photo memories: post a memory and browse the wall. Staff approve
 * waiting posts from the queue.
 *
 * Load order: this file runs after the scripts below (see memories.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - assets/js/config.js
 *   - assets/js/core/common.js
 */

const $ = id => document.getElementById(id);
const BUCKET = "memories";
let ctx, memories = [], urls = {}, chosen = [];
let memScope = "all";
function setComposer(open) {
  $("memComposer").hidden = !open;
  $("memCompose").setAttribute("aria-expanded", open ? "true" : "false");
  if (open) $("mTitle").focus();
}
function photoCount(m) { return 1 + (Array.isArray(m.extra_paths) ? m.extra_paths.length : 0); }
function monthTitle(iso) {
  const when = new Date(iso);
  return isNaN(when) ? "Earlier" : when.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}
const MAX_PHOTOS = 10;

function message(text, bad) { $("msg").className = "msg" + (bad ? " err" : " ok"); $("msg").textContent = text; }
function friendly(error) {
  const text = (error && error.message) || String(error);
  if (/get_memories|memories|schema cache|does not exist|Bucket/i.test(text)) {
    return "Memories is not set up yet. Run migration_memories_and_updates.sql in the Supabase SQL Editor, then refresh. (" + text + ")";
  }
  return text;
}

let reactionsByMemory = {}, reactionsError = null;

/* who is reacting (the uploader can react to their own post too) */
function myReactor() {
  return { id: ctx.user.id, name: ctx.profile.full_name || "You", nickname: nickCache[ctx.user.id] || "" };
}

async function loadReactions() {
  reactionsByMemory = {};
  const { data, error } = await sb.rpc("get_memory_reactions");
  reactionsError = error || null;
  (data || []).forEach(r => { (reactionsByMemory[r.memory_id] = reactionsByMemory[r.memory_id] || []).push(r); });
}

async function init() {
  ctx = await requireAuth(); if (!ctx) return;
  renderBar(ctx, "memories");
  await load();
}

async function load() {
  const { data, error } = await sb.rpc("get_memories");
  if (error) { message(friendly(error), true); return; }
  memories = data || [];
  await attachExtraPhotos();
  await loadReactions();
  memories.forEach(m => { if (m.nickname) nickCache[m.user_id] = m.nickname.toLowerCase(); });
  urls = {};
  const paths = memories.flatMap(m => [m.image_path].concat(m.extra_paths || []));
  let blocked = 0;
  if (paths.length) {
    const signed = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600);
    (signed.data || []).forEach(item => { if (item.signedUrl) urls[item.path] = item.signedUrl; });
    blocked = paths.filter(p => !urls[p]).length;
  }
  render();
  if (blocked) message(blocked + " photo(s) could not be opened. In Supabase > SQL Editor, run migration_memories_multi_photos.sql again, then refresh.", true);
  else if (reactionsError && ctx.isAdmin) message(friendlyReactionError(reactionsError), true);
}

/* get_memories() in the database may be an older copy that does not return extra_paths,
   so read the extra photos straight from the memories table when they are missing. */
async function attachExtraPhotos() {
  const stale = memories.filter(m => !Array.isArray(m.extra_paths));
  if (!stale.length) return;
  const { data, error } = await sb.from("memories").select("id, extra_paths").in("id", stale.map(m => m.id));
  if (error || !data) return;
  const byId = {};
  data.forEach(r => { byId[r.id] = Array.isArray(r.extra_paths) ? r.extra_paths : []; });
  stale.forEach(m => { m.extra_paths = byId[m.id] || []; });
}

function friendlyPhotos(error) {
  const text = (error && error.message) || String(error);
  if (/extra_paths/i.test(text)) return "Multiple photos are not set up yet. Run migration_memories_multi_photos.sql in the Supabase SQL Editor, then refresh. (" + text + ")";
  return friendly(error);
}

function authorLine(m) {
  const line = el("div", "memory-meta");
  line.appendChild(staffAuthorName(m.author_name, "", m.user_id));
  line.appendChild(el("small", "memory-date", fmtDate(m.created_at)));
  return line;
}

/* One photo, or a swipeable row of photos (scroll sideways, arrows, or dots). */
function photoSlider(m, onOpen, startIndex) {
  const paths = [m.image_path].concat(m.extra_paths || []);
  const box = el("div", "photo-slider" + (paths.length > 1 ? " multi" : ""));
  const track = el("div", "photo-track");
  paths.forEach((path, i) => {
    const slide = el("div", "photo-slide");
    const img = el("img", "memory-img");
    img.alt = m.title + (paths.length > 1 ? " (" + (i + 1) + " of " + paths.length + ")" : "");
    img.loading = "eager";
    img.decoding = "async";
    if (urls[path]) img.src = urls[path];
    else {
      slide.classList.add("memory-missing");
      const gone = el("span", "", "Photo unavailable");
      gone.style.cssText = "align-self:center;padding:12px;font-size:14px;line-height:1.4;";
      slide.appendChild(gone);
    }
    if (onOpen) { img.classList.add("zoomable"); img.onclick = () => onOpen(i); }
    img.addEventListener("load", () => { if (typeof box.fit === "function") box.fit(); });
    slide.appendChild(img);
    track.appendChild(slide);
  });
  box.appendChild(track);
  if (paths.length < 2) return box;

  let index = 0;
  const counter = el("span", "photo-count", "1 / " + paths.length);
  const dots = el("div", "photo-dots");
  const dotNodes = paths.map((_, i) => {
    const d = el("button", "photo-dot");
    d.type = "button";
    d.setAttribute("aria-label", "Photo " + (i + 1));
    d.onclick = () => go(i);
    dots.appendChild(d);
    return d;
  });
  const prev = el("button", "photo-arrow photo-prev", "\u2039");
  prev.type = "button";
  prev.setAttribute("aria-label", "Previous photo");
  prev.onclick = () => go(index - 1);
  const next = el("button", "photo-arrow photo-next", "\u203a");
  next.type = "button";
  next.setAttribute("aria-label", "Next photo");
  next.onclick = () => go(index + 1);
  box.append(prev, next, counter, dots);

  function fit() {
    const img = track.children[index] && track.children[index].querySelector("img");
    if (img && img.clientHeight) track.style.height = img.clientHeight + "px";
  }
  box.fit = () => fit();
  function paint() {
    counter.textContent = (index + 1) + " / " + paths.length;
    dotNodes.forEach((d, i) => d.classList.toggle("on", i === index));
    prev.disabled = index === 0;
    next.disabled = index === paths.length - 1;
    fit();
  }
  function go(i, instant) {
    i = Math.max(0, Math.min(paths.length - 1, i));
    track.scrollTo({ left: i * track.clientWidth, behavior: instant ? "auto" : "smooth" });
    index = i;
    paint();
  }
  let settle = 0;
  track.addEventListener("scroll", () => {
    clearTimeout(settle);
    settle = setTimeout(() => {
      const i = Math.round(track.scrollLeft / Math.max(track.clientWidth, 1));
      if (i !== index) { index = i; paint(); }
    }, 80);
  }, { passive: true });
  window.addEventListener("resize", () => { fit(); });
  requestAnimationFrame(() => { if (startIndex) go(startIndex, true); else paint(); });
  return box;
}

function card(m) {
  const article = el("article", "memory-card" + (m.status === "pending" ? " memory-pending" : ""));
  article.appendChild(photoSlider(m, index => openPhoto(m, index), 0));

  const body = el("div", "memory-body");
  body.appendChild(el("h4", "memory-title", m.title));
  body.appendChild(authorLine(m));
  if (m.status === "approved" && !reactionsError) {
    body.appendChild(createReactions({
      table: "memory_reactions", idColumn: "memory_id", targetId: m.id,
      reactions: reactionsByMemory[m.id] || [], me: myReactor(), names: true,
      fetchFresh: async () => {
        const r = await sb.rpc("get_memory_reactions");
        return r.error ? null : (r.data || []).filter(x => x.memory_id === m.id);
      }
    }));
  }

  const actions = el("div", "memory-actions");
  if (m.status === "pending") {
    body.appendChild(el("span", "memory-tag", ctx.isAdmin && m.user_id !== ctx.user.id ? "Needs your approval" : "Waiting for approval"));
    if (ctx.isAdmin) {
      const ok = el("button", "small", "Approve");
      ok.type = "button";
      ok.onclick = async () => {
        const { error } = await sb.from("memories").update({ status: "approved" }).eq("id", m.id);
        if (error) { message(friendly(error), true); return; }
        message("Memory approved.", false);
        await load();
      };
      actions.appendChild(ok);
    }
    if (m.user_id === ctx.user.id) actions.appendChild(editButton(m));
    const reject = el("button", "ghost small", ctx.isAdmin && m.user_id !== ctx.user.id ? "Reject" : "Cancel post");
    reject.type = "button";
    reject.onclick = () => removeMemory(m, true);
    actions.appendChild(reject);
  } else if (ctx.isAdmin || m.user_id === ctx.user.id) {
    if (m.user_id === ctx.user.id) actions.appendChild(editButton(m));
    const del = el("button", "ghost small", "Delete");
    del.type = "button";
    del.onclick = () => removeMemory(m, false);
    actions.appendChild(del);
  }
  if (actions.children.length) body.appendChild(actions);
  article.appendChild(body);
  if (m.status === "approved") commentsPanel(m)(article);
  return article;
}

/* ---------- sliding comments (same behaviour as the notes board) ---------- */
function commentsPanel(m) {
  return function (cardNode) {
    const wrap = el("div", "comments");
    wrap.setAttribute("aria-expanded", "false");
    const label = () => "Comments (" + (m.comment_count || 0) + ")";
    const toggle = el("button", "ghost small", label());
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "false");
    const body = el("div", "cbody");
    body.style.display = "none";
    const list = el("div", "clist");
    const viewport = el("div", "comment-viewport");
    viewport.appendChild(list);
    const navigation = el("div", "comment-navigation");
    const previous = el("button", "ghost comment-arrow", "\u2190");
    previous.type = "button";
    previous.setAttribute("aria-label", "Previous comment");
    const position = el("span", "comment-position");
    const next = el("button", "ghost comment-arrow", "\u2192");
    next.type = "button";
    next.setAttribute("aria-label", "Next comment");
    navigation.append(previous, position, next);
    navigation.hidden = true;
    const header = el("div", "comments-header");
    const row = el("div", "addsub");
    const inp = el("input", "mini");
    inp.placeholder = "Write a comment...";
    inp.maxLength = 500;
    const post = el("button", "plus", "Post");
    post.type = "button";
    post.style.fontSize = "18px";
    const note = el("p", "hint memory-comment-note", "");
    let current = 0, timer = null, hovering = false;

    function stop() { if (timer !== null) { window.clearInterval(timer); timer = null; } }
    function closePanel() {
      body.style.display = "none";
      toggle.setAttribute("aria-expanded", "false");
      wrap.setAttribute("aria-expanded", "false");
      navigation.hidden = true;
      stop();
    }
    wrap.closePanel = closePanel;
    function show(index) {
      const total = list.children.length;
      if (!total) return;
      current = (index + total) % total;
      list.style.transform = "translateX(-" + current * 100 + "%)";
      position.textContent = (current + 1) + " / " + total;
    }
    function start() {
      stop();
      if (list.children.length > 1) {
        timer = window.setInterval(() => {
          if (!wrap.isConnected || body.style.display === "none") { closePanel(); return; }
          if (hovering || reactionPickerOpen() || wrap.contains(document.activeElement) && document.activeElement.tagName === "INPUT") return;
          show(current + 1);
        }, 10000);
      }
    }
    wrap.addEventListener("mouseenter", () => { hovering = true; });
    wrap.addEventListener("mouseleave", () => { hovering = false; });

    async function loadComments() {
      stop();
      const { data, error } = await sb.rpc("get_memory_comments", { p_memory_id: m.id });
      list.innerHTML = "";
      if (error) { list.textContent = friendly(error); navigation.hidden = true; return; }
      if (body.style.display === "none") return;
      (data || []).forEach(c => { if (c.nickname) nickCache[c.user_id] = c.nickname.toLowerCase(); });
      m.comment_count = data.filter(c => c.status === "approved").length;
      m.pending_comment_count = data.filter(c => c.status === "pending").length;
      toggle.textContent = label();
      current = 0;
      if (!data.length) {
        list.appendChild(el("p", "hint comment-empty", "No comments yet. Be the first!"));
        navigation.hidden = true;
      }
      const approvedIds = data.filter(c => c.status === "approved").map(c => c.id);
      const commentReactions = {};
      let commentReactionsOk = false;
      if (approvedIds.length) {
        const rr = await sb.rpc("get_memory_comment_reactions", { p_comment_ids: approvedIds });
        if (!rr.error) {
          commentReactionsOk = true;
          (rr.data || []).forEach(x => { (commentReactions[x.comment_id] = commentReactions[x.comment_id] || []).push(x); });
        }
      }
      data.forEach(c => {
        const slide = el("div", "comment-slide");
        const d = el("div", "comment");
        const h = el("div", "chead");
        h.appendChild(staffAuthorName(c.author_name || "user", "", c.user_id));
        h.appendChild(el("small", "", fmtDate(c.created_at)));
        if (ctx.isAdmin || c.user_id === ctx.user.id) {
          const x = el("button", "x", "\u00d7");
          x.type = "button";
          x.title = "Delete comment";
          x.onclick = async () => {
            if (!confirm("Remove this comment?")) return;
            const { error: e } = await sb.from("memory_comments").delete().eq("id", c.id);
            if (e) alert(friendly(e)); else loadComments();
          };
          h.appendChild(x);
        }
        d.appendChild(h);
        d.appendChild(el("div", "ctext", c.body));
        if (commentReactionsOk) {
          d.appendChild(createReactions({
            table: "memory_comment_reactions", idColumn: "comment_id", targetId: c.id,
            reactions: commentReactions[c.id] || [], me: myReactor(), names: false, compact: true
          }));
        }
        slide.appendChild(d);
        list.appendChild(slide);
      });
      navigation.hidden = data.length < 2;
      show(0);
      start();
    }

    async function add() {
      const t = inp.value.trim();
      if (!t) return;
      post.disabled = true;
      const { error } = await sb.from("memory_comments").insert({ memory_id: m.id, body: t });
      post.disabled = false;
      if (error) { alert(friendly(error)); return; }
      inp.value = "";
      loadComments();
    }

    toggle.onclick = event => {
      event.stopPropagation();
      const open = toggle.getAttribute("aria-expanded") !== "true";
      if (open) {
        document.querySelectorAll(".comments[aria-expanded='true']").forEach(panel => { if (panel !== wrap && panel.closePanel) panel.closePanel(); });
        body.style.display = "block";
        toggle.setAttribute("aria-expanded", "true");
        wrap.setAttribute("aria-expanded", "true");
        loadComments();
      } else {
        closePanel();
      }
    };
    previous.onclick = event => { event.stopPropagation(); show(current - 1); start(); };
    next.onclick = event => { event.stopPropagation(); show(current + 1); start(); };
    post.onclick = add;
    inp.addEventListener("keydown", e => { if (e.key === "Enter") add(); });
    row.append(inp, post);
    header.append(toggle, navigation);
    body.append(viewport, row, note);
    wrap.append(header, body);
    cardNode.appendChild(wrap);
  };
}

function render() {
  const pending = memories.filter(m => m.status === "pending");
  const approved = memories.filter(m => m.status === "approved").sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const queueBox = $("queueBox");
  queueBox.style.display = pending.length ? "block" : "none";
  $("queueTitle").textContent = ctx.isAdmin ? "Waiting for approval (" + pending.length + ")" : "Your posts waiting for approval";
  $("queue").replaceChildren(...pending.map(card));

  const query = $("memSearch").value.trim().toLowerCase();
  const shown = approved.filter(m =>
    (memScope === "all" || m.user_id === ctx.user.id) &&
    (!query || (String(m.title || "") + " " + String(m.author_name || "")).toLowerCase().includes(query)));
  const groups = [];
  const byMonth = {};
  shown.forEach(m => {
    const title = monthTitle(m.created_at);
    if (!byMonth[title]) {
      const section = el("section", "mem-month");
      const head = el("h3", "mem-month-title", title);
      const grid = el("div", "memory-grid");
      section.append(head, grid);
      byMonth[title] = { section, grid, head, count: 0 };
      groups.push(byMonth[title]);
    }
    byMonth[title].grid.appendChild(card(m));
    byMonth[title].count++;
  });
  groups.forEach(g => g.head.appendChild(el("span", "mem-month-count", g.count + (g.count === 1 ? " memory" : " memories"))));
  $("feed").replaceChildren(...groups.map(g => g.section));

  const photos = approved.reduce((sum, m) => sum + photoCount(m), 0);
  $("memSummary").textContent = approved.length
    ? approved.length + (approved.length === 1 ? " memory" : " memories") + " · " + photos + (photos === 1 ? " photo" : " photos") + " of our class moments"
    : "Photos of our class moments.";
  $("memToolbar").hidden = !approved.length;
  $("memCount").textContent = approved.length && shown.length !== approved.length ? "Showing " + shown.length + " of " + approved.length : "";
  $("memNoMatch").hidden = !approved.length || shown.length > 0;
  $("empty").style.display = approved.length ? "none" : "block";
}

async function removeMemory(m, isReject) {
  const ask = isReject ? "Remove this pending photo?" : "Delete this memory and all of its comments? This cannot be undone.";
  if (!confirm(ask)) return;
  const { error } = await sb.from("memories").delete().eq("id", m.id);
  if (error) { message(friendly(error), true); return; }
  await sb.storage.from(BUCKET).remove([m.image_path].concat(m.extra_paths || []));
  message(isReject ? "Photo removed." : "Memory deleted.", false);
  await load();
}

/* ---------- photo picking and compression ---------- */
function renderPreviews() {
  const box = $("mPreviews");
  box.replaceChildren();
  box.hidden = !chosen.length;
  $("mFile").textContent = chosen.length ? chosen.length + (chosen.length === 1 ? " photo chosen" : " photos chosen") + " (up to " + MAX_PHOTOS + ")" : "No photos chosen (up to " + MAX_PHOTOS + ")";
  chosen.forEach((item, i) => {
    const cell = el("div", "memory-prev-item");
    const img = el("img", "");
    img.src = item.url;
    img.alt = "Photo " + (i + 1);
    const x = el("button", "memory-prev-x", "\u00d7");
    x.type = "button";
    x.title = "Remove this photo";
    x.onclick = () => { URL.revokeObjectURL(item.url); chosen.splice(i, 1); renderPreviews(); };
    cell.append(img, x);
    if (i === 0 && chosen.length > 1) cell.appendChild(el("span", "memory-prev-cover", "cover"));
    box.appendChild(cell);
  });
}

$("mPhoto").onchange = () => {
  const files = Array.from($("mPhoto").files || []);
  $("mPhoto").value = "";
  let skipped = 0;
  files.forEach(file => {
    if (!file.type.startsWith("image/") || file.size > 25 * 1024 * 1024 || chosen.length >= MAX_PHOTOS) { skipped++; return; }
    chosen.push({ file, url: URL.createObjectURL(file) });
  });
  renderPreviews();
  message(skipped ? skipped + " file(s) skipped: images only, under 25 MB each, up to " + MAX_PHOTOS + " photos." : "", !!skipped);
};

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That image could not be read.")); };
    img.src = url;
  });
}

async function prepareImage(file) {
  if (file.type === "image/gif" && file.size <= 5 * 1024 * 1024) return { blob: file, ext: "gif", type: "image/gif" };
  const img = await loadImage(file);
  const max = 1600;
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("That image could not be processed.");
  if (blob.size > 5 * 1024 * 1024) throw new Error("That image is still too large after shrinking.");
  return { blob, ext: "jpg", type: "image/jpeg" };
}

$("mPost").onclick = async () => {
  const title = $("mTitle").value.trim();
  if (!title) { message("Add a title first.", true); return; }
  if (!chosen.length) { message("Choose at least one photo first.", true); return; }
  const button = $("mPost");
  button.disabled = true;
  const uploaded = [];
  try {
    for (let i = 0; i < chosen.length; i++) {
      message("Uploading photo " + (i + 1) + " of " + chosen.length + "...", false);
      const image = await prepareImage(chosen[i].file);
      const path = ctx.user.id + "/" + Date.now() + "-" + i + "-" + Math.random().toString(36).slice(2, 8) + "." + image.ext;
      const up = await sb.storage.from(BUCKET).upload(path, image.blob, { contentType: image.type, upsert: false });
      if (up.error) throw up.error;
      uploaded.push(path);
    }
    const row = { title, image_path: uploaded[0] };
    if (uploaded.length > 1) row.extra_paths = uploaded.slice(1);
    const { error } = await sb.from("memories").insert(row);
    if (error) throw error;
    $("mTitle").value = "";
    chosen.forEach(item => URL.revokeObjectURL(item.url));
    chosen = [];
    renderPreviews();
    message(ctx.isAdmin ? "Memory posted." : "Thanks! Your memory will appear after an admin or officer approves it.", false);
    setComposer(false);
    await load();
  } catch (error) {
    if (uploaded.length) await sb.storage.from(BUCKET).remove(uploaded);
    message(friendlyPhotos(error), true);
  } finally {
    button.disabled = false;
  }
};

$("memCompose").onclick = () => setComposer($("memComposer").hidden);
$("memCancel").onclick = () => setComposer(false);
$("memSearch").oninput = render;
$("memChips").onclick = event => {
  const chip = event.target.closest(".mem-chip");
  if (!chip) return;
  memScope = chip.dataset.scope;
  document.querySelectorAll("#memChips .mem-chip").forEach(c => c.classList.toggle("on", c === chip));
  render();
};
["dragenter", "dragover"].forEach(type => $("memDrop").addEventListener(type, event => { event.preventDefault(); $("memDrop").classList.add("dragging"); }));
["dragleave", "drop"].forEach(type => $("memDrop").addEventListener(type, event => { event.preventDefault(); $("memDrop").classList.remove("dragging"); }));
$("memDrop").addEventListener("drop", event => {
  const dropped = event.dataTransfer && event.dataTransfer.files;
  if (!dropped || !dropped.length) return;
  try { $("mPhoto").files = dropped; $("mPhoto").onchange(); } catch (_) { message("Drag and drop is not supported here. Use Choose photos instead.", true); }
});

/* ---------- full-size photo viewer with zoom ---------- */
function openPhoto(m, startIndex) {
  const paths = [m.image_path].concat(m.extra_paths || []);
  let index = Math.max(0, Math.min(startIndex || 0, paths.length - 1));
  if (!urls[paths[index]]) return;
  const MAX_ZOOM = 5;
  let scale = 1, x = 0, y = 0;

  const dialog = el("div", "modal-backdrop");
  const box = el("div", "modal-card memory-modal memory-zoom");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", m.title);
  const stage = el("div", "zoom-stage");
  const img = el("img", "zoom-img");
  img.draggable = false;
  stage.appendChild(img);
  const counter = el("p", "hint zoom-count");
  const bar = el("div", "zoom-bar");
  const tools = (label, aria, onClick) => {
    const b = el("button", "ghost small", label);
    b.type = "button";
    b.setAttribute("aria-label", aria);
    b.onclick = onClick;
    return b;
  };

  function apply() {
    const maxX = (scale - 1) * stage.clientWidth / 2;
    const maxY = (scale - 1) * stage.clientHeight / 2;
    x = Math.max(-maxX, Math.min(maxX, x));
    y = Math.max(-maxY, Math.min(maxY, y));
    img.style.transform = "translate(" + x + "px," + y + "px) scale(" + scale + ")";
    stage.classList.toggle("zoomed", scale > 1);
    resetBtn.textContent = Math.round(scale * 100) + "%";
  }
  function zoomAt(next, cx, cy) {
    next = Math.max(1, Math.min(MAX_ZOOM, next));
    const r = stage.getBoundingClientRect();
    const px = cx - r.left - r.width / 2, py = cy - r.top - r.height / 2;
    x = px - (px - x) * next / scale;
    y = py - (py - y) * next / scale;
    scale = next;
    if (scale === 1) { x = 0; y = 0; }
    apply();
  }
  function zoomCenter(next) {
    const r = stage.getBoundingClientRect();
    zoomAt(next, r.left + r.width / 2, r.top + r.height / 2);
  }
  function show(i) {
    index = Math.max(0, Math.min(paths.length - 1, i));
    scale = 1; x = 0; y = 0;
    img.src = urls[paths[index]] || "";
    img.alt = m.title + (paths.length > 1 ? " (" + (index + 1) + " of " + paths.length + ")" : "");
    counter.textContent = paths.length > 1 ? (index + 1) + " / " + paths.length : "";
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === paths.length - 1;
    apply();
  }

  const prevBtn = tools("\u2039", "Previous photo", () => show(index - 1));
  const nextBtn = tools("\u203a", "Next photo", () => show(index + 1));
  const resetBtn = tools("100%", "Reset zoom", () => zoomCenter(1));
  const outBtn = tools("\u2212", "Zoom out", () => zoomCenter(scale / 1.5));
  const inBtn = tools("+", "Zoom in", () => zoomCenter(scale * 1.5));
  const closeBtn = el("button", "small", "Close");
  closeBtn.type = "button";
  if (paths.length > 1) bar.appendChild(prevBtn);
  bar.append(outBtn, resetBtn, inBtn);
  if (paths.length > 1) bar.appendChild(nextBtn);
  bar.appendChild(closeBtn);

  /* mouse wheel, drag to move, pinch with two fingers, double-click or double-tap */
  const pointers = new Map();
  let pinchStart = 0, tapAt = 0, travel = 0;
  const spread = () => { const [a, b] = Array.from(pointers.values()); return Math.hypot(a.x - b.x, a.y - b.y); };
  stage.addEventListener("wheel", e => {
    e.preventDefault();
    zoomAt(scale * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY);
  }, { passive: false });
  stage.addEventListener("pointerdown", e => {
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) travel = 0;
    if (pointers.size === 2) pinchStart = spread();
  });
  stage.addEventListener("pointermove", e => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    travel += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 2) {
      const d = spread();
      const [a, b] = Array.from(pointers.values());
      if (pinchStart) zoomAt(scale * d / pinchStart, (a.x + b.x) / 2, (a.y + b.y) / 2);
      pinchStart = d;
    } else if (scale > 1) {
      x += dx; y += dy;
      apply();
    }
  });
  const release = e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    pinchStart = 0;
    if (e.type !== "pointerup" || pointers.size || travel > 8) return;
    const now = Date.now();
    if (now - tapAt < 300) {
      tapAt = 0;
      if (scale > 1) zoomCenter(1); else zoomAt(2.5, e.clientX, e.clientY);
    } else tapAt = now;
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);

  const close = () => { dialog.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = e => {
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") show(index - 1);
    else if (e.key === "ArrowRight") show(index + 1);
    else if (e.key === "+" || e.key === "=") zoomCenter(scale * 1.5);
    else if (e.key === "-") zoomCenter(scale / 1.5);
  };
  document.addEventListener("keydown", onKey);
  dialog.onclick = e => { if (e.target === dialog) close(); };
  closeBtn.onclick = close;

  box.append(stage, counter, el("h3", "memory-title", m.title), bar, el("p", "hint zoom-hint", "Scroll, pinch, or double-tap the photo to zoom. Drag to move around."));
  dialog.appendChild(box);
  document.body.appendChild(dialog);
  show(index);
  closeBtn.focus();
}

/* ---------- edit your own memory ---------- */
function editButton(m) {
  const b = el("button", "ghost small", "Edit");
  b.type = "button";
  b.onclick = () => openEdit(m);
  return b;
}

function friendlyEdit(error) {
  const text = (error && error.message) || String(error);
  if (/update_my_memory|schema cache|could not find the function/i.test(text)) {
    return "Editing is not set up yet. Run migration_memory_owner_edit.sql in the Supabase SQL Editor, then refresh. (" + text + ")";
  }
  return friendlyPhotos(error);
}

function openEdit(m) {
  const original = [m.image_path].concat(m.extra_paths || []);
  const kept = original.slice();
  const added = [];
  const dialog = el("div", "modal-backdrop edit-note-backdrop");
  const box = el("div", "modal-card memory-modal memory-edit");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Edit memory");

  const titleLabel = el("label", "", "Title");
  titleLabel.htmlFor = "eTitle";
  const titleInput = el("input", "");
  titleInput.id = "eTitle";
  titleInput.maxLength = 80;
  titleInput.value = m.title;
  const photoLabel = el("p", "memory-photo-label", "Photos");
  const previews = el("div", "memory-previews");
  const row = el("div", "file-row");
  const fileInput = el("input", "file-input");
  fileInput.id = "ePhoto";
  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.multiple = true;
  const fileBtn = el("label", "file-btn", "Add photos");
  fileBtn.htmlFor = "ePhoto";
  row.append(fileInput, fileBtn);
  const note = el("p", "msg");
  note.setAttribute("role", "status");
  const say = (text, bad) => { note.className = "msg" + (bad ? " err" : " ok"); note.textContent = text; };
  const actions = el("div", "mem-composer-actions");
  const save = el("button", "", "Save changes");
  save.type = "button";
  const cancel = el("button", "ghost", "Cancel");
  cancel.type = "button";
  actions.append(save, cancel);

  function paintEdit() {
    previews.replaceChildren();
    const total = kept.length + added.length;
    const cell = (src, alt, onRemove) => {
      const item = el("div", "memory-prev-item");
      const pic = el("img", "");
      pic.src = src;
      pic.alt = alt;
      const x = el("button", "memory-prev-x", "\u00d7");
      x.type = "button";
      x.title = "Remove this photo";
      x.onclick = () => {
        if (kept.length + added.length <= 1) { say("A memory needs at least one photo.", true); return; }
        onRemove();
        paintEdit();
      };
      item.append(pic, x);
      if (previews.children.length === 0 && total > 1) item.appendChild(el("span", "memory-prev-cover", "cover"));
      previews.appendChild(item);
    };
    kept.forEach((path, i) => cell(urls[path] || "", "Photo " + (i + 1), () => kept.splice(i, 1)));
    added.forEach((item, i) => cell(item.url, "New photo " + (i + 1), () => { URL.revokeObjectURL(item.url); added.splice(i, 1); }));
  }

  fileInput.onchange = () => {
    const files = Array.from(fileInput.files || []);
    fileInput.value = "";
    let skipped = 0;
    files.forEach(file => {
      if (!file.type.startsWith("image/") || file.size > 25 * 1024 * 1024 || kept.length + added.length >= MAX_PHOTOS) { skipped++; return; }
      added.push({ file, url: URL.createObjectURL(file) });
    });
    paintEdit();
    say(skipped ? skipped + " file(s) skipped: images only, under 25 MB each, up to " + MAX_PHOTOS + " photos." : "", !!skipped);
  };

  const close = () => {
    added.forEach(item => URL.revokeObjectURL(item.url));
    dialog.remove();
    document.removeEventListener("keydown", onKey);
  };
  const onKey = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  cancel.onclick = close;

  save.onclick = async () => {
    const title = titleInput.value.trim();
    if (!title) { say("Add a title first.", true); return; }
    if (title === m.title && !added.length && kept.length === original.length) { close(); return; }
    save.disabled = true;
    const uploaded = [];
    try {
      for (let i = 0; i < added.length; i++) {
        say("Uploading photo " + (i + 1) + " of " + added.length + "...", false);
        const image = await prepareImage(added[i].file);
        const path = ctx.user.id + "/" + Date.now() + "-" + i + "-" + Math.random().toString(36).slice(2, 8) + "." + image.ext;
        const up = await sb.storage.from(BUCKET).upload(path, image.blob, { contentType: image.type, upsert: false });
        if (up.error) throw up.error;
        uploaded.push(path);
      }
      const all = kept.concat(uploaded);
      const { error } = await sb.rpc("update_my_memory", { p_id: m.id, p_title: title, p_image_path: all[0], p_extra_paths: all.slice(1) });
      if (error) throw error;
      const removed = original.filter(p => !kept.includes(p));
      if (removed.length) await sb.storage.from(BUCKET).remove(removed);
      close();
      message(ctx.isAdmin ? "Memory updated." : "Saved. An admin or officer will check your changes before the class sees them again.", false);
      await load();
    } catch (error) {
      if (uploaded.length) await sb.storage.from(BUCKET).remove(uploaded);
      say(friendlyEdit(error), true);
    } finally {
      save.disabled = false;
    }
  };

  box.append(el("h3", "", "Edit memory"), titleLabel, titleInput, photoLabel, previews, row);
  if (!ctx.isAdmin) box.appendChild(el("p", "hint memory-approval", "After you save, an admin or officer checks your changes again before the class can see this memory."));
  box.append(note, actions);
  dialog.appendChild(box);
  document.body.appendChild(dialog);
  paintEdit();
  titleInput.focus();
}

init();
