/*
 * Portalis | My profile  (profile.html)
 * Page script: profile.js
 *
 * ID-card preview plus form cards: basic info, about, personality, get-
 * to-know-me, background and contact. Accounts that must change their
 * password are sent here first (see requireAuth in core/common.js).
 *
 * Load order: this file runs after the scripts below (see profile.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - assets/js/config.js
 *   - assets/js/core/common.js
 *   - assets/js/features/mbti.js
 */

let ctx, avatarUrl = "", currentEmail = "", hasNewFields = true, personality = null, personalityError = "";
const $ = id => document.getElementById(id);
const msg = $("msg");
function show(text, error) { msg.className = "msg" + (error ? " err" : " ok"); msg.textContent = text; }

/* character counters under every long text box */
const counters = [];
document.querySelectorAll("textarea[maxlength]").forEach(box => {
  const counter = document.createElement("div");
  counter.className = "pf-count";
  box.insertAdjacentElement("afterend", counter);
  const update = () => { counter.textContent = box.value.length + " / " + box.maxLength; };
  box.addEventListener("input", update);
  counters.push(update);
  update();
});
const refreshCounters = () => counters.forEach(update => update());

/* Color pickers: a "no color" choice, preset swatches and a color wheel. The hidden input holds the value that gets saved.
   One under each profile card text box (which previews the color) and one for the popup background. */
const COLOR_PRESETS = ["#fff3a0", "#d9f3ff", "#ffd6e7", "#d8f5d0", "#ffe0b8", "#e6dcff", "#ffffff", "#222222"];
const colorBoxes = { about: "about", favorites: "favorites", hobbies: "hobbies", fun_facts: "funFacts" };
const colorKeys = [...Object.keys(colorBoxes), "card_bg", "bar_card"];
const colorInputs = {};
function buildColorPicker(key, anchor, startColor, resetLabel, paint) {
  const wrap = document.createElement("div");
  wrap.className = "pf-color";
  wrap.id = "color-" + key;
  wrap.innerHTML = '<input type="hidden"><div class="pf-swatches"><button type="button" class="pf-swatch pf-auto">Auto</button></div>';
  anchor.insertAdjacentElement("afterend", wrap);
  const swatches = wrap.querySelector(".pf-swatches");
  const hex = wrap.querySelector('input[type="hidden"]');
  const auto = wrap.querySelector(".pf-auto");
  auto.title = resetLabel;
  auto.setAttribute("aria-label", resetLabel);
  auto.onclick = () => { hex.value = ""; refresh(); };
  const buttons = COLOR_PRESETS.map(color => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pf-swatch";
    button.style.background = color;
    button.title = color;
    button.setAttribute("aria-label", "Use " + color);
    button.onclick = () => { hex.value = color; refresh(); };
    swatches.appendChild(button);
    return button;
  });
  const custom = document.createElement("label");
  custom.className = "pf-swatch pf-custom";
  custom.title = "Pick any color";
  const wheel = document.createElement("input");
  wheel.type = "color";
  wheel.value = startColor;
  wheel.setAttribute("aria-label", "Custom color wheel");
  custom.appendChild(wheel);
  swatches.appendChild(custom);
  const refresh = () => {
    const typed = hex.value.trim().toLowerCase();
    const valid = HEX_COLOR.test(typed);
    if (valid) wheel.value = typed;
    auto.classList.toggle("on", !valid);
    buttons.forEach(button => button.classList.toggle("on", valid && button.title === typed));
    const isCustom = valid && !COLOR_PRESETS.includes(typed);
    custom.classList.toggle("on", isCustom);
    custom.style.background = isCustom ? typed : "";
    paint(valid ? typed : null);
  };
  wheel.oninput = () => { hex.value = wheel.value; refresh(); };
  colorInputs[key] = { hex, refresh };
  refresh();
}

/* the background preview shows the color classmates will see, including the automatic one */
function refreshBackground() {
  const chosen = colorInputs.card_bg.hex.value.trim();
  const cardColors = {};
  Object.keys(colorBoxes).forEach(key => { cardColors[key] = colorInputs[key].hex.value.trim(); });
  const effective = profileBackground(cardColors, chosen);
  $("bgPreview").style.backgroundColor = effective || "#fff8cf";
  $("bgPreviewLabel").textContent = HEX_COLOR.test(chosen) ? "Your chosen background"
    : effective ? "Automatic: matches your most-used card color"
    : "Automatic: follows your personality color";
}

