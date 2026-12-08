import type { Recipe, RecipeStep } from '../types';

/**
 * The recipes that ship with the app.
 *
 * Every entry has a fixed id, so an upgrade can merge new formulas into an
 * install that already has data: `normalize()` adds any pack recipe whose id
 * (or name) is missing, skipping the ones the user deleted. To publish a new
 * recipe, add it here and raise `PACK_VERSION`.
 */
export const PACK_VERSION = 3;

export const PACK_ID_PREFIX = 'pack_';

/** Fixed so pack recipes sort and look the same on every install. */
const PACK_CREATED = '2026-01-01T00:00:00.000Z';

type PackStep = [label: string, minutes: number, note?: string, tempC?: number, repeat?: number, everyMinutes?: number];

function steps(slug: string, list: PackStep[]): RecipeStep[] {
  return list.map(([label, minutes, note = '', tempC, repeat, everyMinutes], index) => ({
    id: `step_${slug}_${index + 1}`,
    label,
    minutes,
    note,
    ...(tempC && tempC > 0 ? { tempC } : {}),
    ...(repeat && repeat > 1 ? { repeat, everyMinutes: everyMinutes ?? 30 } : {}),
  }));
}

function packRecipe(
  slug: string,
  input: Omit<Recipe, 'id' | 'createdAt' | 'steps'> & { steps: PackStep[] },
): Recipe {
  return {
    id: `${PACK_ID_PREFIX}${slug}`,
    createdAt: PACK_CREATED,
    name: input.name,
    style: input.style,
    hydration: input.hydration,
    starterPercent: input.starterPercent,
    saltPercent: input.saltPercent,
    flourTotal: input.flourTotal,
    levainHydration: input.levainHydration,
    flourBlend: input.flourBlend,
    steps: steps(slug, input.steps),
    notes: input.notes,
    bakeMinutes: input.bakeMinutes,
    bakeTempC: input.bakeTempC,
  };
}

/**
 * Oven temperatures live on the recipe (`bakeTempC`) and on the bake steps, so
 * they can be shown in either unit. Prose says what to do, not how hot.
 */
