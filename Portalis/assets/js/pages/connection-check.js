/*
 * Portalis | Connection check  (diagnose.html)
 * Page script: connection-check.js
 *
 * Troubleshooting page: tests that Supabase is reachable, that a session
 * can be read and that the profiles table answers.
 *
 * Load order: this file runs after the scripts below (see diagnose.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - assets/js/config.js
 */

const FN = SUPABASE_URL + "/functions/v1/username-login";
const rows = document.getElementById("rows");
document.getElementById("fnLink").href = FN;

function cell(text) {
  const td = document.createElement("td");
  td.textContent = text;
  return td;
}
function row(name) {
  const tr = document.createElement("tr");
  const result = cell("Checking..."),
    advice = cell("");
  tr.append(cell(name), result, advice);
  rows.appendChild(tr);
  return (ok, text, tip) => {
    result.textContent =
      (ok === true ? "OK: " : ok === false ? "FAIL: " : "") + text;
    advice.textContent = tip || "";
  };
}

async function checkProject() {
  const set = row("1. Supabase project answers");
  try {
    await fetch(SUPABASE_URL + "/auth/v1/health", { mode: "no-cors" });
    set(true, "the project address responds");
    return true;
  } catch (e) {
    set(
      false,
      "no response from " + SUPABASE_URL,
      "Check SUPABASE_URL in config.js. If it is correct, the project may be paused: open it in the Supabase Dashboard and restore it.",
    );
    return false;
  }
}

async function checkFunction() {
  const set = row("2. Student-number login answers the browser");
  let res;
  try {
    res = await fetch(FN, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify({
        student_number: "00-00-000",
        password: "diagnose-check",
      }),
    });
  } catch (e) {
    set(
      false,
      'the browser got no usable answer (this is the "Failed to fetch" error)',
      "The function is not deployed as username-login, or JWT verification is still on. Redeploy with: supabase functions deploy username-login --no-verify-jwt. Or in the Dashboard open Edge Functions > username-login > Settings and turn off Verify JWT. Use the link below to see the exact message.",
    );
    return;
  }
  const body = await res.json().catch(() => ({}));
  if (!body.error && (body.message || body.msg || body.code)) {
    set(
      false,
      "answered by the Supabase gateway, not by username-login (" +
        res.status +
        ")",
      "JWT verification is on, or the function name is wrong. Turn off Verify JWT for username-login.",
    );
  } else if (res.status === 500) {
    set(
      false,
      "the function runs but failed (500)",
      "Check that the SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY function secrets are available. Details: Dashboard > Edge Functions > username-login > Logs.",
    );
  } else if ([400, 401, 409].includes(res.status)) {
    set(true, "the function answered: " + (body.error || res.status));
  } else {
    set(
      null,
      "unexpected answer " + res.status,
      "Open the function logs in the Dashboard.",
    );
  }
}

async function checkData() {
  const set = row("3. Signed-in access to the database");
  const { data: sessionData, error: sessionError } =
    await sb.auth.getSession();
  if (sessionError) {
    set(false, sessionError.message);
    return;
  }
  if (!sessionData.session) {
    set(null, "skipped", "Log in first, then run this page again.");
    return;
  }
  const { error } = await sb.from("profiles").select("id").limit(1);
  if (error) {
    set(
      false,
      error.message,
      /jwt|signature|token/i.test(error.message)
        ? "The Auth session is invalid. Sign in again."
        : "Check the database policies and migration order.",
    );
  } else set(true, "the database accepted your session");
}

async function run() {
  rows.innerHTML = "";
  if (await checkProject()) {
    await checkFunction();
    await checkData();
  }
}
document.getElementById("run").onclick = run;
run();
