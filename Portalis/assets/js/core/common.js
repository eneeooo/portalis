/* ==========================================================================
   Portalis | shared helpers
   --------------------------------------------------------------------------
   File      : assets/js/core/common.js
   Needs     : assets/js/config.js first (it defines the Supabase client `sb`).
   Used by   : almost every page after login (the bead-shop pages, diagnose.html and the public
               log-in / sign-up / password-help pages do not load it).

   WHAT IS IN HERE (in file order; search for the function name):
     Names and titles   LABEL, PRIORITY_ICON, ORDER, CLASS_TITLES, profileTitle(), staffTitle(),
                        loadNicknames(), loadStaffAuthorTitles(), staffAuthorName()
     Profile hover menu showProfilePop(), hideProfilePop()
     Small helpers      el() (build a DOM node), fmtDate(), functionErrorMessage()
     Session + access   isAccountGone(), forceSignOut(), startSessionWatch(), requireAuth()
                        (requireAuth is the gate every protected page calls first)
     Top bar            makeMenuToggle(), makeDropdown(), makeBarClock(), makeBarWeather(), renderBar()
     Fund balance       refreshFundBalance(), renderFundButton() (bottom-right button when money is owed)
     Avatars + toasts   initialsOf(), avatarNode(), showToast()
     Member profile     paintCard(), zodiacFor(), birthdayCountdown(), memberBadgesNode(),
                        loadMbti() (loads features/mbti.js + css on demand), openMemberProfile()
     Who's online       startPresence(), renderOnlineButton(), refreshOnlineUI()
     Math + logout      renderMath() (KaTeX), confirmLogout(), openSuggestion()
     Rich text          renderContent(), renderRich() (reviewer text), renderFlow() (flowcharts)
     Subject manager    renderSubjectManager() (Admin and Officer pages)
     Note cards         noteCard(), noteEditAction()
     Quiz tools         shuffle(), parseBulk(), generateQuestions()
     Reactions          REACTIONS, createReactions() (emoji reactions on notes, memories and comments)
   ========================================================================== */
const LABEL = { urgent: "Urgent", high: "High", medium: "Medium", neutral: "Neutral", low: "Low" };
const PRIORITY_ICON = { urgent: "\ud83d\udd25", high: "\u26a1", medium: "\ud83d\udccc", neutral: "\ud83d\udcac", low: "\ud83c\udf31" };
const ORDER = ["urgent", "high", "medium", "neutral", "low"];
const CLASS_TITLES = {
  "26-22-059": "Treasurer",
  "26-22-060": "Vice President",
  "26-22-061": "PRO",
  "26-22-064": "Auditor",
  "26-22-066": "President",
  "26-22-075": "Secretary"
};

function profileTitle(profile) {
  const classTitle = CLASS_TITLES[profile.student_number];
  if (classTitle) return classTitle;
  return profile.role === "user"
    ? "Student"
    : profile.role.charAt(0).toUpperCase() + profile.role.slice(1);
}

function staffTitle(profile) {
  return profile && (profile.role === "admin" || profile.role === "officer")
    ? profileTitle(profile)
    : "";
}

const nickCache = {};
async function loadNicknames(ids) {
  const wanted = [...new Set((ids || []).filter(id => id && !(id in nickCache)))];
  if (!wanted.length) return;
  wanted.forEach(id => { nickCache[id] = ""; });
  try {
    const { data, error } = await sb.rpc("get_member_nicknames", { p_ids: wanted });
    if (!error) (data || []).forEach(row => { nickCache[row.user_id] = (row.nickname || "").toLowerCase(); });
  } catch (_) { /* nicknames are optional */ }
}

async function loadStaffAuthorTitles(authorIds) {
  const ids = [...new Set((authorIds || []).filter(Boolean))];
  if (!ids.length) return {};
  await loadNicknames(ids);
  const { data, error } = await sb.rpc("staff_author_titles", {
    p_author_ids: ids
  });
  if (error) throw error;
  return Object.fromEntries((data || []).map(row => [row.author_id, row.title]));
}

/* Hover (or tap) a name to get a small "See profile" menu. */
const profilePop = { node: null, timer: 0 };
function hideProfilePop() {
  clearTimeout(profilePop.timer);
  if (profilePop.node) profilePop.node.hidden = true;
}
function hideProfilePopSoon() {
  clearTimeout(profilePop.timer);
  profilePop.timer = setTimeout(hideProfilePop, 220);
}
function showProfilePop(anchor, userId, name) {
  clearTimeout(profilePop.timer);
  if (!profilePop.node) {
    const node = el("div", "profile-pop");
    node.setAttribute("role", "menu");
    node.onmouseenter = () => clearTimeout(profilePop.timer);
    node.onmouseleave = hideProfilePopSoon;
    document.body.appendChild(node);
    profilePop.node = node;
    document.addEventListener("keydown", event => { if (event.key === "Escape") hideProfilePop(); });
    document.addEventListener("click", event => {
      if (!profilePop.node.contains(event.target) && !event.target.closest(".author-name.has-profile")) hideProfilePop();
    });
    window.addEventListener("scroll", hideProfilePop, { passive: true });
  }
  const node = profilePop.node;
  node.replaceChildren();
  node.appendChild(el("span", "profile-pop-name", name || "Classmate"));
  const see = el("button", "", "\ud83d\udc64 See profile");
  see.type = "button";
  see.setAttribute("role", "menuitem");
  see.onclick = () => { hideProfilePop(); openMemberProfile(userId); };
  node.appendChild(see);
  node.hidden = false;
  const rect = anchor.getBoundingClientRect();
  const width = node.offsetWidth || 200;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  node.style.left = (left + window.scrollX) + "px";
  node.style.top = (rect.bottom + window.scrollY + 4) + "px";
}

function staffAuthorName(name, title, userId) {
  const identity = el("span", "author-identity");
  let nameNode;
  if (userId) {
    nameNode = el("button", "author-name has-profile", name || "user");
    nameNode.type = "button";
    nameNode.title = "See profile";
    nameNode.setAttribute("aria-haspopup", "menu");
    nameNode.onmouseenter = () => showProfilePop(nameNode, userId, name);
    nameNode.onmouseleave = hideProfilePopSoon;
    nameNode.onfocus = () => showProfilePop(nameNode, userId, name);
    nameNode.onclick = event => { event.stopPropagation(); showProfilePop(nameNode, userId, name); };
  } else {
    nameNode = el("span", "author-name", name || "user");
  }
  identity.appendChild(nameNode);
  const nick = userId && nickCache[userId];
  if (nick) identity.appendChild(el("span", "author-nick", "(" + nick + ")"));
  if (title) identity.appendChild(el("span", "staff-title-card", title));
  return identity;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text;
  return e;
}
function fmtDate(d) { return new Date(d).toLocaleString(); }

/* Reads the real reason out of a supabase-js Edge Function error
   (our own {error}, or the gateway's {code,message} / plain text). */
async function functionErrorMessage(error, fallback) {
  if (!error) return fallback || "Unknown error.";
  if (error.name === "FunctionsFetchError") {
    return "the function is not reachable (not deployed in this project, or blocked by CORS).";
  }
  if (error.context instanceof Response) {
    const res = error.context.clone();
    const status = res.status;
    let text = "";
    try { text = await res.text(); } catch (_) {}
    try {
      const body = JSON.parse(text);
      const reason = body.error || body.message || body.msg || body.code;
      if (reason) return reason + " (HTTP " + status + ")";
    } catch (_) {}
    if (text) return text.slice(0, 200) + " (HTTP " + status + ")";
    return "HTTP " + status + " with no message";
  }
  return error.message || fallback || "Unknown error.";
}

/* ---------- session validity: sign out when the account is removed ---------- */
function isAccountGone(error) {
  if (!error) return false;
  const status = error.status;
  const code = String(error.code || "");
  const text = String(error.message || "");
  if (error.name === "AuthRetryableFetchError" || /failed to fetch|network/i.test(text)) return false; // offline != removed
  return status === 401 || status === 403 || status === 404 ||
    /user_not_found|bad_jwt|session_not_found|session_expired|refresh_token/i.test(code) ||
    /does not exist|not found|invalid jwt|invalid refresh token|refresh token/i.test(text);
}

async function forceSignOut(reason) {
  try { await sb.auth.signOut({ scope: "local" }); } catch (_) { /* local cleanup below */ }
  try { sessionStorage.setItem("portalis_logout_reason", reason || "You have been signed out."); } catch (_) {}
  location.href = "index.html";
}

let sessionWatchStarted = false;
function startSessionWatch() {
  if (sessionWatchStarted) return;
  sessionWatchStarted = true;
  let checking = false;
  const check = async () => {
    if (checking || document.hidden) return;
    checking = true;
    try {
      const { data, error } = await sb.auth.getUser(); // asks the server, not just the local token
      if (error ? isAccountGone(error) : !data.user) {
        await forceSignOut("Your account was removed or your session expired. Please log in again.");
      }
    } finally { checking = false; }
  };
  sb.auth.onAuthStateChange(event => {
    if (event === "SIGNED_OUT") {
      try { if (!sessionStorage.getItem("portalis_logout_reason")) sessionStorage.setItem("portalis_logout_reason", "You have been signed out."); } catch (_) {}
      location.href = "index.html";
    }
  });
  setInterval(check, 60000);
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);

  /* Auto logout after 15 minutes without activity. The last-activity time lives in localStorage,
     so activity in any open tab keeps every tab signed in. */
  const IDLE_LIMIT_MS = 15 * 60 * 1000;
  const IDLE_KEY = "portalis_last_activity";
  let lastWrite = 0, idleSignedOut = false;
  const signOutIfIdle = () => {
    if (Date.now() - Number(localStorage.getItem(IDLE_KEY)) <= IDLE_LIMIT_MS) return false;
    if (!idleSignedOut) { idleSignedOut = true; forceSignOut("You were signed out after 15 minutes of inactivity. Please log in again."); }
    return true;
  };
  const markActive = () => {
    const now = Date.now();
    if (now - lastWrite < 5000 || signOutIfIdle()) return;
    lastWrite = now;
    localStorage.setItem(IDLE_KEY, String(now));
  };
  localStorage.setItem(IDLE_KEY, String(Date.now()));
  ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"].forEach(name => window.addEventListener(name, markActive, { passive: true, capture: true }));
  setInterval(signOutIfIdle, 30000);
  document.addEventListener("visibilitychange", signOutIfIdle);
  window.addEventListener("focus", signOutIfIdle);
}

async function requireAuth(adminOnly) {
  const { data, error } = await sb.auth.getSession();
  if (error) {
    if (isAccountGone(error)) { await forceSignOut("Your session expired. Please log in again."); return null; }
    document.body.insertAdjacentText("afterbegin", error.message); return null;
  }
  if (!data.session) { location.href = "index.html"; return null; }

  // getSession() only reads the local token, so confirm the account still exists on the server.
  const { data: userData, error: userError } = await sb.auth.getUser();
  if (userError) {
    if (isAccountGone(userError)) { await forceSignOut("Your account was removed. Please contact an admin."); return null; }
    alert("Cannot reach Supabase: " + userError.message);
    return null;
  }
  if (!userData.user) { await forceSignOut("Your account was removed. Please contact an admin."); return null; }

  const { data: prof, error: profileError } = await sb.from("profiles")
    .select("role,full_name,student_number,avatar_url,bar_card_color")
    .eq("id", userData.user.id)
    .maybeSingle();
  if (profileError) { alert("Unable to load your profile: " + profileError.message); return null; }
  if (!prof) {
    await forceSignOut("Your profile no longer exists. Sign up again or contact an admin.");
    return null;
  }
  const { data: mustChange, error: mustChangeError } = await sb.rpc("must_change_password");
  if (mustChangeError) { alert("Unable to check your password status: " + mustChangeError.message); return null; }
  if (mustChange && !location.pathname.endsWith("/profile.html")) { location.href = "profile.html"; return null; }
  const role = prof.role;
  const isAdmin = role === "admin" || role === "officer";
  if (adminOnly && role !== "admin") { location.href = "dashboard.html"; return null; }
  if (!isAdmin) {
    const { data: isMember, error: membershipError } = await sb.rpc("is_class_12_member");
    if (membershipError) {
      alert("Unable to verify class access: " + membershipError.message);
      return null;
    }
    if (!isMember) {
      await forceSignOut("This account is not registered as a member of class 12.");
      return null;
    }
  }
  startSessionWatch();
  return { user: userData.user, profile: prof, role: role, isAdmin, mustChangePassword: mustChange };
}

/* Phones: the top bar shrinks to the profile + a Menu button; every tab lives inside the menu. */
function installBarMenuStyles() {
  if (document.getElementById("barMenuStyle")) return;
  const style = document.createElement("style");
  style.id = "barMenuStyle";
  /* Below ~980px the bar shrinks to the profile + a Menu button. Opening it shows each dropdown as an accordion. */
  style.textContent =
    ".bar-who { display: contents; }" +
    ".bar-weather { display: flex; align-items: stretch; gap: 8px; }" +
    ".bar-weather-day { display: flex; align-items: center; gap: 8px; padding: 4px 12px; border: 2.5px solid #000; border-radius: 0; background: #e3f2fd; box-shadow: 3px 3px 0 #000; line-height: 1.1; }" +
    ".bar-weather-day > div { display: flex; flex-direction: column; }" +
    ".bar-weather-icon { font-size: 26px; line-height: 1; }" +
    ".bar-weather-label { font-size: 13px; opacity: 0.75; }" +
    ".bar-weather-temp { font-size: 18px; font-weight: bold; white-space: nowrap; }" +
    ".bar-weather-rain { font-size: 13px; opacity: 0.8; }" +
    ".bar-weather-msg { font-size: 14px; opacity: 0.75; }" +
    ".bar .bar-profile { align-self: stretch; padding: 5px 16px 5px 10px; border: 2.5px solid #000; box-shadow: 3px 3px 0 #000; }" +
    ".bar-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }" +
    ".bar .bar-meta .profile-role { margin: 0; padding: 0 8px; border: 0; font-size: 14px; line-height: 1.1; }" +
    ".bar button.nav-logout { margin: 0; background: #ff8f8f; color: #000; cursor: pointer; }" +
    ".bar button.nav-logout:hover { background: #ffb3b3; color: #000; }" +
    "button.menu-toggle { display: inline-flex; align-items: center; gap: 8px; flex: none; margin: 0; min-height: 42px; padding: 6px 14px; border: 2.5px solid #000; border-radius: 0; background: #f6b8dc; color: #000; font-size: 17px; font-weight: bold; box-shadow: 2px 2px 0 #000; }" +
    "button.menu-toggle:hover { background: #fff0f8; }" +
    "button.menu-toggle:focus-visible { outline: 3px solid #000; outline-offset: 3px; }" +
    "button.menu-toggle svg { width: 18px; height: 18px; display: block; }" +
    ".bar .nav-more-btn .nav-caret { transition: transform 0.15s; }" +
    ".bar .nav-more.open .nav-caret { transform: rotate(180deg); }" +
    "@media (min-width: 981px) {" +
    "  .bar { grid-template-columns: auto auto auto minmax(0, 1fr) auto; grid-template-areas: \"profile clock weather controls menu\" \"nav nav nav nav nav\"; }" +
    "  .bar .bar-clock { justify-self: start; align-self: stretch; }" +
    "  .bar .bar-weather { grid-area: weather; align-self: stretch; }" +
    "  .bar button.menu-toggle { grid-area: menu; justify-self: end; }" +
    "  .bar .nav { display: none; }" +
    "  .bar.menu-open .nav { display: flex; padding-top: 12px; border-top: 2px dashed #000; }" +
    "}" +
    "@media (max-width: 980px) {" +
    "  .bar { justify-content: space-between; align-items: center; gap: 10px; padding: 10px 12px; margin-bottom: 24px; }" +
    "  .bar-profile { flex: 1; min-width: 0; flex-direction: row; text-align: left; gap: 10px; }" +
    "  .bar-profile .bar-avatar { width: 42px; height: 42px; flex: none; font-size: 17px; }" +
    "  .bar-who { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; gap: 2px; }" +
    "  .bar-profile .bar-name { max-width: 100%; font-size: 17px; }" +
    "  .bar-profile .bar-student-number { font-size: 13px; }" +
    "  .bar .bar-meta .profile-role { font-size: 13px; }" +
    "  .bar-weather { flex: 0 0 100%; }" +
    "  .bar-weather-day { flex: 1; min-width: 0; padding: 4px 10px; }" +
    "  .bar .nav, .bar .profile-controls { display: none; }" +
    "  .bar.menu-open .nav { display: flex; flex: 0 0 100%; flex-direction: column; align-items: stretch; gap: 8px; padding-top: 10px; border-top: 2px dashed #000; }" +
    "  .bar.menu-open .nav-link { justify-content: flex-start; width: 100%; min-height: 46px; padding: 8px 16px; font-size: 18px; border-radius: 0; }" +
    "  .bar .nav-more { display: block; width: 100%; }" +
    "  .bar.menu-open button.nav-more-btn { display: flex; justify-content: space-between; align-items: center; margin: 0; }" +
    "  .bar .nav-more-panel { display: none; flex-direction: column; gap: 6px; margin: 8px 0 4px 14px; padding-left: 16px; }" +
    /* tree lines: ::after is the trunk from the parent tab (ends at the last sub tab), ::before is the branch into each one */
    "  .bar .nav-more-panel .nav-link { position: relative; }" +
    "  .bar .nav-more-panel .nav-link::before, .bar .nav-more-panel .nav-link::after { content: ''; position: absolute; left: -18px; background: #000; pointer-events: none; }" +
    "  .bar .nav-more-panel .nav-link::before { top: calc(50% - 1.5px); width: 16px; height: 3px; }" +
    "  .bar .nav-more-panel .nav-link::after { top: -10px; bottom: -2px; width: 3px; }" +
    "  .bar .nav-more-panel .nav-link:last-child::after { bottom: calc(50% - 1.5px); }" +
    "  .bar .nav-more.open .nav-more-panel { display: flex; }" +
    "}";
  document.head.appendChild(style);
}

