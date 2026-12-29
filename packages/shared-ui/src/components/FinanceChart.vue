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
import { useTheme, type ThemeMode } from '../theme/useTheme';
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
  }>(),
  {
    height: 320,
    notMerge: true,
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
      color: resolvedTheme.value === 'dark' ? '#5b8dff' : '#1f5eff',
      maskColor: resolvedTheme.value === 'dark' ? 'rgba(15,20,29,0.45)' : 'rgba(255,255,255,0.6)',
    });
  } else {
    chart.hideLoading();
  }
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
  const themeName = resolvedTheme.value === 'dark' ? 'dark' : undefined;
  chart = init(chartEl.value, themeName);
  chart.setOption(props.option as never, { notMerge: props.notMerge });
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
  (next) => {
    if (!chart || !next) {
      return;
    }
    chart.setOption(next as never, { notMerge: props.notMerge });
  },
  { deep: true },
);

watch(resolvedTheme, () => {
  initChart();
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
  <div
    ref="chartEl"
    class="fin-chart"
    :style="{ height: resolvedHeight }"
    :data-chart-theme="resolvedTheme"
  />
</template>

<style scoped>
.fin-chart {
  width: 100%;
  min-height: 120px;
}
</style>
