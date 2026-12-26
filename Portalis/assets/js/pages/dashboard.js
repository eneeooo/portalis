/*
 * Portalis | Notes (home page after login)  (dashboard.html)
 * Page script: dashboard.js
 *
 * Notes home: 'Public board' and 'My notes' tabs, the New note composer,
 * the upcoming-events strip and the birthday card. Admins also see a
 * password-reset alert at the top (styled by
 * assets/css/pages/dashboard.css).
 *
 * Load order: this file runs after the scripts below (see dashboard.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - katex@0.16.11 (CDN)
 *   - assets/js/config.js
 *   - assets/js/core/common.js
 *   - assets/js/features/birthday-card.js
 *   - assets/js/features/calendar.js
 */

let ctx,
  view = "board",
  notes = [],
  filter = "all",
  pending = [],
  counts = {},
  birthdayDate = "",
  birthdayColorIndex = -1;
const msg = document.getElementById("msg");

function err(t) {
  msg.className = "msg err";
  msg.textContent = t;
}
function ok(t) {
  msg.className = "msg ok";
  msg.textContent = t;
}
function clearMsg() {
  msg.className = "msg";
  msg.textContent = "";
}

async function init() {
  ctx = await requireAuth();
  if (!ctx) return;
  renderBar(ctx, "notes");
  if (ctx.role === "admin") {
    loadResetAlert();
    window.setInterval(loadResetAlert, 60000);
  }
  if (window.PortalisCalendar) {
    PortalisCalendar.renderUpcoming(document.getElementById("eventsStrip"), { canEdit: !!ctx.isAdmin, limit: 6 });
  }
  document.getElementById("postHint").textContent = ctx.isAdmin
    ? "Admin and officer notes are posted right away."
    : "Your note is sent to an admin or officer first. It shows on the public board once approved.";
  document.getElementById("importanceLabel").style.display = ctx.isAdmin
    ? "block"
    : "none";
  document.getElementById("importancePicker").style.display = ctx.isAdmin
    ? "flex"
    : "none";
  setView("board");
  birthdayDate = manilaDateKey();
  window.setInterval(() => {
    const today = manilaDateKey();
    if (today !== birthdayDate) {
      birthdayDate = today;
      if (view === "board") loadBirthdayGreeting();
    }
  }, 30000);
}

function timeAgo(date) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return minutes + " min ago";
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + (hours === 1 ? " hr ago" : " hrs ago");
  const days = Math.round(hours / 24);
  return days + (days === 1 ? " day ago" : " days ago");
}

/* Admins see who asked for a password reset before anything else on the dashboard. */
async function loadResetAlert() {
  const box = document.getElementById("resetAlert");
  const { data: requests, error } = await sb.from("password_reset_requests").select("id,student_number,created_at").order("created_at", { ascending: true });
  if (error) { err(error.message); return; }
  if (!requests.length) { box.replaceChildren(); return; }
  const { data: profiles, error: profileError } = await sb.from("profiles").select("full_name,student_number").in("student_number", requests.map(r => r.student_number));
  if (profileError) { err(profileError.message); return; }
  const byNumber = Object.fromEntries(profiles.map(p => [p.student_number, p]));
  const card = el("div", "reset-alert");
  card.setAttribute("role", "alert");
  const head = el("div", "reset-alert-head");
  head.append(
    el("span", "reset-alert-bell", "\u{1F514}"),
    el("h2", "reset-alert-title", requests.length === 1 ? "1 student asked for a password reset" : requests.length + " students asked for a password reset")
  );
  const list = el("ul", "reset-alert-list");
  requests.forEach(r => {
    const account = byNumber[r.student_number];
    const item = el("li");
    item.append(el("b", "", account ? (account.full_name || "No name") : "Unknown student"), " ", el("small", "", r.student_number + " \u00b7 " + timeAgo(r.created_at)));
    list.appendChild(item);
  });
  const review = el("button", "", "Review requests");
  review.type = "button";
  review.onclick = () => { location.href = "admin.html#resets"; };
  card.append(head, list, review);
  box.replaceChildren(card);
}

