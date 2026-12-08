import type { AppData } from '../types';
import { adoptData } from './store';
import { isNative } from './notify';

/**
 * One JSON file holding everything on the phone. Importing it goes through the
 * same `normalize()` an app update uses, so a backup from an older version still
 * opens and picks up the current pack, temperatures and prose.
 */

export const BACKUP_VERSION = 1;
/** The app was called Levain before the rename; older files carry that tag. */
const APP_TAGS = new Set(['ripe', 'levain']);

export interface BackupSummary {
  exportedAt: string | null;
  recipes: number;
  feedings: number;
  bakes: number;
  jars: number;
}

export interface BackupPayload {
  data: AppData;
  summary: BackupSummary;
}

export function makeBackupText(data: AppData, at = new Date()): string {
  return JSON.stringify(
    { app: 'ripe', version: BACKUP_VERSION, exportedAt: at.toISOString(), data },
    null,
    2,
  );
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** ripe-backup-20261208-1015.json */
export function backupFilename(at = new Date()): string {
  return `ripe-backup-${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}-${pad(at.getHours())}${pad(
    at.getMinutes(),
  )}.json`;
}

/** Reads a backup file, wrapped or bare, and runs it through the app's own normalization. */
export function readBackup(text: string): BackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That file is not readable JSON.');
  }

  const envelope = parsed as { app?: unknown; exportedAt?: unknown; data?: unknown } | null;
  const wrapped =
    Boolean(envelope) && typeof envelope === 'object' && APP_TAGS.has(String(envelope!.app ?? ''));
  const raw = wrapped ? envelope!.data : parsed;
  const candidate = raw as Partial<AppData> | null;

  if (!candidate || typeof candidate !== 'object' || !candidate.starter || typeof candidate.starter !== 'object') {
    throw new Error('That file is not a Ripe backup.');
  }

  const data = adoptData(candidate);
  return {
    data,
    summary: {
      exportedAt: wrapped && typeof envelope!.exportedAt === 'string' ? envelope!.exportedAt : null,
      recipes: data.recipes.length,
      feedings: data.feedings.length,
      bakes: data.bakes.length,
      jars: data.jars.length,
    },
  };
}

function downloadText(text: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Writes the backup somewhere the user can keep: the Android share sheet on the
 * phone (Save to Drive, Files, mail it to yourself), a plain download in a browser.
 */
export async function saveBackup(data: AppData): Promise<'share' | 'download' | 'cancelled'> {
  const text = makeBackupText(data);
  const filename = backupFilename();

  if (isNative()) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share'),
    ]);
    await Filesystem.writeFile({
      path: filename,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    const { uri } = await Filesystem.getUri({ path: filename, directory: Directory.Cache });
    try {
      await Share.share({
        title: 'Ripe backup',
        files: [uri],
        dialogTitle: 'Save your Ripe backup',
      });
    } catch (error) {
      // Backing out of the sheet means nothing was kept, so say so rather than
      // leaving a claim of success — and drop the scratch file.
      if (/cancel/i.test(String(error))) {
        await Filesystem.deleteFile({ path: filename, directory: Directory.Cache }).catch(() => undefined);
        return 'cancelled';
      }
      throw error;
    }
    return 'share';
  }

  downloadText(text, filename);
  return 'download';
}
