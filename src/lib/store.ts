import type { AppData, Bake, BakeStep, Feeding, Jar, Recipe, RecipeStep, StarterStorage } from '../types';
import { HOUR, nowIso } from './time';

const KEY = 'levain.v1';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function step(label: string, minutes: number, note: string): RecipeStep {
  return { id: uid('step'), label, minutes, note };
}

function recipe(input: Omit<Recipe, 'id' | 'createdAt'>): Recipe {
  return { ...input, id: uid('recipe'), createdAt: nowIso() };
}

/** A loaf schedule expressed as minutes from the moment you start. */
function countrySteps(): RecipeStep[] {
  return [
    step('Autolyse', 0, 'Flour and water only. Rest, covered.'),
    step('Add starter & salt', 45, 'Squish through until smooth.'),
    step('Fold 1', 75, 'Stretch and fold in the bowl.'),
    step('Fold 2', 105, ''),
    step('Fold 3', 135, 'Dough should feel airy.'),
    step('Pre-shape', 285, 'Light, on an unfloured bench.'),
    step('Shape & into banneton', 315, ''),
    step('Cold retard', 345, 'Fridge overnight.'),
    step('Bake', 1095, '250°C covered 20 min, 230°C uncovered 20–25 min.'),
  ];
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

  const recipes: Recipe[] = [
    recipe({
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
      steps: countrySteps(),
      notes: 'The house loaf. One overnight retard and it bakes before work.',
    }),
    recipe({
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
      steps: [
        step('Autolyse', 0, 'Hold back 50 g of the water.'),
        step('Add levain', 60, 'Mix, then rest 20 min.'),
        step('Add salt + remaining water', 80, 'Bassinage until it comes together.'),
        step('Fold 1', 110, ''),
        step('Fold 2', 140, ''),
        step('Fold 3', 170, ''),
        step('Pre-shape', 330, 'Very gently.'),
        step('Shape & cold retard', 360, '12–16 h at 4°C.'),
        step('Bake', 1200, '250°C covered 22 min, 230°C uncovered 22 min.'),
      ],
      notes: 'Sticky. Wet hands beat flour.',
    }),
    recipe({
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
      steps: [
        step('Mix everything', 0, 'No autolyse needed with whole wheat.'),
        step('Bulk', 60, 'Covered, warm spot.'),
        step('Fold', 90, ''),
        step('Shape into tin', 240, 'Lightly oil the tin.'),
        step('Proof', 270, 'Until just proud of the rim.'),
        step('Bake', 450, '200°C, 40 min. Internal 96°C.'),
      ],
      notes: 'Kids’ toast loaf. Soft crumb for three days.',
    }),
    recipe({
      name: 'Focaccia',
      style: 'Flatbread',
      hydration: 80,
      starterPercent: 20,
      saltPercent: 2.5,
      flourTotal: 500,
      levainHydration: 100,
      flourBlend: [{ name: 'Bread flour', percent: 100 }],
      steps: [
        step('Mix', 0, 'Shaggy is fine.'),
        step('Fold 1', 45, ''),
        step('Fold 2', 75, ''),
        step('Fold 3', 105, ''),
        step('Into oiled tray', 180, 'Dimple generously.'),
        step('Bake', 300, '230°C for 20–25 min.'),
      ],
      notes: 'Olive oil, flaky salt, rosemary. Bakes in a tray.',
    }),
  ];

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
    recipes,
    bakes: [],
    notifications: false,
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
  return {
    starter,
    jars,
    feedings: (Array.isArray(data.feedings) ? data.feedings : base.feedings).map((feeding) => ({
      ...feeding,
      flourType: feeding.flourType ?? '',
      storage: (feeding.storage === 'fridge' || feeding.storage === 'counter' ? feeding.storage : starter.storage) ??
        'counter',
    })),
    recipes: Array.isArray(data.recipes) && data.recipes.length ? data.recipes : base.recipes,
    bakes: Array.isArray(data.bakes) ? data.bakes : [],
    notifications: Boolean(data.notifications),
  };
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
