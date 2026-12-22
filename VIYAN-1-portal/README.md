# VIYAN-1 Mission Portal

Project tracker for the VIYAN-1 CanSat team (IN-SPACe CAN-7USAT 2027).

| Page | Who | What |
|---|---|---|
| `index.html` | Everyone | Emblem, motto & story, mission, interactive trajectory, overall progress, phases & gates, team |
| `login.html` | Team | Email + password login, forgot password, set password from invite |
| `member.html` | Members | Today / this week / overdue / all weeks; update status, add notes, upload proof, submit weekly deliverables for review |
| `admin.html` | Admins + coordinator | Bottlenecks, member table, review queue, task editor, weekly report (Excel/PDF), timeline, team, Google Drive, alerts & settings |
| `github.html` | Team | The team GitHub repo, live: commits, files, branches, pull requests, issues, contributors, Actions |

## Editing
- **Homepage text** (motto, story, mission, pillars): `assets/js/config.js`. The story is a draft, so replace it with your own.
- **Tasks**: Admin → Tasks (filter, edit, add, delete). Changes are live for everyone.
- **Plan start date**: Admin → Alerts & settings → "Week 1 starts". It offers to move every due date with it.
- **Bottleneck rules**: same tab (days overdue, days blocked, days without an update, max open tasks).
- **Re-generate the seed** with a different start date: `node scripts/make_seed.mjs 2027-01-11`.

## Files
```
index.html  login.html  member.html  admin.html  github.html
assets/css/style.css
assets/js/config.js     ← your keys + homepage text
assets/js/roadmap.js    ← 16-week plan, phases, gates
assets/js/api.js        ← Supabase + demo data layer
assets/js/ui.js  tasks.js  home.js  member.js  admin.js  github.js
assets/img/             ← emblem (white/dark), favicon
supabase/schema.sql     ← tables, security rules, public functions
supabase/seed.sql       ← 784 tasks from the roadmap
supabase/cron.sql       ← hourly alert trigger
supabase/functions/alerts/         ← daily + on-demand email/WhatsApp
supabase/functions/invite-member/  ← add members / coordinators / admins (invite email or set password)
supabase/functions/delete-member/  ← remove an account (keeps the slot's tasks)
supabase/functions/drive-sync/     ← copy uploads + data sheets to Google Drive
supabase/migration-2026-12-admins-github-drive.sql  ← run once on the existing project
supabase/migration-2026-12-more-members.sql  ← run once: more than 7 members + delete activity
```

## December 2026 update — apply once
1. **Database**: Supabase → SQL Editor → paste `supabase/migration-2026-12-admins-github-drive.sql` → Run.
2. **Functions** (from the `VIYAN-1-portal` folder, with the Supabase CLI logged in and linked):
   `supabase functions deploy invite-member delete-member drive-sync`
3. Push the website files to GitHub as usual.

## More members and activity delete — apply once
1. Supabase → SQL Editor → paste `supabase/migration-2026-12-more-members.sql` → Run.
2. Push the website files. No functions need redeploying.

- **Add anyone beyond the first 7:** Admin → Team → *Add a member or admin* → Plan slot **+ New slot (extra member)**. They start with no tasks; assign them in Admin → Tasks.
- **Delete activity:** Admin → Overview → Recent activity → *Delete* or *Delete all* (admins only, permanent). Tasks aren't affected.
- **Team identity text** on the homepage: `identity` in `assets/js/config.js`.

## Admins
- Any number of people can be **admin**, and every admin has exactly the same power (tasks, settings, alerts, GitHub, Drive, adding/removing people — including other admins).
- Add one: Admin → **Team** → *Add a member or admin* → Access **Admin**, Plan slot **— no slot —** (an admin who also does tasks can have a slot). Type a password to create the account straight away, or leave it empty to send an invite email.
- Make an existing person admin: change **Access** to `admin` in the Team table → Save.
- The last admin can't be demoted or deleted, so the team can't lock itself out.
- Without the portal (e.g. functions not deployed yet): Supabase → Authentication → Users → *Add user → Create new user* (tick *Auto confirm*), then in the SQL Editor:
  `update profiles set role = 'admin', full_name = 'Sharun' where email = 'sharunsparkz@gmail.com';`

## GitHub page
- Open **GitHub** in the top bar, paste the team repo link (e.g. `https://github.com/R-Sarath-48/Viyan-1`) and press **Connect**. Admins/coordinators set it once; everyone signed in sees it.
- Public repos work with no setup (GitHub allows 60 requests/hour per network). For a **private** repo, more requests, or creating issues from the portal, each person can save a fine-grained GitHub token under *Add a GitHub token* — it stays in that browser only and never reaches our server.

## Google Drive copy
Every file a member uploads is also saved to Google Drive, plus Google Sheets of all tasks, task history, team and uploads.
Files live in **mrsarath1311@gmail.com**'s Drive (folder *VIYAN-1 Portal*) and the folder is shared as Editor with **sharunsparkz@gmail.com** — it appears in Sharun's *Shared with me* (right-click → *Organise → Add shortcut* to put it in My Drive). Storage counts against the first account.

```
VIYAN-1 Portal/
  Uploads/Week 03/P1 – Bhuvi/2027-01-20 Antenna test – photo.jpg   (task, member, status, note in the file description)
  Data/  Tasks · Task history · Team · Uploads                      (Google Sheets, rewritten on each sync)
```

One-time setup (≈15 min), **signed in to Google as mrsarath1311@gmail.com**:
1. https://console.cloud.google.com → create a project “VIYAN-1 portal”.
2. *APIs & Services → Library* → **Google Drive API** → Enable.
3. *Google Auth Platform* (OAuth consent screen) → Get started: app name *VIYAN-1 portal*, External, your email. Under **Data access** add the scope `https://www.googleapis.com/auth/drive.file` (the app can only see files it creates, not the rest of your Drive). Under **Audience** press **Publish app** → *In production*. (In “Testing” mode Google expires the key after 7 days.)
4. *Clients → Create client* → **Web application**, Authorised redirect URI `https://developers.google.com/oauthplayground` → copy the **Client ID** and **Client secret**.
5. Go to https://developers.google.com/oauthplayground → ⚙ (top right) → tick *Use your own OAuth credentials* → paste ID and secret. In Step 1 type `https://www.googleapis.com/auth/drive.file` → *Authorize APIs* → choose mrsarath1311@gmail.com (if Google says “unverified app”, press *Advanced → Go to VIYAN-1 portal*). Step 2 → *Exchange authorization code for tokens* → copy the **Refresh token**.
6. Supabase → *Edge Functions → Secrets* (or `supabase secrets set …`):
   - `GOOGLE_CLIENT_ID` = client ID
   - `GOOGLE_CLIENT_SECRET` = client secret
   - `GOOGLE_REFRESH_TOKEN` = refresh token
   - `DRIVE_SHARE_WITH` = `sharunsparkz@gmail.com` (comma-separate to add more people)
   - optional `DRIVE_FOLDER_NAME` (default `VIYAN-1 Portal`)
7. Admin → **Google Drive** tab → **Sync now**. This creates the folder, shares it, copies every earlier upload and writes the sheets. After that, new uploads are copied immediately.
8. Optional nightly refresh of the sheets: run the second block in `supabase/cron.sql`.