Object.entries(colorBoxes).forEach(([key, boxId]) => {
  const area = $(boxId);
  buildColorPicker(key, area.nextElementSibling, CARD_DEFAULTS[key], "Use default", color => {
    paintCard(area, color || CARD_DEFAULTS[key]);
    if (colorInputs.card_bg) refreshBackground();
  });
});
buildColorPicker("card_bg", $("bgPreview"), "#e6dcff", "Automatic", refreshBackground);

buildColorPicker("bar_card", $("barCardHint"), BAR_CARD_DEFAULT, "Use default", color => {
  const card = document.querySelector(".bar-profile");
  if (card) paintBarProfile(card, color);
});

const setColor = (key, value) => {
  colorInputs[key].hex.value = value || "";
  colorInputs[key].refresh();
};

/* profile card follows the name, nickname and about fields */
function refreshHero() {
  const name = $("fullName").value.trim() || "Your name";
  const nick = $("nickname").value.trim();
  const node = $("heroName");
  node.textContent = name;
  if (nick && hasNewFields) {
    const span = document.createElement("span");
    span.className = "pf-nick";
    span.textContent = " (" + nick.toLowerCase() + ")";
    node.appendChild(span);
  }
  const about = $("about").value.trim();
  $("heroAbout").textContent = about.length > 140 ? about.slice(0, 140).trimEnd() + "..." : about;
}
/* the Save button shows only while the form differs from what is saved */
const SAVED_FIELDS = ["fullName", "nickname", "birthDate", "about", "favorites", "hobbies", "funFacts", "email", "contacts"];
let savedState = null; // set once the profile has loaded
const formState = () => JSON.stringify([SAVED_FIELDS.map(id => $(id).value), colorKeys.map(key => colorInputs[key].hex.value), avatarUrl]);
function refreshSaveBar() {
  if (savedState !== null) document.querySelector(".pf-savebar").classList.toggle("dirty", formState() !== savedState);
}
document.querySelector("main").addEventListener("input", refreshSaveBar);
document.querySelector("main").addEventListener("click", event => { if (event.target.closest(".pf-swatches")) refreshSaveBar(); });
$("fullName").addEventListener("input", refreshHero);
$("nickname").addEventListener("input", refreshHero);
$("about").addEventListener("input", refreshHero);

function quizLink(text, cls) {
  const link = el("a", cls, text);
  link.href = "personality.html";
  return link;
}

/* personality: the profile card (left) and the Personality card (right) */
function renderPersonality() {
  const slot = $("heroMbtiAvatar");
  const line = $("heroPersonality");
  const body = $("personalityBody");
  slot.replaceChildren();
  line.replaceChildren();
  body.replaceChildren();

  if (personalityError) {
    body.appendChild(el("p", "msg err", personalityError + " (Run migration_personality.sql and then migration_personality_no_gender.sql in the Supabase SQL Editor, then refresh.)"));
    return;
  }

  if (!personality) {
    const hint = el("div", "pf-quiz-hint");
    hint.append("No personality type yet.", document.createElement("br"), quizLink("Take the quiz", "btn ghost"));
    line.appendChild(hint);

    body.appendChild(el("p", "", "Take a short quiz of " + Mbti.QUESTIONS.length + " statements to find your personality type. Your type and its character then show on your profile card. It can only be added by finishing the quiz."));
    const actions = el("div", "pf-personality-actions");
    actions.appendChild(quizLink("Take the quiz", "btn"));
    body.appendChild(actions);
    return;
  }

  slot.appendChild(Mbti.avatarNode(personality.mbti, "md"));
  line.appendChild(Mbti.chipNode(personality.mbti));
  line.appendChild(el("p", "mbti-tagline", Mbti.TYPES[personality.mbti].tagline));

  body.appendChild(Mbti.personalityNode(personality));
  const actions = el("div", "pf-personality-actions");
  actions.appendChild(quizLink("Retake the quiz", "btn ghost"));
  actions.appendChild(el("small", "", "Taken on " + new Date(personality.taken_at).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })));
  body.appendChild(actions);
}

