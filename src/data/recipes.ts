import type { Recipe, RecipeStep } from '../types';

/**
 * The recipes that ship with the app.
 *
 * Every entry has a fixed id, so an upgrade can merge new formulas into an
 * install that already has data: `normalize()` adds any pack recipe whose id
 * (or name) is missing, skipping the ones the user deleted. To publish a new
 * recipe, add it here and raise `PACK_VERSION`.
 */
export const PACK_VERSION = 5;

export const PACK_ID_PREFIX = 'pack_';

/** Fixed so pack recipes sort and look the same on every install. */
const PACK_CREATED = '2026-01-01T00:00:00.000Z';

type PackStep = [label: string, minutes: number, note?: string, tempF?: number, repeat?: number, everyMinutes?: number];

function steps(slug: string, list: PackStep[]): RecipeStep[] {
  return list.map(([label, minutes, note = '', tempF, repeat, everyMinutes], index) => ({
    id: `step_${slug}_${index + 1}`,
    label,
    minutes,
    note,
    ...(tempF && tempF > 0 ? { tempF } : {}),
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
    bakeTempF: input.bakeTempF,
    piecesCount: input.piecesCount,
    pieceGrams: input.pieceGrams,
  };
}

/**
 * Oven temperatures live on the recipe (`bakeTempF`) and on the bake steps, in
 * the numbers a US oven dial has. Prose says what to do, not how hot, so the
 * same recipe reads correctly in Celsius without a second copy.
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
    bakeTempF: 475,
    steps: [
      ['Autolyse', 0, 'Flour and water only. Rest, covered.'],
      ['Add starter & salt', 45, 'Squish through until smooth.'],
      ['Fold 1', 75, 'Stretch and fold in the bowl.'],
      ['Fold 2', 105, ''],
      ['Fold 3', 135, 'Dough should feel airy.'],
      ['Pre-shape', 285, 'Light, on an unfloured bench.'],
      ['Shape & into banneton', 315, ''],
      ['Cold retard', 345, 'Fridge overnight.'],
      ['Bake covered', 1095, 'Lid on, 20 min.', 475],
      ['Bake uncovered', 1115, 'Lid off, 20–25 min, until deep brown.', 450],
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
    bakeTempF: 475,
    steps: [
      ['Autolyse', 0, 'Hold back 50 g of the water.'],
      ['Add levain', 60, 'Mix, then rest 20 min.'],
      ['Add salt + remaining water', 80, 'Bassinage until it comes together.'],
      ['Fold 1', 110, ''],
      ['Fold 2', 140, ''],
      ['Fold 3', 170, ''],
      ['Pre-shape', 330, 'Very gently.'],
      ['Shape & cold retard', 360, '12–16 h in the fridge.'],
      ['Bake covered', 1200, 'Lid on, or a tray of steam, 22 min.', 475],
      ['Bake uncovered', 1222, 'Lid off, 22 min, until deep brown.', 450],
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
    bakeTempF: 400,
    steps: [
      ['Mix everything', 0, 'No autolyse needed with whole wheat.'],
      ['Bulk', 60, 'Covered, warm spot.'],
      ['Fold', 90, ''],
      ['Shape into tin', 240, 'Lightly oil the tin.'],
      ['Proof', 270, 'Until just proud of the rim.'],
      ['Bake', 450, 'Internal 205 °F, then cool in the tin.', 400],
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
    bakeTempF: 450,
    steps: [
      ['Mix', 0, 'Shaggy is fine.'],
      ['Fold 1', 45, ''],
      ['Fold 2', 75, ''],
      ['Fold 3', 105, ''],
      ['Into oiled tray', 180, 'Dimple generously.'],
      ['Bake', 300, 'Until puffed and golden at the edges.', 450],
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
        notes: 'Four 220 g balls. A day in the fridge makes them easier to open. Bake on a preheated steel or in a very hot oven.',
    piecesCount: 4,
    pieceGrams: 220,
    bakeMinutes: 7,
    bakeTempF: 500,
    steps: [
      ['Mix', 0, 'Everything together, then rest.'],
      ['Fold 1', 30, ''],
      ['Fold 2', 60, ''],
      ['Fold 3', 90, 'Dough should be smooth.'],
      ['Ball into four', 180, 'Tight balls, seam down, oiled tray.'],
      ['Cold retard', 240, '24 h in the fridge, covered.'],
      ['Bake', 1680, 'Take out 1 h before baking. 6–8 min each.', 500],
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
    piecesCount: 3,
    pieceGrams: 330,
    bakeMinutes: 24,
    bakeTempF: 475,
    steps: [
      ['Autolyse', 0, 'Flour and water only, 30 min.'],
      ['Add levain & salt', 40, 'Mix until it comes together.'],
      ['Fold 1', 70, ''],
      ['Fold 2', 100, ''],
      ['Fold 3', 130, 'Dough should feel alive.'],
      ['Divide & pre-shape', 240, 'Three pieces, 20 min rest.'],
      ['Shape', 270, 'Long and gentle.'],
      ['Proof', 300, 'Seam down on a couche.'],
      ['Bake with steam', 420, 'Score, then steam, 12 min.', 475],
      ['Bake dry', 432, 'Vent the steam, 10–12 min, until deep brown.', 450],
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
    bakeTempF: 400,
    steps: [
      ['Mix', 0, 'Rye is sticky — mix with a wet hand.'],
      ['Bulk', 60, 'Covered, no folds needed.'],
      ['Into the tin', 180, 'Smooth the top with wet fingers.'],
      ['Proof', 240, 'Until it just reaches the rim.'],
      ['Bake', 360, 'Cool in the tin before turning out.', 400],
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
    bakeTempF: 350,
    steps: [
      ['Mix', 0, 'Discard, flour, salt and a glug of oil.'],
      ['Rest', 30, ''],
      ['Roll thin', 45, 'As thin as you can, on parchment.'],
      ['Bake', 60, 'On parchment, 18–22 min.', 350],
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

/** A pack recipe saved before ids existed still matches the pack by name. */
function packSource(recipe: Recipe): Recipe | undefined {
  return (
    PACK_RECIPES.find((entry) => entry.id === recipe.id) ??
    PACK_RECIPES.find((entry) => entry.name.trim().toLowerCase() === recipe.name.trim().toLowerCase())
  );
}

/**
 * Hands piece settings to a saved pack recipe that matches what the pack shipped,
 * including its formulas. A recipe the user edited keeps its own numbers, so
 * this only ever adds the missing piece fields.
 */
export function packPieces(recipe: Recipe): Recipe {
  const source = packSource(recipe);
  if (!source?.piecesCount || !source.pieceGrams) return recipe;
  if (recipe.piecesCount !== undefined || recipe.pieceGrams !== undefined) return recipe;
  return { ...recipe, piecesCount: source.piecesCount, pieceGrams: source.pieceGrams };
}

/**
 * The oven temperatures pack version 3 carried, in Celsius. An install that
 * still has that exact number picks up the Fahrenheit value the recipe ships
 * with now; a temperature the user set themselves is left alone.
 */
export const PACK_TEMP_V3: Record<string, { bakeC?: number; stepsC?: Record<string, number> }> = {
  'pack_country-loaf': { bakeC: 250, stepsC: { 'Bake covered': 250, 'Bake uncovered': 230 } },
  'pack_high-hydration-batard': { bakeC: 250, stepsC: { 'Bake covered': 250, 'Bake uncovered': 230 } },
  'pack_whole-wheat-sandwich': { bakeC: 200, stepsC: { Bake: 200 } },
  'pack_focaccia': { bakeC: 230, stepsC: { Bake: 230 } },
  'pack_pizza-dough': { bakeC: 250, stepsC: { Bake: 250 } },
  'pack_baguettes': { bakeC: 250, stepsC: { 'Bake with steam': 250, 'Bake dry': 230 } },
  'pack_rye-loaf': { bakeC: 200, stepsC: { Bake: 200 } },
  'pack_discard-crackers': { bakeC: 180, stepsC: { Bake: 180 } },
};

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
 * The text pack version 3 shipped: oven temperatures already out of the prose,
 * but the one temperature that is not an oven setting still written in Celsius.
 */
export const PACK_TEXT_V3: Record<string, PackTextUpgrade> = {
  'pack_whole-wheat-sandwich': {
    steps: { 'step_whole-wheat-sandwich_6': 'Internal 96°C, then cool in the tin.' },
  },
};

/** Applies one generation of shipped prose to a recipe, if it still matches exactly. */
function applyPackText(recipe: Recipe, source: Recipe, legacy: PackTextUpgrade): Recipe {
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
      ...(fresh.tempF === undefined ? {} : { tempF: fresh.tempF }),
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

/**
 * Brings a saved pack recipe up to the current text. Each generation is tried
 * in order, and every table only matches strings the pack itself shipped, so a
 * recipe the user has edited is never rewritten.
 */
export function upgradePackNotes(recipe: Recipe): Recipe {
  const source = packSource(recipe);
  if (!source) return recipe;
  return [PACK_TEXT_V2, PACK_TEXT_V3].reduce(
    (current, table) => {
      const legacy = table[source.id];
      return legacy ? applyPackText(current, source, legacy) : current;
    },
    recipe,
  );
}

/**
 * Brings a saved pack recipe's oven temperatures onto the Fahrenheit numbers it
 * ships with, but only where they still equal the Celsius value version 3 gave.
 */
export function upgradePackTemps(recipe: Recipe): Recipe {
  const source = packSource(recipe);
  const legacy = source ? PACK_TEMP_V3[source.id] : undefined;
  if (!source || !legacy) return recipe;
  const asF = (celsius: number) => Math.round((celsius * 9) / 5 + 32);

  let touched = false;
  let bakeTempF = recipe.bakeTempF;
  if (
    legacy.bakeC !== undefined &&
    recipe.bakeTempF === asF(legacy.bakeC) &&
    source.bakeTempF !== undefined &&
    source.bakeTempF !== recipe.bakeTempF
  ) {
    bakeTempF = source.bakeTempF;
    touched = true;
  }

  const steps = recipe.steps.map((step) => {
    const oldC = legacy.stepsC?.[step.label];
    if (oldC === undefined || step.tempF !== asF(oldC)) return step;
    const fresh = source.steps.find((entry) => entry.label === step.label && entry.tempF !== undefined);
    if (!fresh?.tempF || fresh.tempF === step.tempF) return step;
    touched = true;
    return { ...step, tempF: fresh.tempF };
  });

  return touched ? { ...recipe, bakeTempF, steps } : recipe;
}
