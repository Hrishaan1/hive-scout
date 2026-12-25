# Hive Scout

Mobile-first PWA for live **BIOBUZZ presented by RTX** (FTC 2026–27) match scouting, built for FTC team **28874 ThermoDynamics**.

**Live app:** https://hive-scout.vercel.app

- **Stack:** Vite + React + TypeScript, hand-written service worker + web manifest, Supabase (Postgres + REST) as the shared cloud database.
- No accounts, no login. Everyone on the team opens the link, picks a match and starts scouting. The publishable anon key is safe to ship in a client; row level security only opens the two Hive Scout tables.

## What it does

| Area | Details |
| --- | --- |
| Scouting | Pick red and blue alliances (2 teams each), claim one of the four teams, then score with big one-thumb buttons: LEAVE, PARK, POLLEN, NECTAR, HIVE TIPS (AUTO and TELEOP), FLOWERS, PENALTIES and notes. |
| Matches | Every match is kept in the shared database. Open a match to see each robot's score, breakdown and notes. |
| Rankings | Robots sorted by average points, consistency or match count, with best score, average hive tips and a match count. |
| Offline | Scouts and new matches are saved on the phone (localStorage outbox) and synced to Supabase when the phone is back online. The app shell is cached by the service worker, so it opens without signal. |
| Live | The app refreshes from the database on open, on focus and every 12 seconds. |
| Install | Web manifest + icons + service worker. Install it from the header button (Chrome/Android) or Share → Add to Home Screen (iOS). Runs fullscreen in standalone mode. |

## Scoring model (BIOBUZZ)

Points follow the BIOBUZZ match-point table, simplified for fast scouting:

| Achievement | Points |
| --- | --- |
| LEAVE (AUTO) | 3 |
| PARK (AUTO or TELEOP) | 5 |
| HIVE TIP (AUTO or TELEOP) | 20 each |
| POLLEN or NECTAR scored (in the upward cell) | 2 each |
| FLOWER filled (bottom NECTAR bonus) | 5 each |
| POLLEN or NECTAR in an owned FLOWER | 2 each |
| Minor foul | +5 to the other alliance |
| Major foul | +20 to the other alliance |

Robot score = AUTO + TELEOP + FLOWERS. Fouls are tracked separately (they give points to the opponent).

Consistency = `100 − (standard deviation ÷ mean) × 100`, clamped to 0–100. It needs at least two scouted matches.

## Database

Two tables live in the shared Supabase project (`jkwssgkvflobhfecvbom`, project "Rung") in the `public` schema:

- `hs_matches` — one row per match: event, match number, red 1/2, blue 1/2, created by, created at.
- `hs_entries` — one row per scouted robot: match id, team, alliance, scout name, all score fields, notes, timestamps. `unique (match_id, team_number)` so a second scout from another phone updates the same robot instead of duplicating it.

Row level security is on. The anon (publishable) key can read, insert and update these two tables only. Nothing personal is stored.

Full DDL: [`supabase/schema.sql`](supabase/schema.sql). To move to a dedicated Supabase project later, run that SQL there and change `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `src/lib/db.ts`.

> Any team member with the link can read and write the shared data. That is by design: zero login friction.

## Local development

```bash
npm install
npm run dev       # http://localhost:3000
npm run build     # generate icons + type-check + production build into dist/
npm run preview   # serve the production build (service worker active)
npm run icons     # regenerate PWA icons from scripts/gen-icons.mjs (also runs on every build)
```

## Deploy

- **GitHub:** https://github.com/Hrishaan1/hive-scout
- **Vercel:** https://hive-scout.vercel.app (project `hive-scout`, linked to the GitHub repo; `vercel.json` sets the Vite build, SPA rewrites and service-worker headers).
- Pushing to `main` does not deploy by itself on this project. Trigger a deployment from the Vercel dashboard (Deployments → Redeploy) or from the Vercel CLI (`vercel --prod`).

## Project layout

```
public/            manifest.webmanifest, sw.js (+ icons and favicon generated at build time)
scripts/           gen-icons.mjs (dependency-free PNG icon generator)
src/lib/           db.ts (Supabase REST), store.tsx (live cache + offline outbox), scoring.ts, router.tsx, toast.tsx, install.ts, format.ts
src/components/    Icon + BrandMark, Hex badges, Header/BottomNav/InstallSheet
src/pages/         Home (set up match), Scout (tap scoring), Matches, MatchDetail, Rankings
supabase/          schema.sql
```
