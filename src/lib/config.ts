/**
 * Configuration that a build or a self-hosted copy may want to change.
 *
 * ## Recipe import endpoint
 *
 * "Import a recipe from a link" fetches the page on the server side, because a
 * WebView cannot read another site's HTML directly. That server endpoint is
 * served by `site/worker.js` at `/import` (see README → "Recipe import").
 *
 * This constant is the only place the address lives. To point the app at your
 * own deployment, set `VITE_IMPORT_ENDPOINT` before building — in `.env`, or in
 * the environment that runs `npm run build`:
 *
 *     VITE_IMPORT_ENDPOINT=https://example.com/import
 *
 * The value must be an absolute http(s) URL ending at an endpoint that answers
 * `GET ?url=<encoded page>` with JSON shaped like `ImportedRecipe` in
 * `src/lib/recipeImport.ts`. An invalid value falls back to the default below
 * rather than leaving the feature silently broken.
 */
const DEFAULT_IMPORT_ENDPOINT = 'https://levain-apk-tf6964-preview.freebuff.site/import';

/**
 * ## Self-updates
 *
 * The app asks this public repository for its latest release and offers a newer
 * APK. It is public so the check needs no token — never put a token in the app.
 * Set `VITE_UPDATE_REPO` (owner/name) to point a build at a fork.
 */
function resolveUpdateRepo(value: string | undefined): string {
  const trimmed = (value ?? '').trim().replace(/^\/+|\/+$/g, '');
  return /^[\w.-]+\/[\w.-]+$/.test(trimmed) ? trimmed : DEFAULT_UPDATE_REPO;
}

const DEFAULT_UPDATE_REPO = 'iairj84/ripe';

export const UPDATE_REPO = resolveUpdateRepo(import.meta.env.VITE_UPDATE_REPO);

/** Client-side deadline for one import, so a stalled reader cannot hang the sheet. */
export const IMPORT_TIMEOUT_MS = 15_000;

function resolveImportEndpoint(value: string | undefined): string {
  const trimmed = (value ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_IMPORT_ENDPOINT;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return trimmed;
  } catch {
    /* fall through to the default */
  }
  console.warn(`VITE_IMPORT_ENDPOINT is not an http(s) URL: "${trimmed}". Using the default reader.`);
  return DEFAULT_IMPORT_ENDPOINT;
}

export const IMPORT_ENDPOINT = resolveImportEndpoint(import.meta.env.VITE_IMPORT_ENDPOINT);
