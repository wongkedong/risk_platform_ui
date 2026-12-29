import { computed, ref } from 'vue';

export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'risk-platform-theme';

const theme = ref<ThemeMode>('light');
let initialized = false;

function detectSystemTheme(): ThemeMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readStoredTheme(): ThemeMode | null {
  try {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : null;
  } catch {
    return null;
  }
}

function persistTheme(mode: ThemeMode): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    }
  } catch {
    // storage may be unavailable (private mode / SSR); ignore silently
  }
}

function applyThemeToDocument(mode: ThemeMode): void {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.classList.toggle('dark', mode === 'dark');
  root.style.colorScheme = mode;
}

export function setTheme(mode: ThemeMode): void {
  theme.value = mode;
  persistTheme(mode);
  applyThemeToDocument(mode);
}

export function toggleTheme(): ThemeMode {
  const next: ThemeMode = theme.value === 'dark' ? 'light' : 'dark';
  setTheme(next);
  return next;
}

export function initTheme(initial?: ThemeMode): ThemeMode {
  if (initial) {
    theme.value = initial;
    initialized = true;
    applyThemeToDocument(initial);
    return initial;
  }
  const preferred = readStoredTheme() ?? detectSystemTheme();
  theme.value = preferred;
  initialized = true;
  applyThemeToDocument(preferred);
  return preferred;
}

export function useTheme() {
  if (!initialized && typeof document !== 'undefined') {
    initTheme();
  }
  const isDark = computed(() => theme.value === 'dark');
  const echartsTheme = computed(() => (theme.value === 'dark' ? 'dark' : 'light'));

  return {
    theme,
    isDark,
    echartsTheme,
    setTheme,
    toggleTheme,
    initTheme,
  };
}
