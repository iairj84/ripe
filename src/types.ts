export type FeedingKind = 'regular' | 'peak' | 'refresh';

/** Where the jar is kept. The feeding rhythm and the reminder wording follow it. */
export type StarterStorage = 'counter' | 'fridge';

/** Fahrenheit is the stored unit; Celsius is a display preference. */
export type TempUnit = 'c' | 'f';

/** A jar you keep the starter in, weighed empty so the scale can tell you how much starter is inside. */
export interface Jar {
  id: string;
  name: string;
  /** Empty weight in grams. */
  grams: number;
}

export interface Starter {
  name: string;
  weight: number;
  hydration: number;
  /** Counter rhythm, always in hours; the unit is only for display and input. */
  intervalHours: number;
  /** Fridge rhythm, in hours — a cold starter is fed about once a week. */
  fridgeIntervalHours?: number;
  /** Where the jar lives now. */
  storage?: StarterStorage;
  /** When it last moved between the counter and the fridge. */
  storageSince?: string | null;
  lastFedAt: string | null;
  notes: string;
  /** The jar in use, subtracted from a scale reading to get the starter's weight. */
  jarId?: string | null;
}

export interface Feeding {
  id: string;
  at: string;
  keep: number;
  flour: number;
  water: number;
  discard: number;
  newWeight: number;
  kind: FeedingKind;
  /** Where the jar was kept when this feed was logged. */
  storage?: StarterStorage;
  /** The flour this feed was made with, repeated in the feed reminder. */
  flourType: string;
  notes: string;
}

export interface RecipeStep {
  id: string;
  label: string;
  minutes: number;
  note: string;
  /** Oven temperature in Fahrenheit for this step, e.g. the second stage of a two-stage bake. */
  tempF?: number;
  /** How many times the step happens, e.g. four sets of stretch and folds. */
  repeat?: number;
  /** Minutes between repeats. Ignored when repeat is 1. */
  everyMinutes?: number;
}

export interface Recipe {
  id: string;
  name: string;
  style: string;
  hydration: number;
  starterPercent: number;
  saltPercent: number;
  flourTotal: number;
  levainHydration: number;
  flourBlend: { name: string; percent: number }[];
  steps: RecipeStep[];
  notes: string;
  createdAt: string;
  /** Minutes in the oven, so the planner does not have to guess 45. */
  bakeMinutes?: number;
  /** Oven temperature in Fahrenheit; shown in the unit picked in settings. */
  bakeTempF?: number;
  /**
   * How much of the formula you last picked on the recipe sheet (0.5 = half, 2 = double).
   * The detail sheet and the planner both scale their amounts by it; the schedule never moves.
   * Superseded by the piece settings below; kept so older saves keep their amounts.
   */
  batch?: number;
  /**
   * How the dough is made: this many pieces at this many grams each (four 220 g
   * pizza balls). The planner scales the formula to that total weight. When
   * either is missing, the recipe falls back to one piece at the batch amount.
   */
  piecesCount?: number;
  pieceGrams?: number;
}

export interface BakeStep {
  id: string;
  label: string;
  at: string;
  done: boolean;
  note: string;
}

export interface Bake {
  id: string;
  title: string;
  startedAt: string;
  recipeId: string | null;
  recipeName: string;
  hydration: number;
  rating: number;
  notes: string;
  steps: BakeStep[];
  remind: boolean;
}

export interface AppData {
  starter: Starter;
  jars: Jar[];
  feedings: Feeding[];
  recipes: Recipe[];
  bakes: Bake[];
  notifications: boolean;
  /** Which built-in recipe pack this install has been merged with. */
  packVersion?: number;
  /** Pack recipes the user deleted, so an upgrade does not bring them back. */
  removedPackRecipes?: string[];
  /** Fahrenheit unless the kitchen is set to Celsius; every temperature is stored in Fahrenheit. */
  tempUnit?: TempUnit;
}

export type Tab = 'home' | 'feed' | 'bake' | 'recipes' | 'calc';
