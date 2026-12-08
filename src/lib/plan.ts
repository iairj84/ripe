import type { Recipe, RecipeStep, StarterStorage } from '../types';
import { HOUR, MINUTE } from './time';
import { levainBuild } from './calc';

/** Steps whose label says the dough goes into the fridge. */
const RETARD_LABEL = /retard|fridge|refrigerat|cold/i;
/** The step that puts the dough in the oven. */
const OVEN_LABEL = /bake|oven/i;

/** The levain ratio the plan suggests feeding so it is ripe by mix time. */
const LEVAIN_RATIO: [number, number, number] = [1, 5, 5];
/** Hours a cold starter needs on the counter before a feed will get it going. */
const WAKE_HOURS = 8;

function chronological(recipe: Recipe): RecipeStep[] {
  return recipe.steps.slice().sort((a, b) => a.minutes - b.minutes);
}

export function hasRetardStep(recipe: Recipe): boolean {
  return chronological(recipe).some((step) => RETARD_LABEL.test(step.label));
}

/** Hours the recipe itself leaves between its retard step and the bake. */
export function authoredRetardHours(recipe: Recipe): number {
  const steps = chronological(recipe);
  const index = steps.findIndex((step) => RETARD_LABEL.test(step.label));
  if (index < 0 || index + 1 >= steps.length) return 0;
  return Math.max(0, (steps[index + 1].minutes - steps[index].minutes) / 60);
}

export type PlanRowKind = 'wake' | 'feed' | 'mix' | 'retard' | 'oven' | 'out';

export interface PlanRow {
  id: string;
  label: string;
  detail: string;
  at: number;
  kind: PlanRowKind;
}

export interface BakePlan {
  /** The recipe moved onto the planned start, with the starter feed step in front. */
  recipe: Recipe;
  startAt: number;
  feedAt: number;
  ovenInAt: number;
  ovenOutAt: number;
  retardStartAt: number | null;
  retardHours: number;
  bakeMinutes: number;
  feedLeadHours: number;
  levain: { keep: number; flour: number; water: number; total: number };
  rows: PlanRow[];
  startedInPast: boolean;
}

export interface PlanInput {
  recipe: Recipe;
  /** When the bread should come out of the oven, in ms. */
  ovenOutAt: number;
  retardHours: number;
  bakeMinutes: number;
  feedLeadHours: number;
  starter: { name: string; flour: string | null; storage: StarterStorage };
  now: number;
}

/**
 * Reverses a recipe's schedule from the moment the loaf comes out of the oven.
 * The steps before the cold retard keep their spacing; the retard takes the
 * length you pick and everything after it moves with it.
 */
