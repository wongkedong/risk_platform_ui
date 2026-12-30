import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FinanceTable from '../src/components/FinanceTable.vue';
import FinanceChart from '../src/components/FinanceChart.vue';
import KpiMetricStrip from '../src/components/KpiMetricStrip.vue';
import DetailDrawer from '../src/components/DetailDrawer.vue';
import QueryFilterBar from '../src/components/QueryFilterBar.vue';
import {
  FINANCE_CHART_PALETTES,
  getFinanceChartPalette,
  initTheme,
  setTheme,
  toggleTheme,
} from '../src/theme/useTheme';

const chartMocks = vi.hoisted(() => ({
  instances: [] as Array<{
    setOption: ReturnType<typeof vi.fn>;
    dispose: ReturnType<typeof vi.fn>;
    resize: ReturnType<typeof vi.fn>;
    showLoading: ReturnType<typeof vi.fn>;
    hideLoading: ReturnType<typeof vi.fn>;
  }>,
}));

vi.mock('echarts/core', () => ({
  use: vi.fn(),
  init: vi.fn(() => {
    const instance = {
      setOption: vi.fn(),
      dispose: vi.fn(),
      resize: vi.fn(),
      showLoading: vi.fn(),
      hideLoading: vi.fn(),
    };
    chartMocks.instances.push(instance);
    return instance;
  }),
}));

beforeEach(() => {
  localStorage.clear();
  initTheme('light');
  chartMocks.instances = [];
});

