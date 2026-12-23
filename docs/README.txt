==============================================================================
PORTALIS - PROJECT REPORT
Class portal for BSIT-12 (Supabase + GitHub Pages)
==============================================================================

1. OVERVIEW
------------------------------------------------------------------------------
Portalis is a class portal for BSIT-12. It puts class notes, subject
reviewers, quizzes, funds, attendance, schedules, events, and photo
memories in one website. It also has a social side: profiles, birthday
cards, anonymous confessions, and a live online list.

The site is a static frontend (plain HTML, CSS, and JavaScript, no build
framework). All data, login, and file storage run on Supabase. The site is
hosted on GitHub Pages and deployed automatically on every push to main.

  Purpose        Single class hub for academics, finances, and class life
  Audience       BSIT-12 students, class officers, and admins
  Frontend       22 HTML pages, about 8,000 lines of shared JavaScript
  Backend        Supabase (Auth, Postgres, Storage, Edge Functions)
  Hosting        GitHub Pages with GitHub Actions
  Database       SQL setup and migration scripts under sql/

2. TECHNOLOGY STACK
------------------------------------------------------------------------------
  Layer             Technology
  ----------------  -------------------------------------------------------
  Frontend          HTML5, CSS3, vanilla JavaScript
  Math rendering    KaTeX (reviewers and saved quiz attempts)
  Authentication    Supabase Auth (student number + password)
  Database          Supabase Postgres with Row Level Security (RLS)
  File storage      Supabase Storage (private bucket for memory photos)
  Server logic      Supabase Edge Functions (TypeScript / Deno)
  Code execution    Judge0 Community Edition (Java 17)
  Spreadsheet       XLSX export for funds and attendance
  Hosting / CI      GitHub Pages, GitHub Actions, esbuild minification

3. SYSTEM ARCHITECTURE
------------------------------------------------------------------------------
  Browser (static pages on GitHub Pages)
      |
      |-- Supabase client (assets/js/config.js, publishable key)
      |       |-- Auth ............ sessions and password changes
      |       |-- Postgres ........ tables, RLS policies, SQL functions
      |       |-- Storage ......... approved memory photos, event notices
      |
      |-- Edge Functions
      |       |-- username-login ......... student number -> sign-in
      |       |-- auth-email-update ...... confirmed email changes
      |       |-- admin-delete-user ...... full account removal
      |
      |-- Judge0 CE ............... runs Java programs for the compiler tab

  Only the publishable key is in the frontend. Data is protected by RLS in
  the database, and sensitive actions (password reset, user deletion,
  quiz grading) run server-side.

4. USER ROLES AND PERMISSIONS
------------------------------------------------------------------------------
  Action                                   Student   Officer   Admin
  ---------------------------------------  --------   -------   -----
  Post notes, comments, wishes             Yes        Yes       Yes
  Approve / reject / delete notes          No         Yes       Yes
  Manage reviewers and subjects            No         Yes       Yes
  Create and give badges                   No         Yes       Yes
  Manage funds and payments                No         Yes       Yes
  Mark attendance                          No         Yes       Yes
  Add events and edit class schedule       No         Yes       Yes
  Approve memory photos and comments       No         Yes       Yes
  Delete user accounts                     No         Yes       Yes
  Open the Officer page                    No         Yes       Yes
  Open the Admin page                      No         No        Yes
  Assign roles, reset passwords            No         No        Yes
  View / delete suggestions                No         No        Yes
  See confession authors                   No         No        No

  Class representatives show their position as a profile title. Their
  access still follows their account role. Admin and Officer names show a
  title card on notes, comments, birthday wishes, and suggestions.

5. FEATURE DETAILS
------------------------------------------------------------------------------
5.1 Accounts and Security
  - Login with student number only (format 00-00-000) for a pre-created
    class roster.
  - New accounts start with a default password. Students must choose a new
    one before they can use the site (minimum 8 characters).
  - Admins can reset a password to the default. Existing passwords cannot be
    viewed or recovered.
  - Email changes are confirmed from the new address before they apply.