export const PACK_RECIPES: Recipe[] = [
  packRecipe('country-loaf', {
    name: 'Weekday Country Loaf',
    style: 'Country loaf',
    hydration: 75,
    starterPercent: 20,
    saltPercent: 2,
    flourTotal: 500,
    levainHydration: 100,
    flourBlend: [
      { name: 'Bread flour', percent: 80 },
      { name: 'Whole wheat', percent: 20 },
    ],
    notes: 'The house loaf. One overnight retard and it bakes before work.',
    bakeMinutes: 45,
    bakeTempC: 250,
    steps: [
      ['Autolyse', 0, 'Flour and water only. Rest, covered.'],
      ['Add starter & salt', 45, 'Squish through until smooth.'],
      ['Fold 1', 75, 'Stretch and fold in the bowl.'],
      ['Fold 2', 105, ''],
      ['Fold 3', 135, 'Dough should feel airy.'],
      ['Pre-shape', 285, 'Light, on an unfloured bench.'],
      ['Shape & into banneton', 315, ''],
      ['Cold retard', 345, 'Fridge overnight.'],
      ['Bake covered', 1095, 'Lid on, 20 min.', 250],
      ['Bake uncovered', 1115, 'Lid off, 20–25 min, until deep brown.', 230],
    ],
  }),

  packRecipe('high-hydration-batard', {
    name: 'High-Hydration Batard',
    style: 'Sourdough',
    hydration: 82,
    starterPercent: 15,
    saltPercent: 2.2,
    flourTotal: 500,
    levainHydration: 100,
    flourBlend: [
      { name: 'Bread flour', percent: 85 },
      { name: 'Whole wheat', percent: 10 },
      { name: 'Rye', percent: 5 },
    ],
    notes: 'Sticky. Wet hands beat flour.',
    bakeMinutes: 44,
    bakeTempC: 250,
    steps: [
      ['Autolyse', 0, 'Hold back 50 g of the water.'],
      ['Add levain', 60, 'Mix, then rest 20 min.'],
      ['Add salt + remaining water', 80, 'Bassinage until it comes together.'],
      ['Fold 1', 110, ''],
      ['Fold 2', 140, ''],
      ['Fold 3', 170, ''],
      ['Pre-shape', 330, 'Very gently.'],
      ['Shape & cold retard', 360, '12–16 h in the fridge.'],
      ['Bake covered', 1200, 'Lid on, or a tray of steam, 22 min.', 250],
      ['Bake uncovered', 1222, 'Lid off, 22 min, until deep brown.', 230],
    ],
  }),

  packRecipe('whole-wheat-sandwich', {
    name: 'Whole Wheat Sandwich Loaf',
    style: 'Sandwich loaf',
    hydration: 70,
    starterPercent: 25,
    saltPercent: 2,
    flourTotal: 600,
    levainHydration: 100,
    flourBlend: [
      { name: 'Bread flour', percent: 60 },
      { name: 'Whole wheat', percent: 40 },
    ],
    notes: 'Kids’ toast loaf. Soft crumb for three days. Baked in a 900 g tin.',
    bakeMinutes: 40,
    bakeTempC: 200,
    steps: [
      ['Mix everything', 0, 'No autolyse needed with whole wheat.'],
      ['Bulk', 60, 'Covered, warm spot.'],
      ['Fold', 90, ''],
      ['Shape into tin', 240, 'Lightly oil the tin.'],
      ['Proof', 270, 'Until just proud of the rim.'],
      ['Bake', 450, 'Internal 96°C, then cool in the tin.', 200],
    ],
  }),

  packRecipe('focaccia', {
    name: 'Focaccia',
    style: 'Flatbread',
    hydration: 80,
    starterPercent: 20,
    saltPercent: 2.5,
    flourTotal: 500,
    levainHydration: 100,
    flourBlend: [{ name: 'Bread flour', percent: 100 }],
    notes: 'Olive oil, flaky salt, rosemary. Bakes in a tray.',
    bakeMinutes: 22,
    bakeTempC: 230,
    steps: [
      ['Mix', 0, 'Shaggy is fine.'],
      ['Fold 1', 45, ''],
      ['Fold 2', 75, ''],
      ['Fold 3', 105, ''],
      ['Into oiled tray', 180, 'Dimple generously.'],
      ['Bake', 300, 'Until puffed and golden at the edges.', 230],
    ],
  }),

  packRecipe('pizza-dough', {
    name: 'Sourdough Pizza Dough',
    style: 'Pizza',
    hydration: 65,
    starterPercent: 10,
    saltPercent: 2.5,
    flourTotal: 500,
    levainHydration: 100,
    flourBlend: [{ name: 'Bread flour', percent: 100 }],
    notes:
      'Four 220 g balls. A day in the fridge makes them easier to open. Bake on a preheated steel or in a very hot oven.',
    bakeMinutes: 7,
    bakeTempC: 250,
    steps: [
      ['Mix', 0, 'Everything together, then rest.'],
      ['Fold 1', 30, ''],
      ['Fold 2', 60, ''],
      ['Fold 3', 90, 'Dough should be smooth.'],
      ['Ball into four', 180, 'Tight balls, seam down, oiled tray.'],
      ['Cold retard', 240, '24 h in the fridge, covered.'],
      ['Bake', 1680, 'Take out 1 h before baking. 6–8 min each.', 250],
    ],
  }),

  packRecipe('baguettes', {
    name: 'Sourdough Baguettes',
    style: 'Baguette',
    hydration: 72,
    starterPercent: 20,
    saltPercent: 2,
    flourTotal: 500,
    levainHydration: 100,
    flourBlend: [
      { name: 'Bread flour', percent: 90 },
      { name: 'Whole wheat', percent: 10 },
    ],
    notes: 'Three 330 g baguettes, same day. Shape gently or the crumb goes tight.',
    bakeMinutes: 24,
    bakeTempC: 250,
    steps: [
      ['Autolyse', 0, 'Flour and water only, 30 min.'],
      ['Add levain & salt', 40, 'Mix until it comes together.'],
      ['Fold 1', 70, ''],
      ['Fold 2', 100, ''],
      ['Fold 3', 130, 'Dough should feel alive.'],
      ['Divide & pre-shape', 240, 'Three pieces, 20 min rest.'],
      ['Shape', 270, 'Long and gentle.'],
      ['Proof', 300, 'Seam down on a couche.'],
      ['Bake with steam', 420, 'Score, then steam, 12 min.', 250],
      ['Bake dry', 432, 'Vent the steam, 10–12 min, until deep brown.', 230],
    ],
  }),

  packRecipe('rye-loaf', {
    name: 'Weeknight Rye',
    style: 'Rye',
    hydration: 80,
    starterPercent: 20,
    saltPercent: 2,
    flourTotal: 500,
    levainHydration: 100,
    flourBlend: [
      { name: 'Rye', percent: 80 },
      { name: 'Bread flour', percent: 20 },
    ],
    notes:
      '80% rye in a loaf tin. Dense, sour and keeps for a week. Cool completely before slicing or it gums up.',
    bakeMinutes: 50,
    bakeTempC: 200,
    steps: [
      ['Mix', 0, 'Rye is sticky — mix with a wet hand.'],
      ['Bulk', 60, 'Covered, no folds needed.'],
      ['Into the tin', 180, 'Smooth the top with wet fingers.'],
      ['Proof', 240, 'Until it just reaches the rim.'],
      ['Bake', 360, 'Cool in the tin before turning out.', 200],
    ],
  }),

  packRecipe('discard-crackers', {
    name: 'Discard Crackers',
    style: 'Crackers',
    hydration: 50,
    starterPercent: 100,
    saltPercent: 1.5,
    flourTotal: 200,
    levainHydration: 100,
    flourBlend: [{ name: 'Bread flour', percent: 100 }],
    notes:
      'The levain here is the discard itself — 200 g straight from the jar. Add a splash of olive oil and flaky salt on top. Bake until the edges brown.',
    bakeMinutes: 20,
    bakeTempC: 180,
    steps: [
      ['Mix', 0, 'Discard, flour, salt and a glug of oil.'],
      ['Rest', 30, ''],
      ['Roll thin', 45, 'As thin as you can, on parchment.'],
      ['Bake', 60, 'On parchment, 18–22 min.', 180],
    ],
  }),
];