describe('dual theme tokens and persistence (T4B-1-01)', () => {
  it('syncs data-theme, html.dark and localStorage across light/dark switches', () => {
    const root = document.documentElement;
    initTheme('light');
    expect(root.dataset.theme).toBe('light');
    expect(root.classList.contains('dark')).toBe(false);

    setTheme('dark');
    expect(root.dataset.theme).toBe('dark');
    expect(root.classList.contains('dark')).toBe(true);
    expect(root.style.colorScheme).toBe('dark');
    expect(localStorage.getItem('risk-platform-theme')).toBe('dark');

    const reloaded = initTheme();
    expect(reloaded).toBe('dark');
    expect(root.dataset.theme).toBe('dark');
    expect(root.classList.contains('dark')).toBe(true);

    const next = toggleTheme();
    expect(next).toBe('light');
    expect(root.dataset.theme).toBe('light');
    expect(root.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('risk-platform-theme')).toBe('light');
  });

  it('provides distinct institutional chart palettes for light and dark', () => {
    expect(FINANCE_CHART_PALETTES.light.series[0]).toBe('#1f5eff');
    expect(FINANCE_CHART_PALETTES.dark.series[0]).toBe('#5b8dff');
    expect(getFinanceChartPalette('light').up).toBe('#d93025');
    expect(getFinanceChartPalette('dark').up).toBe('#ff6b5e');
    expect(getFinanceChartPalette('light')).not.toEqual(getFinanceChartPalette('dark'));
  });

  it('redraws FinanceChart with themed palette on theme switch without throwing', async () => {
    const wrapper = mount(FinanceChart, {
      props: {
        option: {
          xAxis: { type: 'category', data: ['D1', 'D2'] },
          yAxis: { type: 'value' },
          series: [{ type: 'line', data: [1.2, 1.8] }],
        },
        height: 200,
      },
    });
    await nextTick();
    expect(wrapper.find('.fin-chart').attributes('data-chart-theme')).toBe('light');
    expect(wrapper.find('[data-testid="fin-chart-empty"]').exists()).toBe(false);
    const instance = chartMocks.instances.at(-1);
    expect(instance?.setOption).toHaveBeenCalled();
    const firstOption = instance?.setOption.mock.calls[0][0] as { color: string[] };
    expect(firstOption.color[0]).toBe('#1f5eff');

    setTheme('dark');
    await nextTick();
    expect(wrapper.find('.fin-chart').attributes('data-chart-theme')).toBe('dark');
    expect(instance?.setOption.mock.calls.length).toBeGreaterThan(1);
    const themedOption = instance?.setOption.mock.calls.at(-1)?.[0] as { color: string[] };
    expect(themedOption.color[0]).toBe('#5b8dff');
    expect(instance?.dispose).not.toHaveBeenCalled();

    await wrapper.setProps({ loading: true });
    expect(wrapper.find('[data-testid="fin-chart-loading"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it('renders FinanceChart empty placeholder when series has no data', async () => {
    const wrapper = mount(FinanceChart, {
      props: {
        option: { series: [{ type: 'line', data: [] }] },
        height: 160,
      },
    });
    await nextTick();
    expect(wrapper.find('[data-testid="fin-chart-empty"]').exists()).toBe(true);
    wrapper.unmount();
  });
});

describe('shared-ui upgraded components (T4B-1-02)', () => {
  it('renders numeric columns with tabular-nums and right alignment plus column settings popover', async () => {
    const columns = [
      { key: 'name', title: '名称', width: 120 },
      { key: 'amount', title: '金额', width: 120 },
      { key: 'ratio', title: '占比', width: 100, align: 'right' as const },
    ];
    const data = [{ id: 1, name: '稳健一号', amount: 1234.5, ratio: '12.5%' }];
    const wrapper = mount(FinanceTable, {
      props: { columns, data, height: 200, rowHeight: 34 },
    });
    await nextTick();

    const amountCell = wrapper.find('.fin-table__row .fin-table__cell[data-column-key="amount"]');
    expect(amountCell.classes()).toContain('fin-tabular-nums');
    expect(amountCell.attributes('style')).toContain('text-align: right');
    const nameCell = wrapper.find('.fin-table__row .fin-table__cell[data-column-key="name"]');
    expect(nameCell.classes()).not.toContain('fin-tabular-nums');

    const toggle = wrapper.find('[data-testid="column-settings-toggle"]');
    expect(toggle.exists()).toBe(true);
    expect(wrapper.find('[data-testid="column-settings-panel"]').exists()).toBe(false);
    await toggle.trigger('click');
    expect(wrapper.find('[data-testid="column-settings-panel"]').exists()).toBe(true);
    await wrapper.find('[data-testid="column-visible-ratio"]').setValue(false);
    await nextTick();
    expect(wrapper.find('.fin-table__cell--header[data-column-key="ratio"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('shows skeleton while loading and a styled empty state', async () => {
    const columns = [{ key: 'name', title: '名称', width: 120 }];
    const wrapper = mount(FinanceTable, {
      props: { columns, data: [], height: 180, loading: true },
    });
    expect(wrapper.find('[data-testid="fin-table-skeleton"]').exists()).toBe(true);
    await wrapper.setProps({ loading: false });
    expect(wrapper.find('[data-testid="fin-table-empty"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="fin-table-empty"]').text()).toContain('暂无数据');
    wrapper.unmount();
  });

  it('renders KpiMetricStrip with tabular values, delta semantics and click selection', async () => {
    const items = [
      { key: 'return', title: '年化收益率', value: '12.50%', delta: 0.35, compareLabel: '较昨日', trend: 'up' as const },
      { key: 'drawdown', title: '最大回撤', value: '3.20%', delta: '-0.12%', compareLabel: '较昨日', trend: 'down' as const },
    ];
    const wrapper = mount(KpiMetricStrip, { props: { items } });
    expect(wrapper.findAll('.fin-kpi')).toHaveLength(2);
    expect(wrapper.find('.fin-kpi__value').classes()).toContain('fin-tabular-nums');
    expect(wrapper.find('[data-testid="kpi-return"] [data-testid="kpi-delta"]').classes()).toContain(
      'fin-kpi__delta--up',
    );
    expect(
      wrapper.find('[data-testid="kpi-drawdown"] [data-testid="kpi-delta"]').classes(),
    ).toContain('fin-kpi__delta--down');

    await wrapper.find('[data-testid="kpi-return"]').trigger('click');
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ key: 'return' });
    expect(wrapper.emitted('update:activeKey')?.[0]).toEqual(['return']);
    expect(wrapper.find('[data-testid="kpi-return"]').attributes('data-active')).toBe('true');
    await wrapper.find('[data-testid="kpi-return"]').trigger('click');
    expect(wrapper.emitted('update:activeKey')?.[1]).toEqual(['']);

    const loadingWrapper = mount(KpiMetricStrip, { props: { items, loading: true } });
    expect(loadingWrapper.findAll('[data-testid="kpi-skeleton"]').length).toBeGreaterThan(0);
    wrapper.unmount();
    loadingWrapper.unmount();
  });

  it('renders DetailDrawer identity, sections, slots and open/close interactions', async () => {
    const wrapper = mount(DetailDrawer, {
      props: {
        modelValue: true,
        title: '组合详情',
        entityId: 'P0001',
        subtitle: '机构投研终端',
        status: 'RUNNING',
        statusLabel: '运行中',
        statusType: 'primary',
        showConfirm: true,
        confirmText: '确认',
        sections: [
          {
            title: '基础信息',
            fields: [
              { label: '组合名称', value: '稳健一号' },
              { label: '区间收益', value: '12.5%', tone: 'up' as const },
            ],
          },
        ],
      },
      slots: {
        default: '<div data-testid="drawer-custom">自定义详情区块</div>',
        footer: '<span data-testid="drawer-footer-extra">底部说明</span>',
      },
    });
    await nextTick();

    expect(wrapper.find('[data-testid="detail-drawer"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="detail-drawer-entity"]').text()).toBe('P0001');
    expect(wrapper.find('[data-testid="detail-drawer-status"]').text()).toContain('运行中');
    expect(wrapper.findAll('[data-testid="detail-drawer-section"]')).toHaveLength(1);
    expect(wrapper.text()).toContain('稳健一号');
    expect(wrapper.find('[data-testid="drawer-custom"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="drawer-footer-extra"]').exists()).toBe(true);

    await wrapper.find('[data-testid="detail-drawer-confirm"]').trigger('click');
    expect(wrapper.emitted('confirm')).toHaveLength(1);

    await wrapper.find('[data-testid="detail-drawer-close"]').trigger('click');
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([false]);
    expect(wrapper.emitted('close')).toHaveLength(1);

    await wrapper.setProps({ modelValue: false });
    expect(wrapper.find('[data-testid="detail-drawer"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('supports quick date presets and collapse toggle in QueryFilterBar', async () => {
    const wrapper = mount(QueryFilterBar);
    expect(wrapper.findAll('[data-testid^="date-preset-"]')).toHaveLength(4);
    await wrapper.find('[data-testid="date-preset-last30"]').trigger('click');
    const payload = wrapper.emitted('preset-change')?.[0]?.[0] as {
      key: string;
      startDate: string;
      endDate: string;
    };
    expect(payload.key).toBe('last30');
    expect(payload.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(payload.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(payload.startDate <= payload.endDate).toBe(true);
    expect(wrapper.emitted('update:datePreset')?.[0]).toEqual(['last30']);
    expect(wrapper.find('[data-testid="date-preset-last30"]').classes()).toContain(
      'fin-filter-bar__preset--active',
    );

    await wrapper.find('[data-testid="query-filter-toggle"]').trigger('click');
    expect(wrapper.find('[data-testid="query-filter-bar"]').attributes('data-collapsed')).toBe(
      'true',
    );
    wrapper.unmount();
  });
});