function makeMenuToggle(bar, nav) {
  const toggle = el("button", "menu-toggle");
  toggle.type = "button";
  toggle.setAttribute("aria-controls", "barNav");
  const icons = {
    open: '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M2 4.5 H16 M2 9 H16 M2 13.5 H16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>',
    close: '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3.5 3.5 L14.5 14.5 M14.5 3.5 L3.5 14.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>'
  };
  const set = open => {
    bar.classList.toggle("menu-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.innerHTML = (open ? icons.close : icons.open) + "<span>" + (open ? "Close" : "Menu") + "</span>";
  };
  set(false);
  toggle.onclick = event => { event.stopPropagation(); set(!bar.classList.contains("menu-open")); };
  document.addEventListener("click", event => {
    if (bar.classList.contains("menu-open") && !bar.contains(event.target)) set(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && bar.classList.contains("menu-open")) { set(false); toggle.focus(); }
  });
  return toggle;
}

let dropdownCount = 0;
function makeDropdown(label, linkElements, isActive) {
  const wrap = el("div", "nav-more");
  const button = el("button", "nav-link nav-more-btn" + (isActive ? " on" : ""));
  button.type = "button";
  button.setAttribute("aria-haspopup", "true");
  const panel = el("div", "nav-more-panel");
  panel.id = "barDropdown" + (++dropdownCount);
  button.setAttribute("aria-controls", panel.id);
  button.append(label + " ", el("span", "nav-caret", "\u25be"));
  linkElements.forEach(link => panel.appendChild(link));
  const set = open => {
    wrap.classList.toggle("open", open);
    button.setAttribute("aria-expanded", open ? "true" : "false");
  };
  set(false);
  button.onclick = () => set(!wrap.classList.contains("open"));
  // Clicking anywhere outside this dropdown (including another dropdown's button) closes it.
  document.addEventListener("click", event => {
    if (wrap.classList.contains("open") && !wrap.contains(event.target)) set(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && wrap.classList.contains("open")) { set(false); button.focus(); }
  });
  wrap.append(button, panel);
  return wrap;
}

let calendarScriptPromise = null;
function loadCalendarScript() {
  if (window.PortalisCalendar) return Promise.resolve();
  if (!calendarScriptPromise) {
    calendarScriptPromise = new Promise(resolve => {
      const script = document.createElement("script");
      script.src = "assets/js/features/calendar.js?v=1";
      script.onload = resolve;
      script.onerror = resolve; // the clock still works without the calendar popup
      document.head.appendChild(script);
    });
  }
  return calendarScriptPromise;
}

// Live date + time in the top bar; clicking it opens the school calendar (see calendar.js).
function makeBarClock(ctx) {
  const button = el("button", "bar-clock");
  button.type = "button";
  const date = el("span", "bar-clock-date");
  const time = el("span", "bar-clock-time");
  const text = el("span", "bar-clock-text");
  text.append(date, time);
  const badge = el("span", "bar-clock-badge");
  badge.hidden = true;
  button.append(el("span", "bar-clock-icon", "\ud83d\udcc5"), text, badge);
  const dayFormat = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric" });
  const longFormat = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const timeFormat = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit", hour12: true });
  function tick() {
    const now = new Date();
    date.textContent = dayFormat.format(now);
    time.textContent = timeFormat.format(now);
    button.setAttribute("aria-label", longFormat.format(now) + ", " + timeFormat.format(now) + ". Open the calendar");
  }
  tick();
  setInterval(tick, 5000);
  loadCalendarScript().then(() => { if (window.PortalisCalendar) window.PortalisCalendar.attachBar(button, ctx); });
  return button;
}

/* Today + tomorrow forecast for Manila from Open-Meteo (free, no key). */
const WEATHER_URL = "https://api.open-meteo.com/v1/forecast?latitude=14.5995&longitude=120.9842&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FManila&forecast_days=2";
function weatherLook(code) {
  if (code === 0) return ["\u2600\ufe0f", "Clear"];
  if (code === 1) return ["\ud83c\udf24\ufe0f", "Mostly clear"];
  if (code === 2) return ["\u26c5", "Partly cloudy"];
  if (code === 3) return ["\u2601\ufe0f", "Cloudy"];
  if (code === 45 || code === 48) return ["\ud83c\udf2b\ufe0f", "Foggy"];
  if (code >= 51 && code <= 57) return ["\ud83c\udf26\ufe0f", "Drizzle"];
  if (code >= 61 && code <= 67) return ["\ud83c\udf27\ufe0f", "Rain"];
  if (code >= 80 && code <= 82) return ["\ud83c\udf26\ufe0f", "Rain showers"];
  if (code >= 95) return ["\u26c8\ufe0f", "Thunderstorm"];
  return ["\ud83c\udf21\ufe0f", "Weather"];
}

function makeBarWeather() {
  const box = el("div", "bar-weather");
  box.setAttribute("aria-label", "Weather forecast for Manila");
  const paint = daily => {
    box.replaceChildren();
    ["Today", "Tomorrow"].forEach((label, i) => {
      const [icon, words] = weatherLook(daily.weather_code[i]);
      const day = el("div", "bar-weather-day");
      day.title = label + " in Manila: " + words;
      const text = el("div");
      text.append(
        el("span", "bar-weather-label", label),
        el("span", "bar-weather-temp", Math.round(daily.temperature_2m_max[i]) + "\u00b0 / " + Math.round(daily.temperature_2m_min[i]) + "\u00b0"),
        el("span", "bar-weather-rain", daily.precipitation_probability_max[i] + "% rain")
      );
      day.append(el("span", "bar-weather-icon", icon), text);
      box.appendChild(day);
    });
  };
  const load = async () => {
    try {
      const response = await fetch(WEATHER_URL);
      if (!response.ok) throw new Error("Weather service returned " + response.status);
      paint((await response.json()).daily);
    } catch (e) {
      box.replaceChildren(el("span", "bar-weather-msg", "Weather unavailable"));
    }
  };
  load();
  const timer = setInterval(() => { if (box.isConnected) load(); else clearInterval(timer); }, 30 * 60 * 1000);
  return box;
}

/* Top bar profile card: the color chosen on the Profile page, else the default. */
const BAR_CARD_DEFAULT = "#ffd6e7";
function paintBarProfile(node, hex) {
  paintCard(node, hex || BAR_CARD_DEFAULT);
}

/* Next class card (left side of the tab row). Uses the section last picked on the Schedule page, else the first one. */
const CLASS_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const classMinutes = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const classClock = t => ((Number(t.slice(0, 2)) % 12) || 12) + ":" + t.slice(3, 5) + (Number(t.slice(0, 2)) < 12 ? " AM" : " PM");

/* dow: 1 = Monday. Offset 7 covers today's weekday next week. TBA and all-day rows are not classes. */
function findNextClass(rows, dow, minutes) {
  const timed = rows.filter(r => r.day_of_week && r.start_time && r.end_time &&
    !(r.start_time.startsWith("00:00") && r.end_time.startsWith("23:59")));
  for (let offset = 0; offset <= 7; offset++) {
    const day = (dow - 1 + offset) % 7 + 1;
    const found = timed
      .filter(r => r.day_of_week === day && (offset > 0 || classMinutes(r.end_time) > minutes))
      .sort((a, b) => a.start_time.localeCompare(b.start_time))[0];
    if (found) return { row: found, offset, live: offset === 0 && classMinutes(found.start_time) <= minutes };
  }
  return null;
}

async function loadClassRows() {
  const { data: sections, error: sectionError } = await sb.from("schedule_sections").select("name").order("name");
  if (sectionError) throw sectionError;
  const { data: semester, error: semesterError } = await sb.from("semesters").select("term").eq("is_current", true).single();
  if (semesterError) throw semesterError;
  const names = sections.map(s => s.name);
  const saved = localStorage.getItem("portalis.schedule.section");
  const { data, error } = await sb.from("class_schedule").select("day_of_week,start_time,end_time,subject,room")
    .eq("section", names.includes(saved) ? saved : names[0]).eq("term", semester.term);
  if (error) throw error;
  return data;
}

function makeNextClass() {
  const card = el("a", "bar-next");
  card.href = "schedule.html";
  const title = el("span", "bar-next-title", "Loading classes\u2026");
  const detail = el("span", "bar-next-detail");
  card.append(title, detail);
  const paint = rows => {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
    const get = type => parts.find(p => p.type === type).value;
    const next = findNextClass(rows, CLASS_DAYS.indexOf(get("weekday")) + 1, Number(get("hour")) * 60 + Number(get("minute")));
    if (!next) { title.textContent = "No classes scheduled"; detail.textContent = ""; return; }
    const row = next.row;
    const day = next.offset === 0 ? "Today" : next.offset === 1 ? "Tomorrow" : CLASS_DAYS[row.day_of_week - 1];
    const when = next.live ? "Ends " + classClock(row.end_time) : day + " " + classClock(row.start_time);
    title.textContent = (next.live ? "Now: " : "Next: ") + row.subject.split(",")[0];
    detail.textContent = row.room ? when + " \u00b7 " + row.room : when;
    card.title = row.subject;
  };
  loadClassRows().then(rows => {
    paint(rows);
    setInterval(() => paint(rows), 30000);
  }).catch(error => {
    title.textContent = "Schedule unavailable";
    detail.textContent = error.message;
  });
  return card;
}

/* Test accounts only: rolls back everything all test accounts have changed. */
function renderTestUndoButton(ctx) {
  if (!String(ctx.profile.student_number || "").startsWith("00-00-")) return;
  if (document.getElementById("testUndoButton")) return;
  const button = el("button", "", "Undo");
  button.id = "testUndoButton";
  button.type = "button";
  button.style.cssText = "position:fixed;left:16px;bottom:16px;z-index:9999";
  button.onclick = openTestUndoDialog;
  document.body.appendChild(button);
}

function openTestUndoDialog() {
  const dialog = el("div", "modal-backdrop");
  const box = el("div", "modal-card");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  const icon = el("div", "", "\u21BA");
  icon.style.cssText = "width:64px;height:64px;margin:0 auto 18px;border:3px solid #000;border-radius:50%;" +
    "display:grid;place-items:center;font-size:36px;line-height:1;box-shadow:3px 3px 0 #000";
  const title = el("h2", "", "Undo test actions?");
  const message = el("p", "", "This rolls back every change made by all 3 test accounts.");
  const cancel = el("button", "ghost", "Cancel");
  const confirmUndo = el("button", "", "Undo");
  cancel.onclick = () => dialog.remove();
  confirmUndo.onclick = async () => {
    cancel.disabled = confirmUndo.disabled = true;
    confirmUndo.textContent = "Undoing...";
    const { data, error } = await sb.rpc("undo_test_actions");
    title.textContent = error ? "Undo failed" : "Done";
    message.textContent = error ? error.message : data;
    confirmUndo.remove();
    cancel.disabled = false;
    cancel.textContent = error ? "Close" : "OK";
    if (!error) cancel.onclick = () => location.reload();
  };
  box.append(icon, title, message, cancel, document.createTextNode(" "), confirmUndo);
  dialog.appendChild(box);
  document.body.appendChild(dialog);
  cancel.focus();
}

function renderBar(ctx, active) {
  const bar = document.getElementById("bar");
  installBarMenuStyles();
  bar.className = "bar";
  bar.innerHTML = "";
  const identity = el("div", "bar-profile");
  if (ctx.profile.avatar_url) {
    const avatar = el("img", "bar-avatar");
    avatar.src = ctx.profile.avatar_url;
    avatar.alt = "";
    identity.appendChild(avatar);
  } else {
    const initials = (ctx.profile.full_name || ctx.profile.student_number || "Student")
      .split(/\s+/)
      .map(part => part.charAt(0))
      .join("")
      .slice(0, 2)
      .toUpperCase();
    identity.appendChild(el("span", "bar-avatar bar-avatar-fallback", initials));
  }
  const who = el("span", "bar-who");
  const meta = el("span", "bar-meta");
  meta.append(
    el("span", "bar-student-number", ctx.profile.student_number || "Student number not set"),
    el("span", "badge profile-role", profileTitle(ctx.profile))
  );
  who.append(el("span", "bar-name", ctx.profile.full_name || "Student"), meta);
  identity.appendChild(who);
  paintBarProfile(identity, ctx.profile.bar_card_color);
  bar.appendChild(identity);
  renderTestUndoButton(ctx);
  if (ctx.mustChangePassword) {
    // Default password: no tabs, clock or suggestion button, only the way out.
    const locked = el("div", "right profile-controls");
    const lockedOut = el("button", "ghost", "Log out");
    lockedOut.onclick = () => confirmLogout();
    locked.appendChild(lockedOut);
    bar.appendChild(locked);
    return;
  }
  loadNicknames([ctx.user.id]).then(() => {
    const nick = nickCache[ctx.user.id];
    const nameSpan = identity.querySelector(".bar-name");
    if (nick && nameSpan) nameSpan.append(" ", el("span", "bar-nick", "(" + nick + ")"));
  });
  const nav = el("nav", "nav");
  nav.id = "barNav";
  bar.appendChild(makeMenuToggle(bar, nav));
  bar.appendChild(makeBarClock(ctx));
  bar.appendChild(makeBarWeather());
  const makeLink = l => {
    const a = el("a", "nav-link" + (active === l[2] ? " on" : ""), l[1]);
    if (active === l[2]) a.setAttribute("aria-current", "page");
    a.href = l[0];
    return a;
  };
  const studyLinks = [["dashboard.html", "Notes", "notes"], ["reviewer.html", "Reviewers", "reviewers"], ["java-compiler.html", "Java compiler", "java-compiler"]];
  const classLinks = [["schedule.html", "Schedule", "schedule"], ["events.html", "Calendar", "events"], ["funds.html", "Class funds", "funds"], ["attendance.html", "Attendance", "attendance"], ["memories.html", "Memories", "memories"], ["confessions.html", "Confessions", "confessions"]];
  const accountLinks = [["profile.html", "Profile", "profile"]];
  if (ctx.role === "admin") accountLinks.push(["admin.html", "Admin", "admin"]);
  if (ctx.role === "officer") accountLinks.push(["officer.html", "Officer", "officer"]);
  if (ctx.isAdmin) accountLinks.push(["manage.html", "Manage reviewers", "manage"]);
  const makeDropdownFor = (label, links, extras) => makeDropdown(label, links.map(makeLink).concat(extras || []), links.some(l => l[2] === active));
  const logout = el("button", "nav-link nav-logout", "Log out");
  logout.type = "button";
  logout.onclick = () => confirmLogout();
  nav.append(
    makeNextClass(),
    makeDropdownFor("Study", studyLinks),
    makeDropdownFor("Class", classLinks),
    makeLink(["tools.html", "Tools", "tools"]),
    makeDropdownFor("Account", accountLinks, [logout])
  );
  bar.appendChild(nav);

  document.querySelectorAll(".suggestion-circle").forEach(button => button.remove());
  const suggestion = el("button", "suggestion-circle", "?");
  suggestion.type = "button";
  suggestion.title = "Send a suggestion to the admins";
  suggestion.setAttribute("aria-label", "Send a suggestion to the admins");
  suggestion.onclick = () => openSuggestion(ctx);
  makeEdgeTab(suggestion);
  document.body.appendChild(suggestion);
  renderOnlineButton(ctx);
  renderFundButton(ctx);
}

/* ---------- outstanding fund balance (bottom-right button, only when something is owed) ---------- */
const fundState = { button: null, panel: null, items: [], total: 0, timer: 0 };

function pesos(amount) {
  return "\u20b1" + Number(amount).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

async function refreshFundBalance() {
  const button = fundState.button, panel = fundState.panel;
  if (!button || !button.isConnected) return;
  try {
    const { data: funds, error } = await sb.from("funds").select("id,title").order("id");
    if (error) throw error;
    const items = [];
    for (const fund of funds || []) {
      const { data, error: balanceError } = await sb.rpc("get_my_fund_balance", { p_fund_id: fund.id });
      if (balanceError) continue;
      const row = Array.isArray(data) ? data[0] : data;
      const owed = Number(row && row.outstanding);
      // Paid in full or paid ahead (advance credit): nothing is owed, so nothing is shown.
      if (Number.isFinite(owed) && owed > 0) items.push({ id: fund.id, title: fund.title, owed });
    }
    fundState.items = items;
    fundState.total = items.reduce((sum, item) => sum + item.owed, 0);
  } catch (_) {
    fundState.items = [];
    fundState.total = 0;
  }
  const owes = fundState.total > 0;
  button.hidden = !owes;
  document.body.classList.toggle("has-fund-btn", owes);
  if (!owes) { panel.hidden = true; button.setAttribute("aria-expanded", "false"); return; }
  button.querySelector(".fund-amount").textContent = pesos(fundState.total);
  if (!panel.hidden) paintFundPanel();
}

function paintFundPanel() {
  const panel = fundState.panel;
  panel.replaceChildren();
  const head = el("div", "online-head");
  const titleBox = el("div");
  titleBox.append(el("h3", "online-title", "Fund balance"), el("p", "online-sub", "You still need to pay"));
  const close = el("button", "online-close", "\u00d7");
  close.type = "button";
  close.setAttribute("aria-label", "Close");
  close.onclick = () => { panel.hidden = true; fundState.button.setAttribute("aria-expanded", "false"); };
  head.append(titleBox, close);
  panel.appendChild(head);
  panel.appendChild(el("p", "fund-total", pesos(fundState.total)));
  const list = el("ul", "fund-list");
  fundState.items.forEach(item => {
    const row = el("li");
    row.append(el("span", "", item.title), el("strong", "", pesos(item.owed)));
    list.appendChild(row);
  });
  panel.appendChild(list);
  const link = el("a", "btn fund-link", "View your fund balance");
  link.href = "funds.html";
  panel.appendChild(link);
}

function renderFundButton(ctx) {
  document.querySelectorAll(".fund-circle, .fund-panel").forEach(node => node.remove());
  const button = el("button", "fund-circle");
  button.type = "button";
  button.hidden = true;
  button.title = "Outstanding fund balance";
  button.setAttribute("aria-label", "Outstanding fund balance");
  button.setAttribute("aria-expanded", "false");
  button.appendChild(el("span", "fund-sign", "\u20b1"));
  button.appendChild(el("span", "fund-amount", ""));
  makeEdgeTab(button);
  document.body.appendChild(button);
  const panel = el("section", "online-panel fund-panel");
  panel.hidden = true;
  panel.setAttribute("aria-label", "Outstanding fund balance");
  document.body.appendChild(panel);
  fundState.button = button;
  fundState.panel = panel;
  button.onclick = () => {
    panel.hidden = !panel.hidden;
    button.setAttribute("aria-expanded", String(!panel.hidden));
    if (!panel.hidden) paintFundPanel();
  };
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) { panel.hidden = true; button.setAttribute("aria-expanded", "false"); }
  });
  document.addEventListener("click", event => {
    if (!panel.hidden && !panel.contains(event.target) && !button.contains(event.target)) {
      panel.hidden = true;
      button.setAttribute("aria-expanded", "false");
    }
  });
  clearInterval(fundState.timer);
  fundState.timer = setInterval(refreshFundBalance, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshFundBalance(); });
  refreshFundBalance();
}