function manilaDateKey() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type) => parts.find((item) => item.type === type).value;
  return part("year") + "-" + part("month") + "-" + part("day");
}

async function loadBirthdayGreeting() {
  const pin = document.getElementById("birthdayGreeting");
  if (view !== "board") {
    pin.hidden = true;
    return;
  }
  const { data, error } = await sb.rpc("birthdays_today_with_wishes");
  if (view !== "board") {
    pin.hidden = true;
    return;
  }
  if (error) {
    err(error.message);
    pin.hidden = true;
    return;
  }
  if (!data || !data.length) {
    pin.hidden = true;
    return;
  }
  let wishTitles;
  try {
    wishTitles = await loadStaffAuthorTitles(data.map((row) => row.author_id));
  } catch (titleError) {
    err(titleError.message);
    pin.hidden = true;
    return;
  }
  const photos = {};
  const settings = {};
  try {
    const ids = Array.from(new Set(data.map((row) => row.recipient_id)));
    const { data: photoRows } = await sb
      .from("birthday_photos")
      .select("recipient_id,image_path")
      .in("recipient_id", ids);
    (photoRows || []).forEach((row) => {
      photos[row.recipient_id] = row.image_path;
    });
    const { data: settingRows } = await sb
      .from("birthday_settings")
      .select("recipient_id,song,style")
      .in("recipient_id", ids);
    (settingRows || []).forEach((row) => {
      settings[row.recipient_id] = row;
    });
  } catch (_) {}
  PortalisBirthday.stopAll();
  pin.replaceChildren();
  pin.className = "bday-pin";
  ["🎈", "🎉", "🎊", "🎂", "✨", "🎈"].forEach((symbol) => {
    const floater = el("span", "bday-float", symbol);
    floater.setAttribute("aria-hidden", "true");
    pin.appendChild(floater);
  });
  pin.appendChild(el("strong", "bday-title", "🎂 Birthday today! 🎉"));
  const people = new Map();
  data.forEach((row) => {
    if (!people.has(row.recipient_id)) {
      people.set(row.recipient_id, {
        name: row.recipient_name,
        message: row.birthday_message || "",
        wishes: [],
      });
    }
    if (row.wish_id) people.get(row.recipient_id).wishes.push(row);
  });
  people.forEach((person, recipientId) => {
    const isBirthdayUser = recipientId === ctx.user.id;
    const card = el("section", "birthday-person bday-person");
    card.append(
      el("h3", "bday-name", "Happy birthday, " + person.name + "!"),
      el("p", "birthday-subtitle", "We hope you have a wonderful day!"),
    );
    card.appendChild(
      PortalisBirthday.createStage({
        recipientId: recipientId,
        name: person.name,
        message: person.message,
        photoPath: photos[recipientId] || null,
        song: (settings[recipientId] || {}).song,
        style: (settings[recipientId] || {}).style,
        isAdmin: !!ctx.isAdmin,
        onNotify: (text, bad) => (bad ? err(text) : ok(text)),
      }),
    );
    const publicMessage = el("div", "birthday-public-message");
    if (person.message) {
      publicMessage.append(
        el("strong", "", person.name + " says:"),
        el("p", "", person.message),
      );
    } else if (!isBirthdayUser) {
      publicMessage.appendChild(
        el("p", "birthday-no-message", "No public birthday message yet."),
      );
    }
    if (person.message || !isBirthdayUser)
      card.appendChild(publicMessage);
    if (isBirthdayUser) {
      const messageForm = el("form", "birthday-message-form");
      const messageInput = el("textarea", "birthday-message-input");
      messageInput.maxLength = 500;
      messageInput.rows = 2;
      messageInput.placeholder =
        "Share a birthday wish or thank-you with everyone...";
      messageInput.setAttribute(
        "aria-label",
        "Your public birthday message",
      );
      messageInput.value = person.message;
      const messageSubmit = el(
        "button",
        "birthday-message-submit",
        person.message ? "Update public message" : "Share with everyone",
      );
      messageSubmit.type = "submit";
      messageForm.append(messageInput, messageSubmit);
      messageForm.onsubmit = async (event) => {
        event.preventDefault();
        const content = messageInput.value.trim();
        if (!content) {
          err("Write a message before sharing it.");
          return;
        }
        messageSubmit.disabled = true;
        const { error: messageError } = await sb.rpc(
          "post_my_birthday_message",
          { p_content: content },
        );
        messageSubmit.disabled = false;
        if (messageError) {
          err(messageError.message);
          return;
        }
        ok("Your birthday message is now visible to everyone.");
        await loadBirthdayGreeting();
      };
      card.appendChild(messageForm);
    }
    if (isBirthdayUser) {
      const wishList = el("div", "birthday-wish-list");
      if (person.wishes.length) {
        person.wishes.forEach((wish) => {
          const note = el("article", "birthday-wish");
          note.append(
            staffAuthorName(wish.author_name || "Classmate", wishTitles[wish.author_id], wish.author_id),
            el("p", "", wish.content),
            el("small", "", fmtDate(wish.created_at)),
          );
          wishList.appendChild(note);
        });
      } else
        wishList.appendChild(
          el(
            "p",
            "birthday-no-wishes",
            "Your birthday wishes will appear here.",
          ),
        );
      card.appendChild(wishList);
    } else {
      card.appendChild(
        el(
          "p",
          "birthday-private-wishes",
          "Birthday wishes are private to the student celebrating today.",
        ),
      );
    }
    if (!isBirthdayUser) {
      const form = el("form", "birthday-wish-form");
      const input = el("textarea", "birthday-wish-input");
      input.maxLength = 500;
      input.rows = 2;
      input.placeholder = "Write a birthday wish...";
      input.setAttribute(
        "aria-label",
        "Birthday wish for " + person.name,
      );
      const submit = el("button", "birthday-wish-submit", "Send wish");
      submit.type = "submit";
      form.append(input, submit);
      form.onsubmit = async (event) => {
        event.preventDefault();
        const content = input.value.trim();
        if (!content) return;
        submit.disabled = true;
        const { error: wishError } = await sb.rpc("post_birthday_wish", {
          p_recipient_id: recipientId,
          p_content: content,
        });
        submit.disabled = false;
        if (wishError) {
          err(wishError.message);
          return;
        }
        ok("Your birthday wish was sent.");
        await loadBirthdayGreeting();
      };
      card.appendChild(form);
    }
    pin.appendChild(card);
  });
  pin.hidden = false;
}

