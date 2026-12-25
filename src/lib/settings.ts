const NAME_KEY = 'firstpick_name_v1';
const SCOUT_ID_KEY = 'firstpick_scout_id_v1';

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

/** Random per-device id so each scout keeps their own entry per robot per match. */
export function getScoutId(): string {
  try {
    const existing = localStorage.getItem(SCOUT_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const fresh =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(SCOUT_ID_KEY, fresh);
    return fresh;
  } catch {
    return 's-anon';
  }
}