/* ---------- avatars, toasts ---------- */
function initialsOf(name) {
  return (name || "?").split(/[\s,]+/).filter(Boolean).map(part => part.charAt(0)).join("").slice(0, 2).toUpperCase() || "?";
}

function avatarNode(url, name, cls) {
  if (url) {
    const img = el("img", cls || "avatar-sm");
    img.src = url;
    img.alt = "";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.onerror = () => img.replaceWith(el("span", (cls || "avatar-sm") + " avatar-fallback", initialsOf(name)));
    return img;
  }
  return el("span", (cls || "avatar-sm") + " avatar-fallback", initialsOf(name));
}

function showToast(text, kind) {
  let stack = document.querySelector(".toast-stack");
  if (!stack) {
    stack = el("div", "toast-stack");
    stack.setAttribute("role", "status");
    stack.setAttribute("aria-live", "polite");
    document.body.appendChild(stack);
  }
  const toast = el("div", "toast" + (kind ? " toast-" + kind : ""), text);
  stack.appendChild(toast);
  while (stack.children.length > 3) stack.firstChild.remove();
  setTimeout(() => toast.classList.add("toast-out"), 4200);
  setTimeout(() => toast.remove(), 4700);
}

/* ---------- view a classmate's profile ---------- */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/* ---------- profile card colors + horoscope ---------- */
const CARD_DEFAULTS = { about: "#ffffff", favorites: "#d9f3ff", hobbies: "#fff3a0", fun_facts: "#d9f3ff" };
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

// Paints one profile card with the owner's color. Text turns white on dark colors so it stays readable.
function paintCard(node, hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const ink = (r * 299 + g * 587 + b * 114) / 1000 < 140 ? "#fff" : "#000";
  node.style.background = hex;
  node.style.color = ink;
}

/* Popup background: the color the member chose, else their most-used card color (lightened), else null. */
function profileBackground(cardColors, chosen) {
  if (HEX_COLOR.test(chosen || "")) return chosen.toLowerCase();
  const counts = {};
  Object.keys(CARD_DEFAULTS).forEach(key => {
    const color = cardColors[key];
    if (HEX_COLOR.test(color || "")) counts[color.toLowerCase()] = (counts[color.toLowerCase()] || 0) + 1;
  });
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  if (!top) return null;
  const mixed = [1, 3, 5].map(i => Math.round(parseInt(top[0].slice(i, i + 2), 16) * 0.45 + 255 * 0.55));
  return "#" + mixed.map(v => v.toString(16).padStart(2, "0")).join("");
}

const CAPRICORN = { name: "Capricorn", symbol: "\u2651", range: "Dec 22 - Jan 19", reading: "Disciplined and patient, you climb steadily toward what you want. People lean on your dependability, so remember to rest too." };
// Each sign starts on month*100+day. The last sign whose start is on or before the birthday wins.
const ZODIAC = [
  [101, CAPRICORN],
  [120, { name: "Aquarius", symbol: "\u2652", range: "Jan 20 - Feb 18", reading: "Original and independent, you see ideas other people miss. You care about your friends in your own quiet, loyal way." }],
  [219, { name: "Pisces", symbol: "\u2653", range: "Feb 19 - Mar 20", reading: "Gentle and imaginative, you feel things deeply and notice what others overlook. Your kindness makes you easy to confide in." }],
  [321, { name: "Aries", symbol: "\u2648", range: "Mar 21 - Apr 19", reading: "Bold and energetic, you jump in first and figure it out along the way. Your drive pulls the whole group forward." }],
  [420, { name: "Taurus", symbol: "\u2649", range: "Apr 20 - May 20", reading: "Steady and loyal, you value comfort, good food and people you can trust. Once you make up your mind, nobody moves you." }],
  [521, { name: "Gemini", symbol: "\u264A", range: "May 21 - Jun 20", reading: "Curious and quick-witted, you can talk to anyone about anything. Your mind is always already on the next idea." }],
  [621, { name: "Cancer", symbol: "\u264B", range: "Jun 21 - Jul 22", reading: "Caring and intuitive, you look after the people you love. Home and close friends are where you recharge." }],
  [723, { name: "Leo", symbol: "\u264C", range: "Jul 23 - Aug 22", reading: "Warm and confident, you light up a room without trying. You are generous with praise and love seeing your friends shine." }],
  [823, { name: "Virgo", symbol: "\u264D", range: "Aug 23 - Sep 22", reading: "Thoughtful and detail-minded, you quietly make everything run better. You hold yourself to high standards, so go easy on yourself." }],
  [923, { name: "Libra", symbol: "\u264E", range: "Sep 23 - Oct 22", reading: "Fair-minded and charming, you keep the peace and hate leaving anyone out. Choosing can take a while, but you usually land on what is balanced." }],
  [1023, { name: "Scorpio", symbol: "\u264F", range: "Oct 23 - Nov 21", reading: "Intense and determined, you go deep instead of staying on the surface. You are fiercely loyal to the few people you let in." }],
  [1122, { name: "Sagittarius", symbol: "\u2650", range: "Nov 22 - Dec 21", reading: "Adventurous and honest, you chase new places and big questions. Your humor keeps the group laughing on any trip." }],
  [1222, CAPRICORN]
];
function zodiacFor(month, day) {
  const key = month * 100 + day;
  return ZODIAC.filter(([start]) => start <= key).pop()[1];
}

/* Days until the next birthday, counted from today's date in Manila. */
function birthdayCountdown(month, day) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(new Date());
  const part = type => Number(parts.find(p => p.type === type).value);
  const year = part("year");
  const today = Date.UTC(year, part("month") - 1, part("day"));
  let next = Date.UTC(year, month - 1, day);
  if (next < today) next = Date.UTC(year + 1, month - 1, day);
  const days = Math.round((next - today) / 86400000);
  if (days === 0) return "Today!";
  if (days === 1) return "Tomorrow";
  return "in " + days + " days";
}

function lastSeenText(timestamp) {
  if (!timestamp) return "Offline";
  const minutes = Math.floor((Date.now() - new Date(timestamp).getTime()) / 60000);
  if (minutes < 1) return "Last seen just now";
  if (minutes < 60) return "Last seen " + minutes + "m ago";
  if (minutes < 1440) return "Last seen " + Math.floor(minutes / 60) + "h ago";
  if (minutes < 10080) return "Last seen " + Math.floor(minutes / 1440) + "d ago";
  return "Last seen " + new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/* " \u20b150.00" for the Due and Advance badges; other badges have no amount. */
function badgeAmountText(amount) {
  if (amount === null) return "";
  return " \u20b1" + Number(amount).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function memberBadgesNode(userId) {
  const box = el("div", "member-badges");
  sb.from("member_badges").select("amount,badges(name,emoji,color,description,auto_rule)").eq("user_id", userId).then(({ data, error }) => {
    if (error) { box.appendChild(el("p", "msg err", error.message + " (Run migration_profile_extras.sql in the Supabase SQL Editor.)")); return; }
    (data || []).filter(row => row.badges).forEach(({ amount, badges: badge }) => {
      const chip = el("span", "member-badge", badge.emoji + " " + badge.name + badgeAmountText(amount));
      chip.title = badge.description || badge.name;
      paintCard(chip, badge.color);
      box.appendChild(chip);
    });
    if (!box.children.length) box.remove();
  });
  return box;
}

/* Short notes from classmates. Each classmate has one per profile; posting again replaces it. */
function memberShoutoutsNode(userId, onCount) {
  const meId = presence.me && presence.me.user_id;
  const box = el("div", "member-section member-shoutouts");
  box.appendChild(el("h3", "member-label", "Shout-outs"));
  const list = el("div", "");
  const formBox = el("div", "member-shoutout-form");
  const status = el("p", "msg", "");
  box.append(list, formBox, status);

  const fail = text => { status.className = "msg err"; status.textContent = text; };
  async function load() {
    const { data, error } = await sb.rpc("get_member_shoutouts", { p_user_id: userId });
    list.replaceChildren();
    formBox.replaceChildren();
    if (error) { fail(error.message + " (Run migration_profile_extras.sql in the Supabase SQL Editor.)"); return; }
    status.textContent = "";
    const rows = data || [];
    if (onCount) onCount(rows.length);
    if (!rows.length) list.appendChild(el("p", "hint", userId === meId ? "No shout-outs yet." : "No shout-outs yet. Be the first!"));
    rows.forEach(row => {
      const item = el("div", "member-shoutout");
      const head = el("div", "member-shoutout-head");
      head.appendChild(el("strong", "", row.author_name));
      if (row.can_delete) {
        const del = el("button", "ghost member-shoutout-x", "Delete");
        del.type = "button";
        del.onclick = async () => {
          if (!confirm("Delete this shout-out?")) return;
          const { error: deleteError } = await sb.rpc("delete_shoutout", { p_id: row.id });
          if (deleteError) { fail(deleteError.message); return; }
          await load();
        };
        head.appendChild(del);
      }
      item.append(head, el("p", "", row.body));
      list.appendChild(item);
    });
    if (userId === meId) return;
    const mine = rows.find(row => row.author_id === meId);
    const input = el("textarea", "short");
    input.maxLength = 200;
    input.rows = 2;
    input.placeholder = "Say something nice (200 characters max)";
    input.setAttribute("aria-label", "Your shout-out");
    input.value = mine ? mine.body : "";
    const post = el("button", "", mine ? "Update my shout-out" : "Post shout-out");
    post.type = "button";
    post.onclick = async () => {
      post.disabled = true;
      const { error: postError } = await sb.rpc("post_shoutout", { p_user_id: userId, p_body: input.value });
      post.disabled = false;
      if (postError) { fail(postError.message); return; }
      await load();
    };
    formBox.append(input, post);
  }
  load();
  return box;
}

/* Round X button in the top-right corner of the profile card. */
function memberCloseButton(onClose) {
  if (!document.getElementById("memberCloseStyle")) {
    const style = document.createElement("style");
    style.id = "memberCloseStyle";
    style.textContent =
      ".member-card { position: relative; }" +
      ".member-card .member-head { padding-right: 46px; }" +
      "button.member-x { position: absolute; top: 10px; right: 10px; width: 40px; height: 40px; min-width: 40px; min-height: 40px; margin: 0; padding: 0; display: grid; place-items: center; border-radius: 50%; background: #fff; color: #000; border: 2.5px solid #000; box-shadow: none; cursor: pointer; }" +
      "button.member-x svg { width: 16px; height: 16px; display: block; }" +
      "button.member-x:hover { background: #000; color: #fff; box-shadow: none; }" +
      "button.member-x:focus-visible { outline: 3px solid #000; outline-offset: 2px; }";
    document.head.appendChild(style);
  }
  const x = document.createElement("button");
  x.type = "button";
  x.className = "member-x";
  x.setAttribute("aria-label", "Close");
  x.title = "Close";
  x.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3 L13 13 M13 3 L3 13" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>';
  x.onclick = onClose;
  return x;
}

/* mbti.js and mbti.css are loaded on demand, so pages only need common.js for the member card. */
let mbtiLoading = null;
function loadMbti() {
  if (window.Mbti) return Promise.resolve(window.Mbti);
  if (!mbtiLoading) {
    mbtiLoading = new Promise((resolve, reject) => {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "assets/css/features/mbti.css";
      document.head.appendChild(css);
      const script = document.createElement("script");
      script.src = "assets/js/features/mbti.js";
      script.onload = () => resolve(window.Mbti);
      script.onerror = () => reject(new Error("mbti.js could not be loaded."));
      document.head.appendChild(script);
    });
  }
  return mbtiLoading;
}

function openMemberProfile(userId, hint) {
  if (!userId) return;
  hint = hint || {};
  const dialog = el("div", "modal-backdrop");
  const card = el("div", "modal-card member-card");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-label", "Member profile");
  const close = () => { dialog.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = event => { if (event.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  dialog.onclick = event => { if (event.target === dialog) close(); };
  card.appendChild(el("p", "hint", "Loading profile..."));
  dialog.appendChild(card);
  document.body.appendChild(dialog);

  Promise.all([
    sb.rpc("get_member_profile", { p_user_id: userId }),
    sb.rpc("get_member_personality", { p_user_id: userId }),
    loadMbti()
  ]).then(([{ data, error }, personalityResult]) => {
    card.replaceChildren();
    const row = Array.isArray(data) ? data[0] : data;
    if (error || !row) {
      card.appendChild(el("h2", "", "Profile unavailable"));
      card.appendChild(el("p", "msg err", error
        ? error.message + " (Run migration_profile_nickname_online.sql in the Supabase SQL Editor if you have not yet.)"
        : "This profile could not be found."));
      card.appendChild(memberCloseButton(close));
      return;
    }
    const body = el("div", "mc-scroll");
    card.appendChild(body);
    // Only the popup background follows the card colors; the banner keeps the personality colors.
    const cardColors = {};
    Object.keys(CARD_DEFAULTS).forEach(key => { cardColors[key] = row[key + "_color"]; });
    const pageColor = profileBackground(cardColors, row.card_bg_color);
    if (pageColor) card.style.setProperty("--mc-page", pageColor);
    const title = profileTitle({ student_number: row.student_number, role: row.role });
    const personalityRow = personalityResult.error ? null : (Array.isArray(personalityResult.data) ? personalityResult.data[0] : personalityResult.data);
    const typeInfo = personalityRow ? Mbti.TYPES[personalityRow.mbti] : null;

    // Top banner: centered photo, name, chips, small personality avatar in the bottom-left corner. The whole card takes the personality color.
    const banner = el("div", "mc-banner");
    if (typeInfo) {
      const group = Mbti.GROUPS[typeInfo.group];
      card.style.setProperty("--mc-bg", group.bg);
      card.style.setProperty("--mc-accent", group.body);
      banner.dataset.code = personalityRow.mbti;
    }
    const photos = el("div", "mc-photos");
    photos.appendChild(avatarNode(row.avatar_url, row.display_name, "member-avatar mc-photo"));
    banner.appendChild(photos);
    if (personalityRow) banner.appendChild(Mbti.avatarNode(personalityRow.mbti, "md"));
    const nameLine = el("h2", "member-name mc-name", row.display_name || "Student");
    if (row.nickname) nameLine.append(" ", el("span", "member-nick", "(" + row.nickname.toLowerCase() + ")"));
    banner.appendChild(nameLine);
    const chips = el("div", "member-chips mc-chips");
    chips.appendChild(el("span", "staff-title-card member-title", title));
    if (row.student_number) chips.appendChild(el("span", "member-number", row.student_number));
    const online = presence.users.some(u => u.user_id === row.user_id);
    chips.appendChild(el("span", "online-pill" + (online ? " on" : ""), online ? "Online now" : lastSeenText(row.last_seen)));
    banner.appendChild(chips);
    if (personalityRow) banner.appendChild(Mbti.chipNode(personalityRow.mbti));
    body.appendChild(banner);

    // Quick facts as tiles under the banner.
    const stats = el("div", "mc-stats");
    const stat = (label, value, sub) => {
      const tile = el("div", "mc-stat");
      tile.append(el("span", "mc-stat-label", label), el("strong", "mc-stat-value", value));
      if (sub) tile.appendChild(el("span", "mc-stat-sub", sub));
      stats.appendChild(tile);
    };
    const hasBirthday = row.birth_month && row.birth_day;
    const sign = hasBirthday ? zodiacFor(row.birth_month, row.birth_day) : null;
    if (hasBirthday) {
      stat("Birthday", MONTHS[row.birth_month - 1] + " " + row.birth_day, birthdayCountdown(row.birth_month, row.birth_day));
      stat("Sign", sign.symbol + " " + sign.name, sign.range);
    }
    if (stats.children.length) body.appendChild(stats);

    body.appendChild(memberBadgesNode(userId));

    // Profile tab: about, get-to-know notes, horoscope.
    const profilePanel = el("div", "mc-panel");
    const cardColor = key => HEX_COLOR.test(row[key + "_color"] || "") ? row[key + "_color"] : CARD_DEFAULTS[key];

    const about = el("div", "member-section");
    about.appendChild(el("h3", "member-label", "About"));
    about.appendChild(el("p", row.about ? "member-about" : "hint", row.about || "This member has not written anything yet."));
    profilePanel.appendChild(about);
    paintCard(about, cardColor("about"));

    [["favorites", "Favorite things", row.favorites], ["hobbies", "Hobbies", row.hobbies], ["fun_facts", "Fun facts", row.fun_facts]].forEach(([key, label, text]) => {
      if (!text) return;
      const note = el("div", "member-note");
      note.append(el("h3", "member-label", label), el("p", "", text));
      profilePanel.appendChild(note);
      paintCard(note, cardColor(key));
    });

    if (sign) {
      const horoscope = el("div", "member-note member-horoscope");
      horoscope.append(
        el("h3", "member-label", "Horoscope"),
        el("p", "member-sign", sign.symbol + " " + sign.name + " (" + sign.range + ")"),
        el("p", "", sign.reading),
        el("p", "hint", "Just for fun, not a real prediction.")
      );
      profilePanel.appendChild(horoscope);
    }

    // Personality tab.
    const personalityPanel = el("div", "mc-panel");
    const personalityBox = el("div", "member-personality");
    personalityBox.appendChild(el("h3", "member-label", "Personality"));
    if (personalityResult.error) {
      personalityBox.appendChild(el("p", "msg err", personalityResult.error.message + " (Run migration_personality.sql and then migration_personality_no_gender.sql in the Supabase SQL Editor.)"));
    } else if (personalityRow) {
      personalityBox.appendChild(Mbti.personalityNode(personalityRow, { compact: true, noAvatar: true }));
    } else {
      personalityBox.appendChild(el("p", "hint", userId === (presence.me && presence.me.user_id)
        ? "You have not taken the personality quiz yet."
        : "Has not taken the personality quiz yet."));
    }
    personalityPanel.appendChild(personalityBox);

    // Shout-outs tab; its label shows how many there are.
    const shoutPanel = el("div", "mc-panel");
    const tabs = [["Profile", profilePanel], ["Personality", personalityPanel], ["Shout-outs", shoutPanel]];
    const tabBar = el("div", "mc-tabs");
    tabBar.setAttribute("role", "tablist");
    const tabButtons = tabs.map(([label], index) => {
      const button = el("button", "mc-tab", label);
      button.type = "button";
      button.setAttribute("role", "tab");
      button.onclick = () => selectTab(index);
      tabBar.appendChild(button);
      return button;
    });
    const selectTab = index => tabs.forEach(([, panel], i) => {
      panel.hidden = i !== index;
      tabButtons[i].classList.toggle("on", i === index);
      tabButtons[i].setAttribute("aria-selected", i === index ? "true" : "false");
    });
    shoutPanel.appendChild(memberShoutoutsNode(userId, count => { tabButtons[2].textContent = "Shout-outs" + (count ? " (" + count + ")" : ""); }));
    body.appendChild(tabBar);
    tabs.forEach(([, panel]) => body.appendChild(panel));
    selectTab(0);

    const actions = el("div", "mc-actions");
    if (userId === (presence.me && presence.me.user_id)) {
      const edit = el("a", "btn ghost", "Edit my profile");
      edit.href = "profile.html";
      actions.appendChild(edit);
    }
    if (actions.children.length) body.appendChild(actions);
    const closeX = memberCloseButton(close);
    card.appendChild(closeX);
    closeX.focus();
  }).catch(error => {
    card.replaceChildren();
    card.appendChild(el("h2", "", "Profile unavailable"));
    card.appendChild(el("p", "msg err", error.message));
    card.appendChild(memberCloseButton(close));
  });
}

/* ---------- who's online (heartbeat saved in the database) ---------- */
const presence = { users: [], me: null, status: "connecting", error: "", panel: null, button: null, known: new Set(), started: false };

function toastsMuted() {
  try { return localStorage.getItem("portalis_online_toasts") === "off"; } catch (_) { return false; }
}
function setToastsMuted(off) {
  try { localStorage.setItem("portalis_online_toasts", off ? "off" : "on"); } catch (_) {}
}

function startPresence(ctx) {
  if (presence.started) return;
  presence.started = true;
  presence.me = {
    user_id: ctx.user.id,
    name: ctx.profile.full_name || ctx.profile.student_number || "Student",
    title: profileTitle(ctx.profile),
    role: ctx.profile.role,
    avatar_url: ctx.profile.avatar_url || null
  };
  let first = true;

  // One Realtime channel replaces the 20-second database polling: the server pushes joins and leaves.
  const channel = sb.channel("portalis-online", { config: { presence: { key: ctx.user.id } } });

  async function onSync() {
    const state = channel.presenceState();
    const metas = Object.keys(state).map(key => state[key][0]);
    await loadNicknames(metas.map(m => m.user_id));
    const users = metas.map(m => ({
      user_id: m.user_id,
      name: m.name || "Student",
      nickname: nickCache[m.user_id] || "",
      title: m.title,
      role: m.role,
      avatar_url: m.avatar_url || null
    }));
    if (!first && !toastsMuted()) {
      const joined = users.filter(u => u.user_id !== ctx.user.id && !presence.known.has(u.user_id)).map(u => u.nickname || u.name);
      if (joined.length) showToast(joined.length === 1 ? joined[0] + " is online" : joined.length + " classmates came online", "online");
    }
    presence.known = new Set(users.map(u => u.user_id));
    first = false;
    presence.users = users;
    presence.status = "live";
    presence.error = "";
    refreshOnlineUI();
  }

  channel.on("presence", { event: "sync" }, onSync);
  channel.subscribe(async (status, error) => {
    if (status === "SUBSCRIBED") {
      const result = await channel.track(presence.me);
      if (result !== "ok") { presence.status = "error"; presence.error = "track " + result; refreshOnlineUI(); }
    } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
      presence.status = "error";
      presence.error = (error && error.message) || status;
      refreshOnlineUI();
    }
  });
}

/* A floating button that rests half off the right edge. A mouse slides it out on hover (style.css).
   On touch screens the first tap only slides it out for 3 seconds; a tap while it is out opens it. */
function makeEdgeTab(button) {
  button.classList.add("edge-tab");
  let timer;
  button.addEventListener("click", event => {
    if (!matchMedia("(hover: none)").matches) return;
    if (!button.classList.contains("out")) event.stopImmediatePropagation();
    button.classList.add("out");
    clearTimeout(timer);
    timer = setTimeout(() => button.classList.remove("out"), 3000);
  }, true);
}

function renderOnlineButton(ctx) {
  document.querySelectorAll(".online-circle, .online-panel").forEach(node => node.remove());
  const button = el("button", "online-circle");
  button.type = "button";
  button.title = "Who's online";
  button.setAttribute("aria-label", "Who's online");
  button.setAttribute("aria-expanded", "false");
  button.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 14.2c2.7.2 4.5 2.2 4.5 4.8"/></svg>';
  button.appendChild(el("span", "online-count", "0"));
  makeEdgeTab(button);
  document.body.appendChild(button);
  presence.button = button;

  const panel = el("section", "online-panel");
  panel.hidden = true;
  panel.setAttribute("aria-label", "People online now");
  document.body.appendChild(panel);
  presence.panel = panel;

  button.onclick = () => {
    panel.hidden = !panel.hidden;
    button.setAttribute("aria-expanded", String(!panel.hidden));
    if (!panel.hidden) refreshOnlineUI();
  };
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) { panel.hidden = true; button.setAttribute("aria-expanded", "false"); }
  });
  document.addEventListener("click", event => {
    if (!panel.hidden && !panel.contains(event.target) && !button.contains(event.target)) {
      panel.hidden = true;
      button.setAttribute("aria-expanded", "false");
    }
  });
  startPresence(ctx);
  refreshOnlineUI();
}

function refreshOnlineUI() {
  const button = presence.button, panel = presence.panel;
  if (!button || !panel) return;
  const count = presence.users.length;
  const badge = button.querySelector(".online-count");
  badge.textContent = presence.status === "error" ? "!" : String(count);
  button.classList.toggle("has-online", count > 0 && presence.status !== "error");
  button.classList.toggle("is-error", presence.status === "error");
  if (panel.hidden) return;

  panel.replaceChildren();
  const head = el("div", "online-head");
  const titleBox = el("div");
  titleBox.append(el("h3", "online-title", "Online now"), el("p", "online-sub", presence.status === "live" ? count + (count === 1 ? " person" : " people") + " online" : presence.status === "error" ? "Not connected" : "Connecting..."));
  const close = el("button", "online-close", "\u00d7");
  close.type = "button";
  close.setAttribute("aria-label", "Close");
  close.onclick = () => { panel.hidden = true; button.setAttribute("aria-expanded", "false"); };
  head.append(titleBox, close);
  panel.appendChild(head);

  if (presence.status === "error") {
    panel.appendChild(el("p", "online-empty", "The online list could not connect. Check that Realtime is enabled for the Supabase project, then refresh." + (presence.error ? " (" + presence.error + ")" : "")));
  } else if (!count) {
    panel.appendChild(el("p", "online-empty", presence.status === "live" ? "No one else is online right now." : "Checking who is around..."));
  } else {
    const list = el("ul", "online-list");
    presence.users.forEach(user => {
      const item = el("li");
      const row = el("button", "online-row");
      row.type = "button";
      row.title = "View " + user.name + "'s profile";
      const avatar = el("span", "online-avatar-wrap");
      avatar.append(avatarNode(user.avatar_url, user.name, "avatar-sm"), el("span", "online-dot"));
      const text = el("span", "online-text");
      const nameLine = el("span", "online-name", user.name + (user.nickname ? " (" + user.nickname + ")" : "") + (presence.me && user.user_id === presence.me.user_id ? " \u00b7 you" : ""));
      text.append(nameLine, el("span", "online-role", user.title));
      row.append(avatar, text);
      row.onclick = () => openMemberProfile(user.user_id, user);
      item.appendChild(row);
      list.appendChild(item);
    });
    panel.appendChild(list);
  }

  const foot = el("label", "online-foot");
  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.checked = !toastsMuted();
  toggle.onchange = () => setToastsMuted(!toggle.checked);
  foot.append(toggle, document.createTextNode(" Notify me when classmates come online"));
  panel.appendChild(foot);
}

function renderMath(box) {
  if (window.renderMathInElement) {
    window.renderMathInElement(box, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "\\[", right: "\\]", display: true },
        { left: "$", right: "$", display: false },
        { left: "\\(", right: "\\)", display: false }
      ],
      throwOnError: false
    });
  }
  return box;
}

