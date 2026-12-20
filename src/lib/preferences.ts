export type ThemeMode = 'light' | 'dark' | 'system';
export type FontSizePreset = 'small' | 'normal' | 'large' | 'xlarge';

const THEME_STORAGE_KEY = 'shg_theme_mode';
const FONT_SIZE_STORAGE_KEY = 'shg_font_size';

export const FONT_SIZE_PX: Record<FontSizePreset, number> = {
  small: 14,
  normal: 16,
  large: 18,
  xlarge: 20,
};

export function getSavedThemeMode(): ThemeMode {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    // Ignore storage read errors
  }
  return 'light';
}

export function getSavedFontSize(): FontSizePreset {
  try {
    const raw = window.localStorage.getItem(FONT_SIZE_STORAGE_KEY);
    if (raw === 'small' || raw === 'normal' || raw === 'large' || raw === 'xlarge') {
      return raw;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'normal';
}

export function applyThemeMode(mode: ThemeMode): void {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldUseDark = mode === 'dark' || (mode === 'system' && prefersDark);

  document.documentElement.classList.toggle('dark', shouldUseDark);

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', shouldUseDark ? '#0B4F3A' : '#0F6B4F');
  }
}

export function setThemeMode(mode: ThemeMode): void {
  applyThemeMode(mode);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage write errors
  }
}

export function applyFontSize(preset: FontSizePreset): void {
  const px = FONT_SIZE_PX[preset] ?? 16;
  document.documentElement.style.fontSize = `${px}px`;
}

export function setFontSize(preset: FontSizePreset): void {
  applyFontSize(preset);
  try {
    window.localStorage.setItem(FONT_SIZE_STORAGE_KEY, preset);
  } catch {
    // Ignore storage write errors
  }
}

let mediaListenerBound = false;

export function initPreferences(): void {
  const theme = getSavedThemeMode();
  const fontSize = getSavedFontSize();
  applyThemeMode(theme);
  applyFontSize(fontSize);

  if (!mediaListenerBound && typeof window !== 'undefined' && window.matchMedia) {
    mediaListenerBound = true;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', () => {
      if (getSavedThemeMode() === 'system') {
        applyThemeMode('system');
      }
    });
  }
}

