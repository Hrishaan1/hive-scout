# FirstPick

Mobile-first PWA for live **BIOBUZZ presented by RTX** (FTC 2026–27) match scouting at FTC events, for any team. Shared scouting for the whole event, in the spirit of ftcscout.org. Example squad: **Sample Squad**, team **1234**.

- **Live app:** https://hive-scout.vercel.app
- **Stack:** Vite + React + TypeScript, hand-written service worker + web manifest, Supabase (Postgres + REST) as the shared database.
- No accounts, no login. Everyone at an event sees the same board. A **squad** (6-character code + QR) is only a label that gathers teammates and shows who scouted what.

## What it does

| Area | Details |
| --- | --- |
| Shared event board | Every match, scout entry and synced schedule belongs to one event (FTC event code, or an event name typed by hand). Every phone reads and writes the same pool: one rankings table per event, one match browser per event, built from all scouts sent by anyone. |
| Squads (optional) | Create a squad (name + optional FTC team number) to get a 6-character code and a QR code (`/join/CODE`). Another scout joins by typing the code or scanning the QR. Each entry keeps the scout name and squad label, so the scorecard shows who scouted what. Joining a squad never hides another squad's data. |
| Browsing first | Opening the app lands on the event board with no gate. No squad? You can still view rankings and matches, and scout. The welcome page (`/welcome`) has a one-tap "Browse the event board first" button, then create/join a squad whenever you want. |
| FTC event sync | Find or type an FTC event (season + event code) in Sync event: FirstPick pulls the official match schedule and team list through the server-side proxy, stores it once in Supabase for every user of that event, and caches it on the phone. The Today chip lists only events running today (phone's local date); the search box filters by event name, city or code. Existing synced events from anyone are listed on the Sync page. An event that this phone added shows a small Remove button (with a confirm step) on its card and on the Home event panel; it leaves the picker and the shared pool, while official FTC API events stay in the Find list. Manual match entry stays as the fallback. |
| Scouting | Claim one of the four robots, then score with big one-thumb buttons: LEAVE, PARK, POLLEN, NECTAR, HIVE TIPS (AUTO and TELEOP), FLOWERS, PENALTIES and notes. Each device keeps its own entry per robot per match, so many scouts can rate the same robot. |
| Matches | Whole-event match browser. Open a match to see each robot's entries from every scout, with empty slots ready for more scouts. |
| Rankings | Whole-event robots sorted by average points, consistency or scout count, with best score and average hive tips. |
| Offline | Scouts, new matches and synced schedules are saved on the phone (localStorage) and synced to Supabase when the phone is back online. The app shell is cached by the service worker, so it opens without signal. |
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

Robot score = AUTO + TELEOP + FLOWERS. Fouls are tracked separately (they give points to the opponent). Consistency = `100 − (standard deviation ÷ mean) × 100`, clamped to 0–100 (needs at least two scout entries for that robot).

## FTC Events API (one shared server key)

- Base URL: `https://ftc-api.firstinspires.org/v2.0`, HTTP Basic auth (`username:token`).
- The username and token live in **server environment variables** on Vercel, not on any phone:
  - `FTC_API_USERNAME` — FTC Events API username
  - `FTC_API_TOKEN` — FTC Events API token
- Register at <https://ftc-events.firstinspires.org/services/API/register> to get them, then add both in Vercel → project `hive-scout` → Settings → Environment Variables (Production) and redeploy. No credential screen and no credentials in the app or the database.
- Endpoints used: `GET /{season}/events`, `GET /{season}/matches/{eventCode}`, `GET /{season}/teams?eventCode={eventCode}`.
- **Same-origin proxy:** the FTC API sends no CORS headers and rejects the browser's OPTIONS preflight, so the app calls `GET /api/ftc?path=/2026/events&eventCode=...` on its own origin. `api/ftc.js` (Vercel serverless function; same handler in the Vite dev/preview middleware) adds the server-side `Authorization: Basic ...` header and forwards the GET. It allows only `/{season}/events`, `/{season}/matches/{code}` and `/{season}/teams`, stores and logs nothing.
- **Short cache:** the function keeps 200 responses in memory for 10 minutes per path + event code, so repeat calls for the same season/event do not hit the shared key again. `X-FirstPick-Cache: hit|miss` shows the cache state.
- Friendly errors: missing server env vars → 503 "Event sync is not set up on the server yet…"; rejected credentials → 401 "The FTC API rejected the server credentials…"; unreachable upstream → 502.
- Synced schedules are stored once in `hs_event_syncs` (one row per season + event code) and served to every user of that event.

## Database

Tables in the shared Supabase project (`jkwssgkvflobhfecvbom`), `public` schema. RLS is on for every table; `hs_matches`, `hs_entries` and `hs_event_syncs` allow read/write for `anon` and `authenticated` with no team filter.

- `hs_squads` — id, name, FTC number, unique 6-character `join_code`. Anon has **no** direct access; squads are created and looked up only through two security-definer RPCs:
  - `hs_create_squad(p_name, p_ftc_number)` → creates a squad with a fresh code (alphabet without look-alikes) and returns it.
  - `hs_join_squad(p_code)` → returns the squad for a code (case-insensitive).
- `hs_matches` — one row per match in the shared pool: `event_code`, `event_name`, match number, red 1/2, blue 1/2, created by, `created_by_id` (device id, so a phone can remove only its own matches), created at.
- `hs_entries` — one row per scouted robot per scout device: match id, `event_code`, `event_name`, team, alliance, `scout_id` (random per device), `scout_name`, `squad_id` + `squad_name` snapshot, all score fields, notes, timestamps. `unique (match_id, team_number, scout_id)` so a scout's second save updates their own entry instead of duplicating it, while other scouts can rate the same robot.
- `hs_event_syncs` — one shared row per `season` + `event_code`: event name, `matches` JSONB, `teams` JSONB, synced by/at, `owner_id` (device id of the phone that synced it; older rows are empty and can still be removed). The Sync card shows Remove only for events this phone added.

The anon (publishable) key in `src/lib/db.ts` is safe to ship in a client. Full DDL: [`supabase/schema.sql`](supabase/schema.sql) (note: it resets the scouting tables when run).

> Anyone with the app link can read and write the shared event board. That is by design: zero login friction, like a public scouting database. Squad codes are labels, not access control.

## Local development

```bash
npm install
FTC_API_USERNAME=... FTC_API_TOKEN=... npm run dev   # http://localhost:3000
npm run build     # generate icons + type-check + production build into dist/
FTC_API_USERNAME=... FTC_API_TOKEN=... npm run preview
npm run icons     # regenerate PWA icons from scripts/gen-icons.mjs (also runs on every build)
```

`vite.config.ts` serves the `api/ftc.js` handler in dev and preview, so `/api/ftc` works the same locally as on Vercel. Without the two env vars the proxy answers 503 with the friendly setup message.

## Deploy

- **GitHub:** https://github.com/Hrishaan1/hive-scout (repo name kept from v1 so links keep working)
- **Vercel:** https://hive-scout.vercel.app — project `hive-scout`, imported from the GitHub repo. `vercel.json` sets the Vite build, SPA rewrites and service-worker headers.
- **Environment variables (required for event sync):** `FTC_API_USERNAME` and `FTC_API_TOKEN` in Vercel → project `hive-scout` → Settings → Environment Variables.
- **Auto-deploy from GitHub is turned off** on this project. After pushing to `main`, start a production deployment from the Vercel dashboard or with the Vercel API (`gitSource: { type: "github", repoId, ref: "main" }`).

## Project layout

```
public/            manifest.webmanifest, sw.js (+ icons and favicon generated at build time)
scripts/           gen-icons.mjs (dependency-free PNG icon generator, mark-only)
src/lib/           db.ts (Supabase REST + squad RPCs), store.tsx (shared pool state, cache, offline outbox), events.ts (event grouping), ftc.ts (FTC Events API client), settings.ts (scout name + device id), scoring.ts, format.ts, router.tsx, toast.tsx, install.ts
src/components/    Icon + BrandMark, TeamTag/BlockTag, Chrome (Header, BottomNav, MenuSheet, InstallSheet)
src/pages/         Onboarding (+ JoinPage), Team (squad code + QR), Sync, Home, Scout, Matches, MatchDetail, Rankings
api/               ftc.js (FTC Events API proxy, Vercel serverless function) + its type shim
supabase/          schema.sql
```