5.2 Notes
  - Class notes board with admin/officer-controlled importance and colors.
  - Student notes wait for officer approval before they go public.
  - Comments, reactions, and an Officer page for the review queue.
  - Upcoming school events and unpaid-fund reminders are pinned on top.

5.3 Subject Reviewers and Quizzes
  - Reviewers are grouped by year and semester, and can be reordered.
  - Content editor with toolbar, live preview, headings, lists, tables,
    callouts, term cards, code blocks, highlights, and KaTeX math.
  - Quizzes can be bulk-imported from text. Answer keys stay server-side,
    and Supabase does the grading.
  - Saved attempts, score summaries, class rankings, and an admin graph.

5.4 Class Funds
  - Weekly class fund (P10 per student) plus extra collections with their
    own periods. The standard Class Fund is protected from deletion.
  - Payments are entered as one running total per student. The system
    applies it to the oldest unpaid week first and tracks partial payments.
  - Advance payments are shown separately and do not create future dues.
  - Students see only their own balance. A floating button shows it only
    while money is owed.
  - Export the whole fund as an XLSX workbook (class roster columns, Week 1
    to the current week, and an Advance Payment column), or print a report.

5.5 Attendance
  - Follows the BSIT-12 class attendance list. Each student is a card
    (works on a phone) with a coloured mark, their P / L / A / E totals and
    an attendance rate.
  - Pick a semester card, from 1Y 1S up to 4Y 2S, that shows its number of
    dates (semesters with no dates yet are greyed out), then a date and a
    subject. A summary bar shows the counts for that date.
  - Dates sit in a strip of calendar cards: swipe it, or use the mouse
    wheel on desktop. The chosen date glides to the middle.
  - Filter by present, late, absent, excused or not marked, or search a name.
  - Officers and admins add dates and mark with one tap: present, late,
    absent, excused (tap again to clear). Everyone else can view only.
  - Print or save as PDF (8.5 x 13 in long bond) or XLSX, with optional
    school logos.

5.6 Calendar and Class Schedule
  - Live date and time widget in the top bar opens a month calendar.
  - Staff add events by pasting a simple format (Event / Date / Time /
    Place / Details), with an optional notice photo.
  - Classmates' birthdays appear on the calendar (month and day only).
  - Weekly timetable (Monday to Sunday) per section. Everyone can view,
    staff edit and manage sections.
  - Today's classes show a live countdown (amber under 15 minutes, red in
    the last minute, then time left while the class is running).

5.7 Memories
  - Photo posts with a title and several photos per memory (swipe or
    arrows), with comments.
  - Every photo and comment waits for officer approval.
  - Photos live in a private storage bucket and show only after approval.

5.8 Profiles and Community
  - Editable profile: name, nickname, birthday, About me, avatar, favorite
    things, hobbies, and fun facts.
  - View-profile cards from names in notes, comments, attendance, and the
    online list. Email and contacts stay private.
  - Birthday cards: public greeting for the celebrant, private received
    wishes, confetti, and an optional birthday song. The name and title
    dance to the beat of the chosen song.
  - Badges on profile cards. Staff make badges and give them by hand. The
    badge form cannot make automatic badges; the database creates these:
      No Absent (every semester, 1Y 1S to 4Y 2S): no absent mark in it.
      No Pay: unpaid Class Fund dues, shown with the last payment date.
      Fully Paid: Class Fund dues are exactly paid.
      Advance Pay: paid more than the Class Fund dues.
    Dues are the total of all Class Fund periods. Fund badges are visible to
    classmates on profile cards.
  - Anonymous confessions with a feeling tag.
  - Suggestion button (admin-only visibility).
  - Who's online: live list of classmates currently on the site.
  - Personality quiz with a result avatar for each of the 16 MBTI types.

5.9 Java Compiler Workspace
  - Editor with VS Code-style syntax colors and line numbers.
  - Red error lines with plain-English explanations and one-click fixes.
  - Interactive terminal. Each answer is color-coded and linked to the line
    of code that read it.
  - Works with any class name, has snippets and autocomplete, and exports
    .java files.
  - Per-account cloud-saved projects.
  - Runs on Judge0 CE (Java 17). Judge0 cannot pause a program, so each
    typed answer re-runs the program with all answers so far.

