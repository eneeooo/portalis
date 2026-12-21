/*
 * Portalis | Sign up  (signup.html)
 * Page script: signup.js
 *
 * Sign-up form: checks the student number is on the class roster and not
 * taken yet, then creates the account.
 *
 * Load order: this file runs after the scripts below (see signup.html).
 *   - @supabase/supabase-js@2.119.0 (CDN)
 *   - assets/js/config.js
 */

const msg = document.getElementById("msg");
const btn = document.getElementById("signup");
function show(text, isErr) { msg.className = "msg" + (isErr ? " err" : ""); msg.textContent = text; }
document.getElementById("studentNumber").addEventListener("input", e => {
  const digits = e.target.value.replace(/\D/g, "").slice(0, 7);
  e.target.value = digits.length > 4 ? digits.slice(0, 2) + "-" + digits.slice(2, 4) + "-" + digits.slice(4)
    : digits.length > 2 ? digits.slice(0, 2) + "-" + digits.slice(2) : digits;
});
btn.onclick = async () => {
  show("", false);
  const student_number = document.getElementById("studentNumber").value.trim();
  const email = document.getElementById("email").value.trim().toLowerCase();
  const full_name = document.getElementById("fullName").value.trim();
  const birth_date = document.getElementById("birthDate").value;
  const password = document.getElementById("password").value;
  const password2 = document.getElementById("password2").value;
  if (!student_number || !email || !full_name || !birth_date || !password) return show("Enter your student number, email, full name, birthdate, and password.", true);
  if (!/^\d{2}-\d{2}-\d{3}$/.test(student_number)) return show("Student number must use the format 00-00-000.", true);
  if (!document.getElementById("email").validity.valid || email.endsWith(".invalid")) return show("Enter a valid email address.", true);
  const todayParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const todayPart = type => todayParts.find(part => part.type === type).value;
  const manilaToday = todayPart("year") + "-" + todayPart("month") + "-" + todayPart("day");
  if (birth_date > manilaToday) return show("Birthdate cannot be in the future.", true);
  if (password.length < 8) return show("Password must be at least 8 characters.", true);
  if (password !== password2) return show("Passwords do not match.", true);
  btn.disabled = true;
  try {
    const { data: isClassMember, error: membershipError } = await sb.rpc("student_number_is_class_12", { p_student_number: student_number });
    if (membershipError) throw membershipError;
    if (!isClassMember) {
      show("Only students listed in the class 12 roster can sign up.", true); return;
    }
    const { data: numberTaken, error: numberError } = await sb.rpc("student_number_is_taken", { p_student_number: student_number });
    if (numberError) throw numberError;
    if (numberTaken) {
      show("That student number is already registered.", true); return;
    }
    const { data, error } = await sb.auth.signUp({
      email, password,
      options: { data: { student_number, full_name, birth_date } }
    });
    if (error) throw error;
    if (data.session) { location.href = "dashboard.html"; return; }
    const returnedStudentNumber = data.user && data.user.user_metadata && data.user.user_metadata.student_number;
    const returnedEmail = data.user && data.user.email;
    show("Account created for " + (returnedStudentNumber || student_number) + " (" + (returnedEmail || email) + "). Check your email for the confirmation link before signing in.", false);
  } catch (error) {
    const message = error.message || "Could not create the account.";
    if (/rate limit|email.*limit/i.test(message)) {
      show("Supabase has temporarily limited signup or confirmation emails. Wait a few minutes before trying again, or configure custom SMTP in Supabase.", true);
    } else {
      show(/duplicate|unique|already exists|already registered/i.test(message) ? "That email address or student number is already registered." : message, true);
    }
  } finally { btn.disabled = false; }
};