async function init() {
  ctx = await requireAuth();
  if (!ctx) return;
  renderBar(ctx, "profile");
  if (ctx.mustChangePassword) {
    document.querySelector(".wrap").classList.add("pf-locked");
    $("pageTitle").textContent = "Change your password";
    $("passwordBox").open = true;
    $("passwordBox").querySelector(".pf-details-body").appendChild(msg); // the save bar is hidden here
    return;
  }
  $("heroRole").textContent = profileTitle(ctx.profile);
  $("heroNumber").textContent = ctx.profile.student_number || "";

  const { data: pRows, error: pError } = await sb.rpc("get_member_personality", { p_user_id: ctx.user.id });
  personalityError = pError ? pError.message : "";
  personality = (Array.isArray(pRows) ? pRows[0] : pRows) || null;
  renderPersonality();

  const base = "email,full_name,birth_date,contacts,about,avatar_url";
  let { data, error } = await sb.from("profiles").select(base + ",nickname,favorites,hobbies,fun_facts,about_color,favorites_color,hobbies_color,fun_facts_color,card_bg_color,bar_card_color").eq("id", ctx.user.id).single();
  if (error && /nickname|favorites|hobbies|fun_facts|column/i.test(error.message)) {
    // Database not upgraded yet: keep the old profile page working and hide the new fields.
    hasNewFields = false;
    $("nicknameField").style.display = "none";
    $("getToKnow").style.display = "none";
    $("bgCard").style.display = "none";
    colorKeys.forEach(key => { $("color-" + key).style.display = "none"; });
    ({ data, error } = await sb.from("profiles").select(base).eq("id", ctx.user.id).single());
    if (!error) show("Run migration_profile_nickname_online.sql and then migration_card_colors.sql in the Supabase SQL Editor to turn on nicknames, the Get to know me notes and card colors.", true);
  }
  if (error) { show(error.message, true); return; }
  $("nickname").value = data.nickname || "";
  $("favorites").value = data.favorites || "";
  $("hobbies").value = data.hobbies || "";
  $("funFacts").value = data.fun_facts || "";
  if (hasNewFields) colorKeys.forEach(key => setColor(key, data[key + "_color"]));
  $("fullName").value = data.full_name || "";
  $("birthDate").value = data.birth_date || "";
  currentEmail = (data.email && !data.email.endsWith("@login.portalis.invalid")) ? data.email : "";
  $("email").value = currentEmail;
  if (ctx.user.new_email) {
    show("Waiting for you to confirm " + ctx.user.new_email + ". Open the link in the email Supabase sent there. Until then your saved email does not change.", false);
  }
  $("contacts").value = data.contacts || "";
  $("about").value = data.about || "";
  avatarUrl = data.avatar_url || "";
  $("avatar").src = avatarUrl || "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="100%" height="100%" fill="#f6b8dc"/><text x="50%" y="56%" text-anchor="middle" font-size="48">?</text></svg>');
  refreshHero();
  refreshCounters();
  savedState = formState();
}
$("photo").onchange = async () => {
  if (!ctx) { show("Profile is still loading. Try again in a moment.", true); return; }
  const file = $("photo").files[0];
  if (!file) return;
  $("fileName").textContent = file.name;
  if (!file.type.startsWith("image/") || file.size > 3 * 1024 * 1024) {
    show("Choose an image under 3 MB.", true); $("photo").value = "";
    $("fileName").textContent = "Image only, up to 3 MB";
    return;
  }
  show("Uploading picture...", false);
  const path = ctx.user.id + "/profile";
  const { error } = await sb.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type });
  if (error) { show(error.message, true); return; }
  const { data } = sb.storage.from("avatars").getPublicUrl(path);
  avatarUrl = data.publicUrl + "?v=" + Date.now();
  $("avatar").src = avatarUrl;
  show("Picture uploaded. Save your profile to apply it.", false);
  refreshSaveBar();
};
$("save").onclick = async () => {
  try {
    const fullName = $("fullName").value.trim();
    if (!fullName) { show("Enter your full name.", true); return; }
    const birthDate = $("birthDate").value;
    const todayParts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date());
    const todayPart = type => todayParts.find(part => part.type === type).value;
    const manilaToday = todayPart("year") + "-" + todayPart("month") + "-" + todayPart("day");
    if (birthDate && birthDate > manilaToday) { show("Birthday cannot be in the future.", true); return; }
    const enteredEmail = $("email").value.trim().toLowerCase();
    if (enteredEmail && (!$("email").validity.valid || enteredEmail.endsWith(".invalid"))) {
      show("Enter a valid email address.", true); return;
    }
    if (!enteredEmail && currentEmail) {
      show("A confirmed email cannot be removed here. Ask an admin, or enter a different email.", true); return;
    }
    const cardColors = {};
    if (hasNewFields) {
      for (const key of colorKeys) {
        const typed = colorInputs[key].hex.value.trim();
        if (typed && !HEX_COLOR.test(typed)) { show("Colors must be hex codes like #ffcc00 (include the #).", true); return; }
        cardColors[key + "_color"] = typed ? typed.toLowerCase() : null;
      }
    }
    $("save").disabled = true;
    show("Saving...", false);
    const sentState = formState();

    // 1) Normal profile fields. The email column is protected: it only changes after the
    //    student confirms the new address from the email Supabase sends.
    const changes = {
      full_name: fullName,
      birth_date: birthDate || null,
      contacts: $("contacts").value.trim() || null,
      about: $("about").value.trim() || null,
      avatar_url: avatarUrl || null
    };
    if (hasNewFields) {
      changes.nickname = $("nickname").value.trim() || null;
      changes.favorites = $("favorites").value.trim() || null;
      changes.hobbies = $("hobbies").value.trim() || null;
      changes.fun_facts = $("funFacts").value.trim() || null;
      Object.assign(changes, cardColors);
    }
    const { data: saved, error } = await sb.from("profiles").update(changes).eq("id", ctx.user.id).select("id,birth_date");
    if (error) { show("Could not save your profile: " + error.message, true); return; }
    if (!saved || saved.length === 0) {
      show("Nothing was saved: the database refused the update. Run migration_profile_email_confirm.sql in the Supabase SQL Editor.", true);
      return;
    }
    if (saved[0].birth_date !== (birthDate || null)) {
      show("Your profile was saved, but the birthday did not change. Run migration_profile_birthday_edit.sql in the Supabase SQL Editor.", true);
      return;
    }
    savedState = sentState;
    refreshSaveBar();
    ctx.profile.full_name = fullName;
    if (hasNewFields) nickCache[ctx.user.id] = changes.nickname || "";

    // 2) New email: Supabase emails a confirmation link to the NEW address.
    if (enteredEmail && enteredEmail !== currentEmail) {
      const redirect = location.origin + location.pathname;
      const { error: emailError } = await sb.auth.updateUser({ email: enteredEmail }, { emailRedirectTo: redirect });
      if (emailError) {
        let msgText = emailError.message || "Could not request the email change.";
        if (/rate limit|too many|seconds/i.test(msgText)) msgText += " (Supabase limits how often confirmation emails can be sent. Wait a bit and try again.)";
        else if (/not authorized/i.test(msgText)) msgText += " (Supabase's built-in mailer only sends to your team. Set up custom SMTP in Supabase.)";
        else if (/already.*registered|already been|exists/i.test(msgText)) msgText = "That email address is already used by another account.";
        show("Profile saved, but the email change failed: " + msgText, true);
        return;
      }
      show("Profile saved. A confirmation email was sent to " + enteredEmail + ". Open the link in it to finish; your email only changes after you confirm. Check spam too.", false);
      return;
    }
    show("Profile saved.", false);
    setTimeout(() => { if (msg.textContent === "Profile saved.") show("", false); }, 3000);
  } catch (e) {
    show("Unexpected error: " + (e && e.message ? e.message : e), true);
  } finally { $("save").disabled = false; }
};
$("previewPublic").onclick = () => { if (ctx) openMemberProfile(ctx.user.id); };
document.querySelectorAll(".pw-eye").forEach(eye => {
  eye.onclick = () => {
    const input = eye.previousElementSibling;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    eye.setAttribute("aria-pressed", String(show));
    eye.setAttribute("aria-label", show ? "Hide password" : "Show password");
  };
});
function confirmRemembered() {
  return new Promise(resolve => {
    const dialog = el("div", "modal-backdrop");
    const box = el("div", "modal-card");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.append(el("h2", "", "Do you remember your new password?"));
    box.appendChild(el("p", "", "Make sure you remember it. When you click Yes you will be logged out and must log in again with the new password."));
    const no = el("button", "ghost", "No, go back");
    const yes = el("button", "", "Yes, I remember it");
    const answer = value => { dialog.remove(); resolve(value); };
    no.onclick = () => answer(false);
    yes.onclick = () => answer(true);
    dialog.onclick = e => { if (e.target === dialog) answer(false); };
    box.append(no, document.createTextNode(" "), yes);
    dialog.appendChild(box);
    document.body.appendChild(dialog);
    no.focus();
  });
}
$("changePassword").onclick = async () => {
  const password = $("newPassword").value;
  if (password.length < 8) { show("Password must be at least 8 characters.", true); return; }
  if (password === "@Default") { show("Choose a password other than the default one.", true); return; }
  if (password !== $("confirmPassword").value) { show("Passwords do not match.", true); return; }
  if (!(await confirmRemembered())) return;
  $("changePassword").disabled = true;
  const { error } = await sb.auth.updateUser({ password });
  if (error) { $("changePassword").disabled = false; show(error.message, true); return; }
  try { sessionStorage.setItem("portalis_logout_reason", "Password updated. Log in with your new password."); } catch (_) {}
  const { error: signOutError } = await sb.auth.signOut();
  if (signOutError) { show("Password updated, but logging out failed: " + signOutError.message, true); return; }
  location.href = "index.html";
};
init();