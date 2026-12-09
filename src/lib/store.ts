import type { AppData, Bake, BakeStep, Feeding, Jar, Recipe, RecipeStep, StarterStorage } from '../types';
import { HOUR } from './time';
import { PACK_RECIPES, PACK_VERSION, clonePackRecipes, packPieces, upgradePackNotes, upgradePackTemps } from '../data/recipes';

/** Kept from the Levain days on purpose: the same key means the rename keeps every feed and bake. */
const KEY = 'levain.v1';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function seedData(): AppData {
  const lastFed = new Date(Date.now() - 6 * HOUR);
  const feed: Feeding = {
    id: uid('feed'),
    at: lastFed.toISOString(),
    keep: 50,
    flour: 50,
    water: 50,
    discard: 0,
    newWeight: 150,
    kind: 'regular',
    storage: 'counter',
    flourType: 'Whole wheat',
    notes: 'Bubbly at 6 h in a warm kitchen.',
  };

  const jar: Jar = { id: uid('jar'), name: 'Pint jar', grams: 218 };

  return {
    starter: {
      name: 'Doughvid',
      weight: 150,
      hydration: 100,
      intervalHours: 12,
      fridgeIntervalHours: 168,
      storage: 'counter',
      storageSince: lastFed.toISOString(),
      lastFedAt: lastFed.toISOString(),
      notes: 'Whole rye fed, kept at 100% hydration.',
      jarId: jar.id,
    },
    jars: [jar],
    feedings: [feed],
    recipes: clonePackRecipes(),
    bakes: [],
    notifications: false,
    tempUnit: 'f',
    packVersion: PACK_VERSION,
    removedPackRecipes: [],
  };
}

/** A saved recipe from before the app stored Fahrenheit: oven temperatures in Celsius. */
type LegacyRecipe = Omit<Recipe, 'steps'> & { bakeTempC?: number; steps: (RecipeStep & { tempC?: number })[] };

/** Moves those Celsius readings onto the stored Fahrenheit fields, exactly once. */
function fromCelsius(recipe: LegacyRecipe): Recipe {
  const { bakeTempC, steps, ...rest } = recipe;
  const asF = (celsius: number) => Math.round((celsius * 9) / 5 + 32);
  return {
    ...(rest as Recipe),
    ...(rest.bakeTempF === undefined && typeof bakeTempC === 'number' ? { bakeTempF: asF(bakeTempC) } : {}),
    steps: steps.map(({ tempC, ...step }) => ({
      ...step,
      ...(step.tempF === undefined && typeof tempC === 'number' ? { tempF: asF(tempC) } : {}),
    })),
  };
}

