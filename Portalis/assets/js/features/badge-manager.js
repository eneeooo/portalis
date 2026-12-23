/*
 * Portalis | Badge manager (shared by admin.html and officer.html)
 *
 * createBadgeManager(options) builds the badge screen: a form to make or edit a
 * badge on the left, and one card per badge on the right showing who has it,
 * with a way to give it or take it back. Badges show on the student's profile card.
 *
 * options.panel      element that holds the New / Edit badge form
 * options.grid       element that holds the badge cards
 * options.awardedBy  id of the signed-in staff member (saved as awarded_by)
 * options.getUsers   returns the accounts a badge can be given to ({ id, full_name, student_number })
 * options.notify     notify(text, isError) shows a message on the page
 * options.onCount    onCount(n) receives the number of badges (for the tab counter)
 *
 * Returns { load }; call load() once to fetch and draw everything.
 * Automatic badges (auto_rule / auto_term, see sql/12_auto_badges.sql) are created, given
 * and taken back by the database, so the form cannot make one, and they show no Give
 * button and no remove (x) on holders.
 * Needs: config.js (sb), core/common.js (el, paintCard, memberCloseButton, badgeAmountText) and core/semester.js (termLabel).
 * Styles: assets/css/features/badge-manager.css (the "who has it" popup). Officers and admins
 * may both write badges: the database policy for badges allows staff (see sql/07).
 */

const BADGE_COLORS = ["#fff3a0", "#d9f3ff", "#ffd6e7", "#d8f5d0", "#ffe0b8", "#e6dcff", "#ffffff", "#222222"];
const FUND_BADGE_NOTES = {
  fund_no_pay: "kept by students who have unpaid Class Fund dues",
  fund_fully_paid: "kept by students whose Class Fund dues are exactly paid",
  fund_advance: "kept by students who paid more than the Class Fund dues"
};
const BADGE_EMOJIS = ["⭐", "🏆", "🎓", "💡", "🔥", "👑", "🎯", "🤝", "📚", "🎨", "🎵", "💪"];

