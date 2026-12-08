/** All the bakery maths lives here so screens stay presentational. */

export interface DoughResult {
  flour: number;
  water: number;
  starter: number;
  salt: number;
  total: number;
  /** Flour and water that still have to be weighed out, i.e. minus what the levain already contains. */
  addedFlour: number;
  addedWater: number;
  levainFlour: number;
  levainWater: number;
}

export interface DoughInput {
  /** Desired total dough weight in grams. */
  targetWeight: number;
  hydration: number;
  starterPercent: number;
  saltPercent: number;
  levainHydration: number;
}

/**
 * Works backwards from a target dough weight, using baker's percentages where
 * starter and salt also count toward the final weight.
 */
export function calcDough(input: DoughInput): DoughResult {
  const hydration = Math.max(0, input.hydration) / 100;
  const starterPct = Math.max(0, input.starterPercent) / 100;
  const saltPct = Math.max(0, input.saltPercent) / 100;
  const levainHydration = Math.max(0, input.levainHydration) / 100;

  const divisor = 1 + hydration + starterPct + saltPct;
  const flour = divisor > 0 ? Math.max(0, input.targetWeight) / divisor : 0;
  const water = flour * hydration;
  const starter = flour * starterPct;
  const salt = flour * saltPct;

  // The levain is part flour, part water — those grams are already counted.
  const levainFlour = starter / (1 + levainHydration);
  const levainWater = starter - levainFlour;

  return {
    flour,
    water,
    starter,
    salt,
    total: flour + water + starter + salt,
    addedFlour: Math.max(0, flour - levainFlour),
    addedWater: Math.max(0, water - levainWater),
    levainFlour,
    levainWater,
  };
}

export interface FeedRatioInput {
  /** Starter on hand, in grams. */
  current: number;
  /** Starter kept for the next feed. */
  keep: number;
  starterParts: number;
  flourParts: number;
  waterParts: number;
}

export interface FeedRatioResult {
  flour: number;
  water: number;
  discard: number;
  newWeight: number;
  hydration: number;
  ratioLabel: string;
}

export function calcFeed(input: FeedRatioInput): FeedRatioResult {
  const parts = Math.max(1, input.starterParts);
  const flour = (Math.max(0, input.keep) * Math.max(0, input.flourParts)) / parts;
  const water = (Math.max(0, input.keep) * Math.max(0, input.waterParts)) / parts;
  const discard = Math.max(0, input.current - Math.max(0, input.keep));
  const flourParts = Math.max(0, input.flourParts);
  return {
    flour,
    water,
    discard,
    newWeight: Math.max(0, input.keep) + flour + water,
    hydration: flourParts > 0 ? (Math.max(0, input.waterParts) / flourParts) * 100 : 0,
    ratioLabel: `${input.starterParts}:${input.flourParts}:${input.waterParts}`,
  };
}

/** How much starter to keep so the feed lands on an exact total weight. */
export function keepForTotal(total: number, starterParts: number, flourParts: number, waterParts: number): number {
  const parts = Math.max(1, starterParts);
  const factor = 1 + Math.max(0, flourParts) / parts + Math.max(0, waterParts) / parts;
  return factor > 0 ? Math.max(0, total) / factor : 0;
}

export interface HydrationInput {
  flour: number;
  starter: number;
  starterHydration: number;
  water: number;
  salt: number;
}

export interface HydrationResult {
  totalFlour: number;
  totalWater: number;
  hydration: number;
  saltPercent: number;
  starterPercent: number;
}

export function hydrationOf(input: HydrationInput): HydrationResult {
  const starterHydration = Math.max(0, input.starterHydration) / 100;
  const starterFlour = input.starter / (1 + starterHydration);
  const starterWater = input.starter - starterFlour;
  const totalFlour = Math.max(0, input.flour) + starterFlour;
  const totalWater = Math.max(0, input.water) + starterWater;
  return {
    totalFlour,
    totalWater,
    hydration: totalFlour > 0 ? (totalWater / totalFlour) * 100 : 0,
    saltPercent: totalFlour > 0 ? (Math.max(0, input.salt) / totalFlour) * 100 : 0,
    starterPercent: totalFlour > 0 ? (Math.max(0, input.starter) / totalFlour) * 100 : 0,
  };
}

/** Water to add (on top of what the levain brings) to hit a target hydration. */
export function waterForTarget(
  flour: number,
  starter: number,
  starterHydration: number,
  targetHydration: number,
): number {
  const ratio = Math.max(0, starterHydration) / 100;
  const starterFlour = starter / (1 + ratio);
  const starterWater = starter - starterFlour;
  const totalFlour = Math.max(0, flour) + starterFlour;
  return Math.max(0, (totalFlour * Math.max(0, targetHydration)) / 100 - starterWater);
}

/** The levain build needed to get N grams of ripe starter at a given ratio. */
export function levainBuild(totalStarter: number, starterParts: number, flourParts: number, waterParts: number) {
  const keep = keepForTotal(totalStarter, starterParts, flourParts, waterParts);
  const feed = calcFeed({
    current: keep,
    keep,
    starterParts,
    flourParts,
    waterParts,
  });
  return { keep, flour: feed.flour, water: feed.water, total: feed.newWeight };
}

export function round(value: number, digits = 0): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function grams(value: number): string {
  return `${Math.round(value)} g`;
}

export function percent(value: number): string {
  return `${round(value, 1)}%`;
}

export function cToF(celsius: number): number {
  return (celsius * 9) / 5 + 32;
}

export function fToC(fahrenheit: number): number {
  return ((fahrenheit - 32) * 5) / 9;
}

export interface FermentTiming {
  /** How much faster or slower than the reference temperature. */
  factor: number;
  hours: number;
}

/**
 * Timing by temperature, as a rule of thumb: fermentation rate roughly doubles
 * for every 10 °C, so the time is the reference time divided by that factor.
 */
export function fermentTiming(input: {
  tempC: number;
  referenceHours?: number;
  referenceC?: number;
}): FermentTiming {
  const referenceHours = input.referenceHours ?? 4.5;
  const referenceC = input.referenceC ?? 24;
  const factor = 2 ** ((input.tempC - referenceC) / 10);
  return { factor, hours: referenceHours / Math.max(0.05, factor) };
}

/**
 * The temperature fermentation actually follows: mostly the dough itself, with
 * the room it sits in pulling it a little further one way or the other.
 */
export function doughTempC(input: { doughC: number; kitchenC: number }): number {
  return input.doughC * 0.7 + input.kitchenC * 0.3;
}

/** How long the bulk takes at these temperatures, against the recipe's own time (taken at 24 °C). */
export function bulkEstimate(input: {
  doughC: number;
  kitchenC: number;
  authoredHours: number;
}): { tempC: number; hours: number; factor: number } {
  const tempC = doughTempC(input);
  const authored = Math.max(0.25, input.authoredHours);
  const timing = fermentTiming({ tempC, referenceHours: authored, referenceC: 24 });
  return { tempC, hours: timing.hours, factor: timing.factor };
}

/**
 * Water temperature to land the mixed dough on `targetC`, by the usual four-part
 * sum: flour, kitchen and levain each pull the mix their own way, so the water
 * takes the balance (water = 4 × dough − flour − kitchen − levain).
 */
export function waterTempFor(input: { targetC: number; flourC: number; roomC: number; starterC: number }): number {
  return 4 * input.targetC - input.flourC - input.roomC - input.starterC;
}
