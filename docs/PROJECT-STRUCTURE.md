# Portalis project structure

Everything the website needs is under `Portalis/`. The workflow publishes that folder to GitHub Pages as it is, so
**page addresses never change**: every `.html` page stays at the top of `Portalis/`.

```
portalis/
|-- Portalis/                      the website (published to GitHub Pages)
|   |-- *.html                     22 pages, one file each (markup only, no inline scripts)
|   |-- manifest.webmanifest       PWA manifest (installable app)
|   `-- assets/
|       |-- css/
|       |   |-- style.css          shared stylesheet (table of contents at the top)
|       |   |-- pages/             styles used by ONE page (moved out of the HTML files)
|       |   `-- features/          styles of a feature: beadbox, birthday-card, mbti
|       |-- js/
|       |   |-- config.js          Supabase client, always loaded first
|       |   |-- core/              common.js, semester.js (shared by many pages)
|       |   |-- features/          one file per feature (calendar, java compiler, ...)
|       |   `-- pages/             one script per page (the logic of that page's .html file)
|       |-- images/
|       |   |-- avatars/           16 personality-type avatars (INTJ.svg, ...)
|       |   |-- icons/             app icons (browser tab, home screen, manifest)
|       |   `-- logos/             school and shop logos
|       `-- audio/songs/           birthday-card songs (songs.json is made at deploy time)
|-- sql/                           numbered scripts 01-15 (run in order), seeds 90-93, 98 health check, 99 legacy cleanup
|-- supabase/                      Edge Functions (TypeScript) and config
|-- scripts/                       download_playlist.py
|-- .github/workflows/             deploy.yml (website), deploy-functions.yml (Edge Functions)
`-- docs/                          README.txt (project report) and this file
```

## Where do I change...?

| I want to change | Open |
| --- | --- |
| How a page looks, shared by many pages | `assets/css/style.css` (use the table of contents at the top) |
| How one page looks (only that page) | `assets/css/pages/<page>.css`, or `style.css` if the page has no file there |
| Login gate, top bar, profile card, notes, reactions | `assets/js/core/common.js` (table of contents at the top) |
| The Supabase project URL or key | `assets/js/config.js` |
| What a page does | `assets/js/pages/<page>.js` (the Pages table below lists the script of every page) |
| A birthday-card song | drop the file into `assets/audio/songs/` (the workflow lists it) |
| A school logo on the attendance export | replace the PNG in `assets/images/logos/` |
| A personality avatar | `assets/images/avatars/<TYPE>.svg` |
| The database | add a numbered script to `sql/` and run it in the Supabase SQL Editor |

## Pages

| File | Page script | Page | What it is | Who can open |
| --- | --- | --- | --- | --- |
| `admin.html` | `assets/js/pages/admin.js` | Admin | Admin control room. One tab per job: Review queue, Notes, Users, Suggestions, Subjects, Semester, Badges and Password resets. Each tab button names the pane it shows in its data-pane attribute. | Admin accounts only. requireAuth(true) sends everyone else to dashboard.html. |
| `attendance.html` | `assets/js/pages/attendance.js` | Attendance | Class attendance as one card per student (phone friendly): semester cards (1Y 1S up to 4Y 2S, greyed out until a semester has dates) with their number of dates, a subject bar, a swipeable date strip (mouse wheel on desktop; no arrow buttons), a summary of the chosen date, filters (present, late, absent, excused, not marked) and one-tap marking for staff. Exports to PDF/XLSX or prints through attendance-export.js. | Any logged-in class member can view the sheet. Admins and officers can also mark attendance. |
| `beadorders.html` | `assets/js/pages/bead-orders.js` | Unique bead shop - seller orders | Seller side of the Unique bead shop: an Orders tab (To prepare / Done) and an Add Product tab. A standalone mini-site: it uses features/beadbox.css and features/beadbox.js, not style.css or common.js. | Not part of the Portalis login: the page does not call requireAuth(). |
| `beadshop.html` | `assets/js/pages/bead-shop.js` | Unique bead shop - customer shop | Customer side of the Unique bead shop: first page, the 'Tap what you want' shop, the cart and a checkout box. A standalone mini-site: it uses features/beadbox.css and features/beadbox.js, not style.css or common.js. | Public: the page does not call requireAuth(). |
| `confessions.html` | `assets/js/pages/confessions.js` | Anonymous confessions | Write a confession and read the wall. | Any logged-in class member. |
| `dashboard.html` | `assets/js/pages/dashboard.js` | Notes (home page after login) | Notes home: 'Public board' and 'My notes' tabs, the New note composer, the upcoming-events strip and the birthday card. Admins also see a password-reset alert at the top (styled by assets/css/pages/dashboard.css). | Any logged-in class member. |
| `diagnose.html` | `assets/js/pages/connection-check.js` | Connection check | Troubleshooting page: tests that Supabase is reachable, that a session can be read and that the profiles table answers. | Public: the page does not call requireAuth(). |
| `events.html` | `assets/js/pages/events.js` | School calendar | Month calendar with event cards and a side panel. Admins and officers get a panel to add or edit events. | Any logged-in class member. |
| `funds.html` | `assets/js/pages/funds.js` | Class funds | Class fund collections and balances. Staff get extra tabs and tools (payments, roster, expenses). | Any logged-in class member (students only see their own balance; staff tools stay hidden). |
| `index.html` | `assets/js/pages/login.js` | Log in | Log-in form (student number + password) and a 'Forgot password?' dialog. | Public. |
| `java-compiler.html` | `assets/js/features/java-compiler.js` | Java compiler | Java workspace: CodeMirror editor, problems list and an interactive terminal. Code runs on Judge0. UI glue is in features/java-compiler.js, the pure logic (build program, lint, explain errors) is in features/java-tools.js. | Any logged-in class member (java-compiler.js calls requireAuth). |
| `manage.html` | `assets/js/pages/manage-reviewers.js` | Manage reviewers | Reviewer and quiz editor in three steps: 1 choose a topic, 2 write the reviewer, 3 add quiz questions (type one, bulk paste or auto-generate). | Admins and officers only. Students are sent to dashboard.html. |
| `memories.html` | `assets/js/pages/memories.js` | Memories | Class photo memories: post a memory and browse the wall. Staff approve waiting posts from the queue. | Any logged-in class member. |
| `officer.html` | `assets/js/pages/officer.js` | Officer desk | Officer desk, with the same tab layout as Admin. One tab per job: Review queue, All notes, Subjects, Semester and Badges (make badges and give them to students). | Officer accounts only. Anyone else (admins included) is sent to dashboard.html. |
| `personality.html` | `assets/js/pages/personality-quiz.js` | Personality quiz | MBTI-style personality quiz. The result is saved to the profile. Uses features/mbti.js and features/mbti.css. | Any logged-in class member. |
| `profile.html` | `assets/js/pages/profile.js` | My profile | ID-card preview plus form cards: basic info, about, personality, get-to-know-me, background and contact. Accounts that must change their password are sent here first (see requireAuth in core/common.js). | Any logged-in class member. |
| `reset-password.html` | none | Password help | Static help page: email recovery is not used, sign in with the student number and ask an admin if stuck. It has no scripts. | Public. |
| `reviewer.html` | `assets/js/pages/reviewers.js` | Reviewers | Reviewers shelf: overview (progress + continue), search and filter, and subjects grouped by year and semester. | Any logged-in class member (staff also get a link to Manage reviewers). |
| `schedule.html` | `assets/js/pages/schedule.js` | Class schedule | Weekly class timetable with a live countdown on today's classes (turns red in the last minute). Staff get an editor. It can also draw a schedule wallpaper image on a canvas. | Any logged-in class member. |
| `signup.html` | `assets/js/pages/signup.js` | Sign up | Sign-up form: checks the student number is on the class roster and not taken yet, then creates the account. | Public. |
| `tools.html` | `assets/js/pages/tools.js` | Tools | Tools hub: a workbench with three tools, Split table bill, Group wheel and Flowchart maker (the TOOLS list in tools.js). | Any logged-in class member. |
| `topic.html` | `assets/js/pages/topic.js` | Topic (one reviewer topic) | One reviewer topic with a Reviewer / Quiz switch: the reviewer text, the quiz and the ranking. | Any logged-in class member (staff also get a link to Manage reviewers). |

## Stylesheets (`assets/css/`)

Load order on a page is: `style.css`, then feature files, then the page's own file, so the more specific file wins.

| File | What is in it | Loaded by |
| --- | --- | --- |
| `assets/css/style.css` | Shared stylesheet for every page except the bead shop. One long cascade with a table of contents at the top. | admin.html, attendance.html, confessions.html, dashboard.html, diagnose.html, events.html, funds.html, index.html, java-compiler.html, manage.html, memories.html, officer.html, personality.html, profile.html, reset-password.html, reviewer.html, schedule.html, signup.html, tools.html, topic.html |
| `assets/css/pages/attendance.css` | Attendance page: phone-first student cards, calendar-page date strip and summary, plus the print sheet and export dialog. | attendance.html |
| `assets/css/features/beadbox.css` | Unique bead shop styles (standalone, does not use style.css). | beadorders.html, beadshop.html |
| `assets/css/features/birthday-card.css` | Birthday card look (pairs with features/birthday-card.js). | dashboard.html |
| `assets/css/features/badge-manager.css` | The "View students" popup and count row of the badge screen (pairs with features/badge-manager.js). | admin.html, officer.html |
| `assets/css/features/mbti.css` | Personality (MBTI) avatars and result card. | (on demand from core/common.js), personality.html, profile.html |
| `assets/css/pages/dashboard.css` | The password-reset alert banner that admins see above the notes board, and the empty states of the events strip (.ev-free) and the board (.blank-*). Everything else on this page comes from style.css and features/birthday-card.css. | dashboard.html |
| `assets/css/pages/funds.css` | Student payments ledger: table on wide screens, compact cards on phones. | funds.html |
| `assets/css/pages/index.css` | Show/hide-password eye button (.pw-field), the scissors loading animation (.snip), the 'Forgot password?' link (.forgot-link) and the hidden-modal rule. | index.html |
| `assets/css/pages/manage.css` | The reviewer/quiz editor (rvm-*): header, topic board, sticky save bar, quiz question rows and the formatting guide. | manage.html |
| `assets/css/pages/profile.css` | Profile layout (pf-*): ID-card column on the left, form cards on the right, personality card, and the show/hide-password eye (pw-*). | profile.html |
| `assets/css/pages/reviewer.css` | The reviewers shelf (rvx-*): header, overview notes (progress + continue), search and filter, year/semester binder tabs, and the subject 'manila folders' that open to show their topics. | reviewer.html |
| `assets/css/pages/schedule.css` | Weekly timetable (sched-*) and the wallpaper export (wp-*). | schedule.html |
| `assets/css/pages/tools.css` | The workbench (bench) and its tools: Split table bill (tool-*, player-*) Group wheel (wheel-*) and Flowchart maker (flow-*). | tools.html |
| `assets/css/pages/topic.css` | One reviewer topic: header, Reviewer/Quiz switch, the reviewer text (rich-*, reviewer-*), quiz home and question cards (quiz-*, tp-*) and the ranking (rank-*). | topic.html |

## Scripts (`assets/js/`)

Load order on a page: supabase-js (CDN), then `config.js`, then `core/common.js`, then feature files, then the page script from `pages/`.
`config.js` defines `sb`, and `common.js` needs it.

| File | What is in it | Loaded by |
| --- | --- | --- |
| `assets/js/config.js` | Supabase URL + publishable key and the shared client `sb`. Always first. | admin.html, attendance.html, beadorders.html, beadshop.html, confessions.html, dashboard.html, diagnose.html, events.html, funds.html, index.html, java-compiler.html, manage.html, memories.html, officer.html, personality.html, profile.html, reviewer.html, schedule.html, signup.html, tools.html, topic.html |
| `assets/js/core/common.js` | Shared logic: login gate (requireAuth), top bar, profiles, notes, rich text, reactions. Table of contents at the top. | admin.html, attendance.html, confessions.html, dashboard.html, events.html, funds.html, java-compiler.html, manage.html, memories.html, officer.html, personality.html, profile.html, reviewer.html, schedule.html, tools.html, topic.html |
| `assets/js/core/semester.js` | Semesters shared by Attendance, Schedule, Admin and Officer. | admin.html, attendance.html, officer.html, reviewer.html, schedule.html |
| `assets/js/core/tabs.js` | Tab strip of the staff pages: shows the chosen pane, keeps it in the URL hash, arrow-key navigation. | admin.html, officer.html |
| `assets/js/features/attendance-export.js` | Attendance exports: PDF, XLSX and printable table. | attendance.html |
| `assets/js/features/beadbox.js` | Shared helpers for the two bead-shop pages. | beadorders.html, beadshop.html |
| `assets/js/features/badge-manager.js` | Badge screen: make or edit badges, give them to students or take them back. Badge cards show only a count; a "View students" popup lists the names (with search). Automatic badges (attendance and Class Fund) are shown but cannot be created or given here; the database handles them. | admin.html, officer.html |
| `assets/js/features/birthday-card.js` | Birthday card animation (the name and title dance to the song's beat), song picker and video download. | dashboard.html |
| `assets/js/features/calendar.js` | School calendar: month grid, event cards, top-bar date popup, Notes-page strip. | (on demand from core/common.js), dashboard.html, events.html |
| `assets/js/features/java-compiler.js` | Java compiler page: UI glue (editor, terminal, saved projects). | java-compiler.html |
| `assets/js/features/java-tools.js` | Java compiler logic with no DOM: build program, lint, explain errors. | java-compiler.html |
| `assets/js/features/mbti.js` | Personality types, quiz questions, scoring, avatars, result card. | (on demand from core/common.js), personality.html, profile.html |
| `assets/js/pages/admin.js` | Page logic of Admin. | admin.html |
| `assets/js/pages/attendance.js` | Page logic of Attendance. | attendance.html |
| `assets/js/pages/bead-orders.js` | Page logic of Unique bead shop - seller orders. | beadorders.html |
| `assets/js/pages/bead-shop.js` | Page logic of Unique bead shop - customer shop. | beadshop.html |
| `assets/js/pages/confessions.js` | Page logic of Anonymous confessions. | confessions.html |
| `assets/js/pages/connection-check.js` | Page logic of Connection check. | diagnose.html |
| `assets/js/pages/dashboard.js` | Page logic of Notes (home page after login). | dashboard.html |
| `assets/js/pages/events.js` | Page logic of School calendar. | events.html |
| `assets/js/pages/flowchart.js` | Flowchart maker: symbols, lasso, full screen / full window, cloud save, PDF/PNG/SVG download and JSON export/import. Loaded before tools.js; uses jsPDF. | tools.html |
| `assets/js/pages/funds.js` | Page logic of Class funds. | funds.html |
| `assets/js/pages/login.js` | Page logic of Log in. | index.html |
| `assets/js/pages/manage-reviewers.js` | Page logic of Manage reviewers. | manage.html |
| `assets/js/pages/memories.js` | Page logic of Memories. | memories.html |
| `assets/js/pages/officer.js` | Page logic of Officer desk. | officer.html |
| `assets/js/pages/personality-quiz.js` | Page logic of Personality quiz. | personality.html |
| `assets/js/pages/profile.js` | Page logic of My profile. | profile.html |
| `assets/js/pages/reviewers.js` | Page logic of Reviewers. | reviewer.html |
| `assets/js/pages/schedule.js` | Page logic of Class schedule. | schedule.html |
| `assets/js/pages/signup.js` | Page logic of Sign up. | signup.html |
| `assets/js/pages/tools.js` | Page logic of Tools. | tools.html |
| `assets/js/pages/topic.js` | Page logic of Topic (one reviewer topic). | topic.html |

## Database (`sql/`)

Run the numbered scripts in the Supabase SQL Editor, in order. Each one says what it needs and is safe to run again.

| Script | What it sets up |
| --- | --- |
| `01_accounts.sql` | Accounts, roles (student, officer, admin), password resets. |
| `02_notes_and_comments.sql` | Class notes, comments and reactions. |
| `03_reviewers_and_quizzes.sql` | Reviewer subjects, topics, questions and saved quizzes. |
| `04_funds.sql` | Class funds, payments and expenses. |
| `05_confessions_and_suggestions.sql` | Anonymous confessions and the suggestion box. |
| `06_birthdays.sql` | Birthdays, wishes and birthday cards. |
| `07_profile_cards_and_community.sql` | Profile cards, nicknames, who's online, badges, shout-outs, personality result. |
| `08_attendance.sql` | Attendance dates (per semester) and marks. |
| `09_calendar_and_schedule.sql` | School events, semesters and the weekly class schedule. |
| `10_memories.sql` | Photo memories with comments and reactions. |
| `11_tools_and_bead_shop.sql` | Java projects and the bead shop. |
| `12_auto_badges.sql` | Automatic badges. Gives and takes back "No Absent" for a semester as attendance is marked (one badge for every semester, 1Y 1S up to 4Y 2S), and "No Pay", "Fully Paid" and "Advance Pay" as Class Fund payments and periods change. Stores the last payment date. Needs 04, 07 and 08. |
| `13_hide_test_accounts.sql` | Hides the test accounts (00-00-xxx) from class lists. Run once, then run `93_`. |
| `14_test_undo.sql` | Logs what test accounts change and rolls it back after 10 minutes (pg_cron). Re-run after adding a table. |
| `15_flowcharts.sql` | Cloud-saved flowcharts, private to the account that made them. |
| `90_`, `91_`, `92_` seed scripts | Class roster, reference data and optional starter profiles. |
| `93_seed_test_accounts.sql` | Test admin, officer and user. Set the password before running; do not commit it. |
| `98_health_check.sql` | Read-only check that every expected table, function and storage bucket exists. |
| `99_legacy_cleanup.sql` | Removes leftovers of older versions. |

`.gitignore` currently excludes `*.sql`, so these files are not committed to git. Keep your own copy.

## Edge Functions (`supabase/functions/`)

| Function | What it does |
| --- | --- |
| `username-login` | Signs a user in with student number and password. |
| `auth-email-update` | Saves the real contact email on the profile; the login identity stays the same. |
| `admin-delete-user` | Account deletion by an admin. |

## Deploy pipeline (`.github/workflows/deploy.yml`)

1. Lists `Portalis/assets/audio/songs/` into `songs.json`.
2. Minifies every `.js` and `.css` under `Portalis/assets/` in place (folder structure kept), page CSS files included.
3. Publishes `Portalis/` to GitHub Pages.

## Adding a new page

1. Copy the `<head>` of a similar page (icons, manifest, `assets/css/style.css`).
2. Page-only styles go in `assets/css/pages/<page>.css`, linked after `style.css`.
3. Script order: supabase-js, `assets/js/config.js`, `assets/js/core/common.js`, feature files, then `assets/js/pages/<page>.js` (your page script).
4. Keep the page `.html` markup only: put its logic in `assets/js/pages/<page>.js`, linked last.
5. Call `requireAuth()` first in the page script (pass `true` for admin-only).