/* Animated goodbye scene for the log out dialog: the duck waddles and waves, the face cries falling tears. */
function installLogoutStyles() {
  if (document.getElementById("logoutSceneStyle")) return;
  const style = document.createElement("style");
  style.id = "logoutSceneStyle";
  style.textContent =
    ".modal-card.logout-card { animation: logoutPop 0.4s cubic-bezier(0.2, 1.4, 0.4, 1); }" +
    ".logout-scene { display: flex; justify-content: center; align-items: flex-end; gap: 4px; height: 92px; margin-bottom: 6px; font-size: 54px; line-height: 1; }" +
    ".logout-duck { display: inline-block; transform-origin: 50% 90%; animation: logoutWaddle 0.7s ease-in-out infinite alternate; }" +
    ".logout-wave { display: inline-block; align-self: center; margin-right: 14px; font-size: 32px; transform-origin: 70% 80%; animation: logoutWave 0.55s ease-in-out infinite alternate; }" +
    ".logout-face-wrap { position: relative; display: inline-block; }" +
    ".logout-face { display: inline-block; animation: logoutSob 0.45s ease-in-out infinite alternate; }" +
    ".logout-tear { position: absolute; top: 58%; left: 14%; font-size: 20px; opacity: 0; animation: logoutTear 1.1s ease-in infinite; }" +
    ".logout-tear.right { left: auto; right: 14%; animation-delay: 0.55s; }" +
    ".modal-backdrop.logging-out .logout-duck { animation: logoutRun 0.45s ease-in forwards; }" +
    "@keyframes logoutPop { from { opacity: 0; transform: scale(0.7) translateY(20px); } to { opacity: 1; transform: none; } }" +
    "@keyframes logoutWaddle { from { transform: translateY(0) rotate(-8deg); } to { transform: translateY(-8px) rotate(8deg); } }" +
    "@keyframes logoutWave { from { transform: rotate(-18deg); } to { transform: rotate(28deg); } }" +
    "@keyframes logoutSob { from { transform: translateY(0) scale(1); } to { transform: translateY(3px) scale(1.07); } }" +
    "@keyframes logoutTear { 0% { opacity: 0; transform: translateY(0) scale(0.5); } 20% { opacity: 1; } 100% { opacity: 0; transform: translateY(34px) scale(1); } }" +
    "@keyframes logoutRun { to { transform: translateX(160px) rotate(12deg); opacity: 0; } }" +
    "@media (prefers-reduced-motion: reduce) { .modal-card.logout-card, .logout-duck, .logout-wave, .logout-face, .logout-tear { animation: none; } .logout-tear { display: none; } }";
  document.head.appendChild(style);
}

function makeLogoutScene() {
  const scene = el("div", "logout-scene");
  scene.setAttribute("aria-hidden", "true");
  const faceWrap = el("span", "logout-face-wrap");
  faceWrap.append(el("span", "logout-face", "\u{1F622}"), el("span", "logout-tear", "\u{1F4A7}"), el("span", "logout-tear right", "\u{1F4A7}"));
  scene.append(el("span", "logout-duck", "\u{1F986}"), el("span", "logout-wave", "\u{1F44B}"), faceWrap);
  return scene;
}

function confirmLogout() {
  installLogoutStyles();
  const dialog = el("div", "modal-backdrop");
  const box = el("div", "modal-card logout-card");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.append(makeLogoutScene(), el("h2", "", "You'll leave?"));
  box.appendChild(el("p", "", "Are you sure you want to log out?"));
  const stay = el("button", "ghost", "Stay");
  const leave = el("button", "", "Log out");
  stay.onclick = () => dialog.remove();
  leave.onclick = async () => {
    leave.disabled = true;
    dialog.classList.add("logging-out");
    await new Promise(resolve => setTimeout(resolve, 450));
    const { error } = await sb.auth.signOut();
    if (error) { dialog.classList.remove("logging-out"); leave.disabled = false; alert(error.message); return; }
    location.href = "index.html";
  };
  box.append(stay, document.createTextNode(" "), leave);
  dialog.appendChild(box);
  dialog.onclick = e => { if (e.target === dialog) dialog.remove(); };
  document.body.appendChild(dialog);
  stay.focus();
}

function openSuggestion(ctx) {
  const dialog = el("div", "modal-backdrop");
  const box = el("form", "modal-card");
  box.appendChild(el("h2", "", "Send a suggestion"));
  const label = el("label", "", "Your message (admins will see your student number)");
  const input = document.createElement("textarea");
  input.maxLength = 1000;
  input.required = true;
  input.placeholder = "What could make Portalis better?";
  const status = el("p", "msg");
  const close = el("button", "ghost", "Cancel");
  close.type = "button";
  close.onclick = () => dialog.remove();
  const send = el("button", "", "Send");
  send.type = "submit";
  box.append(label, input, status, close, document.createTextNode(" "), send);
  box.onsubmit = async event => {
    event.preventDefault();
    const content = input.value.trim();
    if (!content) { status.className = "msg err"; status.textContent = "Write a suggestion first."; return; }
    send.disabled = true;
    const { error } = await sb.from("suggestions").insert({ content, user_id: ctx.user.id });
    if (error) { status.className = "msg err"; status.textContent = error.message; send.disabled = false; return; }
    status.className = "msg ok"; status.textContent = "Suggestion sent to the admins.";
    input.disabled = true;
    send.remove();
  };
  dialog.appendChild(box);
  dialog.onclick = e => { if (e.target === dialog) dialog.remove(); };
  document.body.appendChild(dialog);
  input.focus();
}

/* ---------- note body in the chosen format ---------- */
function renderContent(n) {
  const lines = (n.content || "").split("\n").map(s => s.trim()).filter(Boolean);
  if (n.format === "bullets" || n.format === "numbered") {
    const list = el(n.format === "numbered" ? "ol" : "ul", "fmt-list");
    lines.forEach(t => list.appendChild(el("li", "", t)));
    return renderMath(list);
  }
  return renderMath(el("div", "text", n.content));
}

/* ---------- reviewer text renderer ----------
   BLOCKS
     # Heading / ## Section / ### Sub-section
     ---                          divider line
     - bullet   * bullet          (indent 2 spaces for a sub-bullet, 4 for a third level)
     1. item    1) item           numbered list
     - [ ] todo   - [x] done      checklist
     Term - definition            definition card (also used to make quiz questions)
     Term: definition
     Example: text                example sticky note
     > text                       callout; > Note: / Tip: / Warning: / Remember: / Formula: = coloured callouts
     | a | b |                    table (second row |---|---| makes the first row a header)
     ``` ... ```                  code block (put a language after the first ```)
     ~ text                       plain paragraph (stops "Word: text" turning into a card)
     ```flow ... ```             flowchart, one step per line (see renderFlow)
   INLINE
     **bold**  *italic*  ++underline++  ~~strike~~  `code`
     ==yellow==  ==g:green==  ==b:blue==  ==p:pink==  ==o:orange==  ==r:red==
     $x^2$  $$\frac{a}{b}$$       math (KaTeX)                                            */
const RICH_CALLOUTS = {
  note: ["note", "Note"], tip: ["tip", "Tip"], warning: ["warn", "Watch out"], warn: ["warn", "Watch out"],
  caution: ["warn", "Watch out"], important: ["remember", "Remember"], remember: ["remember", "Remember"],
  key: ["remember", "Key idea"], formula: ["formula", "Formula"]
};

