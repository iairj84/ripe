import type { Recipe, RecipeStep } from '../types';
import { HOUR, MINUTE } from './time';
import { levainBuild, waterForTarget } from './calc';
import { batchOf, pieceScale, type Pieces } from './batch';

/** Steps whose label says the dough goes into the fridge. */
const RETARD_LABEL = /retard|fridge|refrigerat|cold/i;
/** The step that puts the dough in the oven. */
const OVEN_LABEL = /bake|oven/i;

/** The levain ratio the plan suggests feeding so it is ripe by mix time. */
const LEVAIN_RATIO: [number, number, number] = [1, 5, 5];

function chronological(recipe: Recipe): RecipeStep[] {
  return recipe.steps.slice().sort((a, b) => a.minutes - b.minutes);
}

export function hasRetardStep(recipe: Recipe): boolean {
  return chronological(recipe).some((step) => RETARD_LABEL.test(step.label));
}

/** Hours the recipe gives the bulk: mix to the fridge, or to the oven when there is no retard. */
export function authoredBulkHours(recipe: Recipe): number {
  const steps = chronological(recipe);
  if (steps.length === 0) return 0;
  const end = steps.find((step) => RETARD_LABEL.test(step.label)) ?? steps.find((step) => OVEN_LABEL.test(step.label));
  if (!end) return 0;
  // The plan starts at the mix, which is zero; any step before it does not add bulk time.
  return Math.max(0, end.minutes / 60);
}

/** Hours the recipe itself leaves between its retard step and the bake. */
export function authoredRetardHours(recipe: Recipe): number {
  const steps = chronological(recipe);
  const index = steps.findIndex((step) => RETARD_LABEL.test(step.label));
  if (index < 0 || index + 1 >= steps.length) return 0;
  return Math.max(0, (steps[index + 1].minutes - steps[index].minutes) / 60);
}

export type PlanRowKind = 'feed' | 'mix' | 'step' | 'retard' | 'oven' | 'out';

export interface PlanRow {
  id: string;
  label: string;
  detail: string;
  at: number;
  kind: PlanRowKind;
}

export interface BakePlan {
  /** The recipe moved onto the planned mix, with the starter feed step in front. */
  recipe: Recipe;
  startAt: number;
  feedAt: number;
  ovenInAt: number;
  ovenOutAt: number;
  retardStartAt: number | null;
  retardHours: number;
  bakeMinutes: number;
  feedLeadHours: number;
  /** The batch saved on the recipe, so the amounts in the plan match the recipe sheet. */
  batch: number;
  /** The pieces the plan runs on, so the bake can be named for what it makes. */
  pieces: Pieces;
  /** Flour in grams at the plan's scale, so hints match the mix row. */
  flour: number;
  levain: { keep: number; flour: number; water: number; total: number };
  /** The starter percentage the plan runs on, after any change you made here. */
  starterPercent: number;
  /** The recipe's own starter percentage, so the plan can show what it changed. */
  authoredStarterPercent: number;
  rows: PlanRow[];
  startInPast: boolean;
  /** The starter feed lands before now, so the levain would not be ready by mix. */
  feedInPast: boolean;
}

export interface PlanInput {
  recipe: Recipe;
  /** When the dough is mixed; the whole schedule runs forward from here. */
  startAt: number;
  retardHours: number;
  bakeMinutes: number;
  feedLeadHours: number;
  starter: { name: string; flour: string | null };
  now: number;
  /** Stretches the run up to the fridge for a slower or faster kitchen; 1 keeps the recipe. */
  bulkScale?: number;
  /** How the dough is made: pieces at a weight each. Defaults to the recipe's saved pieces. */
  pieces?: Pieces;
  /** Starter as a share of the flour. More starter ferments faster, so the day gets shorter. */
  starterPercent?: number;
}

/**
 * Lays a recipe's schedule out forward from a mix time, with the cold retard
 * taking the length you pick. Nothing is inferred backwards, so a plan can
 * never ask you to have started this morning.
 */
