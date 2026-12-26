# Portalis

**Portalis** is a class portal for BSIT-12: one place for notes, reviewers, funds, attendance, schedules, and class memories. It is a responsive static website built with HTML, CSS, and JavaScript, using **Supabase** for authentication, database, and storage.

## What It Does

| Area | Highlights |
| --- | --- |
| **Notes & Reviewers** | Class notes with comments, subject reviewers with math support, and saved quizzes |
| **Funds** | Weekly class fund, extra collections, balances per student, XLSX export |
| **Attendance** | Class attendance sheet with a swipeable date strip, printable or exportable as PDF and XLSX |
| **Calendar & Schedule** | School events, birthdays, and a weekly timetable per section |
| **Memories** | Class photo posts with comments, shown after officer approval |
| **Tools** | Table bill splitter, group wheel, and a flowchart maker with cloud-saved charts and PDF, PNG, SVG download |
| **Profiles & Community** | Editable profiles, birthday wishes, anonymous confessions, suggestions, and a live online list |
| **Java Compiler** | In-browser Java workspace with error explanations, quick fixes, and cloud-saved projects |

## Roles

| Role | Access |
| --- | --- |
| **Student** | View and contribute to class content |
| **Officer** | Moderate content and manage funds, attendance, events, reviewers, and badges |
| **Admin** | Full control, including accounts and suggestions |

## Test Accounts

One test admin, officer and user (00-00-xxx) are hidden from class lists. Their database changes are undone 10 minutes after the oldest pending one. Set up with `sql/13`, `sql/93`, then `sql/14`.

## Built With

HTML5 · CSS3 · JavaScript · Supabase · GitHub Pages

## Project Structure

```
Portalis/            the website (published to GitHub Pages)
  *.html             one file per page (markup only)
  assets/css/        style.css (shared), pages/ (one page each), features/
  assets/js/         config.js, core/ (common.js), features/, pages/ (one script per page)
  assets/images/     avatars/, icons/, logos/
  assets/audio/      songs/ (birthday card)
sql/                 numbered scripts (run in the Supabase SQL Editor)
supabase/            Edge Functions
scripts/             helper scripts
docs/                project report and PROJECT-STRUCTURE.md
```

Full details, including what every page and file does and who can open it, are in [docs/PROJECT-STRUCTURE.md](docs/PROJECT-STRUCTURE.md).