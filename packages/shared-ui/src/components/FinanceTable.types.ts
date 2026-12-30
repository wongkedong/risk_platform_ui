import type { TablePreference } from '../api/types';

export interface FinanceTableColumn<T = Record<string, any>> {
  key: string;
  title: string;
  width?: number;
  minWidth?: number;
  fixed?: 'left' | 'right';
  align?: 'left' | 'center' | 'right';
  numeric?: boolean;
  sortable?: boolean;
  visible?: boolean;
  formatter?: (value: any, row: T, index: number) => string;
  summary?: ((rows: T[]) => string | number) | 'sum' | 'count';
}

export type FinanceTableSummary<T> =
  | Record<string, unknown>
  | ((rows: T[]) => Record<string, unknown>);

export type FinanceTablePreference = TablePreference;

export type FinanceChartOption = Record<string, unknown>;

export type StatusTagType = 'primary' | 'success' | 'warning' | 'danger' | 'info';

export type KpiTrend = 'up' | 'down' | 'flat';

export type KpiTone = 'default' | 'up' | 'down' | 'warning' | 'primary';

export interface KpiMetricItem {
  key: string;
  title: string;
  value: string | number;
  unit?: string;
  delta?: string | number | null;
  deltaText?: string;
  trend?: KpiTrend;
  compareLabel?: string;
  hint?: string;
  tone?: KpiTone;
}

export interface DetailDrawerField {
  key?: string;
  label: string;
  value?: string | number | null;
  tone?: KpiTone;
}

export interface DetailDrawerSection {
  key?: string;
  title: string;
  fields: DetailDrawerField[];
}

export type DictSelectValue = string | number | boolean | null | undefined;
