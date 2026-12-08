import type { TempUnit } from '../types';

/**
 * Temperatures are stored in Fahrenheit — this is a US kitchen first — and
 * Celsius is a display choice. Recipes ship with the numbers a US oven dial
 * actually has, and nothing gets converted on the way in.
 */
export function cFromF(fahrenheit: number): number {
  return ((fahrenheit - 32) * 5) / 9;
}

export function fFromC(celsius: number): number {
  return (celsius * 9) / 5 + 32;
}

/** The stored Fahrenheit reading, as the chosen unit shows it. */
export function tempFromF(fahrenheit: number, unit: TempUnit): number {
  return Math.round(unit === 'c' ? cFromF(fahrenheit) : fahrenheit);
}

/** A reading typed in the chosen unit, back to stored Fahrenheit. */
export function tempToF(value: number, unit: TempUnit): number {
  return Math.round(unit === 'c' ? fFromC(value) : value);
}

export function tempSuffix(unit: TempUnit): string {
  return unit === 'c' ? '°C' : '°F';
}

/** "475 °F" or "246 °C"; null when there is nothing to show. */
export function formatTemp(fahrenheit: number | undefined | null, unit: TempUnit): string | null {
  if (fahrenheit === undefined || fahrenheit === null || !Number.isFinite(fahrenheit)) return null;
  return `${tempFromF(fahrenheit, unit)} ${tempSuffix(unit)}`;
}

/** Matches a temperature written into prose, e.g. "205 °F" or "96°C". */
const TEMP_IN_PROSE = /(-?\d+(?:\.\d+)?)\s*°\s*([CF])\b/g;

/** The same temperature given twice, as imported prose does: "425 °F (218 °C)". */
const PAIRED_TEMP = /(-?\d+(?:\.\d+)?)\s*°\s*([CF])\s*\(\s*(-?\d+(?:\.\d+)?)\s*°\s*([CF])\s*\)/g;

/**
 * Notes are written once, in Fahrenheit, and read in the chosen unit, so
 * "internal 205 °F" reads as "internal 96 °C" in Celsius. Notes a user wrote in
 * Celsius still read correctly in Fahrenheit for the same reason.
 */
export function localizeTemps(text: string, unit: TempUnit): string {
  if (!text) return text;
  // A pair says one temperature in both units; show it once, in the chosen unit.
  const paired = text.replace(PAIRED_TEMP, (match, first: string, firstScale: string, second: string, secondScale: string) => {
    const fahrenheit = firstScale === secondScale
      ? NaN
      : firstScale === 'F'
        ? Number(first)
        : fFromC(Number(second));
    if (!Number.isFinite(fahrenheit)) return match;
    return formatTemp(fahrenheit, unit) ?? match;
  });
  return paired.replace(TEMP_IN_PROSE, (match, value: string, scale: string) => {
    if (unit === 'c' && scale === 'F') return formatTemp(Number(value), 'c') ?? match;
    if (unit === 'f' && scale === 'C') return formatTemp(fFromC(Number(value)), 'f') ?? match;
    return match;
  });
}

/** "75–79 °F" */
export function formatTempRange(lowF: number, highF: number, unit: TempUnit): string {
  return `${tempFromF(lowF, unit)}–${tempFromF(highF, unit)} ${tempSuffix(unit)}`;
}
