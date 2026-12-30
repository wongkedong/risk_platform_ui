import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { httpClient } from '@risk-platform/shared-ui';
import HomePage from '../src/pages/HomePage.vue';
import { authStore } from '../src/stores/authStore';

interface ApiCall {
  path: string;
  method: string;
}

function envelope(data: unknown) {
  return {
    code: '0',
    message: 'OK',
    data,
    traceId: 'trace-home-test',
    timestamp: '2026-12-30T09:00:00+08:00',
    path: '/api/v1/home',
  };
}

function mockResponse(data: unknown) {
  const payload = JSON.stringify(envelope(data));
  return {
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    text: async () => payload,
    json: async () => envelope(data),
  } as unknown as Response;
}

function installBackend(handler: (call: ApiCall) => unknown | Error): ApiCall[] {
  const calls: ApiCall[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const parsed = new URL(url, 'http://localhost');
    const call: ApiCall = {
      path: parsed.pathname,
      method: (init?.method ?? 'GET').toUpperCase(),
    };
    calls.push(call);
    const result = handler(call);
    if (result instanceof Error) {
      throw result;
    }
    return mockResponse(result);
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

function moduleDescriptor(moduleId: string, enabled = true) {
  return {
    moduleId,
    name: moduleId,
    version: '1.0.0',
    requiredModules: ['platform-core'],
    enabled,
  };
}

const FULL_CAPABILITIES = [
  'platform-core',
  'datamid-spi',
  'risk-ext-api',
  'masterdata',
  'monitoring',
  'fivelevel',
  'threelist',
  'performance',
  'stresstest',
  'integration',
].map((moduleId) => moduleDescriptor(moduleId));

const LITE_CAPABILITIES = [
  'platform-core',
  'datamid-spi',
  'risk-ext-api',
  'masterdata',
  'monitoring',
  'integration',
].map((moduleId) => moduleDescriptor(moduleId));

const ADMIN_PROFILE = {
  user: {
    userId: 'padmin',
    username: '超级管理员',
    orgId: 'ROOT',
    adminFlag: 'S',
    status: 1,
    admin: true,
  },
  roles: [{ roleId: 'R0', roleName: '超级管理员' }],
  permissions: [
    'md:portfolio:view',
    'monitoring:overview:view',
    'fivelevel:view',
    'threelist:view',
    'performance:winrate:view',
    'stresstest:task:view',
    'stresstest:result:view',
  ],
  menus: [],
};

function buildTimeseries(days = 45) {
  const start = new Date('2026-11-01T00:00:00');
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return {
      portId: 'DEMO_PTL_001',
      validDate: `${year}-${month}-${day}`,
      nav: Number((1.02 + index * 0.0015).toFixed(4)),
      portReturn1D: 0.001,
      maxDrawdown1M: 0.02,
      winRate1M: 0.65,
      sharpe1M: 1.2,
    };
  });
}

