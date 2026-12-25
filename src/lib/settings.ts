import type { FtcCredentials } from './ftc';

const CREDS_KEY = 'firstpick_ftc_creds_v1';
const NAME_KEY = 'firstpick_name_v1';

export function readCreds(): FtcCredentials | null {
  try {
    const raw = localStorage.getItem(CREDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FtcCredentials>;
    if (!parsed.username || !parsed.token) return null;
    return { username: parsed.username, token: parsed.token };
  } catch {
    return null;
  }
}

export function writeCreds(creds: FtcCredentials | null) {
  try {
    if (creds) localStorage.setItem(CREDS_KEY, JSON.stringify(creds));
    else localStorage.removeItem(CREDS_KEY);
  } catch {
    /* ignore */
  }
}

export function readScoutName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function writeScoutName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* ignore */
  }
}
