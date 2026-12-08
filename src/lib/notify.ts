/** Local reminders: real scheduled notifications on Android, Web Notifications in the browser. */

export type NotifyStatus = 'unsupported' | 'default' | 'granted' | 'denied' | 'native';

export interface NotifyItem {
  id: string;
  title: string;
  body: string;
  at: number;
  /** Bake steps get Done and Snooze on the notification itself; feeds are just a nudge. */
  kind?: 'feed' | 'bake';
  /** Set on a reminder the user pushed back, so it does not reuse the fired one's slot. */
  snooze?: boolean;
}

export interface ReminderAction {
  itemId: string;
  actionId: string;
  title: string;
  body: string;
}

const FIRED_KEY = 'levain.fired';
const SNOOZE_KEY = 'levain.snoozed';
const POLL_MS = 20_000;
const GRACE_MS = 2 * 60 * 60_000;
/** The action group attached to bake-step notifications. */
const ACTION_TYPE = 'bake-step';
const SNOOZE_MINUTES = 10;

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

/** Bake step reminders carry their ids so a notification button can find the step again. */
export function bakeStepItemId(bakeId: string, stepId: string): string {
  return `bake:${bakeId}:${stepId}`;
}

export function parseBakeStepItemId(itemId: string): { bakeId: string; stepId: string } | null {
  const match = /^bake:(.+):(.+)$/.exec(itemId);
  return match ? { bakeId: match[1], stepId: match[2] } : null;
}

interface SnoozedReminder {
  id: string;
  title: string;
  body: string;
  at: number;
}

function readSnoozes(): SnoozedReminder[] {
  try {
    const raw = localStorage.getItem(SNOOZE_KEY);
    const parsed = raw ? (JSON.parse(raw) as SnoozedReminder[]) : [];
    return Array.isArray(parsed)
      ? parsed.filter((entry) => typeof entry?.id === 'string' && Number.isFinite(entry?.at))
      : [];
  } catch {
    return [];
  }
}

function writeSnoozes(list: SnoozedReminder[]): void {
  try {
    if (list.length === 0) localStorage.removeItem(SNOOZE_KEY);
    else localStorage.setItem(SNOOZE_KEY, JSON.stringify(list));
  } catch {
    /* storage blocked — the reminder still fires at its planned time */
  }
}

/** Push a reminder back by ten minutes; it is rescheduled alongside the others. */
export function snoozeReminder(input: { id: string; title: string; body: string; minutes?: number }): void {
  const list = readSnoozes().filter((entry) => entry.id !== input.id);
  list.push({
    id: input.id,
    title: input.title,
    body: input.body,
    at: Date.now() + (input.minutes ?? SNOOZE_MINUTES) * 60_000,
  });
  writeSnoozes(list.slice(-20));
}

async function registerActions(): Promise<void> {
  await withNotifications<null>(async (plugin) => {
    await plugin.registerActionTypes({
      types: [
        {
          id: ACTION_TYPE,
          actions: [
            { id: 'done', title: 'Done' },
            { id: 'snooze', title: `Snooze ${SNOOZE_MINUTES} min` },
          ],
        },
      ],
    });
    return null;
  }, null);
}

/**
 * Runs `handler` when a reminder's own button is pressed. Android hands the app back
 * for that, so this is only meaningful while native; it resolves to a cleanup.
 */
export async function onReminderAction(handler: (action: ReminderAction) => void): Promise<() => void> {
  if (!isNative()) return () => {};
  const module = await import('@capacitor/local-notifications');
  const handle = await module.LocalNotifications.addListener('localNotificationActionPerformed', (payload) => {
    const extra = payload.notification.extra as { itemId?: unknown } | undefined;
    const itemId = typeof extra?.itemId === 'string' ? extra.itemId : '';
    if (!itemId) return;
    handler({
      itemId,
      actionId: String(payload.actionId ?? ''),
      title: payload.notification.title ?? '',
      body: payload.notification.body ?? '',
    });
  });
  return () => void handle.remove();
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
    writeSnoozes([]);
    await cancelNative();
    return;
  }

  const now = Date.now();
  // A snooze is kept only while the step it nudges is still outstanding, so ticking
  // that step off in the app also cancels the reminder the notification pushed back.
  const live = new Set(items.map((item) => item.id));
  const snoozes = readSnoozes().filter((entry) => live.has(entry.id) && entry.at > now - 60_000);
  writeSnoozes(snoozes);

  const due: NotifyItem[] = [
    ...items.filter((item) => item.at > now - 60_000),
    ...snoozes.map((entry) => ({ ...entry, kind: 'bake' as const, snooze: true })),
  ]
    .sort((a, b) => a.at - b.at)
    .slice(0, 64);

  if (isNative()) {
    const permission = await notifyStatus();
    if (permission !== 'native') return;
    await registerActions();
    await cancelNative();
    if (due.length === 0) return;
    await withNotifications<null>(async (plugin) => {
      await plugin.schedule({
        notifications: due.map((item) => ({
          id: hashId(item.snooze ? `${item.id}~${item.at}` : item.id),
          title: item.title,
          body: item.body,
          schedule: { at: new Date(item.at), allowWhileIdle: true },
          smallIcon: 'ic_stat_icon',
          iconColor: '#b0522b',
          ...(item.kind === 'bake' ? { actionTypeId: ACTION_TYPE, extra: { itemId: item.id } } : {}),
        })),
      });
      return null;
    }, null);
    return;
  }

  webItems = due;
  startWebLoop();
}
