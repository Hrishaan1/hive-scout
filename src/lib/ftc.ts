// FTC Events API client (https://ftc-api.firstinspires.org/v2.0).
// Credentials are typed by the user on the device and stay in localStorage only.
import type { ScheduleMatch, ScheduleTeam } from './db';

export const FTC_API_BASE = 'https://ftc-api.firstinspires.org/v2.0';

export interface FtcCredentials {
  username: string;
  token: string;
}

export class FtcApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'FtcApiError';
    this.status = status;
  }
}

function authHeader(creds: FtcCredentials): string {
  const bytes = new TextEncoder().encode(`${creds.username}:${creds.token}`);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return `Basic ${btoa(binary)}`;
}

// The FTC API does not allow cross-origin browser calls, so every request goes
// through the same-origin proxy at /api/ftc (api/ftc.js on Vercel, a Vite
// middleware locally). The credentials still leave the device only in the
// Authorization header of that request; the proxy stores nothing.
async function ftcGet<T>(path: string, creds: FtcCredentials, eventCode = ''): Promise<T> {
  if (!creds.username.trim() || !creds.token.trim()) {
    throw new FtcApiError('Add your FTC API username and token first.', 0);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  const proxyUrl = `/api/ftc?path=${encodeURIComponent(path)}${eventCode ? `&eventCode=${encodeURIComponent(eventCode)}` : ''}`;
  let res: Response;
  try {
    res = await fetch(proxyUrl, {
      signal: controller.signal,
      headers: {
        Authorization: authHeader(creds),
        Accept: 'application/json',
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new FtcApiError('The FTC API took too long to answer. Try again.', 0);
    }
    throw new FtcApiError('Could not reach the FTC API. Check your signal and try again.', 0);
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 || res.status === 403) {
    throw new FtcApiError('The FTC API rejected these credentials. Check your username and token in Settings.', res.status);
  }
  if (res.status === 404) {
    throw new FtcApiError('The FTC API found nothing for that season and event code.', 404);
  }
  if (res.status === 502) {
    throw new FtcApiError('Could not reach the FTC API. Check your signal and try again.', 502);
  }
  if (!res.ok) {
    throw new FtcApiError(`The FTC API returned an error (${res.status}). Try again.`, res.status);
  }
  try {
    return (await res.json()) as T;
  } catch {
    throw new FtcApiError('The FTC API sent a reply FirstPick could not read. Try again.', 502);
  }
}

/* ---------- Raw API shapes (only the fields we use) ---------- */

interface ApiEventsResponse {
  eventCount?: number;
  events?: { eventCode: string; name: string; city?: string; stateprov?: string; country?: string; dateStart?: string }[];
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
  dates: string;
}

export async function fetchEvents(season: number, creds: FtcCredentials): Promise<FtcEventInfo[]> {
  const data = await ftcGet<ApiEventsResponse>(`/${season}/events`, creds);
  const events = data.events ?? [];
  return events
    .map((e) => ({
      code: e.eventCode,
      name: e.name ?? e.eventCode,
      place: [e.city, e.stateprov, e.country].filter(Boolean).join(', '),
      dates: e.dateStart ? String(e.dateStart).slice(0, 10) : '',
    }))
    .sort((a, b) => a.dates.localeCompare(b.dates) || a.code.localeCompare(b.code));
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

export async function syncFtcEvent(season: number, eventCodeRaw: string, creds: FtcCredentials): Promise<FtcEventSync> {
  const eventCode = eventCodeRaw.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,16}$/.test(eventCode)) {
    throw new FtcApiError('Enter an event code, for example USMOKC or a code from the event list.', 400);
  }
  const eventsRes = await ftcGet<ApiEventsResponse>(`/${season}/events`, creds, eventCode);
  const event = (eventsRes.events ?? []).find((e) => e.eventCode.toUpperCase() === eventCode) ?? eventsRes.events?.[0];
  if (!event) {
    throw new FtcApiError(`No event with code ${eventCode} was found for the ${season} season.`, 404);
  }

  const [matchesRes, teamsRes] = await Promise.all([
    ftcGet<ApiMatchesResponse>(`/${season}/matches/${encodeURIComponent(eventCode)}`, creds),
    ftcGet<ApiTeamsResponse>(`/${season}/teams`, creds, eventCode),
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
    throw new FtcApiError(`The FTC API returned no matches for ${event.eventCode.toUpperCase()}. The schedule may not be published yet.`, 404);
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
    eventCode: event.eventCode.toUpperCase(),
    eventName: event.name ?? eventCode,
    season,
    matches,
    teams,
  };
}
