/** The batch multipliers the recipe sheet offers. */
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
