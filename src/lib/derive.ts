import type { AppData, Feeding, RecipeStep, Starter } from '../types';
import { HOUR, parse } from './time';

export function lastFedTime(data: AppData): number | null {
  const manual = parse(data.starter.lastFedAt)?.getTime() ?? null;
  const logged = data.feedings.reduce((max, feeding) => {
    const time = parse(feeding.at)?.getTime() ?? 0;
    return Math.max(max, time);
  }, 0);
  if (logged === 0) return manual;
  return manual === null ? logged : Math.max(manual, logged);
}

/** The feeding rhythm that applies where the jar is kept right now. */
export function activeIntervalHours(starter: Starter): number {
  return starter.storage === 'fridge'
    ? Math.max(1, starter.fridgeIntervalHours ?? 168)
    : Math.max(1, starter.intervalHours);
}

export function nextFeedAt(data: AppData): number | null {
  const last = lastFedTime(data);
  if (last === null) return null;
  return last + activeIntervalHours(data.starter) * HOUR;
}

/** The feed reminder text, saying where the jar is so the nudge stays honest. */
export function feedReminderBody(data: AppData): string {
  const flour = lastFedFlour(data);
  const fed = flour ? `Last fed with ${flour.toLowerCase()}.` : 'The starter is due.';
  if (data.starter.storage === 'fridge') {
    return `${fed} In the fridge — take it out, feed and note the rise.`;
  }
  return `${fed} Keep, feed and note the rise.`;
}

/** "12 h" on the counter, "5 days" in the fridge. */
export function intervalLabel(hours: number): string {
  const value = Math.max(1, Math.round(hours));
  if (value >= 48 && value % 24 === 0) {
    const days = value / 24;
    return `${days} days`;
  }
  return `${value} h`;
}

/** The flour noted on the most recent feed, if there is one. */
export function lastFedFlour(data: AppData): string | null {
  const latest = [...data.feedings].sort((a, b) => b.at.localeCompare(a.at))[0];
  const flour = latest?.flourType?.trim();
  return flour ? flour : null;
}

/** Steps a bake actually schedules once repeated sets are expanded. */
export function bakeStepCount(steps: RecipeStep[]): number {
  return steps.reduce((total, step) => total + Math.min(12, Math.max(1, Math.round(step.repeat ?? 1))), 0);
}

export function ratioOf(feeding?: Feeding | null): string {
  if (!feeding || !feeding.keep) return '—';
  const toPart = (value: number) => {
    const part = value / feeding.keep;
    return Number.isInteger(part) ? String(part) : part.toFixed(1).replace(/\.0$/, '');
  };
  return `1 : ${toPart(feeding.flour)} : ${toPart(feeding.water)}`;
}

export interface AgendaItem {
  id: string;
  label: string;
  detail: string;
  at: number;
  kind: 'feed' | 'bake';
}

export function agenda(data: AppData, now: number, limit = 4): AgendaItem[] {
  const items: AgendaItem[] = [];
  const feedAt = nextFeedAt(data);
  if (feedAt !== null) {
    items.push({
      id: 'next-feed',
      label: `Feed ${data.starter.name}`,
      detail: [
        intervalLabel(activeIntervalHours(data.starter)),
        data.starter.storage === 'fridge' ? 'in the fridge' : null,
        lastFedFlour(data),
      ]
        .filter(Boolean)
        .join(' · '),
      at: feedAt,
      kind: 'feed',
    });
  }
  for (const bake of data.bakes) {
    for (const step of bake.steps) {
      if (step.done) continue;
      const at = parse(step.at)?.getTime();
      if (!at) continue;
      items.push({ id: `${bake.id}-${step.id}`, label: step.label, detail: bake.title, at, kind: 'bake' });
    }
  }
  return items
    .filter((item) => item.at > now - 6 * HOUR)
    .sort((a, b) => a.at - b.at)
    .slice(0, limit);
}

export interface FeedStats {
  count: number;
  averageGapHours: number | null;
  flour: number;
}

export function feedStats(feedings: Feeding[], now: number, windowDays = 7): FeedStats {
  const since = now - windowDays * 24 * HOUR;
  const recent = feedings
    .filter((feeding) => (parse(feeding.at)?.getTime() ?? 0) >= since)
    .sort((a, b) => (parse(a.at)?.getTime() ?? 0) - (parse(b.at)?.getTime() ?? 0));

  const flour = recent.reduce((sum, feeding) => sum + feeding.flour, 0);
  if (recent.length < 2) return { count: recent.length, averageGapHours: null, flour };

  const first = parse(recent[0].at)?.getTime() ?? 0;
  const last = parse(recent[recent.length - 1].at)?.getTime() ?? 0;
  const gaps = recent.length - 1;
  const averageGapHours = gaps > 0 ? (last - first) / gaps / HOUR : null;

  return { count: recent.length, averageGapHours, flour };
}

export function bakeProgress(steps: { done: boolean }[]): { done: number; total: number; percent: number } {
  const total = steps.length;
  const done = steps.filter((step) => step.done).length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}