export function buildBakePlan(input: PlanInput): BakePlan | null {
  const { recipe, startAt, starter, now } = input;
  if (!Number.isFinite(startAt)) return null;
  const steps = chronological(recipe);
  if (steps.length === 0) return null;

  const retardIndex = steps.findIndex((step) => RETARD_LABEL.test(step.label));
  const retardStep = retardIndex >= 0 ? steps[retardIndex] : null;
  const afterRetard = retardIndex >= 0 ? steps[retardIndex + 1] : null;
  const authoredGap = retardStep && afterRetard ? Math.max(0, afterRetard.minutes - retardStep.minutes) : 0;
  const retardHours = retardStep ? Math.max(0, input.retardHours) : 0;
  const retardDelta = retardStep ? retardHours * 60 - authoredGap : 0;

  const authoredStarterPercent = Math.max(0.1, recipe.starterPercent);
  // Outside 5–60% the rule of thumb stops meaning much, so the plan stays inside it.
  const starterPercent = Math.min(60, Math.max(5, input.starterPercent ?? authoredStarterPercent));
  // Fermentation roughly follows how much starter is in the dough: twice the
  // starter, about half the wait. Clamped, because sourdough is forgiving, not exact.
  const starterScale = Math.min(2, Math.max(0.5, authoredStarterPercent / starterPercent));

  // Bulk stretches or shrinks everything up to the fridge (or the oven when the
  // recipe has no retard). The retard and the bake keep their authored lengths,
  // so only the wait before shaping moves.
  const bulkEnd =
    retardStep ?? steps.find((step) => OVEN_LABEL.test(step.label)) ?? steps[steps.length - 1];
  const bulkScale = Math.min(2.5, Math.max(0.4, (input.bulkScale ?? 1) * starterScale));
  const bulkDelta = Math.round(bulkEnd.minutes * (bulkScale - 1));
  const stretched = steps.map((step) => {
    // Steps before the mix (an imported "12 hours before" feed) never move.
    if (step.minutes <= 0) return { ...step };
    if (bulkScale === 1) return { ...step };
    if (step.minutes < bulkEnd.minutes) return { ...step, minutes: Math.round(step.minutes * bulkScale) };
    return { ...step, minutes: step.minutes + bulkDelta };
  });
  const stretchedRetard = retardIndex >= 0 ? stretched[retardIndex] : null;

  const planned: RecipeStep[] = [];
  stretched.forEach((step, index) => {
    if (stretchedRetard && index === retardIndex) {
      // No retard asked for: drop the step and let the bake slide up to it.
      if (retardHours > 0) planned.push({ ...step });
      return;
    }
    const minutes =
      stretchedRetard && index > retardIndex
        ? Math.max(stretchedRetard.minutes, step.minutes + retardDelta)
        : step.minutes;
    planned.push({ ...step, minutes });
  });

  // The plan already starts with its own feed, so steps that happen before the
  // mix are left out of the bake it saves.
  const fromMix = planned.filter((step) => step.minutes >= 0);
  if (fromMix.length > 0) planned.splice(0, planned.length, ...fromMix);

  const ovenStep = planned.find((step) => OVEN_LABEL.test(step.label)) ?? planned[planned.length - 1];
  const bakeMinutes = Math.max(0, input.bakeMinutes);
  const ovenInAt = startAt + ovenStep.minutes * MINUTE;
  const ovenOutAt = ovenInAt + bakeMinutes * MINUTE;
  const retardStartAt = stretchedRetard && retardHours > 0 ? startAt + stretchedRetard.minutes * MINUTE : null;
  const feedLeadHours = Math.max(0, input.feedLeadHours);
  const feedAt = startAt - feedLeadHours * HOUR;

  // The batch multiplies what you weigh out; the step times are untouched.
  // Piece settings set the total dough weight, so the multiplier is the pieces'
  // weight over what one batch weighs.
  const batch = batchOf(recipe);
  const pieces: Pieces = input.pieces ?? { count: 1, grams: 0 };
  const scale = input.pieces ? pieceScale(recipe, pieces, starterPercent) : batch;
  const flour = recipe.flourTotal * scale;
  const starterGrams = (flour * starterPercent) / 100;
  const salt = (flour * recipe.saltPercent) / 100;
  // The levain brings its own water, so the water you weigh out drops as the
  // starter rises. The dough keeps the recipe's hydration either way.
  const water = waterForTarget(
    flour,
    starterGrams,
    recipe.levainHydration ?? 100,
    recipe.hydration,
  );
  const levain = levainBuild(starterGrams, LEVAIN_RATIO[0], LEVAIN_RATIO[1], LEVAIN_RATIO[2]);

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

  const rows: PlanRow[] = [];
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
    detail: [
      `${Math.round(flour)} g flour`,
      `${Math.round(water)} g water`,
      `${Math.round(starterGrams)} g starter`,
      `${Math.round(salt)} g salt`,
    ].join(' · '),
    at: startAt,
    kind: 'mix',
  });
  // Everything the dough goes through between the mix and the oven keeps its
  // own time here, so shaping and proofing hours are visible before you start.
  for (const step of planned) {
    if (step.minutes <= 0) continue;
    if (step === ovenStep) break;
    if (RETARD_LABEL.test(step.label)) {
      if (retardStartAt !== null) {
        rows.push({
          id: 'retard',
          label: step.label || 'Cold retard',
          detail: `${retardHours} h in the fridge`,
          at: retardStartAt,
          kind: 'retard',
        });
      }
      continue;
    }
    rows.push({
      id: step.id,
      label: step.label.length > 60 ? `${step.label.slice(0, 57).trimEnd()}…` : step.label,
      detail: '',
      at: startAt + step.minutes * MINUTE,
      kind: 'step',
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
    recipe: { ...recipe, starterPercent, steps: feedLeadHours > 0 ? [feedStep, ...planned] : planned },
    startAt,
    feedAt,
    ovenInAt,
    ovenOutAt,
    retardStartAt,
    retardHours,
    bakeMinutes,
    feedLeadHours,
    batch,
    pieces,
    flour,
    levain,
    starterPercent,
    authoredStarterPercent,
    rows,
    startInPast: startAt < now - MINUTE,
    feedInPast: feedLeadHours > 0 && feedAt < now - MINUTE,
  };
}