function setView(v) {
  view = v;
  filter = "all";
  clearMsg();
  document
    .getElementById("tabBoard")
    .classList.toggle("on", v === "board");
  document.getElementById("tabMine").classList.toggle("on", v === "mine");
  document.getElementById("composer").style.display =
    v === "mine" ? "block" : "none";
  document.getElementById("eventsStrip").classList.toggle("view-off", v !== "board");
  if (v !== "board") {
    document.getElementById("birthdayGreeting").hidden = true;
  }
  loadNotes();
}
document.getElementById("tabBoard").onclick = () => setView("board");
document.getElementById("tabMine").onclick = () => setView("mine");

async function loadNotes() {
  let q = sb
    .from("notes")
    .select("*")
    .order("created_at", { ascending: false });
  q =
    view === "mine"
      ? q.eq("user_id", ctx.user.id)
      : q.eq("status", "approved");
  const { data, error } = await q;
  if (error) {
    err(error.message);
    return;
  }
  try {
    const titles = await loadStaffAuthorTitles(data.map((note) => note.user_id));
    notes = data.map((note) => ({ ...note, staff_title: titles[note.user_id] }));
  } catch (titleError) {
    err(titleError.message);
    return;
  }
  if (view === "board")
    await loadBirthdayGreeting();
  counts = {};
  const ids = notes
    .filter((n) => n.status === "approved")
    .map((n) => n.id);
  if (ids.length) {
    const { data: cs } = await sb
      .from("comments")
      .select("note_id")
      .in("note_id", ids);
    (cs || []).forEach((c) => {
      counts[c.note_id] = (counts[c.note_id] || 0) + 1;
    });
  }
  render();
}