/** A copy, so nothing can edit the module-level pack by accident. */
export function clonePackRecipes(): Recipe[] {
  return PACK_RECIPES.map((recipe) => ({
    ...recipe,
    flourBlend: recipe.flourBlend.map((row) => ({ ...row })),
    steps: recipe.steps.map((step) => ({ ...step })),
  }));
}

/** The pack recipe a name refers to, used when a renamed or legacy copy is deleted. */
export function packIdForName(name: string): string | null {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return null;
  return PACK_RECIPES.find((recipe) => recipe.name.trim().toLowerCase() === wanted)?.id ?? null;
}

/**
 * The text pack version 2 shipped, where the oven temperature was written into
 * the prose and a two-stage bake was one step. An install that still has that
 * exact text picks up the new version; anything the user has edited is left
 * alone, because the strings only match when untouched.
 */
export interface PackTextUpgrade {
  notes?: string;
  /** Step id to the note version 2 shipped for it. */
  steps?: Record<string, string>;
  /** Steps version 2 did not have, which the upgrade adds. */
  added?: string[];
}

export const PACK_TEXT_V2: Record<string, PackTextUpgrade> = {
  'pack_country-loaf': {
    steps: { 'step_country-loaf_9': '250°C covered 20 min, 230°C uncovered 20–25 min.' },
    added: ['step_country-loaf_10'],
  },
  'pack_high-hydration-batard': {
    steps: {
      'step_high-hydration-batard_8': '12–16 h at 4°C.',
      'step_high-hydration-batard_9': '250°C covered 22 min, 230°C uncovered 22 min.',
    },
    added: ['step_high-hydration-batard_10'],
  },
  'pack_whole-wheat-sandwich': {
    steps: { 'step_whole-wheat-sandwich_6': '200°C, 40 min. Internal 96°C.' },
  },
  'pack_focaccia': {
    steps: { 'step_focaccia_6': '230°C for 20–25 min.' },
  },
  'pack_pizza-dough': {
    notes:
      'Four 220 g balls. A day in the fridge makes them easier to open; bake at 250°C on a preheated steel or in a very hot oven.',
    steps: {
      'step_pizza-dough_6': '24 h at 4°C, covered.',
      'step_pizza-dough_7': 'Take out 1 h before baking. 250°C, 6–8 min each.',
    },
  },
  'pack_baguettes': {
    notes:
      'Three 330 g baguettes, same day. 250°C with steam for 12 min, then 230°C for 10–12 min. Shape gently or the crumb goes tight.',
    steps: { 'step_baguettes_9': 'Score, steam, 250°C then 230°C.' },
    added: ['step_baguettes_10'],
  },
  'pack_rye-loaf': {
    notes:
      '80% rye in a loaf tin. Dense, sour and keeps for a week. 200°C for 50 min; cool completely before slicing or it gums up.',
    steps: { 'step_rye-loaf_5': '200°C, 50 min.' },
  },
  'pack_discard-crackers': {
    notes:
      'The levain here is the discard itself — 200 g straight from the jar. Add a splash of olive oil and flaky salt on top. 180°C, 18–22 min, until the edges brown.',
    steps: { 'step_discard-crackers_4': '180°C, 18–22 min.' },
  },
};