5.10 Other Pages
  - Tools hub, Unique bead shop and orders page (with its own styling),
    and a Connection check page (diagnose.html) for troubleshooting.

6. DATA AND PRIVACY
------------------------------------------------------------------------------
  - Row Level Security restricts every table. Role checks happen in the
    database, not only in the browser.
  - Suggestions are visible only to Admin accounts.
  - Fund payment records are visible only to staff. Students see only their
    own balance.
  - Birthdays show only as a greeting for the current day (Asia/Manila).
    Full birthdates are not exposed to other students.
  - Quiz answer keys never reach the browser.
  - Deleting a user removes their Auth account and their Portalis data, and
    frees their student number.

7. DEPLOYMENT AND AUTOMATION
------------------------------------------------------------------------------
  - Deploy Portalis Website: on every push to main, the workflow builds the
    song list, minifies CSS and JS with esbuild, and publishes the Portalis
    folder to GitHub Pages.
  - Deploy Supabase functions: redeploys the Edge Functions whenever
    supabase/functions or supabase/config.toml changes.
  - Database changes are kept as numbered SQL scripts in sql/ (01 to 12, run in order in the Supabase SQL Editor).
  - Setup steps are in the project's internal notes, not in this report.

8. PROJECT STRUCTURE
------------------------------------------------------------------------------
  Portalis/        The website, published as-is to GitHub Pages
    *.html         One file per page, markup only (kept at the top so every URL stays the same)
    manifest.webmanifest   PWA manifest
    assets/css/style.css   Shared stylesheet (has a table of contents at the top)
    assets/css/pages/      One stylesheet per page that has page-only styles
    assets/css/features/   Styles of a feature: badge-manager, beadbox, birthday-card, mbti
    assets/js/config.js    Supabase client (loaded first)
    assets/js/core/        common.js (shared logic), semester.js and tabs.js
    assets/js/pages/       One script per page (its logic, e.g. funds.js for funds.html)
    assets/js/features/    attendance-export, beadbox, birthday-card, calendar,
                           badge-manager, java-compiler, java-tools, mbti
    assets/images/         avatars/ (16 personality types), icons/, logos/
    assets/audio/songs/    Birthday-card songs (the workflow writes songs.json here)
  sql/             Numbered database scripts 01-12, seeds 90-92, health check 98 (note: .gitignore excludes *.sql)
  supabase/        Edge Functions (TypeScript) and config
  scripts/         Helper scripts (download_playlist.py)
  .github/         GitHub Actions workflows
  docs/            Project documentation (this report and PROJECT-STRUCTURE.md)
  README.md        Short project introduction shown on GitHub

  Page-by-page and file-by-file details: docs/PROJECT-STRUCTURE.md

  Key frontend files
    assets/js/core/common.js               Shared logic: auth, roles, UI, notes, profiles
    funds.html + pages/funds.js            Class funds and payments
    attendance.html + pages/attendance.js  Attendance sheet and exports
    assets/js/features/attendance-export.js   XLSX / PDF export for attendance
    assets/js/features/calendar.js         Top-bar widget and month calendar
    schedule.html + pages/schedule.js      Weekly class schedule
    memories.html + pages/memories.js      Photo memories
    reviewer.html + pages/reviewers.js     Reviewers and quizzes
    manage.html + pages/manage-reviewers.js   Reviewer and quiz editor
    java-compiler.html + features/java-*.js   Java workspace (page and logic)
    features/birthday-card.*               Birthday cards, confetti, and song
    features/mbti.* + personality.html + pages/personality-quiz.js   Personality quiz

9. SUMMARY
------------------------------------------------------------------------------
Portalis combines study tools (notes, reviewers, quizzes, a Java compiler)
with class admin (funds, attendance, schedule, events) and class community
(profiles, birthdays, memories) in one low-cost website. Its static
frontend, Supabase backend, and automated deployment keep it simple to
maintain, and role-based access with Row Level Security keeps student data
private.