function renderFilters() {
  const box = document.getElementById("filters");
  box.innerHTML = "";
  const all = el(
    "button",
    "fbtn" + (filter === "all" ? " active" : ""),
    "All (" + notes.length + ")",
  );
  all.onclick = () => {
    filter = "all";
    render();
  };
  box.appendChild(all);
  ORDER.forEach((p) => {
    const count = notes.filter((n) => n.priority === p).length;
    const b = el(
      "button",
      "fbtn p-" + p + (filter === p ? " active" : ""),
      LABEL[p] + " (" + count + ")",
    );
    b.onclick = () => {
      filter = p;
      render();
    };
    box.appendChild(b);
  });
}

/* sticky notes offered on a blank board: [priority, mark, label] */
const STARTERS = [
  ["medium", "📌", "Remind the class"],
  ["neutral", "💬", "Ask a question"],
  ["low", "🌱", "Share good news"],
];

function startNote(priority) {
  if (view !== "mine") setView("mine");
  document.querySelector('input[name="prio"][value="' + priority + '"]').click();
  document.getElementById("title").focus();
}

function emptyBoard() {
  if (filter !== "all") return el("p", "", "No " + LABEL[filter].toLowerCase() + " notes.");
  const box = el("div", "blank-board");
  const row = el("div", "blank-row");
  STARTERS.forEach(([priority, mark, label]) => {
    const note = el("button", "blank-note p-" + priority);
    note.type = "button";
    note.append(el("span", "blank-mark", mark), el("span", "", label));
    note.onclick = () => startNote(priority);
    row.appendChild(note);
  });
  box.append(
    el("h2", "", view === "mine" ? "You haven't posted yet" : "The board is blank"),
    el("p", "", "Pick a sticky note to start one."),
    row,
  );
  return box;
}

function render() {
  renderFilters();
  document.getElementById("filters").hidden = !notes.length;
  const board = document.getElementById("board");
  board.querySelectorAll(".comments[aria-expanded='true']").forEach((panel) => {
    if (panel.closePanel) panel.closePanel();
  });
  board.innerHTML = "";
  const shown = notes
    .filter((n) => filter === "all" || n.priority === filter)
    .sort(
      (a, b) => ORDER.indexOf(a.priority) - ORDER.indexOf(b.priority),
    );
  const empty = document.getElementById("empty");
  empty.style.display = shown.length ? "none" : "block";
  empty.replaceChildren();
  if (!shown.length) empty.appendChild(emptyBoard());
  shown.forEach((n) => {
    board.appendChild(
      noteCard(n, {
        canPrioritize: ctx.isAdmin,
        showStatus: true,
        onPriority: setPriority,
        footer: n.status === "approved" ? commentsFooter(n) : null,
      }),
    );
  });
}

async function setPriority(n, p) {
  if (n.priority === p) return;
  const { error } = await sb
    .from("notes")
    .update({ priority: p })
    .eq("id", n.id);
  if (error) {
    err(error.message);
    return;
  }
  n.priority = p;
  render();
}

