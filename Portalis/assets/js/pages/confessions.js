/*
 * Portalis | Anonymous confessions  (confessions.html)
 * Page script: confessions.js
 *
 * Write a confession and read the wall.
 *
 * Load order: this file runs after the scripts below (see confessions.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - assets/js/config.js
 *   - assets/js/core/common.js
 */

let ctx, confessions = [], activeFeeling = "all";
const $ = id => document.getElementById(id);
const EMOJI = { "in-love": "💕", happy: "😊", sad: "😢", anxious: "😰", grateful: "🙏", hopeful: "🌱", other: "💭" };
function feelingEmoji(feeling) { return EMOJI[feeling] || EMOJI.other; }
function setComposer(open) {
  $("composer").hidden = !open;
  $("composeToggle").setAttribute("aria-expanded", open ? "true" : "false");
  $("composerMsg").textContent = "";
  (open ? $("content") : $("composeToggle")).focus();
}
async function init() {
  ctx = await requireAuth(); if (!ctx) return;
  renderBar(ctx, "confessions");
  await load();
}
async function load() {
  const { data, error } = await sb.from("confessions").select("id,content,feeling,created_at").order("created_at", { ascending: false });
  if (error) { $("msg").className = "msg err"; $("msg").textContent = error.message; return; }
  confessions = data || [];
  renderFilters();
  renderFeed();
}
function renderFilters() {
  const box = $("confFilters");
  box.replaceChildren();
  const counts = {};
  confessions.forEach(c => { const k = c.feeling || "other"; counts[k] = (counts[k] || 0) + 1; });
  if (activeFeeling !== "all" && !counts[activeFeeling]) activeFeeling = "all";
  box.hidden = confessions.length < 2;
  [["all", "All", confessions.length]].concat(Object.keys(EMOJI).filter(k => counts[k]).map(k => [k, feelingEmoji(k) + " " + feelingLabel(k), counts[k]])).forEach(([key, label, count]) => {
    const chip = el("button", "conf-chip" + (key === "all" ? "" : " feeling-" + key) + (activeFeeling === key ? " on" : ""), label + " ");
    chip.type = "button";
    chip.append(el("b", "", String(count)));
    chip.onclick = () => { activeFeeling = key; renderFilters(); renderFeed(); };
    box.appendChild(chip);
  });
}
function renderFeed() {
  const feed = $("feed"); feed.innerHTML = "";
  if (!confessions.length) {
    const none = el("div", "conf-empty");
    none.append(el("span", "conf-empty-icon", "🤫"), el("strong", "", "No confessions yet"), el("span", "hint", "Be the first - press “Write a confession”."));
    feed.appendChild(none);
    return;
  }
  confessions.filter(item => activeFeeling === "all" || (item.feeling || "other") === activeFeeling).forEach(item => {
    const isLong = String(item.content || "").length > 220;
    const card = el("article", "confession-note feeling-" + (item.feeling || "other"));
    const head = el("div", "conf-head");
    head.append(el("span", "feeling-label", feelingEmoji(item.feeling) + " " + feelingLabel(item.feeling)), el("small", "", fmtDate(item.created_at)));
    card.append(head, el("p", "confession" + (isLong ? " confession-preview" : ""), isLong ? foldedPreview(item.content) : item.content));
    const foot = el("div", "conf-foot");
    if (isLong) {
      const more = el("button", "", "Read more");
      more.type = "button";
      more.onclick = () => openConfession(item);
      foot.appendChild(more);
    }
    if (ctx.role === "admin") {
      const remove = el("button", "conf-delete", "Delete");
      remove.type = "button";
      remove.onclick = async () => {
        if (!confirm("Delete this confession?")) return;
        const { error } = await sb.from("confessions").delete().eq("id", item.id);
        if (error) { $("msg").className = "msg err"; $("msg").textContent = error.message; }
        else load();
      };
      foot.appendChild(remove);
    }
    if (foot.childNodes.length) card.appendChild(foot);
    feed.appendChild(card);
  });
}
function foldedPreview(content) {
  const text = String(content || "").trim();
  if (text.length <= 220) return text;
  const clipped = text.slice(0, 220);
  const lastSpace = clipped.lastIndexOf(" ");
  return (lastSpace > 160 ? clipped.slice(0, lastSpace) : clipped).trim() + "...";
}
function openConfession(item) {
  const dialog = el("div", "modal-backdrop confession-modal-backdrop");
  const card = el("article", "modal-card confession-modal-note feeling-" + (item.feeling || "other"));
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-label", "Confession note");
  card.append(
    el("span", "feeling-label", feelingEmoji(item.feeling) + " " + feelingLabel(item.feeling)),
    el("p", "confession confession-modal-copy", item.content),
    el("small", "confession-modal-date", fmtDate(item.created_at))
  );
  const actions = el("div", "confession-modal-actions");
  if (ctx.role === "admin") {
    const remove = el("button", "danger small", "Delete");
    remove.type = "button";
    remove.onclick = async () => {
      if (!confirm("Delete this confession?")) return;
      const { error } = await sb.from("confessions").delete().eq("id", item.id);
      if (error) { $("msg").className = "msg err"; $("msg").textContent = error.message; return; }
      close();
      await load();
    };
    actions.appendChild(remove);
  }
  const closeButton = el("button", "ghost", "Close");
  closeButton.type = "button";
  actions.appendChild(closeButton);
  card.appendChild(actions);
  dialog.appendChild(card);

  const close = () => {
    dialog.remove();
    document.removeEventListener("keydown", onKey);
  };
  const onKey = event => { if (event.key === "Escape") close(); };
  closeButton.onclick = close;
  dialog.onclick = event => { if (event.target === dialog) close(); };
  document.addEventListener("keydown", onKey);
  document.body.appendChild(dialog);
  closeButton.focus();
}
function feelingLabel(feeling) {
  const labels = {
    "in-love": "In love", happy: "Happy", sad: "Sad",
    anxious: "Anxious", grateful: "Grateful", hopeful: "Hopeful", other: "Other"
  };
  return labels[feeling] || labels.other;
}
$("post").onclick = async () => {
  const content = $("content").value.trim();
  if (!content) { $("composerMsg").textContent = "Write a confession first."; return; }
  const { error } = await sb.from("confessions").insert({ content, feeling: $("feeling").value });
  if (error) { $("composerMsg").textContent = error.message; return; }
  $("content").value = ""; $("contentCount").textContent = "0"; $("msg").className = "msg ok"; $("msg").textContent = "Posted anonymously.";
  setComposer(false);
  await load();
};
$("composeToggle").onclick = () => setComposer($("composer").hidden);
$("composeCancel").onclick = () => setComposer(false);
$("composer").onclick = event => { if (event.target === $("composer")) setComposer(false); };
document.addEventListener("keydown", event => { if (event.key === "Escape" && !$("composer").hidden) setComposer(false); });
$("content").oninput = () => {
  const length = $("content").value.length;
  $("contentCount").textContent = String(length);
  $("contentCount").parentNode.classList.toggle("near", length > 1350);
};
document.querySelectorAll(".conf-feeling").forEach(button => {
  button.onclick = () => {
    $("feeling").value = button.dataset.feeling;
    // the popup header takes the colour of the chosen mood, like the posted note
    $("composeCard").className = "modal-card conf-composer feeling-" + button.dataset.feeling;
    document.querySelectorAll(".conf-feeling").forEach(b => { b.classList.toggle("on", b === button); b.setAttribute("aria-checked", b === button ? "true" : "false"); });
  };
});
init();