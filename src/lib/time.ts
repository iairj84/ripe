export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export function nowIso(): string {
  return new Date().toISOString();
}

export function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "3h 20m", "45m", "2d 4h" — compact duration for cards. */
export function duration(ms: number): string {
  const total = Math.max(0, Math.round(ms / MINUTE));
  if (total < 1) return 'now';
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const minutes = total % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

export function timeOfDay(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function shortDate(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function relative(iso: string | null, now: number): string {
  const date = parse(iso);
  if (!date) return 'never';
  const diff = now - date.getTime();
  if (Math.abs(diff) < MINUTE) return 'just now';
  return diff > 0 ? `${duration(diff)} ago` : `in ${duration(-diff)}`;
}

export function dayLabel(iso: string, now = new Date()): string {
  const date = parse(iso);
  if (!date) return '';
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(date)) / DAY);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days === -1) return 'Tomorrow';
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Value for an <input type="datetime-local">, in the local timezone. */
export function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromLocalInput(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? nowIso() : date.toISOString();
}

/** "in 12 min 30 s", "4 min late", "any moment now" — a countdown that moves every second. */
export function countdownLabel(at: number, now: number): string {
  const delta = at - now;
  const away = Math.abs(delta);
  if (away < 20_000) return delta > 0 ? 'any moment now' : 'now';
  const seconds = Math.round(away / 1000);
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  let body: string;
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const restMinutes = minutes % 60;
    body = restMinutes > 0 ? `${hours} h ${restMinutes} min` : `${hours} h`;
  } else if (minutes >= 1) {
    body = rest > 0 ? `${minutes} min ${rest} s` : `${minutes} min`;
  } else {
    body = `${rest} s`;
  }
  return delta > 0 ? `in ${body}` : `${body} late`;
}

/** Rounds to the nearest step so schedule times land on tidy clock times. */
export function roundToStep(date: Date, stepMinutes = 5): Date {
  const ms = stepMinutes * MINUTE;
  return new Date(Math.round(date.getTime() / ms) * ms);
}
