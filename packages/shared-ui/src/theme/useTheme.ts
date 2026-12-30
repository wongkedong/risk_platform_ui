import { computed, ref } from 'vue';

export type ThemeMode = 'light' | 'dark';

export interface FinanceChartPalette {
  light: boolean;
  primary: string;
  up: string;
  down: string;
  warning: string;
  text: string;
  textSecondary: string;
  axisLine: string;
  splitLine: string;
  tooltipBg: string;
  tooltipBorder: string;
  maskColor: string;
  series: string[];
}

export const FINANCE_CHART_PALETTES: Record<ThemeMode, FinanceChartPalette> = {
  light: {
    light: true,
    primary: '#1f5eff',
    up: '#d93025',
    down: '#12805c',
    warning: '#d97706',
    text: '#1a2233',
    textSecondary: '#5b677a',
    axisLine: '#dfe4ec',
    splitLine: '#eef1f6',
    tooltipBg: '#ffffff',
    tooltipBorder: '#dfe4ec',
    maskColor: 'rgba(255,255,255,0.6)',
    series: ['#1f5eff', '#d93025', '#12805c', '#d97706', '#7c5cff', '#0ea5e9', '#e85d75', '#64748b'],
  },
  dark: {
    light: false,
    primary: '#5b8dff',
    up: '#ff6b5e',
    down: '#35c79a',
    warning: '#f5a524',
    text: '#e6ebf5',
    textSecondary: '#98a6bd',
    axisLine: '#2a3445',
    splitLine: '#232c3b',
    tooltipBg: '#1c2433',
    tooltipBorder: '#2a3445',
    maskColor: 'rgba(15,20,29,0.45)',
    series: ['#5b8dff', '#ff6b5e', '#35c79a', '#f5a524', '#a78bfa', '#38bdf8', '#fb7185', '#94a3b8'],
  },
};

export function getFinanceChartPalette(mode: ThemeMode): FinanceChartPalette {
  return FINANCE_CHART_PALETTES[mode] ?? FINANCE_CHART_PALETTES.light;
}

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
    persistTheme(initial);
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
  const chartPalette = computed(() => getFinanceChartPalette(theme.value));

  return {
    theme,
    isDark,
    echartsTheme,
    chartPalette,
    setTheme,
    toggleTheme,
    initTheme,
  };
}
