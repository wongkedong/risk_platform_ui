<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { init, use, type EChartsType } from 'echarts/core';
import {
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
} from 'echarts/charts';
import {
  DatasetComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TitleComponent,
  ToolboxComponent,
  TooltipComponent,
  TransformComponent,
} from 'echarts/components';
import { LabelLayout, UniversalTransition } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';
import { getFinanceChartPalette, useTheme, type ThemeMode } from '../theme/useTheme';
import type { FinanceChartOption } from './FinanceTable.types';

// Explicit on-demand registration only; importing the full `echarts` bundle is forbidden by lint.
use([
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  DatasetComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TitleComponent,
  ToolboxComponent,
  TooltipComponent,
  TransformComponent,
  LabelLayout,
  UniversalTransition,
  CanvasRenderer,
]);

const props = withDefaults(
  defineProps<{
    option: FinanceChartOption;
    height?: number | string;
    theme?: ThemeMode;
    loading?: boolean;
    notMerge?: boolean;
    emptyText?: string;
  }>(),
  {
    height: 320,
    notMerge: true,
    emptyText: '暂无数据',
  },
);

const emit = defineEmits<{
  (e: 'ready', chart: EChartsType): void;
}>();

const chartEl = ref<HTMLDivElement | null>(null);
const { theme: currentTheme } = useTheme();
let chart: EChartsType | null = null;
let resizeObserver: ResizeObserver | null = null;

const resolvedTheme = computed<ThemeMode>(() => props.theme ?? currentTheme.value);
const resolvedHeight = computed(() =>
  typeof props.height === 'number' ? `${props.height}px` : props.height,
);
const palette = computed(() => getFinanceChartPalette(resolvedTheme.value));

function isPlainRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const hasData = computed<boolean>(() => {
  const raw = (props.option ?? {}) as Record<string, any>;
  const dataset = raw.dataset;
  if (Array.isArray(dataset)) {
    if (dataset.some((item) => Array.isArray(item?.source) && item.source.length > 0)) {
      return true;
    }
  } else if (isPlainRecord(dataset) && Array.isArray(dataset.source) && dataset.source.length > 0) {
    return true;
  }
  const series = raw.series;
  if (!Array.isArray(series) || series.length === 0) {
    return false;
  }
  return series.some((item) => {
    if (!isPlainRecord(item)) {
      return false;
    }
    const data = item.data;
    if (Array.isArray(data)) {
      return data.length > 0;
    }
    return data !== undefined && data !== null;
  });
});

function themedOption(): Record<string, unknown> {
  const raw = (props.option ?? {}) as Record<string, any>;
  const pal = palette.value;
  const axisBase = () => ({
    axisLine: { lineStyle: { color: pal.axisLine } },
    axisTick: { lineStyle: { color: pal.axisLine } },
    axisLabel: { color: pal.textSecondary, fontSize: 11 },
    splitLine: { lineStyle: { color: pal.splitLine } },
  });
  const mergeAxis = (axis: unknown): unknown => {
    if (Array.isArray(axis)) {
      return axis.map((item) => ({ ...axisBase(), ...(isPlainRecord(item) ? item : {}) }));
    }
    if (isPlainRecord(axis)) {
      return { ...axisBase(), ...axis };
    }
    return axis;
  };
  const rawGrid = isPlainRecord(raw.grid) ? raw.grid : {};
  const rawTooltip = isPlainRecord(raw.tooltip) ? raw.tooltip : {};
  const rawTextStyle = isPlainRecord(raw.textStyle) ? raw.textStyle : {};
  const result: Record<string, any> = {
    color: pal.series,
    backgroundColor: 'transparent',
    ...raw,
  };
  result.color = Array.isArray(raw.color) && raw.color.length > 0 ? raw.color : pal.series;
  result.backgroundColor = raw.backgroundColor ?? 'transparent';
  result.textStyle = {
    fontFamily:
      "'Inter', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif",
    fontSize: 12,
    color: pal.text,
    ...rawTextStyle,
  };
  result.grid = {
    left: 12,
    right: 16,
    top: 34,
    bottom: 24,
    containLabel: true,
    borderColor: pal.axisLine,
    ...rawGrid,
  };
  result.tooltip = {
    confine: true,
    backgroundColor: pal.tooltipBg,
    borderColor: pal.tooltipBorder,
    borderWidth: 1,
    padding: [8, 10],
    textStyle: { color: pal.text, fontSize: 12 },
    extraCssText: 'box-shadow: 0 2px 10px rgba(16, 24, 40, 0.12); border-radius: 4px;',
    ...rawTooltip,
  };
  if (raw.xAxis !== undefined) {
    result.xAxis = mergeAxis(raw.xAxis);
  }
  if (raw.yAxis !== undefined) {
    result.yAxis = mergeAxis(raw.yAxis);
  }
  if (raw.legend !== undefined && isPlainRecord(raw.legend)) {
    result.legend = {
      textStyle: { color: pal.textSecondary, fontSize: 11 },
      ...raw.legend,
    };
  }
  return result;
}

