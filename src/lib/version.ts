export interface RemoteVersionInfo {
  version: string;
  versionCode?: number;
  releasedAt?: string;
  releaseNotes?: string;
  apkUrl?: string;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseNotes: string;
  apkUrl: string;
}

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

export const VERSION_CHECK_URL: string =
  (import.meta.env.VITE_VERSION_CHECK_URL as string | undefined)?.trim() ||
  '/version.json';

function parseSemver(value: string): [number, number, number] {
  const cleaned = value.trim().replace(/^v/i, '').split('-')[0];
  const parts = cleaned.split('.').map((p) => Number.parseInt(p, 10));
  return [
    Number.isFinite(parts[0]) ? parts[0] : 0,
    Number.isFinite(parts[1]) ? parts[1] : 0,
    Number.isFinite(parts[2]) ? parts[2] : 0,
  ];
}

/**
 * Compares two semantic version strings (e.g., "1.2.0" vs "1.1.9").
 * Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

/**
 * Returns true whenever the stored last-login version differs from the
 * currently running app version (forces a fresh sign-in after every update).
 */
export function shouldForceRelogin(
  lastLoginVersion: string | null | undefined,
  currentVersion: string = APP_VERSION,
): boolean {
  if (!lastLoginVersion || !lastLoginVersion.trim()) return true;
  return lastLoginVersion.trim() !== currentVersion.trim();
}

export async function checkForAppUpdate(
  url: string = VERSION_CHECK_URL,
  currentVersion: string = APP_VERSION,
): Promise<UpdateCheckResult> {
  const cacheBustUrl = `${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`;
  const response = await fetch(cacheBustUrl, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const info = (await response.json()) as Partial<RemoteVersionInfo>;
  const latestVersion = typeof info.version === 'string' ? info.version.trim() : currentVersion;
  const updateAvailable = compareSemver(latestVersion, currentVersion) === 1;

  return {
    currentVersion,
    latestVersion,
    updateAvailable,
    releaseNotes: typeof info.releaseNotes === 'string' ? info.releaseNotes : '',
    apkUrl: typeof info.apkUrl === 'string' ? info.apkUrl.trim() : '',
  };
}