function renderRich(text) {
  installRichStyles();
  const box = el("div", "rich");
  const lines = (text || "").replace(/\r/g, "").replace(/\t/g, "  ").split("\n");
  let listStack = [], definitions = null, lastCallout = null;
  const closeList = () => { listStack = []; };
  const closeDefinitions = () => { definitions = null; };
  const addListItem = (level, tag, node, start) => {
    level = Math.min(level, listStack.length);
    while (listStack.length > level + 1) listStack.pop();
    if (listStack.length === level + 1 && listStack[level].tag !== tag) listStack.splice(level);
    if (listStack.length === level) {
      const parent = level === 0 ? box : listStack[level - 1].list.lastElementChild;
      const list = el(tag, "rich-list rich-depth-" + level);
      if (tag === "ol" && start > 1) list.start = start;
      parent.appendChild(list);
      listStack.push({ list: list, tag: tag });
    }
    listStack[level].list.appendChild(node);
  };
  const splitRow = row => row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    let m;
    if (!line) { closeList(); lastCallout = null; continue; }

    /* code block */
    if ((m = line.match(/^```\s*([\w+#.-]*)\s*$/))) {
      closeList(); closeDefinitions(); lastCallout = null;
      const code = [];
      while (++i < lines.length && !/^\s*```\s*$/.test(lines[i])) code.push(lines[i]);
      if (/^(?:flow|flowchart)$/i.test(m[1])) { box.appendChild(renderFlow(code)); continue; }
      const pre = el("pre", "rich-code");
      if (m[1]) pre.setAttribute("data-lang", m[1]);
      pre.appendChild(el("code", "", code.join("\n")));
      box.appendChild(pre);
      continue;
    }

    /* table */
    if (line.charAt(0) === "|") {
      closeList(); closeDefinitions(); lastCallout = null;
      const rows = [line];
      while (i + 1 < lines.length && lines[i + 1].trim().charAt(0) === "|") rows.push(lines[++i].trim());
      const isSep = r => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(r);
      let header = null, aligns = [], body = rows;
      if (rows.length > 1 && isSep(rows[1])) {
        header = splitRow(rows[0]);
        aligns = splitRow(rows[1]).map(c => /^:-+:$/.test(c) ? "center" : /-:$/.test(c) ? "right" : "left");
        body = rows.slice(2);
      }
      const wrap = el("div", "rx-table-wrap");
      const table = el("table", "rx-table");
      const addRow = (cells, tag, parent) => {
        const tr = document.createElement("tr");
        cells.forEach((c, ci) => {
          const cell = el(tag);
          if (aligns[ci] && aligns[ci] !== "left") cell.style.textAlign = aligns[ci];
          appendRichText(cell, c);
          tr.appendChild(cell);
        });
        parent.appendChild(tr);
      };
      if (header) { const th = el("thead"); addRow(header, "th", th); table.appendChild(th); }
      const tb = el("tbody");
      body.filter(r => !isSep(r)).forEach(r => addRow(splitRow(r), "td", tb));
      table.appendChild(tb);
      wrap.appendChild(table);
      box.appendChild(wrap);
      continue;
    }

    /* divider */
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) {
      closeList(); closeDefinitions(); lastCallout = null;
      box.appendChild(el("hr", "rich-divider"));
      continue;
    }

    /* headings: # big tab, ## section band, ### small label */
    if ((m = line.match(/^(#{1,3})\s+(.+)$/))) {
      closeList(); closeDefinitions(); lastCallout = null;
      const level = m[1].length;
      const heading = el("div", "rx-h rx-h" + level);
      heading.setAttribute("role", "heading");
      heading.setAttribute("aria-level", String(level + 1));
      const label = el("span", "rx-h-text");
      if (/^examples?(?:\s+\d+)?$/i.test(m[2].trim())) heading.classList.add("is-example");
      appendRichText(label, m[2]);
      heading.appendChild(label);
      box.appendChild(heading);
      continue;
    }

    /* callouts (checked before definitions so "> Tip: ..." is not read as a term card) */
    if ((m = line.match(/^>\s?(.*)$/))) {
      closeList(); closeDefinitions();
      const body = m[1].trim();
      const typed = body.match(/^(note|tip|warning|warn|caution|important|remember|key|formula)\s*:\s*(.*)$/i);
      if (!typed && lastCallout) {
        const more = el("p"); appendRichText(more, body); lastCallout.appendChild(more);
        continue;
      }
      const info = typed ? RICH_CALLOUTS[typed[1].toLowerCase()] : null;
      const callout = el("div", "rx-callout is-" + (info ? info[0] : "plain"));
      callout.setAttribute("role", "note");
      const mark = el("span", "rx-callout-mark", info ? RX_MARKS[info[0]] : "\u201C");
      mark.setAttribute("aria-hidden", "true");
      const content = el("div", "rx-callout-body");
      if (info) content.appendChild(el("span", "rx-callout-label", info[1]));
      const p = el("p"); appendRichText(p, typed ? typed[2] : body); content.appendChild(p);
      callout.append(mark, content);
      box.appendChild(callout);
      lastCallout = content;
      continue;
    }
    lastCallout = null;

    /* checklist and bullets (indent = sub-bullet) */
    const level = (indent => indent >= 4 ? 2 : indent >= 2 ? 1 : 0)(raw.match(/^ */)[0].length);
    if ((m = line.match(/^[-*\u2022]\s+\[( |x|X)\]\s+(.+)$/))) {
      closeDefinitions();
      const done = m[1] !== " ";
      const item = el("li", "rich-check" + (done ? " done" : ""));
      item.appendChild(el("span", "rich-box", done ? "\u2713" : ""));
      const span = el("span", "rich-check-text"); appendRichText(span, m[2]); item.appendChild(span);
      addListItem(level, "ul", item);
      continue;
    }
    if ((m = line.match(/^[-*\u2022]\s+(.+)$/))) {
      closeDefinitions();
      const item = el("li"); appendRichText(item, m[1]);
      addListItem(level, "ul", item);
      continue;
    }
    if ((m = line.match(/^(\d+)[.)]\s+(.+)$/))) {
      closeDefinitions();
      const item = el("li"); appendRichText(item, m[2]);
      addListItem(level, "ol", item, Number(m[1]));
      continue;
    }
    closeList();

    /* forced plain paragraph */
    if ((m = line.match(/^~\s+(.+)$/))) {
      closeDefinitions();
      const p = el("p"); appendRichText(p, m[1]); box.appendChild(p);
      continue;
    }

    /* example sticky note */
    if ((m = line.match(/^examples?(?:\s+(\d+))?\s*:\s*(.+)$/i))) {
      closeDefinitions();
      box.appendChild(richExample("Example" + (m[1] ? " " + m[1] : ""), m[2]));
      continue;
    }

    /* Term - definition  /  Term: definition */
    if ((m = splitTermDef(line))) {
      if (/^examples?(?:\s+\d+)?$/i.test(m.term)) {
        closeDefinitions();
        box.appendChild(richExample(m.term, m.def));
        continue;
      }
      if (!definitions) { definitions = el("div", "rx-terms"); box.appendChild(definitions); }
      const card = el("article", "rx-term");
      card.style.setProperty("--tone", RX_TONES[definitions.children.length % RX_TONES.length]);
      const head = el("div", "rx-term-head");
      head.setAttribute("role", "heading");
      head.setAttribute("aria-level", "4");
      const name = el("span"); appendRichText(name, m.term); head.appendChild(name);
      const body = el("div", "rx-term-body"); appendRichText(body, m.def);
      card.append(head, body);
      definitions.appendChild(card);
      continue;
    }
    closeDefinitions();
    const paragraph = el("p");
    appendRichText(paragraph, line);
    box.appendChild(paragraph);
  }
  return renderMath(box);
}

const RX_TONES = ["#f6b8dc", "#cde8ff", "#cdeec7", "#fff3a0", "#ffc17a", "#e3d6ff"];
const RX_MARKS = { note: "i", tip: "\u2726", warn: "!", remember: "\u2605", formula: "\u03A3" };

function richExample(label, text) {
  const example = el("aside", "rx-example");
  example.appendChild(el("span", "rx-badge", label));
  const content = el("div", "rx-example-body");
  appendRichText(content, text);
  example.appendChild(content);
  return example;
}

/* ---------- flowchart ----------
   Put one step per line inside a ```flow block. The arrows between steps are drawn for you.
     (Start)            rounded end   (a bare Start / End line is one too)
     [Do something]     box           (a plain line is a box too)
     <Is it ready?>     diamond       (a plain line ending in ? is one too)
     /Read a number/    input / output
     {int x = 1;}       hexagon, for initialization
     ((A))              on-page connector (circle); the two circles with the same letter are the same point
     [[A]]              off-page connector (pentagon); the two pentagons with the same letter are the same point
   Under a diamond, indent one line per answer: "yes: step" and "no: step".
   More indented lines under an answer add more steps to that branch.
   "back to <step>" draws a loop-back note instead of a step. Branches meet again below. */
function flowSpec(text) {
  const t = text.trim();
  let m;
  if ((m = t.match(/^\(\((.+)\)\)$/))) return { kind: "oncon", text: m[1].trim() };
  if ((m = t.match(/^\[\[(.+)\]\]$/))) return { kind: "offcon", text: m[1].trim() };
  if ((m = t.match(/^\{(.+)\}$/))) return { kind: "init", text: m[1].trim() };
  if ((m = t.match(/^\((.+)\)$/))) return { kind: "end", text: m[1].trim() };
  if ((m = t.match(/^\[(.+)\]$/))) return { kind: "step", text: m[1].trim() };
  if ((m = t.match(/^<(.+)>$/))) return { kind: "decision", text: m[1].trim() };
  if ((m = t.match(/^\/(.+)\/$/))) return { kind: "io", text: m[1].trim() };
  if ((m = t.match(/^(?:back to|go to|goto|loop to|repeat from)\s+(.+)$/i))) return { kind: "loop", text: "back to " + m[1].trim() };
  if (/^(?:start|begin|end|stop)$/i.test(t)) return { kind: "end", text: t };
  return { kind: /\?$/.test(t) ? "decision" : "step", text: t };
}

const FLOW_SHAPES = {
  decision: "50,0 100,50 50,100 0,50",
  io: "9,0 100,0 91,100 0,100",
  init: "14,0 86,0 100,50 86,100 14,100 0,50",
  offcon: "0,0 100,0 100,62 50,100 0,62"
};

function flowNodeEl(spec) {
  const node = el("div", "rx-node is-" + spec.kind);
  if (FLOW_SHAPES[spec.kind]) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "rx-shape");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    const poly = document.createElementNS(ns, "polygon");
    poly.setAttribute("points", FLOW_SHAPES[spec.kind]);
    poly.setAttribute("vector-effect", "non-scaling-stroke");
    svg.appendChild(poly);
    node.appendChild(svg);
  }
  const label = el("span", "rx-node-text");
  if (spec.kind === "loop") label.appendChild(document.createTextNode("\u21BA "));
  appendRichText(label, spec.text);
  node.appendChild(label);
  return node;
}

function flowBranchesEl(branches, isLast) {
  const wrap = el("div", "rx-branches" + (isLast ? " is-last" : ""));
  const specs = branches.map(b => b.steps.map(flowSpec));
  const joins = specs.map(list => !isLast && !(list.length && list[list.length - 1].kind === "loop"));
  const joined = joins.map((j, i) => (j ? i : -1)).filter(i => i >= 0);
  branches.forEach((b, bi) => {
    const col = el("div", "rx-branch");
    col.append(el("span", "rx-tip"), el("span", "rx-branch-label", b.label));
    specs[bi].forEach((spec, si) => {
      if (si && specs[bi][si - 1].kind !== "loop") col.appendChild(el("span", "rx-arrow"));
      col.appendChild(flowNodeEl(spec));
    });
    if (joins[bi]) {
      const pos = joined.length === 1 ? "only" : bi === joined[0] ? "first" : bi === joined[joined.length - 1] ? "last" : "mid";
      col.appendChild(el("span", "rx-join j-" + pos));
    }
    wrap.appendChild(col);
  });
  return wrap;
}

function renderFlow(lines) {
  const items = [];
  let fork = null;
  lines.forEach(raw => {
    if (!raw.trim()) return;
    const indent = raw.match(/^ */)[0].length, line = raw.trim();
    if (fork && indent > 0) {
      const answer = line.match(/^([^:()\[\]<>\/]{1,24}):\s*(.*)$/);
      if (answer && (fork.indent === undefined || indent <= fork.indent)) {
        fork.indent = indent;
        fork.branches.push({ label: answer[1].trim(), steps: answer[2] ? [answer[2]] : [] });
      } else if (fork.branches.length) fork.branches[fork.branches.length - 1].steps.push(line);
      else items.push({ spec: flowSpec(line), branches: [] });
      return;
    }
    const item = { spec: flowSpec(line), branches: [] };
    items.push(item);
    fork = item.spec.kind === "decision" ? item : null;
  });

  const flow = el("div", "rx-flow");
  items.forEach((item, i) => {
    if (i && items[i - 1].spec.kind !== "loop") flow.appendChild(el("span", "rx-arrow"));
    flow.appendChild(flowNodeEl(item.spec));
    if (item.branches.length) flow.appendChild(flowBranchesEl(item.branches, i === items.length - 1));
  });
  const scroll = el("div", "rx-flow-scroll");
  scroll.appendChild(flow);
  const box = el("div", "rx-flowbox");
  box.append(el("span", "rx-flow-tag", "Flowchart"), scroll);
  return box;
}

