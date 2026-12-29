import type { TablePreference } from '../api/types';

export interface FinanceTableColumn<T = Record<string, any>> {
  key: string;
  title: string;
  width?: number;
  minWidth?: number;
  fixed?: 'left' | 'right';
  align?: 'left' | 'center' | 'right';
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

export type DictSelectValue = string | number | boolean | null | undefined;