function createHandler() {
  return (call: ApiCall) => {
    if (call.path === '/api/v1/platform/biz-date') {
      return { bizDate: '2026-12-30', sysDate: '2026-12-30', jxuSysDate: '2026-12-30' };
    }
    if (call.path === '/api/v1/md/portfolios') {
      return {
        items: [
          {
            portId: 'DEMO_PTL_001',
            portName: '演示稳健配置组合',
            initNetAsset: 1200000000,
            agency: ['演示机构甲'],
          },
          {
            portId: 'DEMO_PTL_002',
            portName: '演示均衡配置组合',
            initNetAsset: 850000000,
            agency: ['演示机构乙'],
          },
        ],
        total: 20,
        pageNo: 1,
        pageSize: 200,
        hasMore: false,
      };
    }
    if (call.path === '/api/v1/monitoring/runtime/overview/summary') {
      return {
        bizDate: '2026-12-30',
        totalCount: 14,
        normalCount: 10,
        warningCount: 2,
        approvalCount: 1,
        violationCount: 1,
      };
    }
    if (call.path === '/api/v1/fivelevel/classifications') {
      return {
        items: [
          { secId: 'P4B_AST_001', periodReviewRes: '1' },
          { secId: 'P4B_AST_002', periodReviewRes: '2' },
          { secId: 'P4B_AST_003', periodReviewRes: '3' },
          { secId: 'P4B_AST_004', periodReviewRes: '4' },
        ],
        total: 4,
        pageNo: 1,
        pageSize: 200,
        hasMore: false,
      };
    }
    if (call.path === '/api/v1/threelist/summary') {
      return { items: [], total: 6, pageNo: 1, pageSize: 1, hasMore: false };
    }
    if (call.path === '/api/v1/platform/dq/runs/latest') {
      return {
        runId: 'run-4b-001',
        bizDate: '2026-12-30',
        status: 'PASSED',
        totalRules: 4,
        passedRules: 4,
        failedRules: 0,
        rules: [],
      };
    }
    if (call.path === '/api/v1/performance/winrate/timeseries') {
      return buildTimeseries(45);
    }
    if (call.path === '/api/v1/performance/attribution/brinson') {
      return {
        portId: 'DEMO_PTL_001',
        portfolio: [
          {
            portId: 'DEMO_PTL_001',
            portName: '演示稳健配置组合',
            benchmarkReturn: 0.0377,
            alphaReturn: 0.0143,
          },
        ],
        sector: [],
      };
    }
    if (call.path === '/api/v1/stresstest/tasks') {
      return {
        items: [
          { taskId: 'ST_DEMO_HIST_001', testId: 'ST_DEMO_HIST_001', status: 'SUCCEEDED' },
        ],
        total: 1,
        pageNo: 1,
        pageSize: 5,
        hasMore: false,
      };
    }
    if (call.path === '/api/v1/stresstest/results/ST_DEMO_HIST_001/portfolios') {
      return {
        testId: 'ST_DEMO_HIST_001',
        items: [
          {
            portId: 'DEMO_PTL_001',
            portfolioName: '演示稳健配置组合',
            nvFallAmtLight: -16035,
            nvFallAmtMiddle: -32070,
            nvFallAmtHeavy: -48105,
          },
        ],
        total: 1,
        summary: {},
      };
    }
    return new Error(`unexpected call ${call.method} ${call.path}`);
  };
}

const FinanceChartStub = {
  name: 'FinanceChart',
  props: ['option', 'height', 'loading', 'emptyText'],
  template:
    '<div class="stub-finance-chart" :data-series-count="option && option.series ? option.series.length : 0" :data-empty-text="emptyText || \'\'" />',
};

async function mountHome(capabilities: ReturnType<typeof moduleDescriptor>[]) {
  authStore.state.profile = ADMIN_PROFILE as any;
  authStore.state.capabilities = capabilities;
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/home', component: HomePage },
      { path: '/:pathMatch(.*)*', component: { template: '<div>stub</div>' } },
    ],
  });
  await router.push('/home');
  await router.isReady();
  const wrapper = mount(HomePage, {
    global: {
      plugins: [router],
      stubs: { FinanceChart: FinanceChartStub },
    },
  });
  await flushPromises();
  await nextTick();
  await nextTick();
  return { wrapper, router };
}

beforeEach(() => {
  localStorage.clear();
  authStore.resetSession();
  httpClient.setTokens({ accessToken: 'home-token', refreshToken: 'home-refresh' });
});

