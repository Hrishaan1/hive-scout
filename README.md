# FirstPick

Mobile-first PWA for live **BIOBUZZ presented by RTX** (FTC 2026–27) match scouting, built for FTC team **28874 ThermoDynamics**.

- **Live app:** https://hive-scout.vercel.app
- **Stack:** Vite + React + TypeScript, hand-written service worker + web manifest, Supabase (Postgres + REST) as the shared database.
- No accounts, no login. Create or join a scout team with a 6-character code and start scouting.

## What it does

| Area | Details |
| --- | --- |
| Scout teams | Create a team (name + FTC team number) and get a 6-character join code plus a QR code. Another scout joins by typing the code or scanning the QR with their phone camera (`/join/CODE`). Each team sees only its own matches, scouts, rankings and synced events. |
| FTC event sync | Paste your own FTC Events API username and token in Settings (device only). Sync an event by season + event code (or pick it from the event list): FirstPick pulls the official match schedule and team list, fills match numbers and the four teams automatically, caches the event on the phone and shares it with the whole team through Supabase. Manual match entry stays as the fallback. |
| Scouting | Claim one of the four robots, then score with big one-thumb buttons: LEAVE, PARK, POLLEN, NECTAR, HIVE TIPS (AUTO and TELEOP), FLOWERS, PENALTIES and notes. |
| Matches | Every match is kept on the team's board. Open a match to see each robot's score, breakdown and notes. |
| Rankings | Robots sorted by average points, consistency or match count, with best score and average hive tips. |
| Offline | Scouts, new matches and synced schedules are saved on the phone (localStorage, per team) and synced to Supabase when the phone is back online. The app shell is cached by the service worker, so it opens without signal. |
| Live | The app refreshes from the database on open, on focus and every 12 seconds. |
| Install | Web manifest + icons + service worker. Install it from the menu (Chrome/Android) or Share → Add to Home Screen (iOS). Runs fullscreen in standalone mode. |

## Visual identity

FirstPick uses one committed direction: a **riso-print gym scoreboard / broadcast scorebug**.

- Newsprint paper background with a faint halftone grain, ink rules and hard offset shadows (no rounded glassy cards).
- Split alliance colours: red `#e63329` and blue `#1f4fd8`, with amber `#ffb400` as the action colour and green `#177a45` for FLOWERS.
- **Barlow Condensed** (600–900) for headings, labels and buttons in uppercase; **IBM Plex Mono** (400–700) for numerals, tags and body text.
- Big touch targets (56px counters, 52px+ buttons) so it reads in a bright gym and works with one thumb.
- Icons are mark-only (no wordmark) and are generated at build time by `scripts/gen-icons.mjs`.

## Scoring model (BIOBUZZ)

| Achievement | Points |
| --- | --- |
| LEAVE (AUTO) | 3 |
| PARK (AUTO or TELEOP) | 5 |
| HIVE TIP (AUTO or TELEOP) | 20 each |
| POLLEN or NECTAR scored | 2 each |
| FLOWER filled (bottom NECTAR bonus) | 5 each |
| POLLEN or NECTAR in an owned FLOWER | 2 each |
| Minor foul | +5 to the other alliance |
| Major foul | +20 to the other alliance |

Robot score = AUTO + TELEOP + FLOWERS. Fouls are tracked separately (they give points to the opponent). Consistency = `100 − (standard deviation ÷ mean) × 100`, clamped to 0–100 (needs at least two scouted matches).

## FTC Events API

- Base URL: `https://ftc-api.firstinspires.org/v2.0`, HTTP Basic auth (`username:token`).
- Register at <https://ftc-events.firstinspires.org/services/API/register> to get your own username and token.
- Endpoints used: `GET /{season}/events`, `GET /{season}/matches/{eventCode}`, `GET /{season}/teams?eventCode={eventCode}`.
- **Credentials are never hardcoded and never sent to Supabase.** They live in `localStorage` on the device that typed them (`firstpick_ftc_creds_v1`).
- **Same-origin proxy:** the FTC API sends no CORS headers and rejects the browser's OPTIONS preflight, so the app calls `GET /api/ftc?path=/2026/events&eventCode=...` on its own origin. `api/ftc.js` (Vercel serverless function; same handler in the Vite dev/preview middleware) forwards the request to `ftc-api.firstinspires.org` with the scout's `Authorization: Basic ...` header. It allows only `/{season}/events`, `/{season}/matches/{code}` and `/{season}/teams`, stores nothing and logs nothing.
- Sync a schedule once; the result is stored in `hs_event_syncs` for the team, so teammates get the schedule without credentials.
- Missing or wrong credentials show a clear message and a link to Settings.

## Database

Tables in the shared Supabase project (`jkwssgkvflobhfecvbom`), `public` schema:

- `hs_teams` — id, name, FTC number, unique 6-character `join_code`. RLS is on and anon has **no** direct access; teams are created and looked up only through two security-definer RPCs:
  - `hs_create_team(p_name, p_ftc_number)` → creates a team with a fresh code (alphabet without look-alikes) and returns it.
  - `hs_join_team(p_code)` → returns the team for a code (case-insensitive).
- `hs_matches` — one row per match, scoped by `team_id`: event, match number, red 1/2, blue 1/2, created by, created at.
- `hs_entries` — one row per scouted robot, scoped by `team_id`: match id, team, alliance, scout name, all score fields, notes, timestamps. `unique (match_id, team_number)` so a second scout updates the same robot instead of duplicating it.
- `hs_event_syncs` — one row per team + season + event code: event name, `matches` JSONB, `teams` JSONB, synced by/at.

The anon (publishable) key in `src/lib/db.ts` is safe to ship in a client. FKs cascade: deleting a team removes its matches, entries and synced events. Full DDL: [`supabase/schema.sql`](supabase/schema.sql).

> Anyone with a team's join code can read and write that team's data. That is by design: zero login friction.

## Local development

```bash
npm install
npm run dev       # http://localhost:3000 (allow the preview host in vite.config.ts if testing remotely)
npm run build     # generate icons + type-check + production build into dist/
npm run preview   # serve the production build (service worker active)
npm run icons     # regenerate PWA icons from scripts/gen-icons.mjs (also runs on every build)
```

## Deploy

- **GitHub:** https://github.com/Hrishaan1/hive-scout (repo name kept from v1 so links keep working)
- **Vercel:** https://hive-scout.vercel.app — project `hive-scout`, imported from the GitHub repo. `vercel.json` sets the Vite build, SPA rewrites and service-worker headers. `api/ftc.js` is deployed as a Vercel serverless function.
- **Auto-deploy from GitHub is turned off** on this project. After pushing to `main`, start a production deployment from the Vercel dashboard or with the Vercel API (`gitSource: { type: "github", repoId, ref: "main" }`).

## Project layout

```
public/            manifest.webmanifest, sw.js (+ icons and favicon generated at build time)
scripts/           gen-icons.mjs (dependency-free PNG icon generator, mark-only)
src/lib/           db.ts (Supabase REST + team RPCs), store.tsx (team state, cache, offline outbox), ftc.ts (FTC Events API), settings.ts, scoring.ts, format.ts, router.tsx, toast.tsx, install.ts
src/components/    Icon + BrandMark, TeamTag/BlockTag, Chrome (Header, BottomNav, MenuSheet, InstallSheet)
src/pages/         Onboarding (+ JoinPage), Team (code + QR), Sync, Settings, Home, Scout, Matches, MatchDetail, Rankings
api/               ftc.js (FTC Events API proxy, Vercel serverless function) + its type shim
supabase/          schema.sql
```