/* styles for the reviewer blocks above; added once, with their own class names so the older rich-* rules never touch them */
function installRichStyles() {
  if (document.getElementById("richStyle")) return;
  const style = document.createElement("style");
  style.id = "richStyle";
  style.textContent = `
    .rich .rx-h { position: relative; margin: 0; font-family: "Permanent Marker", "Comic Sans MS", cursive; font-weight: normal; line-height: 1.2; color: #000; overflow-wrap: anywhere; }
    .rich .rx-h1 { display: flex; margin: 38px 0 18px; border-bottom: 3px solid #000; }
    .rich .rx-h1 .rx-h-text { margin: 0 0 -3px 4px; padding: 6px 22px 7px; border: 3px solid #000; border-bottom: 0; border-radius: 12px 12px 0 0; background: #000; color: #fff; font-size: clamp(21px, 3.4vw, 30px); }
    .rich .rx-h2 { margin: 30px 0 12px; font-size: clamp(19px, 2.8vw, 25px); }
    .rich .rx-h2 .rx-h-text { display: block; padding: 4px 14px 5px 16px; border-left: 9px solid #000; background: linear-gradient(90deg, #cde8ff 0, #cde8ff 55%, rgba(205, 232, 255, 0) 100%); }
    .rich .rx-h3 { display: flex; align-items: center; gap: 10px; margin: 22px 0 8px; padding-bottom: 4px; border-bottom: 3px dashed #000; font-size: clamp(17px, 2.3vw, 20px); }
    .rich .rx-h3::before { content: ""; flex: none; width: 11px; height: 11px; border: 2px solid #000; background: #fff3a0; transform: rotate(45deg); }
    .rich .rx-h1.is-example .rx-h-text { background: #fff3a0; color: #000; }
    .rich .rx-h2.is-example .rx-h-text { background: linear-gradient(90deg, #fff3a0 0, #fff3a0 55%, rgba(255, 243, 160, 0) 100%); }
    .rich > .rx-h:first-child { margin-top: 0; }

    .rich .rx-terms { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); gap: 18px; margin: 14px 0 22px; }
    .rich .rx-term { min-width: 0; border: 3px solid #000; background: #fffdf5; box-shadow: 4px 5px 0 #000; transition: transform 0.15s ease, box-shadow 0.15s ease; }
    .rich .rx-term:hover { transform: translate(-1px, -2px); box-shadow: 6px 7px 0 #000; }
    .rich .rx-term-head { display: flex; align-items: center; gap: 9px; padding: 7px 12px; border-bottom: 3px solid #000; background: var(--tone, #fff3a0); font-family: "Permanent Marker", "Comic Sans MS", cursive; font-size: 18px; line-height: 1.2; overflow-wrap: anywhere; }
    .rich .rx-term-head::before { content: ""; flex: none; width: 12px; height: 12px; border: 2px solid #000; border-radius: 50%; background: #fff; }
    .rich .rx-term-body { padding: 4px 12px 6px; background: repeating-linear-gradient(transparent 0 25px, #cfe0f3 25px 26px); background-position: 0 4px; font-size: 18px; line-height: 26px; overflow-wrap: anywhere; }

    .rich .rx-example { position: relative; margin: 22px 0; padding: 16px 18px 14px; border: 3px solid #000; background: #fff3a0; box-shadow: 4px 5px 0 #000; transform: rotate(-0.4deg); }
    .rich .rx-example::before { content: ""; position: absolute; top: -12px; left: 50%; width: 64px; height: 20px; border: 1px solid rgba(0, 0, 0, 0.15); background: rgba(255, 255, 255, 0.75); transform: translateX(-50%) rotate(-2deg); }
    .rich .rx-badge { display: inline-block; margin-bottom: 6px; padding: 1px 10px; background: #000; color: #fff; font-family: "Permanent Marker", "Comic Sans MS", cursive; font-size: 15px; }
    .rich .rx-example-body { font-size: 18px; line-height: 1.5; overflow-wrap: anywhere; }

    .rich .rx-callout { display: flex; margin: 16px 0; border: 3px solid #000; background: var(--cbg, #fff); box-shadow: 4px 4px 0 #000; }
    .rich .rx-callout-mark { flex: none; display: grid; place-items: center; width: 46px; border-right: 3px solid #000; background: var(--cmark, #fff3a0); font-family: "Permanent Marker", "Comic Sans MS", cursive; font-size: 22px; }
    .rich .rx-callout-body { flex: 1; min-width: 0; padding: 9px 14px 10px; font-size: 18px; line-height: 1.5; }
    .rich .rx-callout-label { display: block; margin-bottom: 2px; font-family: "Permanent Marker", "Comic Sans MS", cursive; font-size: 14px; letter-spacing: 0.05em; text-transform: uppercase; }
    .rich .rx-callout-body p { margin: 0 0 6px; }
    .rich .rx-callout-body p:last-child { margin-bottom: 0; }
    .rich .rx-callout.is-note { --cbg: #f3f9ff; --cmark: #cde8ff; }
    .rich .rx-callout.is-tip { --cbg: #f4fff2; --cmark: #b9f0b0; }
    .rich .rx-callout.is-warn { --cbg: #fff6ea; --cmark: #ffc17a; }
    .rich .rx-callout.is-remember { --cbg: #fff3fa; --cmark: #f6b8dc; }
    .rich .rx-callout.is-formula { --cbg: #f7f3ff; --cmark: #e3d6ff; }

    .rich .rx-table-wrap { margin: 16px 0 22px; overflow-x: auto; border: 3px solid #000; background: #fff; box-shadow: 4px 5px 0 #000; }
    .rich .rx-table { width: 100%; min-width: 320px; border-collapse: collapse; }
    .rich .rx-table th, .rich .rx-table td { padding: 9px 14px; border: 2px solid #000; text-align: left; vertical-align: top; }
    .rich .rx-table th { border-bottom-width: 3px; background: #cde8ff; color: #000; font-family: "Permanent Marker", "Comic Sans MS", cursive; font-weight: normal; font-size: 17px; }
    .rich .rx-table td { background: #fff; font-size: 18px; }
    .rich .rx-table tbody tr:nth-child(even) td { background: #fffbe0; }
    .rich .rx-table td:first-child { font-weight: bold; }
    .rich .rx-table tr > :first-child { border-left: 0; }
    .rich .rx-table tr > :last-child { border-right: 0; }
    .rich .rx-table thead tr:first-child th, .rich .rx-table tbody:first-child tr:first-child td { border-top: 0; }
    .rich .rx-table tbody tr:last-child td { border-bottom: 0; }

    .rich .rx-flowbox { position: relative; margin: 34px 0 22px; border: 3px solid #000; background: #fff radial-gradient(rgba(0, 0, 0, 0.18) 1px, transparent 1px) 0 0 / 18px 18px; box-shadow: 5px 6px 0 #000; }
    .rich .rx-flow-tag { position: absolute; top: -29px; left: 18px; padding: 2px 14px 0; border: 3px solid #000; border-bottom: 0; border-radius: 10px 10px 0 0; background: #fff3a0; font-family: "Permanent Marker", "Comic Sans MS", cursive; font-size: 15px; line-height: 1.5; }
    .rich .rx-flow-scroll { overflow-x: auto; padding: 24px 16px 28px; }
    .rich .rx-flow { display: flex; flex-direction: column; align-items: center; width: max-content; min-width: 100%; margin: 0 auto; }
    .rich .rx-node { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 130px; max-width: 300px; padding: 12px 20px; text-align: center; font-size: 18px; line-height: 1.25; overflow-wrap: anywhere; }
    .rich .rx-node-text { position: relative; }
    .rich .rx-node.is-step { border: 3px solid #000; background: #cde8ff; box-shadow: 4px 4px 0 #000; }
    .rich .rx-node.is-end { padding: 9px 30px; border: 3px solid #000; border-radius: 999px; background: #000; color: #fff; font-family: "Permanent Marker", "Comic Sans MS", cursive; font-size: 17px; }
    .rich .rx-node.is-decision { min-width: 170px; padding: 30px 58px; }
    .rich .rx-node.is-io { padding: 13px 40px; }
    .rich .rx-node.is-init { min-width: 170px; padding: 17px 42px; }
    .rich .rx-node.is-oncon { box-sizing: border-box; min-width: 0; width: 48px; height: 48px; padding: 0; border: 3px solid #000; border-radius: 50%; background: #fff; box-shadow: 3px 3px 0 #000; font-family: "Permanent Marker", "Comic Sans MS", cursive; font-size: 19px; }
    .rich .rx-node.is-offcon { min-width: 60px; padding: 12px 14px 28px; font-family: "Permanent Marker", "Comic Sans MS", cursive; font-size: 19px; }
    .rich .rx-node.is-loop { min-width: 0; padding: 4px 14px; border: 2px dashed #000; border-radius: 999px; background: #ffc17a; font-size: 16px; }
    .rich .rx-shape { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; filter: drop-shadow(4px 4px 0 #000); }
    .rich .rx-shape polygon { stroke: #000; stroke-width: 3; stroke-linejoin: round; }
    .rich .rx-node.is-decision polygon { fill: #fff3a0; }
    .rich .rx-node.is-io polygon { fill: #cdeec7; }
    .rich .rx-node.is-init polygon { fill: #e3d6ff; }
    .rich .rx-node.is-offcon polygon { fill: #f6b8dc; }
    .rich .rx-arrow { position: relative; display: block; flex: none; width: 0; height: 32px; border-left: 3px solid #000; }
    .rich .rx-arrow::after { content: ""; position: absolute; left: -8.5px; bottom: -1px; border: 7px solid transparent; border-top: 11px solid #000; border-bottom: 0; }
    .rich .rx-branches { display: flex; justify-content: center; align-items: stretch; }
    .rich .rx-branch { position: relative; display: flex; flex-direction: column; align-items: center; min-width: 0; padding: 38px 16px 0; }
    .rich .rx-branch::before { content: ""; position: absolute; top: 0; left: 0; right: 0; border-top: 3px solid #000; }
    .rich .rx-branch:first-child::before { left: 50%; }
    .rich .rx-branch:last-child::before { right: 50%; }
    .rich .rx-branch:only-child::before { display: none; }
    .rich .rx-branch::after { content: ""; position: absolute; top: 0; left: 50%; height: 38px; border-left: 3px solid #000; transform: translateX(-1.5px); }
    .rich .rx-tip { position: absolute; top: 27px; left: 50%; transform: translateX(-50%); border: 7px solid transparent; border-top: 11px solid #000; border-bottom: 0; }
    .rich .rx-branch-label { position: absolute; top: 5px; left: 50%; z-index: 2; padding: 0 9px; border: 2px solid #000; border-radius: 999px; background: #fff; font-size: 15px; line-height: 1.35; white-space: nowrap; transform: translateX(-50%); }
    .rich .rx-join { position: relative; flex: 1 0 40px; align-self: stretch; margin: 0 -16px; pointer-events: none; }
    .rich .rx-branches.is-last .rx-branch { padding-bottom: 8px; }
    .rich .rx-join::before { content: ""; position: absolute; top: 0; bottom: 0; left: 50%; border-left: 3px solid #000; transform: translateX(-1.5px); }
    .rich .rx-join::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; border-bottom: 3px solid #000; }
    .rich .rx-join.j-first::after { left: 50%; }
    .rich .rx-join.j-last::after { right: 50%; }
    .rich .rx-join.j-only::after { display: none; }
    @media (prefers-reduced-motion: reduce) { .rich .rx-term { transition: none; } .rich .rx-term:hover { transform: none; } }
  `;
  document.head.appendChild(style);
}

