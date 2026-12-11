# VANTA Learn: UI/UX redesign plan

Goal: the web app should feel like one real e-learning product, not a set of forms on one page.
The product is **Vanta Learn**, an online course platform whose lectures are **Secured by Vanta**:
every stream carries an invisible watermark that traces a leaked recording back to an account.

The watermark/forensics design is unchanged. This plan is about the product around it.

## 1. Brand

- **Name:** Vanta Learn (wordmark "vanta" + small "learn"). Seal text: **Secured by Vanta**.
- **Logo:** an SVG mark (a shield cut by a "V" made of two strokes, the A/B variants). Used as
  favicon, sidebar logo, login page and the player seal. One `Logo` component, sizes via props.
- **Colours:** a deep indigo primary (trust, security) with a teal accent for "protected"
  states; neutral greys; light and dark themes (dark stays the default).
- **Type:** Geist (already installed). Headings tight tracking, body 14 px in the app.
- **Course covers:** no image uploads. Each course gets a generated cover: a gradient chosen
  from a fixed palette by hashing the course id, with a subtle pattern and the course initials.
  Lecture thumbnails reuse the course gradient with a play icon and the duration.

## 2. Layout shell

- **Sidebar** (collapsible): logo; main nav (Dashboard, Courses, Investigations*, Users**);
  a "My courses" group with up to 6 course links; footer with the user card.
  (* teachers and admins, ** admins.)
- **Top bar:** sidebar toggle, breadcrumbs (Courses / Intro to Networks / Lecture 3),
  theme toggle, user menu (avatar with initials → Profile, Theme, Sign out).
- **Feedback:** toasts for every success or failure of an action (sonner).
- **Dialogs:** every create/edit is a modal dialog; every delete is a confirmation dialog that
  says exactly what is lost. Deleting a course asks to type its title.
- **Empty states** with an icon, one sentence and the next action (e.g. "No lectures yet ·
  Upload a lecture"). **Skeletons** while loading, not "Loading...".

## 3. Pages and user stories

| Route | Who | What |
|---|---|---|
| `/login` | everyone | Split screen: brand panel (logo, tagline, the three "how it's protected" points) and the sign-in form. Link to sign up. |
| `/signup` | new students | Name, email, password (min 8), confirm. Creates a **student** account and signs in. |
| `/` Dashboard | all | Greeting with the name; stat cards per role; "Continue learning" / "Your courses" grid; quick actions (Join a course / New course). |
| `/courses` | all | Course catalog: search box, grid of course cards (cover, title, teacher, lecture count, student count for staff). Student: **Join course** dialog (invite code). Staff: **New course** dialog. |
| `/courses/:id` | members | Course page: hero (cover, title, teacher, counts, actions menu: Edit, Delete) and tabs. |
| `/courses/:id/lectures/:videoId` | members | Watch page: big player, title, description, "Up next" list, previous/next. |
| `/investigations` | staff | All leak investigations across the courses the user manages, newest first; **New investigation** dialog (pick course, drop file). |
| `/users` | admin | User directory: search, role filter, table; **Add user**, **Edit**, **Delete** (confirm). |
| `/profile` | all | Name (editable), email and role (read-only), change password. |

### Course page tabs
- **Lectures** (everyone): numbered list; each row: thumbnail, title, description (2 lines),
  duration, "Watched" tick for students; for staff the processing status with a progress bar
  (stage + done/total) and a row menu (Edit, Delete). Staff: **Upload lecture** dialog with title,
  description, drag-and-drop file, and a real upload progress bar.
- **Students** (staff): invitation code card (copy, regenerate with confirm), **Add student by
  email** dialog, table (name, email, joined), remove with confirm.
- **Investigations** (staff): this course's cases with the verdict card; **New investigation**.
- **Settings** (staff): edit title/description (admin: change teacher), danger zone: delete course.

### The player
Custom controls on top of hls.js (the native `<video>` without `controls`): play/pause, seek
bar with buffered range, time, volume + mute, playback speed (0.75–2×), fullscreen; keyboard
space/k, ←/→ 5 s, m, f; a big centre play button before start; spinner while buffering.
A small **Secured by Vanta** seal in a corner and a line under the player: "This stream is
watermarked to your account." The demo HUD (DEMO_HUD=true) shows the viewer's 16-cell A/B code with the current segment lit
(a compact pill on a narrow player).

### Investigation result card
Status timeline (Uploaded → Analysing [stage x/y] → Result). Result: big verdict
(Identified / Inconclusive), the person (name, email, role), confidence, match x/16, lecture
title, first streamed time, then a collapsible "Evidence" block (shortlist with bars, clock
fit, tag). Inconclusive shows the reason in plain words.

## 4. API additions (FastAPI, Alembic 0007)

Schema (0007):
- `users.name text not null` (backfilled from the e-mail's local part).
- `videos.description text not null default ''`.
- `enrollments.removed_at timestamp null`: removing a student is a **soft removal**. They lose
  access, but their code stays in the forensic roster, so removing a student who leaked cannot
  hide the leak. Re-joining clears `removed_at` and keeps the same code.
- `cases.filename text` (shown in the UI); drop the unused `cases.video_id`.

Endpoints (new or changed):
- `POST /register` (student account + session), `PATCH /me` (name), `POST /me/password`;
  `/login` and `/me` return `name`.
- `GET /users` gains `name`; `POST /users`, `PATCH /users/{id}`, `DELETE /users/{id}` (admin;
  not yourself; 409 if the user owns courses or opened investigations).
- `GET /courses` adds `teacherName`, `lectureCount` (ready), `studentCount` (staff only).
- `PATCH /courses/{id}` (title, description; admin: teacherId), `DELETE /courses/{id}`
  (also deletes the course's files from the bucket, in the background).
- `POST /courses/{id}/students {email}` (staff enrol an existing student).
- Videos: upload takes `description`; list items add `description`, `duration` (seconds, from
  the segments) and `watched` (for the caller); `GET /videos/{id}` (one lecture + its course);
  `PATCH /courses/{id}/videos/{vid}`; `DELETE /courses/{id}/videos/{vid}` (409 while processing;
  deletes its files).
- Cases: store the filename; `GET /cases` (all cases the caller manages, with course title and
  opener name); the verdict also carries `person: {name, email, role}`.

## 5. Build order (each step reviewed, tested and committed separately)

1. API additions + migration + README endpoint list.
2. Web foundation: brand assets, theme, shadcn components, shell (sidebar, top bar, breadcrumbs,
   user menu), shared components (ConfirmDialog, EmptyState, CourseCover, upload with
   progress), login, sign-up, profile.
3. Web pages, in two parallel parts with separate files:
   a. Courses catalog, course page and tabs, lectures, watch page and player.
   b. Dashboard, investigations, users admin.
4. End-to-end browser test of every story as admin, teacher and student (create course, upload,
   enrol, watch, record a leak, investigate, edit, delete), then remove the test data so the
   database again holds only the users.
