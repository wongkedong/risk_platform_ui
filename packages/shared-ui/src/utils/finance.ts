export type NumericInput = number | string | null | undefined;

export interface FormatNumberOptions {
  precision?: number;
  grouping?: boolean;
  trim?: boolean;
  emptyText?: string;
}

export type AmountUnit = 'none' | 'wan' | 'yi' | 'auto';

export interface FormatAmountOptions extends FormatNumberOptions {
  /** Unit conversion applied before display. Defaults to `none` (yuan). */
  unit?: AmountUnit;
  /** Append `万` / `亿` suffix when unit conversion is applied. Defaults to true. */
  showUnit?: boolean;
  prefix?: string;
}

export interface FormatPercentOptions extends FormatNumberOptions {
  /** When true (default) input is a decimal ratio (0.1234 -> 12.34%). */
  fromRatio?: boolean;
  /** Append `%` suffix. Defaults to true. */
  showSuffix?: boolean;
}

export interface FormatNavOptions extends FormatNumberOptions {
  showSign?: boolean;
}

const DEFAULT_EMPTY_TEXT = '-';

function toFiniteNumber(value: NumericInput): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') {
      return null;
    }
    const parsed = Number(trimmed.replace(/,/g, ''));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizePrecision(precision: number | undefined, fallback: number): number {
  if (typeof precision !== 'number' || !Number.isFinite(precision)) {
    return fallback;
  }
  const floored = Math.trunc(precision);
  if (floored < 0) {
    return 0;
  }
  if (floored > 20) {
    return 20;
  }
  return floored;
}

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

function formatDecimal(
  value: number,
  precision: number,
  grouping: boolean,
  trim: boolean,
): string {
  const formatter = new Intl.NumberFormat('en-US', {
    useGrouping: grouping,
    minimumFractionDigits: trim ? 0 : precision,
    maximumFractionDigits: precision,
  });
  let formatted = formatter.format(normalizeZero(value));
  if (trim && formatted.includes('.')) {
    formatted = formatted.replace(/\.?0+$/, '');
  }
  if (/^-0(?:\.0+)?$/.test(formatted)) {
    formatted = formatted.slice(1);
  }
  if (formatted === '-0' || formatted === '') {
    return '0';
  }
  return formatted;
}

/**
 * Format an integer/amount with thousands grouping, no scientific notation and stable precision.
 * Null / undefined / invalid input is rendered as `-`.
 */
export function formatAmount(value: NumericInput, options: FormatAmountOptions = {}): string {
  const {
    precision = 2,
    grouping = true,
    trim = false,
    emptyText = DEFAULT_EMPTY_TEXT,
    unit = 'none',
    showUnit = true,
    prefix = '',
  } = options;
  const numeric = toFiniteNumber(value);
  if (numeric === null) {
    return emptyText;
  }
  const digits = normalizePrecision(precision, 2);
  let scaled = numeric;
  let suffix = '';
  if (unit === 'wan') {
    scaled = numeric / 1e4;
    suffix = showUnit ? '万' : '';
  } else if (unit === 'yi') {
    scaled = numeric / 1e8;
    suffix = showUnit ? '亿' : '';
  } else if (unit === 'auto') {
    const abs = Math.abs(numeric);
    if (abs >= 1e8) {
      scaled = numeric / 1e8;
      suffix = showUnit ? '亿' : '';
    } else if (abs >= 1e4) {
      scaled = numeric / 1e4;
      suffix = showUnit ? '万' : '';
    }
  }
  const formatted = formatDecimal(scaled, digits, grouping, trim);
  return `${prefix}${formatted}${suffix}`;
}

/**
 * Format a ratio (default) or percentage-point value with fixed precision.
 * Example: `formatPercent(0.12345)` -> `"12.35%"`.
 */
export function formatPercent(value: NumericInput, options: FormatPercentOptions = {}): string {
  const {
    precision = 2,
    grouping = false,
    trim = false,
    emptyText = DEFAULT_EMPTY_TEXT,
    fromRatio = true,
    showSuffix = true,
  } = options;
  const numeric = toFiniteNumber(value);
  if (numeric === null) {
    return emptyText;
  }
  const digits = normalizePrecision(precision, 2);
  const scaled = fromRatio ? numeric * 100 : numeric;
  const formatted = formatDecimal(scaled, digits, grouping, trim);
  return `${formatted}${showSuffix ? '%' : ''}`;
}

/**
 * Format a fund NAV / high-precision decimal (default 4 fractional digits).
 */
export function formatNav(
  value: NumericInput,
  options: FormatNavOptions | number = {},
): string {
  const resolved: FormatNavOptions =
    typeof options === 'number' ? { precision: options } : options;
  const {
    precision = 4,
    grouping = true,
    trim = false,
    emptyText = DEFAULT_EMPTY_TEXT,
    showSign = false,
  } = resolved;
  const numeric = toFiniteNumber(value);
  if (numeric === null) {
    return emptyText;
  }
  const digits = normalizePrecision(precision, 4);
  const formatted = formatDecimal(numeric, digits, grouping, trim);
  if (showSign && numeric > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

/**
 * Generic numeric formatter (useful for share counts, lots, etc.).
 */
export function formatNumber(value: NumericInput, options: FormatNumberOptions = {}): string {
  const {
    precision = 0,
    grouping = true,
    trim = false,
    emptyText = DEFAULT_EMPTY_TEXT,
  } = options;
  const numeric = toFiniteNumber(value);
  if (numeric === null) {
    return emptyText;
  }
  return formatDecimal(numeric, normalizePrecision(precision, 0), grouping, trim);
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

export type DateInput = Date | string | number | null | undefined;

function toValidDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  let date: Date;
  if (value instanceof Date) {
    date = new Date(value.getTime());
  } else if (typeof value === 'number') {
    date = new Date(value);
  } else if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(trimmed)
      ? trimmed.replace(' ', 'T')
      : trimmed;
    date = new Date(normalized);
  } else {
    return null;
  }
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Format date/time using `YYYY`, `MM`, `DD`, `HH`, `mm`, `ss`, `SSS` tokens.
 * Invalid / empty input returns `-`.
 */
export function formatDate(
  value: DateInput,
  pattern = 'YYYY-MM-DD HH:mm:ss',
  emptyText: string = DEFAULT_EMPTY_TEXT,
): string {
  const date = toValidDate(value);
  if (!date) {
    return emptyText;
  }
  return pattern
    .replace('YYYY', String(date.getFullYear()))
    .replace('MM', pad(date.getMonth() + 1))
    .replace('DD', pad(date.getDate()))
    .replace('HH', pad(date.getHours()))
    .replace('mm', pad(date.getMinutes()))
    .replace('ss', pad(date.getSeconds()))
    .replace('SSS', pad(date.getMilliseconds(), 3));
}