function handleResize(): void {
  chart?.resize();
}

function applyLoading(): void {
  if (!chart) {
    return;
  }
  if (props.loading) {
    chart.showLoading('default', {
      text: '加载中...',
      color: palette.value.primary,
      maskColor: palette.value.maskColor,
    });
  } else {
    chart.hideLoading();
  }
}

function applyOption(): void {
  if (!chart) {
    return;
  }
  chart.setOption(themedOption() as never, { notMerge: props.notMerge });
}

function setupObserver(): void {
  const element = chartEl.value;
  if (!element) {
    return;
  }
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    resizeObserver.observe(element);
  } else if (typeof window !== 'undefined') {
    window.addEventListener('resize', handleResize);
  }
}

function disposeChart(): void {
  if (chart) {
    chart.dispose();
    chart = null;
  }
}

function initChart(): void {
  if (!chartEl.value) {
    return;
  }
  disposeChart();
  chart = init(chartEl.value);
  applyOption();
  applyLoading();
  emit('ready', chart);
}

function teardownObserver(): void {
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', handleResize);
  }
}

onMounted(() => {
  initChart();
  setupObserver();
});

onBeforeUnmount(() => {
  teardownObserver();
  disposeChart();
});

watch(
  () => props.option,
  () => {
    applyOption();
  },
  { deep: true },
);

watch(resolvedTheme, () => {
  applyOption();
  applyLoading();
});

watch(
  () => props.loading,
  () => {
    applyLoading();
  },
);

function resize(): void {
  handleResize();
}

function getInstance(): EChartsType | null {
  return chart;
}

defineExpose({
  getInstance,
  resize,
  setOption: (option: FinanceChartOption) => {
    chart?.setOption(option as never, { notMerge: props.notMerge });
  },
});
</script>

<template>
  <div class="fin-chart-wrap" :style="{ height: resolvedHeight }">
    <div
      ref="chartEl"
      class="fin-chart"
      :data-chart-theme="resolvedTheme"
      :style="{ height: resolvedHeight }"
    />
    <div
      v-if="loading"
      class="fin-chart__placeholder"
      data-testid="fin-chart-loading"
    >
      <span class="fin-chart__spinner" aria-hidden="true" />
      <span>加载中…</span>
    </div>
    <div
      v-else-if="!hasData"
      class="fin-chart__placeholder"
      data-testid="fin-chart-empty"
    >
      <span class="fin-chart__empty-icon" aria-hidden="true">◔</span>
      <span>{{ emptyText }}</span>
    </div>
  </div>
</template>

<style scoped>
.fin-chart-wrap {
  position: relative;
  width: 100%;
  min-height: 120px;
}

.fin-chart {
  width: 100%;
  min-height: 120px;
}

.fin-chart__placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: var(--fin-text-disabled);
  font-size: 12px;
  pointer-events: none;
  background: color-mix(in srgb, var(--fin-surface) 72%, transparent);
}

.fin-chart__empty-icon {
  font-size: 20px;
  line-height: 1;
  opacity: 0.65;
}

.fin-chart__spinner {
  width: 16px;
  height: 16px;
  border: 2px solid var(--fin-border);
  border-top-color: var(--fin-primary);
  border-radius: 50%;
  animation: fin-chart-spin 0.8s linear infinite;
}

@keyframes fin-chart-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