function normalize(data: Partial<AppData>): AppData {
  const base = seedData();
  const jars: Jar[] = (Array.isArray(data.jars) ? data.jars : base.jars).map((jar) => ({
    id: jar.id ?? uid('jar'),
    name: (jar.name ?? '').trim() || 'Jar',
    grams: Number.isFinite(jar.grams) ? Math.max(0, jar.grams) : 0,
  }));
  const starter = { ...base.starter, ...(data.starter ?? {}) };
  // Starters saved before jars existed pick up the first jar on the shelf.
  if (starter.jarId === undefined) starter.jarId = jars[0]?.id ?? null;
  // Saves from before storage modes are treated as counter starters with a weekly fridge rhythm.
  starter.storage = (starter.storage === 'fridge' ? 'fridge' : 'counter') satisfies StarterStorage;
  if (!Number.isFinite(starter.fridgeIntervalHours) || (starter.fridgeIntervalHours ?? 0) < 1) {
    starter.fridgeIntervalHours = 168;
  }
  if (starter.storageSince === undefined) starter.storageSince = starter.lastFedAt ?? null;

  // The pack is merged by version: new formulas are added, deletions stay deleted,
  // and recipes saved before the pack existed are matched by name so they are not doubled.
  const removedPack = Array.isArray(data.removedPackRecipes) ? data.removedPackRecipes : [];
  const savedRecipes = Array.isArray(data.recipes) ? (data.recipes as unknown as LegacyRecipe[]) : [];
  const recipes = savedRecipes.length ? savedRecipes.map(fromCelsius) : clonePackRecipes();
  const presentIds = new Set(recipes.map((recipe) => recipe.id));
  const presentNames = new Set(recipes.map((recipe) => recipe.name.trim().toLowerCase()));
  const merged =
    (data.packVersion ?? 0) < PACK_VERSION
      ? clonePackRecipes().filter(
          (recipe) =>
            !presentIds.has(recipe.id) &&
            !removedPack.includes(recipe.id) &&
            !presentNames.has(recipe.name.trim().toLowerCase()),
        )
      : [];

  // An upgrade also tidies the prose and the oven temperatures of pack recipes
  // that are still as shipped. It only rewrites text and numbers that still
  // match what an earlier pack shipped, so it runs on every load and needs no
  // version of its own.
  const current = recipes.map(upgradePackNotes).map(upgradePackTemps).map(packPieces);

  // Recipes saved before a field existed pick up the pack's value once; anything
  // the user has set is left alone.
  const packById = new Map(PACK_RECIPES.map((recipe) => [recipe.id, recipe]));
  const packByName = new Map(PACK_RECIPES.map((recipe) => [recipe.name.trim().toLowerCase(), recipe]));
  const filled = current.map((recipe) => {
    const source = packById.get(recipe.id) ?? packByName.get(recipe.name.trim().toLowerCase());
    if (!source) return recipe;
    const next = { ...recipe };
    if (next.bakeMinutes === undefined && source.bakeMinutes !== undefined) next.bakeMinutes = source.bakeMinutes;
    if (next.bakeTempF === undefined && source.bakeTempF !== undefined) next.bakeTempF = source.bakeTempF;
    return next;
  });

  return {
    starter,
    jars,
    feedings: (Array.isArray(data.feedings) ? data.feedings : base.feedings).map((feeding) => ({
      ...feeding,
      flourType: feeding.flourType ?? '',
      storage: (feeding.storage === 'fridge' || feeding.storage === 'counter' ? feeding.storage : starter.storage) ??
        'counter',
    })),
    recipes: [...filled, ...merged],
    bakes: Array.isArray(data.bakes) ? data.bakes : [],
    notifications: Boolean(data.notifications),
    tempUnit: data.tempUnit === 'c' ? 'c' : 'f',
    packVersion: Math.max(data.packVersion ?? 0, PACK_VERSION),
    removedPackRecipes: removedPack,
  };
}

/**
 * Adopts data that did not come from this install — a backup, typically — through
 * the same normalization a saved install gets, so older files still open.
 */
export function adoptData(raw: Partial<AppData>): AppData {
  return normalize(raw);
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalize(JSON.parse(raw) as Partial<AppData>);
  } catch (error) {
    console.warn('Could not read saved data', error);
  }
  return seedData();
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (error) {
    console.warn('Could not save data', error);
  }
}

export function makeBake(input: {
  title: string;
  startedAt: string;
  recipe: Recipe | null;
  hydration: number;
  notes: string;
  remind: boolean;
}): Bake {
  const start = new Date(input.startedAt).getTime();
  // Repeated steps (stretch and folds) become one scheduled step per repetition.
  const steps: BakeStep[] = [];
  for (const source of (input.recipe?.steps ?? []).slice().sort((a, b) => a.minutes - b.minutes)) {
    const repeat = Math.min(12, Math.max(1, Math.round(source.repeat ?? 1)));
    const every = Math.max(1, Math.round(source.everyMinutes ?? 30));
    for (let index = 0; index < repeat; index += 1) {
      const offset = source.minutes + index * (repeat > 1 ? every : 0);
      steps.push({
        id: uid('bs'),
        label: repeat > 1 ? `${source.label} ${index + 1}/${repeat}` : source.label,
        at: new Date(start + offset * 60_000).toISOString(),
        done: false,
        note: source.note,
      });
    }
  }

  return {
    id: uid('bake'),
    title: input.title,
    startedAt: input.startedAt,
    recipeId: input.recipe?.id ?? null,
    recipeName: input.recipe?.name ?? '',
    hydration: input.hydration,
    rating: 0,
    notes: input.notes,
    steps,
    remind: input.remind,
  };
}
