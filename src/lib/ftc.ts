// FTC Events API client (https://ftc-api.firstinspires.org/v2.0).
// Every request goes through the same-origin proxy at /api/ftc (api/ftc.js on
// Vercel, a Vite middleware locally). The proxy uses the site's shared FTC API
// username and token from server environment variables (FTC_API_USERNAME and
// FTC_API_TOKEN), so no phone needs its own credentials.
import type { ScheduleMatch, ScheduleTeam } from './db';

export const FTC_API_BASE = 'https://ftc-api.firstinspires.org/v2.0';

export class FtcApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'FtcApiError';
    this.status = status;
  }
}

async function ftcGet<T>(path: string, eventCode = ''): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  const proxyUrl = `/api/ftc?path=${encodeURIComponent(path)}${eventCode ? `&eventCode=${encodeURIComponent(eventCode)}` : ''}`;
  let res: Response;
  try {
    res = await fetch(proxyUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new FtcApiError('The FTC API took too long to answer. Try again.', 0);
    }
    throw new FtcApiError('Could not reach the FTC API. Check your signal and try again.', 0);
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();

  if (res.status === 503) {
    throw new FtcApiError(
      'Event sync is not set up on the server yet. The site owner must add FTC_API_USERNAME and FTC_API_TOKEN in Vercel.',
      503
    );
  }
  if (res.status === 401 || res.status === 403) {
    throw new FtcApiError(
      'The FTC API rejected the server credentials. The site owner must check FTC_API_USERNAME and FTC_API_TOKEN in Vercel.',
      res.status
    );
  }
  if (res.status === 404) {
    throw new FtcApiError('The FTC API found nothing for that season and event code.', 404);
  }
  if (res.status === 502) {
    throw new FtcApiError('Could not reach the FTC API. Check your signal and try again.', 502);
  }
  if (!res.ok) {
    let message = `The FTC API returned an error (${res.status}). Try again.`;
    try {
      const parsed = JSON.parse(text) as { error?: string; message?: string };
      if (parsed.error) message = parsed.error;
      else if (parsed.message) message = parsed.message;
    } catch {
      /* keep default message */
    }
    throw new FtcApiError(message, res.status);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new FtcApiError('The FTC API sent a reply FirstPick could not read. Try again.', 502);
  }
}

/* ---------- Raw API shapes (only the fields we use) ---------- */

interface ApiEventsResponse {
  eventCount?: number;
  events?: {
    /** FTC API v2.0 returns `code`; keep `eventCode` as a fallback for older replies. */
    code?: string;
    eventCode?: string;
    name: string;
    city?: string;
    stateprov?: string;
    country?: string;
    dateStart?: string;
    dateEnd?: string;
  }[];
}

interface ApiMatchesResponse {
  matchCount?: number;
  matches?: {
    matchNumber: number;
    description?: string;
    tournamentLevel?: string;
    series?: number;
    scheduledStartTime?: string;
    field?: string;
    teams?: { teamNumber: number; station?: string }[];
  }[];
}

interface ApiTeamsResponse {
  teamCount?: number;
  teams?: { teamNumber: number; nameShort?: string; nameFull?: string; schoolName?: string; city?: string; stateProv?: string; country?: string }[];
}

export interface FtcEventInfo {
  code: string;
  name: string;
  place: string;
  /** Local calendar date of the first day, as YYYY-MM-DD. */
  start: string;
  /** Local calendar date of the last day, as YYYY-MM-DD. */
  end: string;
  /** Short label for the date range, e.g. "Jan 10–11, 2026". */
  dates: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dateRangeLabel(start: string, end: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return '';
  const [sy, sm, sd] = start.split('-').map(Number);
  const sLabel = `${MONTHS[sm - 1] ?? ''} ${sd}`.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end) || end === start) return `${sLabel}, ${sy}`;
  const [ey, em, ed] = end.split('-').map(Number);
  if (sy === ey) {
    if (sm === em) return `${MONTHS[sm - 1]} ${sd}–${ed}, ${sy}`;
    return `${sLabel}–${MONTHS[em - 1]} ${ed}, ${sy}`;
  }
  return `${sLabel}, ${sy} – ${MONTHS[em - 1]} ${ed}, ${ey}`;
}

