# VIYAN-1 Mission Portal

Project tracker for the VIYAN-1 CanSat team (IN-SPACe CAN-7USAT 2027).

| Page | Who | What |
|---|---|---|
| `index.html` | Everyone | Emblem, motto & story, mission, interactive trajectory, overall progress, phases & gates, team |
| `login.html` | Team | Email + password login, forgot password, set password from invite |
| `member.html` | Members | Today / this week / overdue / all weeks; update status, add notes, upload proof, submit weekly deliverables for review |
| `admin.html` | Admin + coordinator | Bottlenecks, member table, review queue, task editor, weekly report (Excel/PDF), timeline, team, alerts & settings |

The 16-week plan from the old roadmap page (7 slots × 6 daily tasks + 1 weekly deliverable = **784 tasks**, week 1 = Mon 4 Jan 2027) is loaded by `supabase/seed.sql`.

**Access rules:** the admin can do everything. The coordinator (co-admin) can create, edit and approve tasks, view everyone and send alerts, but can't change roles or settings. Members see and update **only their own tasks**: status, notes and proof. They submit weekly deliverables for review instead of marking them done. The public sees only overall %, phases and team names. Emails and phone numbers are never public.

---

## Try it first (demo mode)
With `assets/js/config.js` left empty, the site runs on sample data stored in your browser. Open `login.html` and pick Admin / Coordinator / Member. To run it locally, use `python3 -m http.server` in this folder and open http://localhost:8000. Pages don't work when opened as `file://`.

## Go live: about 30 minutes

### 1. Supabase (free)
1. Create a project at https://supabase.com, choosing region **Mumbai (ap-south-1)**.
2. Open **SQL Editor**, then run `supabase/schema.sql`, then `supabase/seed.sql`.
3. Open **Authentication → Sign In / Providers → Email**: keep Email on and **turn OFF "Allow new users to sign up"**, so only people you invite can get in.
4. Open **Authentication → URL Configuration**: set Site URL to your GitHub Pages address, e.g. `https://r-sarath-48.github.io/Viyan-1/`, and add `https://r-sarath-48.github.io/Viyan-1/login.html` to Redirect URLs.
5. Create your own account: **Authentication → Users → Add user → Create new user** (your email + password). Then make it admin in the SQL editor:
   ```sql
   update public.profiles set role = 'admin', full_name = 'Bhuvi' where email = 'you@example.com';
   ```
   If you're also a plan member (e.g. slot P1), add `, slot = 'P1'`.
6. Open **Project Settings → API**: copy the Project URL and the **anon public** key into `assets/js/config.js`. Never put the service_role key in the site.

### 2. GitHub Pages
1. Push this folder to the root of `R-Sarath-48/Viyan-1`.
2. Open **Settings → Pages**, set Source to "Deploy from a branch", choose Branch `main` / `(root)`, and save.
3. After a minute the site is live at `https://r-sarath-48.github.io/Viyan-1/`.

### 3. Alerts and invites (Edge Functions)
Install the Supabase CLI (`npm i -g supabase`), then in this folder:
```bash
supabase login
supabase link --project-ref <PROJECT-REF>
supabase functions deploy alerts
supabase functions deploy invite-member
supabase secrets set SITE_URL=https://r-sarath-48.github.io/Viyan-1 CRON_SECRET=<any long random text>
```
**Email:** choose one provider.
- **Gmail (no domain needed):** turn on 2-step verification, create an App Password at https://myaccount.google.com/apppasswords, then run
  `supabase secrets set GMAIL_USER=yourteam@gmail.com GMAIL_APP_PASSWORD=<16-char app password>`
- **Resend:** you need your own domain to email people other than yourself. Run
  `supabase secrets set RESEND_API_KEY=re_... ALERT_FROM="VIYAN-1 <alerts@yourdomain.com>"`

**Automatic daily run:** go to Database → Extensions and enable `pg_cron` and `pg_net`. Fill in the placeholders in `supabase/cron.sql` and run it. It calls the function every hour, and the function only sends at the "Daily alert time" set on the admin page (default 20:00 IST).

**Automatic WhatsApp (optional):** the green WhatsApp buttons work without any setup. They open WhatsApp with the message already written, and you press Send. For fully automatic WhatsApp messages:
1. Create a Meta developer app with WhatsApp Cloud API and verify the business number.
2. Get a message template approved with 3 body variables, e.g. *"Hi {{1}}, you have {{2}} pending VIYAN-1 task(s): {{3}}. Please update the portal today."*
3. Run `supabase secrets set WA_TOKEN=... WA_PHONE_NUMBER_ID=... WA_TEMPLATE=<template name> WA_LANG=en`.
4. On the admin page, open Alerts & settings and set Automatic WhatsApp to **On**.

### 4. Add the team
Go to Admin → Team → **Add a member**, enter name, email, WhatsApp number and slot, and an invite email goes out. When they click it, they set a password and land on their task page with their plan already loaded. You can also add people by hand in Supabase, then link their slot on the Team tab.

---

## Editing
- **Homepage text** (motto, story, mission, pillars): `assets/js/config.js`. The story is a draft, so replace it with your own.
- **Tasks**: Admin → Tasks (filter, edit, add, delete). Changes are live for everyone.
- **Plan start date**: Admin → Alerts & settings → "Week 1 starts". It offers to move every due date with it.
- **Bottleneck rules**: same tab (days overdue, days blocked, days without an update, max open tasks).
- **Re-generate the seed** with a different start date: `node scripts/make_seed.mjs 2027-01-11`.

## Files
```
index.html  login.html  member.html  admin.html
assets/css/style.css
assets/js/config.js     ← your keys + homepage text
assets/js/roadmap.js    ← 16-week plan, phases, gates
assets/js/api.js        ← Supabase + demo data layer
assets/js/ui.js  tasks.js  home.js  member.js  admin.js
assets/img/             ← emblem (white/dark), favicon
supabase/schema.sql     ← tables, security rules, public functions
supabase/seed.sql       ← 784 tasks from the roadmap
supabase/cron.sql       ← hourly alert trigger
supabase/functions/alerts/         ← daily + on-demand email/WhatsApp
supabase/functions/invite-member/  ← admin invites
```
