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