/** YYYY-MM-DD for the phone's local date. */
export function localToday(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** True when the event's date range includes the given local date. */
export function isEventOnDate(ev: Pick<FtcEventInfo, 'start' | 'end'>, day: string): boolean {
  if (!ev.start) return false;
  const end = ev.end || ev.start;
  return ev.start <= day && day <= end;
}

export async function fetchEvents(season: number): Promise<FtcEventInfo[]> {
  const data = await ftcGet<ApiEventsResponse>(`/${season}/events`);
  const events = data.events ?? [];
  return events
    .map((e) => {
      const start = e.dateStart ? String(e.dateStart).slice(0, 10) : '';
      const end = e.dateEnd ? String(e.dateEnd).slice(0, 10) : start;
      const code = String(e.code ?? e.eventCode ?? '').toUpperCase();
      return {
        code,
        name: e.name ?? code,
        place: [e.city, e.stateprov, e.country].filter(Boolean).join(', '),
        start,
        end,
        dates: dateRangeLabel(start, end),
      };
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.code.localeCompare(b.code));
}

function labelFor(m: { matchNumber: number; tournamentLevel?: string }): string {
  const level = (m.tournamentLevel ?? '').toUpperCase();
  if (level.startsWith('QUAL')) return `Q${m.matchNumber}`;
  if (level.startsWith('SEMI')) return `SF${m.matchNumber}`;
  if (level.startsWith('FINAL')) return `F${m.matchNumber}`;
  if (level.startsWith('PLAY')) return `P${m.matchNumber}`;
  return `M${m.matchNumber}`;
}

export interface FtcEventSync {
  eventCode: string;
  eventName: string;
  season: number;
  matches: ScheduleMatch[];
  teams: ScheduleTeam[];
}

export async function syncFtcEvent(season: number, eventCodeRaw: string): Promise<FtcEventSync> {
  const eventCode = eventCodeRaw.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,16}$/.test(eventCode)) {
    throw new FtcApiError('Enter an event code, for example USMOKC or a code from the event list.', 400);
  }
  const eventsRes = await ftcGet<ApiEventsResponse>(`/${season}/events`, eventCode);
  const event = (eventsRes.events ?? []).find((e) => String(e.code ?? e.eventCode ?? '').toUpperCase() === eventCode) ?? eventsRes.events?.[0];
  if (!event) {
    throw new FtcApiError(`No event with code ${eventCode} was found for the ${season} season.`, 404);
  }
  const eventCodeFound = String(event.code ?? event.eventCode ?? eventCode).toUpperCase();

  const [matchesRes, teamsRes] = await Promise.all([
    ftcGet<ApiMatchesResponse>(`/${season}/matches/${encodeURIComponent(eventCode)}`),
    ftcGet<ApiTeamsResponse>(`/${season}/teams`, eventCode),
  ]);

  const matches: ScheduleMatch[] = (matchesRes.matches ?? [])
    .map((m) => {
      const find = (station: string) => (m.teams ?? []).find((t) => (t.station ?? '').replace(/\s+/g, '').toLowerCase() === station)?.teamNumber ?? 0;
      return {
        label: labelFor(m),
        description: m.description ?? labelFor(m),
        tournament_level: m.tournamentLevel ?? '',
        scheduled_start: m.scheduledStartTime ?? '',
        red_1: find('red1'),
        red_2: find('red2'),
        blue_1: find('blue1'),
        blue_2: find('blue2'),
      };
    })
    .filter((m) => m.red_1 && m.red_2 && m.blue_1 && m.blue_2)
    .sort((a, b) => a.scheduled_start.localeCompare(b.scheduled_start) || a.label.localeCompare(b.label, undefined, { numeric: true }));

  if (matches.length === 0) {
    throw new FtcApiError(`The FTC API returned no matches for ${eventCodeFound}. The schedule may not be published yet.`, 404);
  }

  const teams: ScheduleTeam[] = (teamsRes.teams ?? [])
    .map((t) => ({
      number: t.teamNumber,
      name: t.nameShort || t.nameFull || `Team ${t.teamNumber}`,
      school: t.schoolName ?? '',
      location: [t.city, t.stateProv, t.country].filter(Boolean).join(', '),
    }))
    .sort((a, b) => a.number - b.number);

  return {
    eventCode: eventCodeFound,
    eventName: event.name ?? eventCodeFound,
    season,
    matches,
    teams,
  };
}