export function buildBakePlan(input: PlanInput): BakePlan | null {
  const { recipe, ovenOutAt, starter, now } = input;
  if (!Number.isFinite(ovenOutAt)) return null;
  const steps = chronological(recipe);
  if (steps.length === 0) return null;

  const retardIndex = steps.findIndex((step) => RETARD_LABEL.test(step.label));
  const retardStep = retardIndex >= 0 ? steps[retardIndex] : null;
  const afterRetard = retardIndex >= 0 ? steps[retardIndex + 1] : null;
  const authoredGap = retardStep && afterRetard ? Math.max(0, afterRetard.minutes - retardStep.minutes) : 0;
  const retardHours = retardStep ? Math.max(0, input.retardHours) : 0;
  const delta = retardStep ? retardHours * 60 - authoredGap : 0;

  const planned: RecipeStep[] = [];
  steps.forEach((step, index) => {
    if (retardStep && index === retardIndex) {
      // No retard asked for: drop the step and let the bake slide up to it.
      if (retardHours > 0) planned.push({ ...step });
      return;
    }
    const minutes =
      retardStep && index > retardIndex ? Math.max(retardStep.minutes, step.minutes + delta) : step.minutes;
    planned.push({ ...step, minutes });
  });

  const ovenStep = planned.find((step) => OVEN_LABEL.test(step.label)) ?? planned[planned.length - 1];
  const bakeMinutes = Math.max(0, input.bakeMinutes);
  const startAt = ovenOutAt - (ovenStep.minutes + bakeMinutes) * MINUTE;
  const ovenInAt = startAt + ovenStep.minutes * MINUTE;
  const retardStartAt = retardStep && retardHours > 0 ? startAt + retardStep.minutes * MINUTE : null;
  const feedLeadHours = Math.max(0, input.feedLeadHours);
  const feedAt = startAt - feedLeadHours * HOUR;

  const levainGrams = (recipe.flourTotal * recipe.starterPercent) / 100;
  const levain = levainBuild(levainGrams, LEVAIN_RATIO[0], LEVAIN_RATIO[1], LEVAIN_RATIO[2]);

  const feedNote = `Build ${Math.round(levain.total)} g levain at ${LEVAIN_RATIO.join(' : ')} — ${Math.round(
    levain.keep,
  )} g starter, ${Math.round(levain.flour)} g flour, ${Math.round(levain.water)} g water${
    starter.flour ? `, fed ${starter.flour.toLowerCase()}` : ''
  }.`;

  const feedOffset = -Math.round(feedLeadHours * 60);
  const feedStep: RecipeStep = {
    id: `plan-feed-${recipe.id}`,
    label: `Feed ${starter.name || 'the starter'}`,
    minutes: feedOffset,
    note: feedNote,
  };
  // A cold starter has to come out of the fridge before it will rise.
  const wakeStep: RecipeStep | null =
    starter.storage === 'fridge' && feedLeadHours > 0
      ? {
          id: `plan-wake-${recipe.id}`,
          label: 'Take the starter out of the fridge',
          minutes: feedOffset - WAKE_HOURS * 60,
          note: `Cold starter needs about ${WAKE_HOURS} h at room temperature before a feed gets it going.`,
        }
      : null;

  const rows: PlanRow[] = [];
  if (wakeStep) {
    rows.push({
      id: 'wake',
      label: wakeStep.label,
      detail: `${WAKE_HOURS} h before the feed`,
      at: startAt + wakeStep.minutes * MINUTE,
      kind: 'wake',
    });
  }
  if (feedLeadHours > 0) {
    rows.push({
      id: 'feed',
      label: `Feed ${starter.name || 'the starter'}`,
      detail: `${LEVAIN_RATIO.join(' : ')} · ${Math.round(levain.total)} g levain by mix`,
      at: feedAt,
      kind: 'feed',
    });
  }
  rows.push({
    id: 'mix',
    label: 'Mix',
    detail: `${Math.round(recipe.flourTotal)} g flour · ${recipe.hydration}% hydration`,
    at: startAt,
    kind: 'mix',
  });
  if (retardStartAt !== null) {
    rows.push({
      id: 'retard',
      label: retardStep?.label || 'Cold retard',
      detail: `${retardHours} h in the fridge`,
      at: retardStartAt,
      kind: 'retard',
    });
  }
  rows.push({
    id: 'oven-in',
    label: ovenStep.label || 'Into the oven',
    detail: `${Math.round(bakeMinutes)} min`,
    at: ovenInAt,
    kind: 'oven',
  });
  rows.push({ id: 'out', label: 'Out of the oven', detail: '', at: ovenOutAt, kind: 'out' });

  return {
    recipe: {
      ...recipe,
      steps: [...(wakeStep ? [wakeStep] : []), ...(feedLeadHours > 0 ? [feedStep] : []), ...planned],
    },
    startAt,
    feedAt,
    ovenInAt,
    ovenOutAt,
    retardStartAt,
    retardHours,
    bakeMinutes,
    feedLeadHours,
    levain,
    rows,
    startedInPast: startAt < now - MINUTE,
  };
}