afterEach(() => {
  authStore.resetSession();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('executive home dashboard (T4B-2-01)', () => {
  it('renders KPI strip, dual charts, right chart tabs and all slice widget cards under full capabilities', async () => {
    const calls = installBackend(createHandler());
    const { wrapper, router } = await mountHome(FULL_CAPABILITIES);

    expect(wrapper.find('[data-testid="home-page"]').exists()).toBe(true);

    const kpiKeys = [
      'portfolio-count',
      'total-asset',
      'monitoring-alerts',
      'fivelevel-attention',
      'dq-health',
    ];
    for (const key of kpiKeys) {
      expect(wrapper.find(`[data-testid="kpi-${key}"]`).exists()).toBe(true);
    }
    expect(wrapper.find('[data-testid="kpi-portfolio-count"]').text()).toContain('20');
    expect(wrapper.find('[data-testid="kpi-total-asset"]').text()).toContain('20.50');
    expect(wrapper.find('[data-testid="kpi-total-asset"]').text()).toContain('亿元');
    expect(wrapper.find('[data-testid="kpi-monitoring-alerts"]').text()).toContain('4');
    expect(wrapper.find('[data-testid="kpi-fivelevel-attention"]').text()).toContain('75.0%');
    expect(wrapper.find('[data-testid="kpi-dq-health"]').text()).toContain('100.0%');

    const charts = wrapper.findAllComponents(FinanceChartStub);
    expect(charts).toHaveLength(2);
    const leftOption = charts[0].props('option') as Record<string, any>;
    expect(leftOption.xAxis.data).toHaveLength(30);
    expect(leftOption.series.map((item: any) => item.name)).toEqual(['组合净值', '超额收益(%)']);
    expect(leftOption.series[0].data).toHaveLength(30);
    expect(leftOption.series[1].data).toHaveLength(30);

    const rightOption = charts[1].props('option') as Record<string, any>;
    expect(rightOption.xAxis.data).toEqual(['正常', '预警', '审批', '违规']);
    expect(rightOption.series[0].data.map((item: any) => item.value)).toEqual([10, 2, 1, 1]);
    expect(wrapper.find('[data-testid="right-chart-tab-monitoring"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="right-chart-tab-stress"]').exists()).toBe(true);

    await wrapper.find('[data-testid="right-chart-tab-stress"]').trigger('click');
    await nextTick();
    const stressOption = wrapper.findAllComponents(FinanceChartStub)[1].props('option') as Record<
      string,
      any
    >;
    expect(stressOption.xAxis.data).toEqual(['轻度冲击', '中度冲击', '重度冲击']);
    expect(stressOption.series[0].data[0].value).toBeCloseTo(1.6, 1);
    expect(stressOption.series[0].data[2].value).toBeCloseTo(4.81, 1);
    expect(wrapper.find('[data-testid="home-right-chart-panel"]').text()).toContain(
      '压测轻中重度冲击对比',
    );

    const widgetIds = [
      'dq-health',
      'monitoring-overview',
      'fivelevel-summary',
      'threelist-summary',
      'performance-summary',
      'stresstest-summary',
    ];
    for (const id of widgetIds) {
      expect(wrapper.find(`[data-testid="dashboard-widget-${id}"]`).exists()).toBe(true);
    }
    expect(wrapper.findAll('.home-widget-card')).toHaveLength(6);
    expect(wrapper.find('[data-testid="dashboard-widget-fivelevel-summary"]').text()).toContain(
      '75.0%',
    );

    await wrapper.find('[data-testid="kpi-fivelevel-attention"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="dashboard-widget-fivelevel-summary"]').classes()).toContain(
      'home-widget-card--highlight',
    );

    const pushSpy = vi.spyOn(router, 'push').mockResolvedValue(undefined);
    await wrapper.find('[data-testid="dashboard-widget-fivelevel-summary"]').trigger('click');
    expect(pushSpy).toHaveBeenCalledWith('/fivelevel/workbench');

    expect(calls.some((call) => call.path === '/api/v1/performance/winrate/timeseries')).toBe(
      true,
    );
    expect(calls.some((call) => call.path === '/api/v1/fivelevel/classifications')).toBe(true);
    wrapper.unmount();
  });

  it('hides disabled slice KPI and widget cards under lite capabilities without blank holes', async () => {
    const calls = installBackend(createHandler());
    const { wrapper } = await mountHome(LITE_CAPABILITIES);

    expect(wrapper.find('[data-testid="home-page"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="kpi-portfolio-count"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="kpi-total-asset"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="kpi-monitoring-alerts"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="kpi-dq-health"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="kpi-fivelevel-attention"]').exists()).toBe(false);

    expect(wrapper.find('[data-testid="dashboard-widget-dq-health"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="dashboard-widget-monitoring-overview"]').exists()).toBe(
      true,
    );
    for (const hiddenId of [
      'fivelevel-summary',
      'threelist-summary',
      'performance-summary',
      'stresstest-summary',
    ]) {
      expect(wrapper.find(`[data-testid="dashboard-widget-${hiddenId}"]`).exists()).toBe(false);
    }
    expect(wrapper.findAll('.home-widget-card')).toHaveLength(2);
    expect(wrapper.find('[data-testid="right-chart-tab-stress"]').exists()).toBe(false);

    const leftOption = wrapper.findAllComponents(FinanceChartStub)[0].props('option') as Record<
      string,
      any
    >;
    expect(leftOption.series[0].data).toEqual([]);
    expect(
      wrapper.findAllComponents(FinanceChartStub)[0].props('emptyText'),
    ).toContain('未启用绩效分析切片');

    expect(calls.some((call) => call.path.startsWith('/api/v1/fivelevel'))).toBe(false);
    expect(calls.some((call) => call.path.startsWith('/api/v1/threelist'))).toBe(false);
    expect(calls.some((call) => call.path.startsWith('/api/v1/performance'))).toBe(false);
    expect(calls.some((call) => call.path.startsWith('/api/v1/stresstest'))).toBe(false);
    wrapper.unmount();
  });
});
