import { App as CapacitorApp } from '@capacitor/app';
import { registerPlugin } from '@capacitor/core';
import { isNative } from './notify';
import { UPDATE_REPO } from './config';

/**
 * Self-updating from GitHub: ask the repository for its latest release, compare
 * the tag with the version the APK was built with, and hand a newer APK to the
 * Android package installer.
 *
 * The repository is public on purpose — an update check runs without a token,
 * and a token must never be baked into an app.
 */

export interface ReleaseInfo {
  version: string;
  tag: string;
  notes: string;
  apkUrl: string;
  apkName: string;
  sizeBytes: number;
  publishedAt: string;
}

export interface UpdateCheck {
  /** The version currently installed, as the APK declares it. */
  current: string;
  /** The newer release, or null when there is nothing to install. */
  release: ReleaseInfo | null;
  /** Set when GitHub could not be read; the app carries on either way. */
  error?: string;
}

interface InstallerPlugin {
  install(options: { uri: string }): Promise<{ needsPermission: boolean }>;
}

/** The small native plugin that opens the package installer (see UpdateInstallerPlugin.java). */
const UpdateInstaller = registerPlugin<InstallerPlugin>('UpdateInstaller');

const CHECK_TIMEOUT_MS = 8_000;

/** 1.17, v1.17 and 1.17.0 all parse; anything unparseable sorts below. */
export function versionParts(value: string): number[] {
  return String(value)
    .trim()
    .replace(/^v/i, '')
    .split(/[.\-+]/)
    .map((part) => Number.parseInt(part, 10))
    .filter((part) => Number.isFinite(part));
}

export function isNewer(candidate: string, current: string): boolean {
  const next = versionParts(candidate);
  const now = versionParts(current);
  if (next.length === 0) return false;
  for (let index = 0; index < Math.max(next.length, now.length); index += 1) {
    const left = next[index] ?? 0;
    const right = now[index] ?? 0;
    if (left !== right) return left > right;
  }
  return false;
}

/** The installed version, straight from the APK rather than a hardcoded string. */
export async function installedVersion(): Promise<string> {
  try {
    const info = await CapacitorApp.getInfo();
    return info.version ?? '';
  } catch {
    return '';
  }
}

export async function checkForUpdate(): Promise<UpdateCheck> {
  const current = await installedVersion();
  try {
    const response = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
      headers: { accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    if (response.status === 404) return { current, release: null };
    if (!response.ok) return { current, release: null, error: `GitHub answered ${response.status}` };

    const json = (await response.json()) as {
      tag_name?: unknown;
      body?: unknown;
      published_at?: unknown;
      assets?: { name?: unknown; browser_download_url?: unknown; size?: unknown }[];
    };

    const tag = typeof json.tag_name === 'string' ? json.tag_name : '';
    const version = tag.replace(/^v/i, '');
    const asset = (json.assets ?? []).find(
      (entry) => typeof entry?.name === 'string' && entry.name.toLowerCase().endsWith('.apk'),
    );
    if (!version || !asset || typeof asset.browser_download_url !== 'string') {
      return { current, release: null };
    }
    if (!isNewer(version, current)) return { current, release: null };

    return {
      current,
      release: {
        version,
        tag,
        notes: typeof json.body === 'string' ? json.body.trim() : '',
        apkUrl: asset.browser_download_url,
        apkName: String(asset.name),
        sizeBytes: typeof asset.size === 'number' ? asset.size : 0,
        publishedAt: typeof json.published_at === 'string' ? json.published_at : '',
      },
    };
  } catch {
    return { current, release: null, error: 'Could not reach GitHub' };
  }
}

/**
 * Downloads the release APK to the app cache and opens the installer. The
 * installer needs "install unknown apps" for Ripe; when that is off the plugin
 * opens the system setting and says so, and the next tap finishes the job.
 */
export async function installUpdate(release: ReleaseInfo): Promise<'installing' | 'needsPermission'> {
  if (!isNative()) throw new Error('Updates install from the Android app.');
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const folder = 'updates';
  const path = `${folder}/${release.apkName}`;
  await Filesystem.mkdir({ path: folder, directory: Directory.Cache, recursive: true }).catch(() => undefined);
  await Filesystem.downloadFile({ url: release.apkUrl, path, directory: Directory.Cache });
  const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache });
  const result = await UpdateInstaller.install({ uri });
  return result?.needsPermission ? 'needsPermission' : 'installing';
}