function createBadgeManager({ panel, grid, awardedBy, getUsers, notify, onCount }) {
  let badges = [], badgeHolders = [], editingBadge = null;

  function holderAvatar(name, key) {
    const words = String(name || "").replace(/,/g, " ").trim().split(/\s+/).filter(Boolean);
    const initials = words.length ? (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase() : "?";
    const node = el("span", "admin-avatar", initials);
    let hash = 0;
    String(key || name || "").split("").forEach(ch => { hash = (hash * 31 + ch.charCodeAt(0)) % 360; });
    node.style.background = "hsl(" + hash + " 70% 82%)";
    node.setAttribute("aria-hidden", "true");
    return node;
  }

  async function loadBadges(resetForm = true) {
    const [badgeResult, holderResult] = await Promise.all([
      sb.from("badges").select("id,name,emoji,color,description,auto_rule,auto_term").order("created_at"),
      sb.from("member_badges").select("badge_id,user_id,amount")
    ]);
    const error = badgeResult.error || holderResult.error;
    if (error) {
      grid.replaceChildren(el("p", "msg err", error.message + " (Run sql/07_profile_cards_and_community.sql and sql/12_auto_badges.sql in the Supabase SQL Editor.)"));
      return;
    }
    badges = badgeResult.data;
    badgeHolders = holderResult.data;
    onCount(badges.length);
    if (resetForm) renderBadgeForm();
    renderBadgeList();
  }

  /* left panel: build a badge with a live preview */
  function renderBadgeForm() {
    panel.replaceChildren();
    const editing = badges.find(b => b.id === editingBadge);
    let color = editing ? editing.color.toLowerCase() : BADGE_COLORS[0];
    panel.appendChild(el("h3", "badge-panel-title", editing ? "Edit badge" : "New badge"));

    const previewBox = el("div", "badge-preview-box");
    const preview = el("span", "member-badge badge-preview");
    previewBox.appendChild(preview);
    panel.appendChild(previewBox);

    const field = (label, input) => {
      const wrap = el("label", "badge-field", label);
      wrap.appendChild(input);
      panel.appendChild(wrap);
      return input;
    };
    const emoji = field("Emoji", el("input", "badge-emoji-input"));
    emoji.maxLength = 8;
    emoji.value = editing ? editing.emoji : "";
    emoji.placeholder = "⭐";
    const picks = el("div", "badge-emoji-picks");
    BADGE_EMOJIS.forEach(symbol => {
      const pick = el("button", "badge-emoji-pick", symbol);
      pick.type = "button";
      pick.setAttribute("aria-label", "Use " + symbol);
      pick.onclick = () => { emoji.value = symbol; refresh(); };
      picks.appendChild(pick);
    });
    panel.appendChild(picks);

    const name = field("Name", el("input", ""));
    name.maxLength = 30;
    name.value = editing ? editing.name : "";
    name.placeholder = "Top Scorer";
    const description = field("What it is for (optional)", el("input", ""));
    description.maxLength = 120;
    description.value = editing && editing.description ? editing.description : "";
    description.placeholder = "Highest quiz score this month";

    panel.appendChild(el("span", "badge-field-label", "Color"));
    const swatches = el("div", "badge-swatches");
    const swatchButtons = BADGE_COLORS.map(value => {
      const swatch = el("button", "badge-swatch");
      swatch.type = "button";
      swatch.dataset.color = value;
      swatch.style.background = value;
      swatch.title = value;
      swatch.setAttribute("aria-label", "Use " + value);
      swatch.onclick = () => { color = value; refresh(); };
      swatches.appendChild(swatch);
      return swatch;
    });
    const custom = el("label", "badge-swatch badge-swatch-custom");
    custom.title = "Pick any color";
    const wheel = el("input", "");
    wheel.type = "color";
    wheel.setAttribute("aria-label", "Custom badge color wheel");
    wheel.oninput = () => { color = wheel.value; refresh(); };
    custom.appendChild(wheel);
    swatches.appendChild(custom);
    panel.appendChild(swatches);

    function refresh() {
      preview.textContent = (emoji.value.trim() || "⭐") + " " + (name.value.trim() || "Badge name");
      paintCard(preview, color);
      swatchButtons.forEach(swatch => swatch.classList.toggle("on", swatch.dataset.color === color));
      const isCustom = !BADGE_COLORS.includes(color);
      custom.classList.toggle("on", isCustom);
      custom.style.background = isCustom ? color : "";
      wheel.value = color;
    }
    emoji.oninput = refresh;
    name.oninput = refresh;

    const actions = el("div", "badge-panel-actions");
    const save = el("button", "", editing ? "Save badge" : "Create badge");
    save.type = "button";
    save.onclick = async () => {
      if (!emoji.value.trim() || !name.value.trim()) { notify("A badge needs an emoji and a name.", true); return; }
      const row = { emoji: emoji.value.trim(), name: name.value.trim(), color, description: description.value.trim() || null };
      const { error } = editing ? await sb.from("badges").update(row).eq("id", editing.id) : await sb.from("badges").insert(row);
      if (error) { notify(error.message, true); return; }
      editingBadge = null;
      notify("Badge saved.", false);
      await loadBadges();
    };
    actions.appendChild(save);
    if (editing) {
      const cancel = el("button", "ghost", "Cancel");
      cancel.type = "button";
      cancel.onclick = () => { editingBadge = null; renderBadgeForm(); };
      actions.appendChild(cancel);
    }
    panel.appendChild(actions);
    refresh();
  }

  /* popup: everyone who has a badge, with a search box (the names do not take space on the cards) */
  function openHolders(badge) {
    const dialog = el("div", "modal-backdrop");
    const card = el("div", "modal-card member-card badge-people");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-label", "Students with " + badge.name);
    const close = () => { dialog.remove(); document.removeEventListener("keydown", onKey); };
    const onKey = event => { if (event.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    dialog.onclick = event => { if (event.target === dialog) close(); };

    const head = el("div", "badge-people-head");
    head.append(el("span", "badge-card-emoji", badge.emoji), el("strong", "badge-card-name", badge.name));
    paintCard(head, badge.color);
    const body = el("div", "badge-people-body");
    card.append(head, body, memberCloseButton(close));
    dialog.appendChild(card);
    document.body.appendChild(dialog);

    let query = "";
    function render() {
      body.replaceChildren();
      const holderIds = badgeHolders.filter(h => h.badge_id === badge.id).map(h => h.user_id);
      body.appendChild(el("p", "badge-count", holderIds.length + (holderIds.length === 1 ? " student has this" : " students have this")));
      if (!holderIds.length) { body.appendChild(el("p", "hint", "No one has this badge yet.")); return; }
      if (holderIds.length > 8) {
        const search = el("input", "");
        search.type = "search";
        search.placeholder = "Search student";
        search.setAttribute("aria-label", "Search students");
        search.value = query;
        search.oninput = () => { query = search.value; renderList(); };
        body.appendChild(search);
      }
      const list = el("div", "badge-holders");
      body.appendChild(list);
      renderList();

      function renderList() {
        list.replaceChildren();
        const needle = query.trim().toLowerCase();
        let shown = 0;
        holderIds.forEach(userId => {
          const user = getUsers().find(u => u.id === userId);
          const label = user ? (user.full_name || user.student_number) : "Unknown student";
          if (needle && !label.toLowerCase().includes(needle)) return;
          shown++;
          const tag = el("span", "badge-holder");
          const amount = badgeAmountText(badgeHolders.find(h => h.badge_id === badge.id && h.user_id === userId).amount);
          tag.append(holderAvatar(label, userId), el("span", "", label + amount));
          if (!badge.auto_rule) {
            const take = el("button", "ghost", "\u00d7");
            take.type = "button";
            take.setAttribute("aria-label", "Remove " + badge.name + " from " + label);
            take.onclick = async () => {
              const { error } = await sb.from("member_badges").delete().eq("badge_id", badge.id).eq("user_id", userId);
              if (error) { notify(error.message, true); return; }
              await loadBadges(false);
              render();
            };
            tag.appendChild(take);
          }
          list.appendChild(tag);
        });
        if (!shown) list.appendChild(el("p", "hint", "No student matches that search."));
      }
    }
    render();
  }

  /* right side: one card per badge with who has it and a way to give it */
  function renderBadgeList() {
    grid.replaceChildren();
    if (!badges.length) { grid.appendChild(el("p", "hint", "No badges yet. Create the first one.")); return; }
    badges.forEach(badge => {
      const card = el("div", "badge-card");
      const top = el("div", "badge-card-top");
      top.append(el("span", "badge-card-emoji", badge.emoji), el("strong", "badge-card-name", badge.name));
      paintCard(top, badge.color);
      const tools = el("div", "badge-card-tools");
      const edit = el("button", "ghost", "Edit");
      edit.type = "button";
      edit.onclick = () => { editingBadge = badge.id; renderBadgeForm(); panel.scrollIntoView({ block: "nearest" }); };
      const remove = el("button", "ghost", "Delete");
      remove.type = "button";
      remove.onclick = async () => {
        if (!confirm("Delete the " + badge.name + " badge? It will be removed from everyone who has it.")) return;
        const { error } = await sb.from("badges").delete().eq("id", badge.id);
        if (error) { notify(error.message, true); return; }
        if (editingBadge === badge.id) editingBadge = null;
        notify("Badge deleted.", false);
        await loadBadges();
      };
      tools.append(edit, remove);
      top.appendChild(tools);
      card.appendChild(top);

      const body = el("div", "badge-card-body");
      body.appendChild(el("p", "hint badge-card-desc", badge.description || "No description."));
      const isAuto = Boolean(badge.auto_rule);
      if (isAuto) {
        const rule = badge.auto_rule === "no_absent" ? "kept by students with no absence in " + termLabel(badge.auto_term) : FUND_BADGE_NOTES[badge.auto_rule];
        body.appendChild(el("p", "hint badge-card-desc", "Automatic: " + rule + ". The system gives it and takes it back, so it is not given by hand."));
      }
      const holderIds = badgeHolders.filter(h => h.badge_id === badge.id).map(h => h.user_id);
      const countRow = el("div", "badge-count-row");
      countRow.appendChild(el("p", "badge-count", holderIds.length + (holderIds.length === 1 ? " student has this" : " students have this")));
      if (holderIds.length) {
        const view = el("button", "ghost", "View students");
        view.type = "button";
        view.onclick = () => openHolders(badge);
        countRow.appendChild(view);
      }
      body.appendChild(countRow);

      if (isAuto) { card.appendChild(body); grid.appendChild(card); return; }
      const give = el("div", "badge-give");
      const pick = el("select", "");
      pick.setAttribute("aria-label", "Give " + badge.name + " to");
      const none = el("option", "", "Give to...");
      none.value = "";
      pick.appendChild(none);
      getUsers().filter(u => !holderIds.includes(u.id)).forEach(u => {
        const option = el("option", "", u.full_name || u.student_number);
        option.value = u.id;
        pick.appendChild(option);
      });
      const award = el("button", "", "Give");
      award.type = "button";
      award.onclick = async () => {
        if (!pick.value) { notify("Choose a student first.", true); return; }
        const { error } = await sb.from("member_badges").insert({ badge_id: badge.id, user_id: pick.value, awarded_by: awardedBy });
        if (error) { notify(error.message, true); return; }
        notify("Badge given.", false);
        await loadBadges(false);
      };
      give.append(pick, award);
      body.appendChild(give);
      card.appendChild(body);
      grid.appendChild(card);
    });
  }

  return { load: loadBadges };
}