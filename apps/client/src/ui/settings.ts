export interface Settings {
  music: number; // 0..1
  sfx: number; // 0..1
  shake: boolean;
  vibrate: boolean;
  touchSize: number; // 0.85 .. 1.25
  hints: boolean;
}

const KEY = "paws.settings.v2";

export const DEFAULTS: Settings = { music: 0.6, sfx: 0.85, shake: true, vibrate: true, touchSize: 1, hints: true };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    // ignore
  }
  return { ...DEFAULTS };
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // storage full / private mode
  }
}

export function lastRoom(): string | null {
  try {
    return localStorage.getItem("paws.lastRoom");
  } catch {
    return null;
  }
}

export function setLastRoom(code: string | null): void {
  try {
    if (code) localStorage.setItem("paws.lastRoom", code);
    else localStorage.removeItem("paws.lastRoom");
  } catch {
    // ignore
  }
}
