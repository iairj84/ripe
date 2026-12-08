/** Reads a recipe the web page publishes, then maps it onto this app's recipe shape. */
import type { Recipe, RecipeStep } from '../types';
import { IMPORT_ENDPOINT, IMPORT_TIMEOUT_MS } from './config';
import { uid } from './store';
import { nowIso } from './time';

export interface ImportedRecipe {
  name: string;
  description: string;
  ingredients: string[];
  steps: string[];
  style: string;
  source: string;
}

const FLOUR_HINTS = [
  /bread flour/i,
  /whole ?wheat/i,
  /wholemeal/i,
  /rye/i,
  /spelt/i,
  /semolina/i,
  /einkorn/i,
  /all[- ]purpose/i,
  /plain flour/i,
  /type 00/i,
  /durum/i,
];

function gramsIn(line: string): number | null {
  const match = line.match(/(\d+(?:[.,]\d+)?)\s*(?:g|gr|grams?|grammes?)\b/i);
  if (!match) return null;
  const value = Number(match[1].replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

function minutesFromText(text: string): number {
  const hours = text.match(/(\d+(?:\.\d+)?)\s*(?:to\s*\d+(?:\.\d+)?\s*)?(?:hours?|hrs?)\b/i);
  if (hours) return Math.round(Number(hours[1]) * 60);
  const minutes = text.match(/(\d+)\s*(?:to\s*\d+\s*)?(?:minutes?|mins?)\b/i);
  if (minutes) return Number(minutes[1]);
  if (/overnight/i.test(text)) return 12 * 60;
  return 0;
}

function summarise(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const first = clean.split(/(?<=[.!?])\s/)[0] ?? clean;
  if (!first) return 'Step';
  return first.length > 70 ? `${first.slice(0, 67).trimEnd()}…` : first;
}

function titleCase(value: string): string {
  return value.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

/** `fetch` with a deadline, so a slow reader fails with a clear message. */
async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

/** Accepts "example.com/recipe" as well as a full link; rejects other schemes. */
function normaliseTarget(input: string): string {
  const trimmed = input.trim();
  if (trimmed.length < 4) throw new Error('Paste the link to the recipe first.');
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('That does not look like a link.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only web links can be imported.');
  }
  return parsed.toString();
}

export async function importRecipeFromUrl(input: string): Promise<ImportedRecipe> {
  const target = normaliseTarget(input);

  let response: Response;
  try {
    response = await fetchWithTimeout(
      `${IMPORT_ENDPOINT}?url=${encodeURIComponent(target)}`,
      IMPORT_TIMEOUT_MS,
    );
  } catch (error) {
    if ((error as { name?: string } | null)?.name === 'AbortError') {
      throw new Error('The recipe reader took too long. Try again, or add the recipe by hand.');
    }
    throw new Error('Could not reach the recipe reader. Check your connection and try again.');
  }

  const payload = (await response.json().catch(() => null)) as
    | (Partial<ImportedRecipe> & { error?: string })
    | null;

  if (!response.ok) throw new Error(payload?.error ?? 'That page could not be read.');
  if (!payload?.name && !payload?.ingredients?.length) throw new Error('No recipe found on that page.');

  return {
    name: payload.name ?? 'Imported recipe',
    description: payload.description ?? '',
    ingredients: Array.isArray(payload.ingredients) ? payload.ingredients : [],
    steps: Array.isArray(payload.steps) ? payload.steps : [],
    style: payload.style ?? '',
    source: payload.source ?? target,
  };
}

/** Turns the page's ingredient lines and instructions into a starting recipe. */
export function recipeFromImported(imported: ImportedRecipe): Recipe {
  let flour = 0;
  let water = 0;
  let salt = 0;
  let starter = 0;
  const blend = new Map<string, number>();

  for (const line of imported.ingredients) {
    const grams = gramsIn(line);
    if (grams === null) continue;

    if (/salt/i.test(line)) {
      salt += grams;
      continue;
    }
    if (/starter|levain|mother/i.test(line)) {
      starter += grams;
      continue;
    }
    if (/water/i.test(line)) {
      water += grams;
      continue;
    }

    const hint = FLOUR_HINTS.find((pattern) => pattern.test(line));
    if (hint || /flour|rye|spelt|semolina|einkorn|durum/i.test(line)) {
      flour += grams;
      const label = hint ? line.match(hint)?.[0] ?? 'Flour' : 'Flour';
      blend.set(label, (blend.get(label) ?? 0) + grams);
    }
  }

  const flourTotal = flour > 0 ? Math.round(flour) : 500;
  const percentOfFlour = (value: number, fallback: number) =>
    flour > 0 && value > 0 ? Math.round((value / flour) * 1000) / 10 : fallback;

  const blendTotal = [...blend.values()].reduce((sum, value) => sum + value, 0);
  const flourBlend = blendTotal
    ? [...blend.entries()].map(([name, grams]) => ({
        name: titleCase(name),
        percent: Math.round((grams / blendTotal) * 100),
      }))
    : [{ name: 'Bread flour', percent: 100 }];

  let offset = 0;
  const steps: RecipeStep[] = imported.steps.slice(0, 20).map((text) => {
    const step: RecipeStep = {
      id: uid('step'),
      label: summarise(text),
      minutes: offset,
      note: text.slice(0, 400),
    };
    offset += minutesFromText(text);
    return step;
  });

  if (steps.length === 0) steps.push({ id: uid('step'), label: 'Mix everything', minutes: 0, note: '' });

  return {
    id: uid('recipe'),
    name: imported.name.slice(0, 80) || 'Imported recipe',
    style: imported.style ? titleCase(imported.style.split(',')[0].slice(0, 40)) : 'Imported',
    hydration: percentOfFlour(water, 75),
    starterPercent: percentOfFlour(starter, 20),
    saltPercent: percentOfFlour(salt, 2),
    flourTotal,
    levainHydration: 100,
    flourBlend,
    steps,
    notes: [imported.source, imported.description].filter(Boolean).join('\n\n').slice(0, 600),
    createdAt: nowIso(),
  };
}
