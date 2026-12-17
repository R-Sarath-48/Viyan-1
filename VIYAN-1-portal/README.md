# VIYAN-1 Mission Portal

Project tracker for the VIYAN-1 CanSat team (IN-SPACe CAN-7USAT 2027).

| Page | Who | What |
|---|---|---|
| `index.html` | Everyone | Emblem, motto & story, mission, interactive trajectory, overall progress, phases & gates, team |
| `login.html` | Team | Email + password login, forgot password, set password from invite |
| `member.html` | Members | Today / this week / overdue / all weeks; update status, add notes, upload proof, submit weekly deliverables for review |
| `admin.html` | Admin + coordinator | Bottlenecks, member table, review queue, task editor, weekly report (Excel/PDF), timeline, team, alerts & settings |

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