/* ---------- public comments ---------- */
function commentsFooter(n) {
  return function (card) {
    const wrap = el("div", "comments");
    wrap.setAttribute("aria-expanded", "false");
    const toggle = el(
      "button",
      "ghost small",
      "Comments (" + (counts[n.id] || 0) + ")",
    );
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
    inp.placeholder = "Ask what it's for...";
    inp.maxLength = 500;
    const post = el("button", "plus", "Post");
    post.style.fontSize = "18px";
    let currentComment = 0;
    let rotationTimer = null;

    function stopRotation() {
      if (rotationTimer !== null) {
        window.clearInterval(rotationTimer);
        rotationTimer = null;
      }
    }

    function closePanel() {
      body.style.display = "none";
      toggle.setAttribute("aria-expanded", "false");
      wrap.setAttribute("aria-expanded", "false");
      navigation.hidden = true;
      stopRotation();
    }
    wrap.closePanel = closePanel;

    function showComment(index) {
      const total = list.children.length;
      if (!total) return;
      currentComment = (index + total) % total;
      list.style.transform = "translateX(-" + currentComment * 100 + "%)";
      position.textContent = (currentComment + 1) + " / " + total;
    }

    function startRotation() {
      stopRotation();
      if (list.children.length > 1) {
        rotationTimer = window.setInterval(() => {
          if (!wrap.isConnected || body.style.display === "none") {
            closePanel();
            return;
          }
          if (reactionPickerOpen()) return;
          showComment(currentComment + 1);
        }, 10000);
      }
    }

    async function load() {
      stopRotation();
      const { data, error } = await sb
        .from("comments")
        .select("*")
        .eq("note_id", n.id)
        .order("created_at");
      list.innerHTML = "";
      if (error) {
        list.textContent = error.message;
        navigation.hidden = true;
        return;
      }
      let titles;
      try {
        titles = await loadStaffAuthorTitles(data.map((comment) => comment.user_id));
      } catch (titleError) {
        list.textContent = titleError.message;
        navigation.hidden = true;
        return;
      }
      if (body.style.display === "none") return;
      counts[n.id] = data.length;
      toggle.textContent = "Comments (" + data.length + ")";
      currentComment = 0;
      if (!data.length) {
        list.appendChild(el("p", "hint comment-empty", "No comments yet. Ask a question!"));
        navigation.hidden = true;
      }
      const noteReactions = {};
      let noteReactionsOk = false;
      if (data.length) {
        const rr = await sb.rpc("get_note_comment_reactions", { p_comment_ids: data.map((c) => c.id) });
        if (!rr.error) {
          noteReactionsOk = true;
          (rr.data || []).forEach((x) => { (noteReactions[x.comment_id] = noteReactions[x.comment_id] || []).push(x); });
        }
      }
      data.forEach((c) => {
        const slide = el("div", "comment-slide");
        const d = el("div", "comment");
        const h = el("div", "chead");
        h.appendChild(staffAuthorName(c.author_name || "user", titles[c.user_id], c.user_id));
        h.appendChild(el("small", "", fmtDate(c.created_at)));
        if (ctx.isAdmin) {
          const x = el("button", "x", "\u00d7");
          x.title = "Delete comment";
          x.onclick = async () => {
            if (!confirm("Delete this comment?")) return;
            const { error } = await sb
              .from("comments")
              .delete()
              .eq("id", c.id);
            if (error) alert(error.message);
            else load();
          };
          h.appendChild(x);
        }
        d.appendChild(h);
        d.appendChild(el("div", "ctext", c.content));
        if (noteReactionsOk) {
          d.appendChild(createReactions({
            table: "comment_reactions", idColumn: "comment_id", targetId: c.id,
            reactions: noteReactions[c.id] || [], names: false, compact: true,
            me: { id: ctx.user.id, name: ctx.profile.full_name || "You", nickname: nickCache[ctx.user.id] || "" }
          }));
        }
        slide.appendChild(d);
        list.appendChild(slide);
      });
      navigation.hidden = data.length < 2;
      showComment(0);
      startRotation();
    }
    async function add() {
      const t = inp.value.trim();
      if (!t) return;
      const { error } = await sb
        .from("comments")
        .insert({ note_id: n.id, content: t });
      if (error) {
        alert(error.message);
        return;
      }
      inp.value = "";
      load();
    }
    toggle.onclick = (event) => {
      event.stopPropagation();
      const open = toggle.getAttribute("aria-expanded") !== "true";
      if (open) {
        document
          .querySelectorAll(".comments[aria-expanded='true']")
          .forEach((panel) => {
            if (panel !== wrap && panel.closePanel) panel.closePanel();
          });
        body.style.display = "block";
        toggle.setAttribute("aria-expanded", "true");
        wrap.setAttribute("aria-expanded", "true");
        load();
      } else {
        closePanel();
      }
    };
    previous.onclick = (event) => {
      event.stopPropagation();
      showComment(currentComment - 1);
      startRotation();
    };
    next.onclick = (event) => {
      event.stopPropagation();
      showComment(currentComment + 1);
      startRotation();
    };
    post.onclick = add;
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") add();
    });
    row.append(inp, post);
    header.append(toggle, navigation);
    body.append(viewport, row);
    wrap.append(header, body);
    card.appendChild(wrap);
  };
}