/**
 * Brings a saved pack recipe up to the current text: the temperatures the
 * recipe itself now carries come out of the prose, and a two-stage bake becomes
 * two steps with their own oven temperature.
 */
export function upgradePackNotes(recipe: Recipe): Recipe {
  // Recipes merged before ids existed match the pack by name, and their steps
  // have their own ids, so the shipped text is the only thing in common.
  const source =
    PACK_RECIPES.find((entry) => entry.id === recipe.id) ??
    PACK_RECIPES.find((entry) => entry.name.trim().toLowerCase() === recipe.name.trim().toLowerCase());
  const legacy = source ? PACK_TEXT_V2[source.id] : undefined;
  if (!source || !legacy) return recipe;
  const legacySteps = legacy.steps ?? {};

  let touched = false;
  let notes = recipe.notes;
  if (legacy.notes !== undefined && recipe.notes === legacy.notes) {
    notes = source.notes;
    touched = true;
  }

  const freshStepFor = (note: string): RecipeStep | null => {
    const id = Object.keys(legacySteps).find((key) => legacySteps[key] === note);
    return id ? source.steps.find((entry) => entry.id === id) ?? null : null;
  };

  const steps = recipe.steps.map((step) => {
    const fresh = freshStepFor(step.note);
    if (!fresh) return step;
    touched = true;
    return {
      ...step,
      label: fresh.label,
      minutes: fresh.minutes,
      note: fresh.note,
      ...(fresh.tempC === undefined ? {} : { tempC: fresh.tempC }),
    };
  });

  if (!touched) return recipe;

  // The steps the pack gained since — a second bake stage — go in after the
  // step they follow, so the schedule keeps its order.
  const merged = steps.slice();
  for (const addedId of legacy.added ?? []) {
    if (merged.some((step) => step.id === addedId)) continue;
    const index = source.steps.findIndex((entry) => entry.id === addedId);
    if (index < 1) continue;
    const previous = source.steps[index - 1];
    const at = merged.findIndex(
      (step) => step.id === previous.id || (step.label === previous.label && step.minutes === previous.minutes),
    );
    merged.splice(at >= 0 ? at + 1 : merged.length, 0, { ...source.steps[index] });
  }

  return { ...recipe, notes, steps: merged };
}
