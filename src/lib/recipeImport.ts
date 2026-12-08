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

/**
 * Grams in the usual US measures, so a recipe written in cups and spoons still
 * fills the formula in instead of falling back to the defaults.
 */
const DENSITY = {
  flour: { cup: 120, tbsp: 7.5, tsp: 2.5, oz: 28 },
  water: { cup: 236, tbsp: 15, tsp: 5, oz: 30 },
  levain: { cup: 240, tbsp: 15, tsp: 5, oz: 30 },
  salt: { cup: 288, tbsp: 18, tsp: 6, oz: 28 },
} as const;

type IngredientKind = keyof typeof DENSITY;

const UNICODE_FRACTIONS: Record<string, number> = {
  '¼': 0.25,
  '½': 0.5,
  '¾': 0.75,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '⅛': 0.125,
  '⅜': 0.375,
  '⅝': 0.625,
  '⅞': 0.875,
};

function quantityNumber(raw: string): number | null {
  const text = raw.trim();
  if (text in UNICODE_FRACTIONS) return UNICODE_FRACTIONS[text];
  const mixed = text.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = text.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const plain = Number(text);
  return Number.isFinite(plain) ? plain : null;
}

const MEASURE =
  /(\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+(?:\.\d+)?|[¼½¾⅓⅔⅛⅜⅝⅞])\s*(cups?|tablespoons?|tbsps?|tbsp|teaspoons?|tsps?|tsp|ounces?|oz)\b/gi;

/** What a line's cups, spoons or ounces add up to in grams, and how many cups it asks for. */
function volumeIn(line: string, density: { cup: number; tbsp: number; tsp: number; oz: number }) {
  let grams = 0;
  let cups = 0;
  let found = false;
  for (const match of line.matchAll(MEASURE)) {
    const quantity = quantityNumber(match[1]);
    if (quantity === null) continue;
    const unit = match[2].toLowerCase();
    const perUnit = unit.startsWith('cup')
      ? density.cup
      : unit.startsWith('tablespoon') || unit.startsWith('tbsp')
        ? density.tbsp
        : unit.startsWith('teaspoon') || unit.startsWith('tsp')
          ? density.tsp
          : density.oz;
    grams += quantity * perUnit;
    if (unit.startsWith('cup')) cups += quantity;
    found = true;
  }
  return found ? { grams, cups } : null;
}

/** Which part of the formula a line belongs to, or null when it is not one of them. */
function kindOf(line: string): IngredientKind | null {
  if (/salt/i.test(line)) return 'salt';
  if (/starter|levain|mother/i.test(line)) return 'levain';
  if (/water/i.test(line)) return 'water';
  if (/flour|rye|spelt|semolina|einkorn|durum/i.test(line)) return 'flour';
  return null;
}

/** "12 hours before you plan to mix" — a step before the mix, not after it. */
function leadMinutes(text: string): number {
  const match = text.match(
    /(\d+(?:\.\d+)?)\s*(?:to\s*\d+(?:\.\d+)?\s*)?(hours?|hrs?|minutes?|mins?)\s+(?:before|ahead of)\b/i,
  );
  if (!match) return 0;
  const value = Number(match[1]);
  return /^h/i.test(match[2]) ? Math.round(value * 60) : Math.round(value);
}

/**
 * The wait a step asks for, in minutes. Only a duration after resting, rising,
 * fermenting or chilling moves the clock; "mix for 6-7 minutes" is part of the
 * step itself, so it must not push every step after it along.
 */
function waitMinutes(text: string): number {
  if (/overnight/i.test(text)) return 12 * 60;
  const match = text.match(
    /\b(?:rest|rise|proof|ferment|bulk|chill|refrigerat\w*|retard|sit|stand)\b[^.!?]{0,90}?(?:for|about|roughly|at least|up to)?\s*(\d+(?:\.\d+)?)(?:\s*(?:-|to|–|—)\s*(\d+(?:\.\d+)?))?\s*(hours?|hrs?|minutes?|mins?)/i,
  );
  if (!match) return 0;
  const value = Number(match[1]);
  const minutes = /^h/i.test(match[3]) ? Math.round(value * 60) : Math.round(value);
  return minutes >= 10 ? minutes : 0;
}

/** The oven time and temperature the recipe states for its bake step. */
function bakeFromSteps(texts: string[]): { bakeMinutes?: number; bakeTempF?: number } {
  const oven = texts.find((text) => /\bbake\b/i.test(text));
  if (!oven) return {};
  const minutes = oven.match(/(\d+)(?:\s*(?:-|to|–)\s*\d+)?\s*(?:minutes?|mins?)/i);
  const temp = oven.match(/(\d{2,3})\s*°?\s*F\b/);
  return {
    ...(minutes ? { bakeMinutes: Math.round(Number(minutes[1])) } : {}),
    ...(temp ? { bakeTempF: Number(temp[1]) } : {}),
  };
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
    const kind = kindOf(line);
    if (!kind) continue;

    const explicit = gramsIn(line);
    const volume = explicit === null ? volumeIn(line, DENSITY[kind]) : null;
    const grams = explicit ?? volume?.grams ?? null;
    if (grams === null || grams <= 0) continue;
    // A pot of water for the boil belongs to the bath, not to the dough.
    if (kind === 'water' && ((volume?.cups ?? 0) >= 3 || grams >= 700)) continue;

    if (kind === 'salt') {
      salt += grams;
      continue;
    }
    if (kind === 'levain') {
      starter += grams;
      continue;
    }
    if (kind === 'water') {
      water += grams;
      continue;
    }

    flour += grams;
    const hint = FLOUR_HINTS.find((pattern) => pattern.test(line));
    const label = hint ? line.match(hint)?.[0] ?? 'Flour' : 'Flour';
    blend.set(label, (blend.get(label) ?? 0) + grams);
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

  // The schedule moves forward one wait at a time. Steps written as "hours
  // before the mix" count backwards, and the mix itself is zero.
  const texts = imported.steps.slice(0, 20).filter(Boolean);
  const steps: RecipeStep[] = [];
  let clock = 0;
  let wait = 0;
  let mixed = false;
  for (const text of texts) {
    const lead = mixed ? 0 : leadMinutes(text);
    let minutes: number;
    if (!mixed && lead > 0) {
      minutes = -lead;
    } else {
      mixed = true;
      clock += wait;
      minutes = clock;
      wait = waitMinutes(text);
    }
    const previous = steps[steps.length - 1];
    // Pages often publish the same instruction twice; keep one copy.
    if (previous && previous.label === summarise(text) && previous.note === text.slice(0, 400)) continue;
    steps.push({ id: uid('step'), label: summarise(text), minutes, note: text.slice(0, 400) });
  }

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
    ...bakeFromSteps(texts),
  };
}