/* ---------- new note form ---------- */
const HINTS = {
  text: "Write it however you like.",
  bullets: "One item per line. Each line becomes a bullet.",
  numbered: "One item per line. Lines are numbered automatically.",
};
function updateHint() {
  document.getElementById("fmtHint").textContent =
    HINTS[document.querySelector('input[name="fmt"]:checked').value];
}
document
  .querySelectorAll('input[name="fmt"]')
  .forEach((r) => r.addEventListener("change", updateHint));
updateHint();

function renderPending() {
  const ul = document.getElementById("pending");
  ul.innerHTML = "";
  pending.forEach((t, i) => {
    const li = el("li");
    li.appendChild(el("span", "", t));
    const x = el("button", "x", "\u00d7");
    x.onclick = () => {
      pending.splice(i, 1);
      renderPending();
    };
    li.appendChild(x);
    ul.appendChild(li);
  });
}
function addPending() {
  const inp = document.getElementById("subInput");
  const t = inp.value.trim();
  if (!t) return;
  pending.push(t);
  inp.value = "";
  renderPending();
  inp.focus();
}
document.getElementById("subAdd").onclick = addPending;
document.getElementById("subInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    addPending();
  }
});

// The composer paper changes colour with the importance, and the title shows a live counter.
function syncComposer() {
  const checked = document.querySelector('input[name="prio"]:checked');
  document.getElementById("composer").className = "note composer p-" + (checked ? checked.value : "medium");
  document.getElementById("titleCount").textContent = document.getElementById("title").value.length + "/80";
}
document.getElementById("importancePicker").addEventListener("change", syncComposer);
document.getElementById("title").addEventListener("input", syncComposer);

document.getElementById("add").onclick = async () => {
  clearMsg();
  const title = document.getElementById("title").value.trim();
  const content = document.getElementById("content").value.trim();
  const priority = document.querySelector(
    'input[name="prio"]:checked',
  ).value;
  const format = document.querySelector(
    'input[name="fmt"]:checked',
  ).value;
  const leftover = document.getElementById("subInput").value.trim();
  if (leftover) pending.push(leftover);
  if (!title && !content && !pending.length) {
    err("Write a title, details, or a subnote first.");
    return;
  }

  const { error } = await sb.from("notes").insert({
    title,
    content,
    priority,
    format,
    subnotes: pending.map((t) => ({ text: t, done: false })),
  });
  if (error) {
    err(error.message);
    return;
  }

  document.getElementById("title").value = "";
  document.getElementById("content").value = "";
  document.getElementById("subInput").value = "";
  document.querySelector('input[name="prio"][value="medium"]').checked =
    true;
  document.querySelector('input[name="fmt"][value="text"]').checked =
    true;
  updateHint();
  syncComposer();
  pending = [];
  renderPending();
  await loadNotes();
  ok(
    ctx.isAdmin
      ? "Posted."
      : "Sent! An admin or officer will review it before it appears on the public board.",
  );
};

syncComposer();
init();