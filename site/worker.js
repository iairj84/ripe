/**
 * Serves the static download page, hands the APK over as a download, and
 * exposes /import for the app's "import a recipe from the web" feature.
 *
 * /import is a public, deliberately narrow proxy: it fetches one public HTML
 * page, reads the JSON-LD Recipe it publishes, and returns that as JSON. It is
 * rate limited per caller and per edge, validates every redirect hop against
 * private hosts, caps the response size, and caches results briefly so repeat
 * imports of the same link do not hit the source again.
 */

const RATE_WINDOW_MS = 10 * 60_000;
const PER_CALLER = 12;
const PER_EDGE = 240;
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX = 100;
const FETCH_TIMEOUT_MS = 12_000;
const MAX_HTML_BYTES = 2_000_000;
const MAX_TARGET_LENGTH = 2048;
const MAX_REDIRECTS = 3;

/** Per-isolate state. Best effort: it resets when the isolate recycles. */
const callers = new Map();
let edgeWindow = { count: 0, resetAt: 0 };
const cache = new Map();

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-allow-headers': 'content-type',
  'x-content-type-options': 'nosniff',
};

class ImportError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...CORS,
      ...extra,
    },
  });
}

function takeToken(caller) {
  const now = Date.now();
  if (now > edgeWindow.resetAt) edgeWindow = { count: 0, resetAt: now + RATE_WINDOW_MS };

  const seen = callers.get(caller);
  const bucket = !seen || now > seen.resetAt ? { count: 0, resetAt: now + RATE_WINDOW_MS } : seen;
  bucket.count += 1;
  callers.set(caller, bucket);
  edgeWindow.count += 1;

  for (const [key, value] of callers) {
    if (now > value.resetAt) callers.delete(key);
  }

  if (edgeWindow.count > PER_EDGE) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((edgeWindow.resetAt - now) / 1000)) };
  }
  if (bucket.count > PER_CALLER) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  return { ok: true };
}

function isPrivateHost(host) {
  const value = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    value === 'localhost' ||
    value === '::1' ||
    value === '::' ||
    value.endsWith('.localhost') ||
    value.endsWith('.local') ||
    value.endsWith('.internal') ||
    value.startsWith('fc') ||
    value.startsWith('fd') ||
    value.startsWith('fe80') ||
    value.startsWith('::ffff:127.')
  ) {
    return true;
  }

  const parts = value.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!parts) return false;
  const a = Number(parts[1]);
  const b = Number(parts[2]);
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return a >= 224;
}

function textOf(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join(', ').trim();
  if (typeof value === 'object') return textOf(value.text ?? value.name ?? value['@value'] ?? '');
  return '';
}

function collectRecipes(node, found) {
  if (!node) return;
  if (Array.isArray(node)) {
    for (const entry of node) collectRecipes(entry, found);
    return;
  }
  if (typeof node !== 'object') return;

  const type = node['@type'];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((entry) => typeof entry === 'string' && entry.toLowerCase() === 'recipe')) {
    found.push(node);
  }
  if (node['@graph']) collectRecipes(node['@graph'], found);
}

function instructionTexts(value, out = []) {
  if (!value) return out;
  if (typeof value === 'string') {
    const lines = value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length > 1) for (const line of lines) out.push(line);
    else out.push(value.trim());
    return out;
  }
  if (Array.isArray(value)) {
    for (const entry of value) instructionTexts(entry, out);
    return out;
  }
  if (typeof value === 'object') {
    if (value.itemListElement) instructionTexts(value.itemListElement, out);
    else {
      const text = textOf(value.text ?? value.name ?? '');
      if (text) out.push(text);
    }
  }
  return out;
}