/* inline formatting. Math spans are matched first and left untouched, so *, == and ++ inside $...$ are safe */
const RICH_INLINE = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])|`([^`\n]+)`|\*\*(.+?)\*\*|==(?:([gbpory]):)?(.+?)==|\+\+(.+?)\+\+|~~(.+?)~~|\*([^*\s](?:[^*\n]*?[^*\s])?)\*/g;
const RICH_COLORS = { g: "hl-green", b: "hl-blue", p: "hl-pink", o: "hl-orange", r: "hl-red" };

function appendRichText(parent, text) {
  const re = new RegExp(RICH_INLINE.source, "g");
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
    let node;
    if (m[1] !== undefined) node = document.createTextNode(m[1]);
    else if (m[2] !== undefined) node = el("code", "rich-inline-code", m[2]);
    else if (m[3] !== undefined) { node = el("strong", "rich-emphasis"); appendRichText(node, m[3]); }
    else if (m[5] !== undefined) { node = el("mark", "rich-highlight" + (m[4] ? " " + RICH_COLORS[m[4]] : "")); appendRichText(node, m[5]); }
    else if (m[6] !== undefined) { node = el("span", "rich-underline"); appendRichText(node, m[6]); }
    else if (m[7] !== undefined) { node = el("del", "rich-strike"); appendRichText(node, m[7]); }
    else { node = el("em", "rich-italic"); appendRichText(node, m[8]); }
    parent.appendChild(node);
    last = re.lastIndex;
  }
  if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
}

/* ---------- subject manager (Admin and Officer) ----------
   Groups subjects by year / semester and sets their order. The Reviewers page picks the
   current semester's subjects from the class schedule by itself. Needs sql/migrations/migration_subject_groups.sql. */
const GROUP_SUGGESTIONS = [
  "First Year - First Semester", "First Year - Second Semester",
  "Second Year - First Semester", "Second Year - Second Semester",
  "Third Year - First Semester", "Third Year - Second Semester",
  "Fourth Year - First Semester", "Fourth Year - Second Semester"
];
const SM_TONES = ["#e3d6ff", "#cfe6ff", "#c9f2d3", "#fff3a0", "#ffdcb3", "#f9cfe3"];
/* remembered between refreshes so searching, filtering and folding survive an edit */
const SM_STATE = { q: "", collapsed: new Set(), compose: "" };

async function renderSubjectManager(root, notify) {
  notify = notify || function () {};
  const keepScroll = window.scrollY;
  const [g, s, t] = await Promise.all([
    sb.from("subject_groups").select("*").order("position").order("id"),
    sb.from("subjects").select("*").order("position").order("code"),
    sb.from("topics").select("id,subject_id")
  ]);
  root.innerHTML = "";
  root.classList.add("sm");
  const failed = g.error || s.error || t.error;
  if (failed) {
    root.appendChild(el("p", "msg err", /subject_groups|group_id|position|schema cache|does not exist|could not find/i.test(failed.message)
      ? "Subject groups are not set up yet. Run migration_subject_groups.sql in the Supabase SQL Editor."
      : failed.message));
    return;
  }
  const groups = g.data, subjects = s.data;
  const topicCount = {};
  (t.data || []).forEach(x => { topicCount[x.subject_id] = (topicCount[x.subject_id] || 0) + 1; });
  const reload = () => renderSubjectManager(root, notify);
  const run = async (query, okText, reloadAfter) => {
    const { error } = await query;
    if (error) {
      notify(/duplicate|unique/i.test(error.message) ? "That name or code is already used." : error.message, true);
      return false;
    }
    if (okText) notify(okText);
    if (reloadAfter) await reload();
    return true;
  };
  const inGroup = id => subjects.filter(x => (x.group_id || null) === id);
  const renumber = (list, table) => Promise.all(list.map((x, i) => x.position === i ? null : sb.from(table).update({ position: i }).eq("id", x.id)).filter(Boolean));
  const move = async (list, index, dir, table) => {
    const j = index + dir;
    if (j < 0 || j >= list.length) return;
    const copy = list.slice();
    [copy[index], copy[j]] = [copy[j], copy[index]];
    const results = await renumber(copy, table);
    const bad = results.find(r => r.error);
    if (bad) return notify(bad.error.message, true);
    await reload();
  };
  const arrows = (list, index, table, label) => {
    const box = el("span", "sm-arrows");
    const up = el("button", "sm-arrow", "\u2191"), down = el("button", "sm-arrow", "\u2193");
    [up, down].forEach(b => { b.type = "button"; });
    up.title = "Move " + label + " up"; down.title = "Move " + label + " down";
    up.setAttribute("aria-label", up.title); down.setAttribute("aria-label", down.title);
    up.disabled = index === 0; down.disabled = index === list.length - 1;
    up.onclick = () => move(list, index, -1, table);
    down.onclick = () => move(list, index, 1, table);
    box.append(up, down);
    return box;
  };
  const groupSelect = value => {
    const sel = el("select", "sm-group-select");
    sel.setAttribute("aria-label", "Group");
    const none = el("option", "", "No group"); none.value = ""; sel.appendChild(none);
    groups.forEach(x => { const o = el("option", "", x.name); o.value = x.id; sel.appendChild(o); });
    sel.value = value ? String(value) : "";
    return sel;
  };
  const updaters = [];
  const refresh = () => updaters.forEach(f => f());

  /* ---- overview stickies ---- */
  const stats = el("div", "sm-stats");
  const stat = (tone, icon, label) => {
    const box = el("div", "sm-stat"); box.style.setProperty("--tone", tone);
    const n = el("strong", "sm-stat-n", "0");
    box.append(el("span", "sm-stat-icon", icon), n, el("span", "sm-stat-label", label));
    stats.appendChild(box);
    return { box, n };
  };
  const stGroups = stat("#cfe6ff", "\uD83D\uDDC2\uFE0F", "Groups");
  const stSubs = stat("#fff3a0", "\uD83D\uDCDA", "Subjects");
  root.appendChild(stats);

  /* ---- toolbar: search, filter, add ---- */
  const toolbar = el("div", "sm-toolbar");
  const search = document.createElement("input");
  search.type = "search"; search.placeholder = "Search code or title"; search.value = SM_STATE.q;
  search.setAttribute("aria-label", "Search subjects"); search.autocomplete = "off";
  const end = el("div", "sm-toolbar-end");
  const foldAll = el("button", "sm-ghost", "Collapse all"); foldAll.type = "button";
  const addSubBtn = el("button", "sm-primary", "+ Subject"), addGrpBtn = el("button", "sm-primary", "+ Group");
  [addSubBtn, addGrpBtn].forEach(b => { b.type = "button"; });
  end.append(foldAll, addSubBtn, addGrpBtn);
  toolbar.append(search, end);
  root.appendChild(toolbar);

  /* ---- add panel (one form at a time) ---- */
  const compose = el("div", "sm-compose");
  const addSubject = el("section", "card sm-add");
  addSubject.appendChild(el("h3", "", "Add a subject"));
  const a1 = el("div", "sm-add-grid");
  const newCode = el("input"); newCode.placeholder = "Code, e.g. ITE113"; newCode.maxLength = 20; newCode.setAttribute("aria-label", "New subject code");
  const newTitle = el("input"); newTitle.placeholder = "Title, e.g. Data Structures"; newTitle.maxLength = 120; newTitle.setAttribute("aria-label", "New subject title");
  const newGroup = groupSelect(groups.length ? groups[0].id : "");
  a1.append(newCode, newTitle, newGroup);
  const addBtn = el("button", "sm-primary", "Add subject"); addBtn.type = "button";
  addBtn.onclick = async () => {
    const c = newCode.value.trim(), ti = newTitle.value.trim();
    if (!c || !ti) return notify("Enter a code and a title.", true);
    const gid = newGroup.value ? Number(newGroup.value) : null;
    const pos = inGroup(gid).length;
    await run(sb.from("subjects").insert({ code: c, title: ti, group_id: gid, position: pos }), c + " added.", true);
  };
  [newCode, newTitle].forEach(i => i.addEventListener("keydown", e => { if (e.key === "Enter") addBtn.click(); }));
  const addFoot = el("div", "sm-add-foot"); addFoot.appendChild(addBtn);
  addSubject.append(a1, addFoot);

  const addGroup = el("section", "card sm-add");
  addGroup.appendChild(el("h3", "", "Add a group"));
  const dl = document.createElement("datalist"); dl.id = "smGroupNames";
  GROUP_SUGGESTIONS.filter(x => !groups.some(y => y.name === x)).forEach(x => { const o = document.createElement("option"); o.value = x; dl.appendChild(o); });
  const gname = el("input"); gname.placeholder = "e.g. Second Year - First Semester"; gname.maxLength = 80; gname.setAttribute("list", "smGroupNames"); gname.setAttribute("aria-label", "New group name");
  const gbtn = el("button", "sm-primary", "Add group"); gbtn.type = "button";
  gbtn.onclick = async () => {
    const v = gname.value.trim();
    if (!v) return notify("Enter a group name.", true);
    await run(sb.from("subject_groups").insert({ name: v, position: groups.length }), "Group added.", true);
  };
  gname.addEventListener("keydown", e => { if (e.key === "Enter") gbtn.click(); });
  const gline = el("div", "sm-add-line"); gline.append(gname, dl, gbtn);
  addGroup.appendChild(gline);
  compose.append(addSubject, addGroup);
  root.appendChild(compose);

  const showCompose = which => {
    SM_STATE.compose = which;
    compose.hidden = !which;
    addSubject.hidden = which !== "subject";
    addGroup.hidden = which !== "group";
    addSubBtn.classList.toggle("on", which === "subject");
    addGrpBtn.classList.toggle("on", which === "group");
    addSubBtn.setAttribute("aria-pressed", which === "subject");
    addGrpBtn.setAttribute("aria-pressed", which === "group");
  };
  addSubBtn.onclick = () => { showCompose(SM_STATE.compose === "subject" ? "" : "subject"); if (SM_STATE.compose) newCode.focus(); };
  addGrpBtn.onclick = () => { showCompose(SM_STATE.compose === "group" ? "" : "group"); if (SM_STATE.compose) gname.focus(); };
  showCompose(SM_STATE.compose);

  /* ---- group cards ---- */
  const list = el("div", "sm-list");
  root.appendChild(list);
  const sections = groups.map((gr, gi) => ({ group: gr, gi: gi, subs: inGroup(gr.id) }));
  const loose = inGroup(null);
  if (loose.length) sections.push({ group: null, subs: loose });

  const drawList = () => {
    list.innerHTML = "";
    const q = SM_STATE.q.trim().toLowerCase();
    const filtering = !!q;
    let drawn = 0;

    sections.forEach(sec => {
      const nameHit = !!(q && sec.group && sec.group.name.toLowerCase().includes(q));
      const matches = sub => !q || nameHit || (sub.code + " " + sub.title).toLowerCase().includes(q);
      const rows = sec.subs.map((sub, i) => ({ sub, i })).filter(x => matches(x.sub));
      if (filtering && !rows.length) return;
      drawn++;

      const key = sec.group ? sec.group.id : "none";
      const tone = sec.group ? SM_TONES[sec.gi % SM_TONES.length] : "#e6e6e6";
      const card = el("section", "card sm-group");
      card.style.setProperty("--tone", tone);
      const folded = !filtering && SM_STATE.collapsed.has(key);
      if (folded) card.classList.add("is-collapsed");

      const head = el("div", "sm-group-head");
      const fold = el("button", "sm-fold"); fold.type = "button";
      fold.appendChild(el("span", "", "\u25BE"));
      fold.title = "Fold or unfold this group";
      fold.setAttribute("aria-expanded", folded ? "false" : "true");
      fold.onclick = () => {
        const c = card.classList.toggle("is-collapsed");
        if (c) SM_STATE.collapsed.add(key); else SM_STATE.collapsed.delete(key);
        fold.setAttribute("aria-expanded", c ? "false" : "true");
      };
      head.appendChild(fold);

      if (sec.group) {
        const name = el("input", "sm-group-name");
        name.value = sec.group.name; name.maxLength = 80; name.setAttribute("aria-label", "Group name");
        name.onchange = async () => {
          const v = name.value.trim();
          if (!v) { name.value = sec.group.name; return notify("A group needs a name.", true); }
          if (await run(sb.from("subject_groups").update({ name: v }).eq("id", sec.group.id), "Group renamed.")) sec.group.name = v; else name.value = sec.group.name;
        };
        head.appendChild(name);
      } else {
        head.appendChild(el("h3", "sm-group-name sm-nogroup", "No group yet"));
      }

      if (sec.group) head.appendChild(arrows(groups, sec.gi, "subject_groups", "group"));

      if (sec.group) {
        const menu = document.createElement("details"); menu.className = "sm-menu";
        const sum = el("summary", "", "\u22EF"); sum.title = "Group actions"; sum.setAttribute("aria-label", "Group actions");
        const pop = el("div", "sm-menu-pop");
        const mDel = el("button", "danger-text", "Delete group"); mDel.type = "button";
        mDel.onclick = () => {
          if (!confirm("Delete the group \"" + sec.group.name + "\"? Its subjects are NOT deleted; they move to \"No group yet\".")) return;
          run(sb.from("subject_groups").delete().eq("id", sec.group.id), "Group deleted.", true);
        };
        pop.appendChild(mDel);
        menu.append(sum, pop);
        head.appendChild(menu);
      }
      card.appendChild(head);

      const body = el("div", "sm-group-body");
      if (!sec.subs.length) body.appendChild(el("p", "hint sm-none", "No subjects here yet. Use \"+ Subject\" above, or move one in with its Group menu."));
      rows.forEach(({ sub, i }) => {
        const row = el("div", "sm-row");
        row.appendChild(arrows(sec.subs, i, "subjects", sub.code));

        const code = el("input", "sm-code"); code.value = sub.code; code.maxLength = 20; code.setAttribute("aria-label", "Subject code");
        const title = el("input", "sm-title"); title.value = sub.title; title.maxLength = 120; title.setAttribute("aria-label", "Subject title");
        const saveField = async (input, field) => {
          const v = input.value.trim();
          if (!v) { input.value = sub[field]; return notify("This cannot be empty.", true); }
          if (v === sub[field]) return;
          if (await run(sb.from("subjects").update({ [field]: v }).eq("id", sub.id), "Subject updated.")) sub[field] = v; else input.value = sub[field];
        };
        code.onchange = () => saveField(code, "code");
        title.onchange = () => saveField(title, "title");
        row.append(code, title);

        const n = topicCount[sub.id] || 0;
        row.appendChild(el("span", "sm-count", n + (n === 1 ? " topic" : " topics")));

        const gsel = groupSelect(sub.group_id);
        gsel.setAttribute("aria-label", "Move " + sub.code + " to group");
        gsel.onchange = () => run(sb.from("subjects").update({ group_id: gsel.value ? Number(gsel.value) : null, position: 9999 }).eq("id", sub.id), sub.code + " moved.", true);
        row.appendChild(gsel);

        const del = el("button", "sm-del", "\uD83D\uDDD1"); del.type = "button";
        del.title = "Delete " + sub.code; del.setAttribute("aria-label", "Delete " + sub.code);
        del.onclick = () => {
          if (!confirm("Delete " + sub.code + "? This also deletes its " + n + " topic(s), their questions and every student's quiz tries.")) return;
          run(sb.from("subjects").delete().eq("id", sub.id), sub.code + " deleted.", true);
        };
        row.appendChild(del);
        body.appendChild(row);
      });
      card.appendChild(body);
      list.appendChild(card);
    });

    if (!drawn) {
      const empty = el("div", "sm-empty");
      empty.appendChild(el("span", "sm-empty-icon", filtering ? "\uD83D\uDD0E" : "\uD83D\uDCDA"));
      empty.appendChild(el("strong", "", filtering ? "No subjects match" : "No subjects yet"));
      empty.appendChild(el("span", "hint", filtering ? "Try a different search or filter." : "Add a group such as \"First Year - First Semester\", then add its subjects."));
      list.appendChild(empty);
    }
    foldAll.hidden = !drawn || filtering;
    foldAll.textContent = sections.every(sec => SM_STATE.collapsed.has(sec.group ? sec.group.id : "none")) ? "Expand all" : "Collapse all";
  };

  foldAll.onclick = () => {
    const keys = sections.map(sec => sec.group ? sec.group.id : "none");
    const allFolded = keys.every(k => SM_STATE.collapsed.has(k));
    keys.forEach(k => { if (allFolded) SM_STATE.collapsed.delete(k); else SM_STATE.collapsed.add(k); });
    drawList();
  };
  search.oninput = () => { SM_STATE.q = search.value; drawList(); refresh(); };

  /* counts that must follow every change */
  updaters.push(() => {
    stGroups.n.textContent = groups.length;
    stSubs.n.textContent = subjects.length;
  });

  /* close an open group menu when clicking elsewhere (bound once per page) */
  if (!window.__smMenuClose) {
    window.__smMenuClose = true;
    document.addEventListener("click", e => {
      document.querySelectorAll(".sm-menu[open]").forEach(m => { if (!m.contains(e.target)) m.removeAttribute("open"); });
    });
  }

  drawList();
  refresh();
  window.scrollTo(0, keepScroll);
}

/* ---------- sticky note card ----------
   o: { canEdit, showStatus, onPriority(n,p), onSubs(n,arr), actions:[buttons], footer(card) } */
function noteTimeAgo(value) {
  const then = new Date(value);
  if (isNaN(then)) return "";
  const minutes = Math.round((Date.now() - then.getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return minutes + " min ago";
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + (hours === 1 ? " hour ago" : " hours ago");
  const days = Math.round(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return days + " days ago";
  return then.toLocaleDateString("en-US", { month: "short", day: "numeric", year: then.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}
function noteAvatar(name, key) {
  const words = String(name || "").replace(/,/g, " ").trim().split(/\s+/).filter(Boolean);
  const avatar = el("span", "note-avatar", words.length ? (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase() : "?");
  let hash = 0;
  String(key || name || "").split("").forEach(ch => { hash = (hash * 31 + ch.charCodeAt(0)) % 360; });
  avatar.style.background = "hsl(" + hash + " 70% 85%)";
  avatar.setAttribute("aria-hidden", "true");
  return avatar;
}

function noteCard(n, o) {
  o = o || {};
  const c = el("div", "note p-" + n.priority);

  const top = el("div", "topline");
  const tags = el("div", "tags");
  tags.appendChild(el("span", "tag", (PRIORITY_ICON[n.priority] || "") + " " + LABEL[n.priority]));
  if (o.showStatus && n.status !== "approved") {
    tags.appendChild(el("span", "tag status " + n.status, n.status === "pending" ? "Awaiting review" : "Rejected"));
  }
  top.appendChild(tags);
  if (o.canPrioritize && o.onPriority) {
    const dots = el("div", "dots");
    ["low", "neutral", "medium", "high", "urgent"].forEach(p => {
      const d = el("button", "dot p-" + p + (p === n.priority ? " on" : ""));
      d.title = "Set to " + LABEL[p];
      d.onclick = () => o.onPriority(n, p);
      dots.appendChild(d);
    });
    top.appendChild(dots);
  }
  c.appendChild(top);

  c.appendChild(el("h3", "ntitle", n.title || "Untitled"));
  if (o.showStatus && n.status === "rejected" && n.reject_reason) {
    c.appendChild(el("div", "reason", "Admin note: " + n.reject_reason));
  }
  if (n.content) {
    const body = el("div", "note-body");
    body.appendChild(renderContent(n));
    c.appendChild(body);
    const text = String(n.content);
    if (text.length > 260 || (text.match(/\n/g) || []).length > 5) {   // long notes fold up with a Read more button
      body.classList.add("clamped");
      const more = el("button", "readmore", "Read more");
      more.type = "button";
      more.setAttribute("aria-expanded", "false");
      more.onclick = () => {
        const open = !body.classList.toggle("clamped");
        more.textContent = open ? "Show less" : "Read more";
        more.setAttribute("aria-expanded", open ? "true" : "false");
      };
      c.appendChild(more);
    }
  }

  const subs = Array.isArray(n.subnotes) ? n.subnotes : [];
  if (subs.length) {
    const done = subs.filter(s => s.done).length;
    const progress = el("div", "progress");
    const track = el("span", "progress-track");
    const fill = document.createElement("i");
    fill.style.width = Math.round(done / subs.length * 100) + "%";
    track.appendChild(fill);
    progress.append(el("span", "progress-text", done + "/" + subs.length + " done"), track);
    c.appendChild(progress);
    const ul = el("ul", "subs");
    subs.forEach((s, i) => {
      const li = el("li", s.done ? "done" : "");
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = !!s.done;
      cb.disabled = !o.canEdit;
      if (o.canEdit && o.onSubs) cb.onchange = () => o.onSubs(n, subs.map((x, j) => j === i ? { text: x.text, done: cb.checked } : x));
      li.append(cb, el("span", "", s.text));
      if (o.canEdit && o.onSubs) {
        const x = el("button", "x", "\u00d7");
        x.title = "Remove subnote";
        x.onclick = () => o.onSubs(n, subs.filter((_, j) => j !== i));
        li.appendChild(x);
      }
      ul.appendChild(li);
    });
    c.appendChild(ul);
  }
  if (o.canEdit && o.onSubs) {
    const row = el("div", "addsub");
    const inp = el("input", "mini");
    inp.placeholder = "Add subnote";
    const plus = el("button", "plus", "+");
    const add = () => { const t = inp.value.trim(); if (t) o.onSubs(n, subs.concat([{ text: t, done: false }])); };
    plus.onclick = add;
    inp.addEventListener("keydown", e => { if (e.key === "Enter") add(); });
    row.append(inp, plus);
    c.appendChild(row);
  }

  const author = el("small", "note-author");
  const who = el("span", "note-who");
  const when = el("time", "note-when", noteTimeAgo(n.created_at));
  when.title = new Date(n.created_at).toLocaleString();
  who.append(staffAuthorName(n.author_name, n.staff_title, n.user_id), when);
  author.append(noteAvatar(n.author_name, n.user_id), who);
  c.appendChild(author);
  if (o.actions && o.actions.length) {
    const row = el("div", "actions");
    o.actions.forEach(b => row.appendChild(b));
    c.appendChild(row);
  }
  if (o.footer) o.footer(c);
  return c;
}

function noteEditAction(note, onSave) {
  const button = el("button", "ghost", "Edit");
  button.type = "button";
  button.onclick = () => {
    const dialog = el("div", "modal-backdrop edit-note-backdrop");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "editNoteHeading");
    const form = el("form", "note composer edit-note-form");
    const heading = el("h2", "", "Edit note");
    heading.id = "editNoteHeading";
    const titleLabel = el("label", "", "Title");
    const title = el("input");
    title.maxLength = 80;
    title.value = note.title || "";
    titleLabel.appendChild(title);

    const priorityLabel = el("label", "", "Importance");
    const priorities = el("div", "prio-pick");
    ["low", "neutral", "medium", "high", "urgent"].forEach(priority => {
      const option = el("label", "p-" + priority);
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "edit-priority";
      input.value = priority;
      input.checked = (note.priority || "medium") === priority;
      option.append(input, el("span", "", LABEL[priority]));
      priorities.appendChild(option);
    });

    const formatLabel = el("label", "", "Format");
    const formats = el("div", "fmt-pick");
    [["text", "Plain"], ["bullets", "\u2022 Bullets"], ["numbered", "1. Numbered"]].forEach(([format, label]) => {
      const option = el("label");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "edit-format";
      input.value = format;
      input.checked = (note.format || "text") === format;
      option.append(input, el("span", "", label));
      formats.appendChild(option);
    });

    const contentLabel = el("label", "", "Details (optional)");
    const content = el("textarea");
    content.value = note.content || "";
    content.placeholder = "Write something...";
    contentLabel.appendChild(content);

    const subnotesLabel = el("label", "", "Subnotes (optional)");
    const subnotes = el("ul", "chips");
    const subnoteInput = el("input");
    subnoteInput.placeholder = "Add a subnote";
    const addSubnote = el("button", "ghost", "+");
    addSubnote.type = "button";
    const subnoteRow = el("div", "subrow");
    subnoteRow.append(subnoteInput, addSubnote);
    const savedSubnotes = Array.isArray(note.subnotes)
      ? note.subnotes.map(item => ({ text: item.text || "", done: !!item.done }))
      : [];

    function renderSubnotes() {
      subnotes.replaceChildren();
      savedSubnotes.forEach((item, index) => {
        const row = el("li");
        const text = el("span", "", item.text);
        const done = document.createElement("input");
        done.type = "checkbox";
        done.checked = item.done;
        done.setAttribute("aria-label", "Mark subnote complete");
        done.onchange = () => { item.done = done.checked; };
        const remove = el("button", "x", "\u00d7");
        remove.type = "button";
        remove.setAttribute("aria-label", "Remove subnote");
        remove.onclick = () => {
          savedSubnotes.splice(index, 1);
          renderSubnotes();
        };
        row.append(done, text, remove);
        subnotes.appendChild(row);
      });
    }

    function appendSubnote() {
      const text = subnoteInput.value.trim();
      if (!text) return;
      savedSubnotes.push({ text, done: false });
      subnoteInput.value = "";
      renderSubnotes();
      subnoteInput.focus();
    }

    addSubnote.onclick = appendSubnote;
    subnoteInput.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        appendSubnote();
      }
    });
    renderSubnotes();

    const status = el("p", "msg");
    const actions = el("div", "edit-note-actions");
    const cancel = el("button", "ghost", "Cancel");
    cancel.type = "button";
    cancel.onclick = () => dialog.remove();
    const save = el("button", "", "Save changes");
    save.type = "submit";
    actions.append(cancel, save);

    form.append(
      heading,
      titleLabel,
      priorityLabel,
      priorities,
      formatLabel,
      formats,
      contentLabel,
      subnotesLabel,
      subnotes,
      subnoteRow,
      status,
      actions,
    );
    form.onsubmit = async event => {
      event.preventDefault();
      const nextTitle = title.value.trim();
      const nextContent = content.value.trim();
      if (!nextTitle && !nextContent && !savedSubnotes.length) {
        status.className = "msg err";
        status.textContent = "A note needs a title, details, or at least one subnote.";
        return;
      }
      save.disabled = true;
      const saved = await onSave(note, {
        title: nextTitle,
        content: nextContent,
        priority: form.querySelector('input[name="edit-priority"]:checked').value,
        format: form.querySelector('input[name="edit-format"]:checked').value,
        subnotes: savedSubnotes,
      });
      if (saved) dialog.remove();
      else save.disabled = false;
    };
    dialog.appendChild(form);
    dialog.onclick = event => {
      if (event.target === dialog) dialog.remove();
    };
    document.body.appendChild(dialog);
    title.focus();
  };
  return button;
}

/* ---------- quiz tools ---------- */
function shuffle(a) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = b[i]; b[i] = b[j]; b[j] = t;
  }
  return b;
}

/* Bulk format (blank line between questions):
     Q: question text
     A) option
     B) option
     Answer: B          <- letter for multiple choice, or the text for identification
   No options + "Answer: True" / "Answer: False" makes a True/False question.            */
function parseBulk(text) {
  const blocks = (text || "").replace(/\r/g, "").split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  const items = [], errors = [];
  blocks.forEach((block, bi) => {
    const lines = block.split("\n").map(l => l.trim()).filter(Boolean);
    let prompt = "", answer = "";
    const opts = [];
    lines.forEach(line => {
      let m;
      if ((m = line.match(/^answer\s*[:=\-]\s*(.+)$/i))) { answer = m[1].trim(); return; }
      if (prompt && (m = line.match(/^([A-Fa-f])\s*[\).:]\s*(.+)$/))) { opts.push({ letter: m[1].toUpperCase(), text: m[2].trim() }); return; }
      if (opts.length === 0) {
        const t = line.replace(/^(?:q(?:uestion)?\s*\d*|\d+)\s*[:.)]\s*/i, "");
        prompt = prompt ? prompt + " " + t : t;
      }
    });
    const tag = "Question " + (bi + 1) + ": ";
    if (!prompt) { errors.push(tag + "no question text"); return; }
    if (!answer) { errors.push(tag + "missing 'Answer:' line"); return; }
    if (opts.length === 0 && /^(true|false)$/i.test(answer)) {
      items.push({ qtype: "mcq", prompt: prompt, options: ["True", "False"], answer: /^true$/i.test(answer) ? "True" : "False" });
      return;
    }
    if (opts.length === 0) { items.push({ qtype: "identification", prompt: prompt, options: [], answer: answer }); return; }
    if (opts.length < 2) { errors.push(tag + "needs at least 2 options"); return; }
    let correct = null;
    const byLetter = opts.find(o => o.letter === answer.toUpperCase());
    if (byLetter) correct = byLetter.text;
    else { const byText = opts.find(o => o.text.toLowerCase() === answer.toLowerCase()); if (byText) correct = byText.text; }
    if (correct === null) { errors.push(tag + "the answer '" + answer + "' does not match any option"); return; }
    items.push({ qtype: "mcq", prompt: prompt, options: opts.map(o => o.text), answer: correct });
  });
  return { items: items, errors: errors };
}

/* Splits "Term - definition" or "Term: definition". The colon in ==g:green== is not a separator. */
function splitTermDef(line) {
  // Blank out math ($..$ and $$..$$) so a "-" or ":" inside a formula is not read as "Term - definition".
  const probe = line
    .replace(/\$\$[^$]*\$\$|\$[^$\n]+\$/g, math => "\u0002".repeat(math.length))
    .replace(/==([gbpory]):/g, "==$1\u0001");
  const m = probe.match(/^(.{2,60}?)\s*(?::|\s[-\u2013\u2014]\s)\s*(.{5,})$/);
  if (!m) return null;
  return { term: line.slice(0, m[1].length).trim(), def: line.slice(line.length - m[2].length).trim() };
}
function stripRichMarks(t) { return t.replace(/\*\*|==(?:[gbpory]:)?|\+\+|~~|`/g, ""); }

