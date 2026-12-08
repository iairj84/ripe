/** Local reminders: real scheduled notifications on Android, Web Notifications in the browser. */

export type NotifyStatus = 'unsupported' | 'default' | 'granted' | 'denied' | 'native';

export interface NotifyItem {
  id: string;
  title: string;
  body: string;
  at: number;
}

const FIRED_KEY = 'levain.fired';
const POLL_MS = 20_000;
const GRACE_MS = 2 * 60 * 60_000;

export function isNative(): boolean {
  const capacitor = (globalThis as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(capacitor?.isNativePlatform?.());
}

/**
 * Runs `fn` with the native plugin. The plugin object is a Capacitor proxy that
 * must never be awaited itself — only the promises its methods return.
 */
async function withNotifications<T>(fn: (plugin: any) => Promise<T>, fallback: T): Promise<T> {
  if (!isNative()) return fallback;
  try {
    const module = await import('@capacitor/local-notifications');
    return await fn(module.LocalNotifications);
  } catch (error) {
    console.warn('Local notifications unavailable', error);
    return fallback;
  }
}

function hashId(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }
  return (Math.abs(hash) % 2_000_000_000) + 1;
}

let webItems: NotifyItem[] = [];
let timer: number | null = null;

function firedKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(FIRED_KEY);
    return new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function saveFired(keys: Set<string>): void {
  try {
    localStorage.setItem(FIRED_KEY, JSON.stringify([...keys].slice(-200)));
  } catch {
    /* storage blocked — reminders still work while the app is open */
  }
}

function checkWeb(): void {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const now = Date.now();
  const fired = firedKeys();
  let changed = false;
  for (const item of webItems) {
    const key = `${item.id}@${item.at}`;
    if (fired.has(key)) continue;
    if (item.at <= now && now - item.at < GRACE_MS) {
      try {
        new Notification(item.title, { body: item.body, tag: item.id });
      } catch (error) {
        console.warn('Notification failed', error);
      }
      fired.add(key);
      changed = true;
    }
  }
  if (changed) saveFired(fired);
}

function startWebLoop(): void {
  if (timer !== null) return;
  timer = window.setInterval(checkWeb, POLL_MS);
  checkWeb();
}

export async function notifyStatus(): Promise<NotifyStatus> {
  if (isNative()) {
    const result = await withNotifications<{ display: string } | null>(
      (plugin) => plugin.checkPermissions(),
      null,
    );
    if (!result) return 'unsupported';
    return result.display === 'granted' ? 'native' : 'default';
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission as NotifyStatus;
}

export async function requestNotifyPermission(): Promise<NotifyStatus> {
  if (isNative()) {
    const result = await withNotifications<{ display: string } | null>(
      (plugin) => plugin.requestPermissions(),
      null,
    );
    if (!result) return 'unsupported';
    return result.display === 'granted' ? 'native' : 'denied';
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  const result = await Notification.requestPermission();
  return result as NotifyStatus;
}

async function cancelNative(): Promise<void> {
  await withNotifications<null>(async (plugin) => {
    const pending = await plugin.getPending();
    if (pending.notifications.length > 0) {
      await plugin.cancel({ notifications: pending.notifications });
    }
    return null;
  }, null);
}

/** Replaces the pending reminder set with `items` (or clears it when disabled). */
export async function syncReminders(items: NotifyItem[], enabled: boolean): Promise<void> {
  if (!enabled) {
    webItems = [];
    await cancelNative();
    return;
  }

  const upcoming = items.filter((item) => item.at > Date.now() - 60_000).slice(0, 64);

  if (isNative()) {
    const permission = await notifyStatus();
    if (permission !== 'native') return;
    await cancelNative();
    if (upcoming.length === 0) return;
    await withNotifications<null>(async (plugin) => {
      await plugin.schedule({
        notifications: upcoming.map((item) => ({
          id: hashId(item.id),
          title: item.title,
          body: item.body,
          schedule: { at: new Date(item.at), allowWhileIdle: true },
          smallIcon: 'ic_stat_icon',
          iconColor: '#b0522b',
        })),
      });
      return null;
    }, null);
    return;
  }

  webItems = upcoming;
  startWebLoop();
}
