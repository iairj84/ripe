/** The batch multipliers the recipe sheet offers. */
import type { Recipe } from '../types';
import { waterForTarget } from './calc';

export const BATCH_SCALES = [0.5, 1, 1.5, 2, 2.5, 3];

/** ½×, 1×, 1½×, 2× … */
export function batchLabel(value: number): string {
  const whole = Math.floor(value);
  return `${whole === 0 ? '' : whole}${value > whole ? '½' : ''}×`;
}

/** The batch saved on a recipe, or one when it has never been scaled. */
export function batchOf(recipe: { batch?: number }): number {
  const value = recipe.batch;
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 1;
}

export interface Pieces {
  count: number;
  grams: number;
}

/**
 * The dough weight of a recipe at batch one: flour, the water you add, the
 * starter and the salt. All piece scaling is measured against this.
 */
export function doughAtOne(recipe: Recipe, starterPercent = recipe.starterPercent): number {
  const flour = Math.max(0, recipe.flourTotal);
  const starter = (flour * Math.max(0, starterPercent)) / 100;
  const water = waterForTarget(flour, starter, recipe.levainHydration ?? 100, recipe.hydration);
  const salt = (flour * Math.max(0, recipe.saltPercent)) / 100;
  return flour + water + starter + salt;
}

/**
 * How a recipe is made — pieces at a weight each. A recipe saved before piece
 * settings existed is one piece at whatever its batch amount weighs, so the
 * amounts it showed before do not change.
 */
export function recipePieces(recipe: Recipe): Pieces {
  const count = recipe.piecesCount;
  const grams = recipe.pieceGrams;
  if (
    typeof count === 'number' &&
    Number.isFinite(count) &&
    count >= 1 &&
    typeof grams === 'number' &&
    Number.isFinite(grams) &&
    grams > 0
  ) {
    return { count: Math.round(count), grams };
  }
  return { count: 1, grams: Math.round(doughAtOne(recipe) * batchOf(recipe)) };
}

/** Multiplier that moves a recipe from its batch-one amounts to the pieces' total weight. */
export function pieceScale(recipe: Recipe, pieces: Pieces, starterPercent?: number): number {
  const base = doughAtOne(recipe, starterPercent);
  return base > 0 ? (pieces.count * pieces.grams) / base : 1;
}