/* Reads "Term - definition" or "Term: definition" lines from the reviewer text */
function extractPairs(text) {
  const pairs = [];
  let inCode = false;
  (text || "").replace(/\r/g, "").split("\n").forEach(raw => {
    if (/^\s*```/.test(raw)) { inCode = !inCode; return; }
    if (inCode || /^\s*(?:#|>|\||~\s)/.test(raw)) return;
    const line = raw.replace(/^\s*(?:[-*\u2022]|\d+[.)])\s*(?:\[[ xX]\]\s*)?/, "").trim();
    const m = splitTermDef(line);
    if (m && !/^examples?(?:\s+\d+)?$/i.test(m.term)) pairs.push({ term: stripRichMarks(m.term), def: stripRichMarks(m.def) });
  });
  return pairs;
}

/* style: "mcq" (pick the term) or "identification" (type the term) */
function generateQuestions(text, style, limit) {
  const all = extractPairs(text);
  const chosen = shuffle(all).slice(0, Math.max(1, limit || 10));
  const out = [];
  chosen.forEach(p => {
    if (style === "identification") {
      out.push({ qtype: "identification", prompt: "Identify the term: " + p.def, options: [], answer: p.term });
      return;
    }
    const seen = {};
    seen[p.term.toLowerCase()] = true;
    const distractors = [];
    shuffle(all).forEach(x => {
      const k = x.term.toLowerCase();
      if (!seen[k] && distractors.length < 3) { seen[k] = true; distractors.push(x.term); }
    });
    if (distractors.length < 1) return;
    out.push({ qtype: "mcq", prompt: "Which term matches this description? " + p.def, options: shuffle([p.term].concat(distractors)), answer: p.term });
  });
  return out;
}

/* ==========================================================================
   Reactions (memories, memory comments and note comments share this)
   ========================================================================== */
const REACTIONS = [
  { key: "like", label: "Like", icon: '<path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.3a2 2 0 0 0 2-1.7l1.4-9a2 2 0 0 0-2-2.3z"/><path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/>' },
  { key: "love", label: "Love", icon: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21.2l7.8-7.7 1.1-1.1a5.5 5.5 0 0 0 0-7.8z"/>' },
  { key: "haha", label: "Haha", icon: '<circle cx="12" cy="12" r="9"/><path d="M7.5 9.8q1.2-1.6 2.4 0M14.1 9.8q1.2-1.6 2.4 0"/><path d="M7 13.5h10a5 5 0 0 1-10 0z" fill="currentColor"/>' },
  { key: "wow", label: "Wow", icon: '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="9.8" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="9.8" r="1.1" fill="currentColor" stroke="none"/><ellipse cx="12" cy="16" rx="2" ry="2.7" fill="currentColor" stroke="none"/>' },
  { key: "sad", label: "Sad", icon: '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1.1" fill="currentColor" stroke="none"/><path d="M8.5 17q3.5-3.4 7 0"/>' },
  { key: "angry", label: "Angry", icon: '<circle cx="12" cy="12" r="9"/><path d="M7 8l3.2 1.6M17 8l-3.2 1.6"/><circle cx="9" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.1" fill="currentColor" stroke="none"/><path d="M8.5 17.2q3.5-2.8 7 0"/>' }
];
const REACTION_MAP = {};
REACTIONS.forEach(r => { REACTION_MAP[r.key] = r; });

function reactionSvg(key) {
  const r = REACTION_MAP[key] || REACTION_MAP.like;
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + r.icon + "</svg>";
}

function installReactionStyles() {
  if (document.getElementById("reactionStyle")) return;
  const style = document.createElement("style");
  style.id = "reactionStyle";
  style.textContent = [
    ".react-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 8px 0 2px; line-height: 1.2; }",
    "button.react-btn { display: inline-flex; align-items: center; gap: 7px; margin: 0; min-height: 36px; padding: 4px 13px 4px 9px; border: 2.5px solid #000; border-radius: 999px; background: #fff; color: #000; font: inherit; font-size: 17px; box-shadow: 2px 2px 0 #000; cursor: pointer; }",
    "button.react-btn svg { display: block; flex: none; width: 20px; height: 20px; }",
    "button.react-btn:hover { background: #f6b8dc; color: #000; box-shadow: 2px 2px 0 #000; }",
    "button.react-btn.on, button.react-btn.on:hover { background: #000; color: #fff; }",
    "button.react-btn:focus-visible, button.react-sum:focus-visible, button.react-opt:focus-visible, button.react-tab:focus-visible { outline: 3px solid #000; outline-offset: 3px; }",
    ".react-row.compact button.react-btn { min-height: 30px; padding: 2px 11px 2px 7px; border-width: 2px; font-size: 15px; gap: 6px; }",
    ".react-row.compact button.react-btn svg { width: 16px; height: 16px; }",
    "button.react-sum { display: inline-flex; align-items: center; gap: 6px; margin: 0; padding: 2px 8px 2px 4px; border: 0; border-radius: 999px; background: transparent; color: #000; font: inherit; font-size: 16px; box-shadow: none; cursor: pointer; }",
    "button.react-sum:hover:not(:disabled) { background: #fff0f8; color: #000; box-shadow: none; text-decoration: underline; }",
    "button.react-sum:disabled { cursor: default; }",
    "button.react-sum[hidden] { display: none; }",
    ".react-stack { display: inline-flex; }",
    ".react-mini { display: grid; place-items: center; width: 24px; height: 24px; margin-left: -7px; border: 2px solid #000; border-radius: 50%; background: #fff; color: #000; }",
    ".react-mini:first-child { margin-left: 0; }",
    ".react-mini svg { display: block; width: 14px; height: 14px; }",
    ".react-row.compact .react-mini { width: 21px; height: 21px; }",
    ".react-row.compact .react-mini svg { width: 12px; height: 12px; }",
    ".react-picker { position: absolute; z-index: 1200; display: flex; gap: 4px; padding: 6px; background: #fff; border: 3px solid #000; border-radius: 999px; box-shadow: 3px 3px 0 #000; }",
    ".react-picker[hidden] { display: none; }",
    "button.react-opt { display: grid; place-items: center; width: 40px; height: 40px; margin: 0; padding: 0; border: 2px solid #000; border-radius: 50%; background: #fff; color: #000; box-shadow: none; cursor: pointer; transition: transform .1s; }",
    "button.react-opt svg { display: block; width: 22px; height: 22px; }",
    "button.react-opt:hover { background: #f6b8dc; color: #000; box-shadow: none; transform: translateY(-3px); }",
    "button.react-opt.on, button.react-opt.on:hover { background: #000; color: #fff; }",
    ".react-modal { position: relative; text-align: left; max-width: 420px; }",
    ".react-modal h3 { margin: 0 0 12px; padding-right: 44px; }",
    ".react-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }",
    "button.react-tab { display: inline-flex; align-items: center; gap: 6px; margin: 0; padding: 3px 12px; border: 2px solid #000; border-radius: 999px; background: #fff; color: #000; font: inherit; font-size: 16px; box-shadow: none; }",
    "button.react-tab svg { display: block; width: 16px; height: 16px; }",
    "button.react-tab:hover { background: #f6b8dc; color: #000; box-shadow: none; }",
    "button.react-tab.on, button.react-tab.on:hover { background: #000; color: #fff; }",
    "ul.react-people { list-style: none; margin: 0; padding: 0; max-height: 50vh; overflow-y: auto; border-top: 2px dashed #000; }",
    "li.react-person { display: flex; align-items: center; gap: 10px; padding: 8px 2px; border-bottom: 1.5px dashed #000; }",
    "li.react-person .react-mini { flex: none; width: 30px; height: 30px; margin: 0; }",
    "li.react-person .react-mini svg { width: 17px; height: 17px; }",
    ".react-person-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }",
    ".react-person-nick { opacity: .7; }",
    "button.react-link { margin: 0; padding: 0; border: 0; background: none; color: #000; font: inherit; text-align: left; text-decoration: underline; box-shadow: none; cursor: pointer; }",
    "button.react-link:hover { background: none; color: #000; box-shadow: none; text-decoration-thickness: 2px; }",
    ".react-you { padding: 0 9px; border: 1.5px solid #000; border-radius: 999px; font-size: 13px; }",
    ".react-empty { margin: 12px 0 0; }",
    ".react-toast { position: fixed; left: 50%; bottom: 96px; z-index: 1300; max-width: min(92vw, 460px); transform: translateX(-50%); padding: 10px 16px; background: #000; color: #fff; font-size: 17px; box-shadow: 3px 3px 0 #0005; }"
  ].join("\n");
  document.head.appendChild(style);
}

function reactionToast(text) {
  installReactionStyles();
  document.querySelectorAll(".react-toast").forEach(node => node.remove());
  const toast = el("div", "react-toast", text);
  toast.setAttribute("role", "alert");
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 5000);
}

function friendlyReactionError(error) {
  const text = (error && error.message) || String(error);
  if (/relation|does not exist|schema cache|could not find|function/i.test(text)) {
    return "Reactions are not set up yet. Run migration_memory_reactions.sql and migration_comment_reactions.sql in the Supabase SQL Editor.";
  }
  if (/row-level security|violates/i.test(text)) return "You can only react to approved posts and comments.";
  return text;
}

/* One floating picker shared by every reaction button (so nothing gets clipped inside cards or sliders). */
const reactPicker = { node: null, anchor: null, hideTimer: 0, openTimer: 0, ready: false };

function reactionPickerOpen() { return !!(reactPicker.node && !reactPicker.node.hidden); }

function hideReactPicker() {
  clearTimeout(reactPicker.hideTimer);
  clearTimeout(reactPicker.openTimer);
  if (reactPicker.node) reactPicker.node.hidden = true;
  reactPicker.anchor = null;
}

function scheduleHideReactPicker(ms) {
  clearTimeout(reactPicker.hideTimer);
  reactPicker.hideTimer = setTimeout(hideReactPicker, ms);
}

function showReactPicker(anchor, current, onPick, focusFirst) {
  installReactionStyles();
  if (!reactPicker.node) {
    const node = el("div", "react-picker");
    node.setAttribute("role", "menu");
    node.hidden = true;
    node.addEventListener("mouseenter", () => clearTimeout(reactPicker.hideTimer));
    node.addEventListener("mouseleave", () => scheduleHideReactPicker(300));
    document.body.appendChild(node);
    reactPicker.node = node;
  }
  if (!reactPicker.ready) {
    reactPicker.ready = true;
    document.addEventListener("click", event => {
      if (!event.target.closest(".react-picker, .react-btn")) hideReactPicker();
    });
    document.addEventListener("keydown", event => { if (event.key === "Escape") hideReactPicker(); });
  }
  const node = reactPicker.node;
  node.replaceChildren();
  REACTIONS.forEach(r => {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "react-opt" + (r.key === current ? " on" : "");
    option.title = r.label;
    option.setAttribute("role", "menuitem");
    option.setAttribute("aria-label", r.label + (r.key === current ? " (your reaction, tap to remove)" : ""));
    option.innerHTML = reactionSvg(r.key);
    option.onclick = event => { event.stopPropagation(); hideReactPicker(); onPick(r.key); };
    node.appendChild(option);
  });
  reactPicker.anchor = anchor;
  node.hidden = false;
  const rect = anchor.getBoundingClientRect();
  const width = node.offsetWidth, height = node.offsetHeight;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  let top = rect.top - height - 8;
  if (top < 8) top = rect.bottom + 8;
  node.style.left = (left + window.scrollX) + "px";
  node.style.top = (top + window.scrollY) + "px";
  if (focusFirst) { const first = node.querySelector(".react-opt.on") || node.firstChild; if (first) first.focus(); }
}

/* opts: { table, idColumn, targetId, reactions: [{user_id, reaction, display_name?, nickname?}],
           me: {id, name, nickname}, names: bool (tap the count to see who reacted),
           fetchFresh: async () => array | null, compact: bool } */
function createReactions(opts) {
  installReactionStyles();
  const me = opts.me;
  let list = (opts.reactions || []).map(r => Object.assign({}, r));
  const row = el("div", "react-row" + (opts.compact ? " compact" : ""));
  const btn = el("button", "react-btn");
  btn.type = "button";
  btn.setAttribute("aria-haspopup", "menu");
  const sum = el("button", "react-sum");
  sum.type = "button";
  row.append(btn, sum);

  const mine = () => list.find(r => r.user_id === me.id);

  function render() {
    const my = mine();
    btn.classList.toggle("on", !!my);
    const label = my ? REACTION_MAP[my.reaction].label : "React";
    btn.innerHTML = reactionSvg(my ? my.reaction : "like") + "<span>" + label + "</span>";
    btn.setAttribute("aria-label", my ? "Your reaction: " + label + ". Change it" : "React");
    const counts = {};
    list.forEach(r => { counts[r.reaction] = (counts[r.reaction] || 0) + 1; });
    const top = REACTIONS.map(r => r.key).filter(k => counts[k]).sort((a, b) => counts[b] - counts[a]).slice(0, 3);
    sum.hidden = !list.length;
    sum.innerHTML = '<span class="react-stack">' + top.map(k => '<span class="react-mini">' + reactionSvg(k) + "</span>").join("") + '</span><span class="react-total">' + list.length + "</span>";
    sum.title = REACTIONS.filter(r => counts[r.key]).map(r => r.label + " " + counts[r.key]).join(", ");
    sum.setAttribute("aria-label", list.length + (list.length === 1 ? " reaction" : " reactions") + (opts.names ? ". See who reacted" : ""));
    sum.disabled = !opts.names;
  }

  let chain = Promise.resolve();
  function pick(key) {
    const before = mine();
    const remove = !!before && before.reaction === key;
    list = list.filter(r => r.user_id !== me.id);
    if (!remove) list.push({ user_id: me.id, reaction: key, display_name: me.name, nickname: me.nickname || null });
    render();
    chain = chain.then(async () => {
      const request = remove
        ? sb.from(opts.table).delete().eq(opts.idColumn, opts.targetId).eq("user_id", me.id)
        : sb.from(opts.table).upsert({ [opts.idColumn]: opts.targetId, user_id: me.id, reaction: key }, { onConflict: opts.idColumn + ",user_id" });
      const { error } = await request;
      if (error) {
        list = list.filter(r => r.user_id !== me.id);
        if (before) list.push(before);
        render();
        reactionToast(friendlyReactionError(error));
      }
    });
  }

  const openPicker = focusFirst => { const my = mine(); showReactPicker(btn, my && my.reaction, pick, focusFirst); };
  const canHover = () => window.matchMedia && window.matchMedia("(hover: hover)").matches;
  btn.onclick = event => { event.stopPropagation(); openPicker(true); };
  btn.addEventListener("mouseenter", () => {
    if (!canHover()) return;
    clearTimeout(reactPicker.hideTimer);
    clearTimeout(reactPicker.openTimer);
    reactPicker.openTimer = setTimeout(() => openPicker(false), 250);
  });
  btn.addEventListener("mouseleave", () => { clearTimeout(reactPicker.openTimer); scheduleHideReactPicker(350); });

  function openList() {
    let filter = "all";
    const dialog = el("div", "modal-backdrop");
    const card = el("div", "modal-card react-modal");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-label", "Who reacted");
    const close = () => { dialog.remove(); document.removeEventListener("keydown", onKey); };
    const onKey = event => { if (event.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    dialog.onclick = event => { if (event.target === dialog) close(); };
    const tabs = el("div", "react-tabs");
    const people = el("ul", "react-people");
    function draw() {
      const counts = {};
      list.forEach(r => { counts[r.reaction] = (counts[r.reaction] || 0) + 1; });
      if (filter !== "all" && !counts[filter]) filter = "all";
      tabs.replaceChildren();
      const makeTab = (key, html) => {
        const tab = el("button", "react-tab" + (filter === key ? " on" : ""));
        tab.type = "button";
        tab.innerHTML = html;
        tab.onclick = () => { filter = key; draw(); };
        tabs.appendChild(tab);
      };
      makeTab("all", "All " + list.length);
      REACTIONS.forEach(r => { if (counts[r.key]) makeTab(r.key, reactionSvg(r.key) + "<span>" + counts[r.key] + "</span>"); });
      people.replaceChildren();
      list.slice().reverse().filter(r => filter === "all" || r.reaction === filter).forEach(r => {
        const li = el("li", "react-person");
        const icon = el("span", "react-mini");
        icon.innerHTML = reactionSvg(r.reaction);
        icon.title = REACTION_MAP[r.reaction].label;
        const name = el("span", "react-person-name");
        const link = el("button", "react-link", r.display_name || "Student");
        link.type = "button";
        link.onclick = () => openMemberProfile(r.user_id);
        name.appendChild(link);
        if (r.nickname) name.append(" ", el("span", "react-person-nick", "(" + r.nickname.toLowerCase() + ")"));
        li.append(icon, name);
        if (r.user_id === me.id) li.appendChild(el("span", "react-you", "You"));
        people.appendChild(li);
      });
      if (!list.length) people.appendChild(el("li", "hint react-empty", "No reactions yet."));
    }
    card.append(el("h3", "", "Reactions"), tabs, people, memberCloseButton(close));
    dialog.appendChild(card);
    document.body.appendChild(dialog);
    draw();
    if (typeof opts.fetchFresh === "function") {
      opts.fetchFresh().then(fresh => {
        if (!Array.isArray(fresh) || !dialog.isConnected) return;
        list = fresh.map(r => Object.assign({}, r));
        render();
        draw();
      }).catch(() => {});
    }
  }
  sum.onclick = event => { event.stopPropagation(); if (opts.names) openList(); };

  render();
  return row;
}