/** Fetches one public page, following only redirects that stay public. */
async function readPage(start) {
  let current = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (isPrivateHost(current.hostname)) {
      throw new ImportError('Only public web pages can be read.', 400);
    }

    const response = await fetch(current.toString(), {
      headers: {
        'user-agent': 'LevainRecipeReader/1.1 (sourdough starter app)',
        accept: 'text/html,application/xhtml+xml',
        'accept-language': 'en',
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) throw new ImportError(`That page answered ${response.status}.`, 502);
      let next;
      try {
        next = new URL(location, current);
      } catch {
        throw new ImportError('That page redirects somewhere unreadable.', 502);
      }
      if (next.protocol !== 'http:' && next.protocol !== 'https:') {
        throw new ImportError('That page redirects somewhere unreadable.', 502);
      }
      current = next;
      continue;
    }

    if (!response.ok) throw new ImportError(`That page answered ${response.status}.`, 502);

    const type = (response.headers.get('content-type') ?? '').toLowerCase();
    if (type && !type.includes('html') && !type.includes('xml')) {
      throw new ImportError('That link is not a web page we can read.', 415);
    }
    const declared = Number(response.headers.get('content-length') ?? 0);
    if (declared > MAX_HTML_BYTES * 2) {
      throw new ImportError('That page is too large to read.', 413);
    }

    const text = await response.text();
    return { page: text.slice(0, MAX_HTML_BYTES), finalUrl: current.toString() };
  }

  throw new ImportError('That link redirects too many times.', 502);
}

function readCached(url) {
  const hit = cache.get(url);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(url);
    return null;
  }
  return hit.body;
}

function writeCached(url, body) {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(url, { at: Date.now(), body });
}

async function handleImport(request) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'GET') return json({ error: 'Only GET is supported.' }, 405);

  const caller = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const limit = takeToken(caller);
  if (!limit.ok) {
    return json(
      { error: 'Too many imports from this device. Try again in a few minutes.' },
      429,
      { 'retry-after': String(limit.retryAfter) },
    );
  }

  const target = new URL(request.url).searchParams.get('url');
  if (!target) return json({ error: 'Pass a recipe link.' }, 400);
  if (target.length > MAX_TARGET_LENGTH) return json({ error: 'That link is too long.' }, 414);

  let parsed;
  try {
    parsed = new URL(/^https?:\/\//i.test(target) ? target : `https://${target}`);
  } catch {
    return json({ error: 'That does not look like a link.' }, 400);
  }
  if (!/^https?:$/.test(parsed.protocol) || isPrivateHost(parsed.hostname)) {
    return json({ error: 'Only public web pages can be read.' }, 400);
  }

  const cached = readCached(parsed.toString());
  if (cached) return json(cached);

  let page;
  let finalUrl;
  try {
    const result = await readPage(parsed);
    page = result.page;
    finalUrl = result.finalUrl;
  } catch (error) {
    const status = error instanceof ImportError ? error.status : 502;
    const message =
      error instanceof ImportError
        ? error.message
        : 'Could not reach that page. It may block automated readers.';
    return json({ error: message }, status);
  }

  const blocks = [
    ...page.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi),
  ].map((match) => match[1]);

  const recipes = [];
  for (const block of blocks) {
    try {
      collectRecipes(JSON.parse(block.trim()), recipes);
    } catch {
      /* malformed or padded JSON-LD blocks are common; skip them */
    }
  }

  const recipe = recipes[0];
  if (!recipe) {
    return json({ error: 'That page does not publish a recipe we can read. Try another link or add it by hand.' }, 422);
  }

  const fallbackTitle = (page.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim();

  const body = {
    name: textOf(recipe.name) || fallbackTitle,
    description: textOf(recipe.description).slice(0, 400),
    ingredients: Array.isArray(recipe.recipeIngredient)
      ? recipe.recipeIngredient.map(textOf).filter(Boolean)
      : [],
    steps: instructionTexts(recipe.recipeInstructions).filter(Boolean).slice(0, 40),
    style: textOf(recipe.recipeCategory) || textOf(recipe.keywords),
    source: finalUrl,
  };

  writeCached(parsed.toString(), body);
  return json(body);
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (pathname === '/import') return handleImport(request);

    const response = await env.ASSETS.fetch(request);

    if (pathname === '/levain.apk' && response.ok) {
      const headers = new Headers(response.headers);
      headers.set('content-type', 'application/vnd.android.package-archive');
      headers.set('content-disposition', 'attachment; filename="levain-1.12.apk"');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    return response;
  },
};
