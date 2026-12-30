import './theme/tokens.css';

export * from './api/types';
export * from './api/errorMap';
export * from './api/errorNotifier';
export * from './api/httpClient';
export * from './composables/useTaskProgress';
export * from './composables/usePermission';
export * from './composables/useDict';
export * from './composables/useTablePreference';
export * from './utils/finance';
export * from './theme/useTheme';

export { default as vPermission, permissionDirective } from './directives/permission';
export { default as FinanceTable } from './components/FinanceTable.vue';
export { default as FinanceChart } from './components/FinanceChart.vue';
export { default as StatusTag } from './components/StatusTag.vue';
export { default as DictSelect } from './components/DictSelect.vue';
export { default as QueryFilterBar } from './components/QueryFilterBar.vue';
export { default as KpiMetricStrip } from './components/KpiMetricStrip.vue';
export { default as DetailDrawer } from './components/DetailDrawer.vue';
export { default as ImportExportBar } from './components/ImportExportBar.vue';
export type {
  ImportErrorRow,
  ImportOutcome,
  ExportOutcome,
} from './components/ImportExportBar.vue';
export type { TableSortRecord, UseTablePreferenceReturn } from './composables/useTablePreference';
export type {
  FinanceTableColumn,
  FinanceTableSummary,
  FinanceTablePreference,
  FinanceChartOption,
  StatusTagType,
  KpiTrend,
  KpiTone,
  KpiMetricItem,
  DetailDrawerField,
  DetailDrawerSection,
  DictSelectValue,
} from './components/FinanceTable.types';
export type { DatePresetPayload } from './components/QueryFilterBar.vue';
export type { DictItem } from './composables/useDict';
