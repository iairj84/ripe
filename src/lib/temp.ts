import type { TempUnit } from '../types';
import { cToF, fToC } from './calc';

/**
 * Temperatures are stored in Celsius and shown in whatever unit is chosen, so
 * changing the setting never rewrites saved values.
 */
export function tempFromC(celsius: number, unit: TempUnit): number {
  return Math.round(unit === 'f' ? cToF(celsius) : celsius);
}

export function tempToC(value: number, unit: TempUnit): number {
  return unit === 'f' ? fToC(value) : value;
}

export function tempSuffix(unit: TempUnit): string {
  return unit === 'f' ? '°F' : '°C';
}

/** "250 °C" or "482 °F"; null when there is nothing to show. */
export function formatTemp(celsius: number | undefined | null, unit: TempUnit): string | null {
  if (celsius === undefined || celsius === null || !Number.isFinite(celsius)) return null;
  return `${tempFromC(celsius, unit)} ${tempSuffix(unit)}`;
}

/** Matches a temperature written into prose, e.g. "96°C" or "482 °F". */
const TEMP_IN_PROSE = /(-?\d+(?:\.\d+)?)\s*°\s*([CF])\b/g;

/**
 * Notes and step text are written once, in Celsius, and read in the chosen
 * unit: "internal 96°C" becomes "internal 205 °F" without a second copy.
 */
export function localizeTemps(text: string, unit: TempUnit): string {
  if (!text) return text;
  return text.replace(TEMP_IN_PROSE, (match, value: string, scale: string) => {
    const celsius = scale === 'F' ? fToC(Number(value)) : Number(value);
    return formatTemp(celsius, unit) ?? match;
  });
}

/** "24–26 °C" */
export function formatTempRange(lowC: number, highC: number, unit: TempUnit): string {
  return `${tempFromC(lowC, unit)}–${tempFromC(highC, unit)} ${tempSuffix(unit)}`;
}
