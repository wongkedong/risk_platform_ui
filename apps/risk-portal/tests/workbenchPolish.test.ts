import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatAmount, formatPercent, setPermissions } from '@risk-platform/shared-ui';
import PortfolioListPage from '../src/pages/masterdata/PortfolioListPage.vue';
import AssetListPage from '../src/pages/masterdata/AssetListPage.vue';
import MonitoringOverviewPage from '../src/pages/monitoring/MonitoringOverviewPage.vue';
import FiveLevelWorkbenchPage from '../src/pages/fivelevel/FiveLevelWorkbenchPage.vue';
import StressTaskPage from '../src/pages/stresstest/StressTaskPage.vue';
import StressResultPage from '../src/pages/stresstest/StressResultPage.vue';
import { authStore } from '../src/stores/authStore';
import { resetExtensions } from '../src/extensions/registry';
import { resetPortalRoutes } from '../src/router';

interface ApiCall {
  path: string;
  method: string;
  query: URLSearchParams;
  body: any;
}

function envelope(data: unknown, overrides: Record<string, unknown> = {}) {
  return {
    code: '0',
    message: 'OK',
    data,
    traceId: 'trace-polish',
    timestamp: '2026-12-30T00:00:00+08:00',
    path: '/api/v1/test',
    ...overrides,
  };
}

function mockResponse(data: unknown, status = 200, overrides: Record<string, unknown> = {}) {
  const payload = JSON.stringify(envelope(data, overrides));
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    text: async () => payload,
    json: async () => envelope(data, overrides),
    blob: async () => new Blob([payload]),
  } as unknown as Response;
}

function installBackend(handler: (call: ApiCall) => unknown | Response): ApiCall[] {
  const calls: ApiCall[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const parsed = new URL(url, 'http://localhost');
    const call: ApiCall = {
      path: parsed.pathname,
      method: (init?.method ?? 'GET').toUpperCase(),
      query: parsed.searchParams,
      body:
        typeof init?.body === 'string' && init.body.length > 0
          ? JSON.parse(init.body)
          : init?.body ?? undefined,
    };
    calls.push(call);
    const result = handler(call);
    if (result instanceof Error) {
      throw result;
    }
    if (result && typeof result === 'object' && 'text' in (result as object)) {
      return result as Response;
    }
    return mockResponse(result);
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

function capabilities(modules: Array<{ moduleId: string; enabled?: boolean }> = []) {
  return modules.map((module) => ({
    moduleId: module.moduleId,
    name: module.moduleId,
    version: '1.0.0',
    requiredModules: ['platform-core'],
    enabled: module.enabled !== false,
  }));
}

function enableModules(ids: string[]): void {
  authStore.state.capabilities = capabilities(ids.map((moduleId) => ({ moduleId })));
}

function commonHandler(call: ApiCall): unknown | Response | null {
  if (call.path.startsWith('/api/v1/platform/preferences/table-sort/')) {
    if (call.method === 'PUT') {
      return { userId: 'u1', tableId: 't', columns: call.body?.columns, configured: true };
    }
    return { userId: 'u1', tableId: 't', columns: null, configured: false };
  }
  if (call.path.startsWith('/api/v1/platform/dicts/')) {
    return [];
  }
  return null;
}

const PORTFOLIOS = {
  items: [
    {
      portId: 'P1',
      portName: '稳健一号',
      portType: '专户',
      investType: '固收',
      ccy: 'CNY',
      riskLevel: 'PR4',
      managers: '张三',
      assistManagers: ['李四'],
      startDate: '2024-01-01',
      endDate: '2026-01-01',
      conBenchmark: '中债综合',
      agency: ['招商银行', '工商银行'],
      saleArea: ['华东', '华南'],
      initNetAsset: 1200000,
    },
  ],
  total: 1,
  pageNo: 1,
  pageSize: 20,
  hasMore: false,
};

const ASSETS = {
  items: [
    {
      secId: 'S1',
      secName: '国债 2401',
      secType: 'BOND',
      ccy: 'CNY',
      customerName: '财政部',
      tradeMarket: '上交所',
      riskRating: 'AAA',
      startDate: '2024-01-01',
      endDate: '2034-01-01',
      colRate: 2.5,
    },
  ],
  total: 1,
  pageNo: 1,
  pageSize: 20,
  hasMore: false,
};

const FIVELEVEL_ROWS = {
  items: [
    {
      secId: 'SEC_F1',
      secAbbr: '国债2401',
      fundSource: 'FUND_A',
      acctType: 'ACCT_1',
      assetManDept: 'DEPT_1',
      periodReviewRes: '3',
      periodScoreRes: '3',
      typeStatus: '待确认',
      batchDate: '20261228',
    },
  ],
  total: 1,
  pageNo: 1,
  pageSize: 20,
  hasMore: false,
};

const EXPLAIN_RESPONSE = {
  testId: 'ST_POLISH_001',
  portId: 'P1',
  indId: 'NET_VALUE_FALL_AMT',
  calcProc:
    '利率冲击(50bp): Δy=50/10000=0.005000; ΔP=-D_mod×Δy×NAV=-3.000000×0.005000×1069000.000000=-16035.000000',
  items: [
    {
      portId: 'P1',
      code: 'RATE',
      indId: 'NET_VALUE_FALL_AMT',
      level: '轻',
      indValue: '-32070.000000',
      calcProc: '利率冲击(100bp): ΔP=-32070.000000',
    },
  ],
  total: 1,
};

const PORTFOLIOS_RESPONSE = {
  testId: 'ST_POLISH_001',
  items: [
    {
      portId: 'P1',
      portfolioName: '稳健一号',
      netAsset: '1000000.000000',
      nvFallAmtLight: '-16035.000000',
      netValueFallLight: '-0.016035',
      nvFallAmtModerate: '-32070.000000',
      netValueFallModerate: '-0.032070',
      nvFallAmtHeavy: '-48000.000000',
      netValueFallHeavy: '-0.048000',
      pressNvLight: '983965.000000',
      avgRemainDuraionCth: '3.000000',
    },
    {
      portId: 'P2',
      portfolioName: '进取二号',
      netAsset: '2000000.000000',
      nvFallAmtLight: '-16785.000000',
      netValueFallLight: '-0.0083925',
      nvFallAmtModerate: '-33570.000000',
      netValueFallModerate: '-0.016785',
      nvFallAmtHeavy: '-50000.000000',
      netValueFallHeavy: '-0.025000',
      pressNvLight: '1983215.000000',
      avgRemainDuraionCth: '3.000000',
    },
  ],
  summary: {
    portfolioCount: 2,
    totalNetAsset: '3000000.000000',
    totalPnl: '-32820.000000',
    worstPortId: 'P2',
  },
  total: 2,
};

beforeEach(() => {
  localStorage.clear();
  authStore.resetSession();
  resetPortalRoutes();
  resetExtensions();
  setPermissions([]);
  enableModules(['platform-core', 'masterdata', 'monitoring', 'fivelevel', 'stresstest', 'integration']);
});

afterEach(() => {
  authStore.resetSession();
  resetPortalRoutes();
  resetExtensions();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Task 3 business workbench polish (T4B-3-01)', () => {
  it('opens DetailDrawer from portfolio/asset rows with tags and redemption plan', async () => {
    installBackend((call) => {
      const common = commonHandler(call);
      if (common !== null) {
        return common;
      }
      if (call.path === '/api/v1/md/portfolios' && call.method === 'GET') {
        return PORTFOLIOS;
      }
      if (call.path === '/api/v1/md/assets' && call.method === 'GET') {
        return ASSETS;
      }
      if (call.path === '/api/v1/md/assets/S1/redemptions' && call.method === 'GET') {
        return [
          {
            seqNo: 'SEQ1',
            openType: 'OPEN',
            raiseStartDate: '2026-01-01',
            raiseEndDate: '2026-01-10',
            vdate: '2026-01-05',
            tropFundNextOpenDate: '2026-02-01',
          },
        ];
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });

    const portfolio = mount(PortfolioListPage);
    await flushPromises();
    await nextTick();
    expect(portfolio.find('[data-testid="portfolio-kpi-strip"]').text()).toContain('组合总数');
    await portfolio.find('.fin-table__row').trigger('click');
    await nextTick();
    const portfolioDrawer = portfolio.find('[data-testid="detail-drawer"]');
    expect(portfolioDrawer.exists()).toBe(true);
    expect(portfolioDrawer.text()).toContain('稳健一号');
    expect(portfolioDrawer.text()).toContain('PR4');
    expect(portfolio.find('[data-testid="portfolio-detail-tags"]').text()).toContain('招商银行');
    expect(portfolio.find('[data-testid="portfolio-detail-tags"]').text()).toContain('华东');
    portfolio.unmount();

    const asset = mount(AssetListPage);
    await flushPromises();
    await nextTick();
    await asset.find('.fin-table__row').trigger('click');
    await flushPromises();
    await nextTick();
    const assetDrawer = asset.find('[data-testid="detail-drawer"]');
    expect(assetDrawer.exists()).toBe(true);
    expect(assetDrawer.text()).toContain('国债 2401');
    expect(assetDrawer.text()).toContain('赎回开放计划');
    expect(asset.find('[data-testid="asset-detail-redemptions"]').text()).toContain('SEQ1');
    asset.unmount();
  });

  it('switches wide-table column groups and freezes first two columns on fivelevel workbench', async () => {
    installBackend((call) => {
      const common = commonHandler(call);
      if (common !== null) {
        return common;
      }
      if (call.path === '/api/v1/fivelevel/classifications' && call.method === 'GET') {
        return FIVELEVEL_ROWS;
      }
      if (call.path === '/api/v1/fivelevel/classifications/history') {
        return [
          {
            secId: 'SEC_F1',
            batchDate: '20261228',
            classNeweast: '3',
            fundSource: 'FUND_A',
          },
        ];
      }
      if (call.path === '/api/v1/fivelevel/logs') {
        return [];
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });

    const page = mount(FiveLevelWorkbenchPage);
    await flushPromises();
    await nextTick();

    const secIdHeader = page.find('.fin-table__cell--header[data-column-key="secId"]');
    const secAbbrHeader = page.find('.fin-table__cell--header[data-column-key="secAbbr"]');
    expect(secIdHeader.classes()).toContain('fin-table__cell--sticky');
    expect(secAbbrHeader.classes()).toContain('fin-table__cell--sticky');
    expect(secIdHeader.attributes('style')).toContain('left: 0px');
    expect(secAbbrHeader.attributes('style')).toContain('left: 140px');

    expect(page.find('.fin-table__cell--header[data-column-key="assetManDept"]').exists()).toBe(true);
    await page.find('[data-testid="column-group-core"]').trigger('click');
    await nextTick();
    expect(page.find('.fin-table__cell--header[data-column-key="assetManDept"]').exists()).toBe(false);
    expect(page.find('.fin-table__cell--header[data-column-key="periodReviewRes"]').exists()).toBe(false);
    expect(page.find('.fin-table__cell--header[data-column-key="secId"]').exists()).toBe(true);
    expect(page.find('.fin-table__cell--header[data-column-key="secAbbr"]').exists()).toBe(true);

    await page.find('[data-testid="column-group-risk"]').trigger('click');
    await nextTick();
    expect(page.find('.fin-table__cell--header[data-column-key="periodReviewRes"]').exists()).toBe(true);
    expect(page.find('.fin-table__cell--header[data-column-key="fundSource"]').exists()).toBe(false);

    await page.find('[data-testid="column-group-counterparty"]').trigger('click');
    await nextTick();
    expect(page.find('.fin-table__cell--header[data-column-key="fundSource"]').exists()).toBe(true);
    expect(page.find('.fin-table__cell--header[data-column-key="periodReviewRes"]').exists()).toBe(false);

    await page.find('[data-testid="column-group-all"]').trigger('click');
    await nextTick();
    expect(page.find('.fin-table__cell--header[data-column-key="assetManDept"]').exists()).toBe(true);

    await page.find('[data-testid="open-fivelevel-history-drawer"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(page.find('[data-testid="fivelevel-history-drawer"]').text()).toContain('20261228');
    expect(page.find('[data-testid="detail-drawer"]').exists()).toBe(true);
    page.unmount();
  });

  it('filters monitoring analysis rows by clicking KPI alert level and renders stage stepper on stress tasks', async () => {
    const overviewCalls = installBackend((call) => {
      const common = commonHandler(call);
      if (common !== null) {
        return common;
      }
      if (call.path === '/api/v1/monitoring/runtime/overview/summary') {
        return { totalCount: 20, normalCount: 12, warningCount: 5, approvalCount: 2, violationCount: 1 };
      }
      if (call.path === '/api/v1/monitoring/runtime/overview/trend') {
        return [{ date: '2026-12-29', warningCount: 5, approvalCount: 2, violationCount: 1 }];
      }
      if (call.path === '/api/v1/monitoring/runtime/analysis/results') {
        return { items: [], total: 0, pageNo: 1, pageSize: 20, hasMore: false };
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });

    const overview = mount(MonitoringOverviewPage, {
      global: {
        stubs: {
          FinanceChart: { name: 'FinanceChart', template: '<div />' },
        },
      },
    });
    await flushPromises();
    await nextTick();
    await overview.find('[data-testid="kpi-warning"]').trigger('click');
    await flushPromises();
    expect(
      overviewCalls
        .filter((call) => call.path === '/api/v1/monitoring/runtime/analysis/results')
        .at(-1)
        ?.query.get('supStat'),
    ).toBe('WARN');
    overview.unmount();

    installBackend((call) => {
      const common = commonHandler(call);
      if (common !== null) {
        return common;
      }
      if (call.path === '/api/v1/stresstest/tasks' && call.method === 'GET') {
        return {
          items: [
            {
              taskId: 'T_SUCCEEDED',
              status: 'SUCCEEDED',
              engineType: 'local-deterministic',
              progress: 100,
              bizDate: '2026-12-30',
              portIds: ['P1'],
            },
            {
              taskId: 'T_RUNNING',
              status: 'RUNNING',
              phase: 'CALCULATING',
              engineType: 'local-deterministic',
              progress: 60,
              bizDate: '2026-12-30',
              portIds: ['P1'],
            },
          ],
          total: 2,
          pageNo: 1,
          pageSize: 20,
          hasMore: false,
        };
      }
      if (call.path === '/api/v1/stresstest/config/scenarios') {
        return [];
      }
      if (call.path === '/api/v1/stresstest/config/templates') {
        return [];
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });
    vi.stubGlobal('EventSource', class {
      addEventListener(): void {
        // noop
      }
      close(): void {
        // noop
      }
    });
    const taskRouter = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/stresstest/tasks', component: StressTaskPage },
        { path: '/stresstest/results', component: { template: '<div />' } },
      ],
    });
    await taskRouter.push('/stresstest/tasks');
    await taskRouter.isReady();
    const taskPage = mount(StressTaskPage, { global: { plugins: [taskRouter] } });
    await flushPromises();
    await nextTick();
    expect(
      taskPage.find('[data-testid="task-stage-T_SUCCEEDED"]').attributes('data-active-stage'),
    ).toBe('3');
    expect(
      taskPage.find('[data-testid="task-stage-T_RUNNING"]').attributes('data-active-stage'),
    ).toBe('2');
    expect(taskPage.find('[data-testid="task-stage-T_RUNNING"]').text()).toContain('CALCULATING');
    taskPage.unmount();
  });
});

describe('Task 3 CALC_PROC explainability and tier comparison (T4B-3-02)', () => {
  it('renders light/moderate/heavy comparison cards and opens CALC_PROC step drawer from any metric value', async () => {
    const calls = installBackend((call) => {
      const common = commonHandler(call);
      if (common !== null) {
        return common;
      }
      if (call.path.endsWith('/portfolios')) {
        return PORTFOLIOS_RESPONSE;
      }
      if (call.path.endsWith('/assets')) {
        return {
          items: [
            {
              portId: 'P1',
              secId: 'S_BOND',
              code: 'BOND',
              mdate: '2029-12-30',
              stObjType: 'BOND',
              ouponSpecies: '固定利率',
              fullMv: '1000000.000000',
              mDuration: '3.000000',
              nvFallAmtLight: '-16035.000000',
              netValueFallLight: '-0.016035',
            },
          ],
          total: 1,
          pageNo: 1,
          pageSize: 20,
          hasMore: false,
        };
      }
      if (call.path.endsWith('/explain')) {
        return EXPLAIN_RESPONSE;
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/stresstest/results', component: { template: '<div />' } }],
    });
    await router.push('/stresstest/results?testId=ST_POLISH_001');
    await router.isReady();
    const page = mount(StressResultPage, {
      global: {
        plugins: [router],
        stubs: {
          FinanceChart: { name: 'FinanceChart', template: '<div />' },
        },
      },
    });
    await flushPromises();
    await nextTick();
    await nextTick();

    const lightCard = page.find('[data-testid="stress-tier-light"]');
    const moderateCard = page.find('[data-testid="stress-tier-moderate"]');
    const heavyCard = page.find('[data-testid="stress-tier-heavy"]');
    expect(lightCard.exists()).toBe(true);
    expect(moderateCard.exists()).toBe(true);
    expect(heavyCard.exists()).toBe(true);
    expect(lightCard.text()).toContain(formatAmount(-32820, { precision: 2 }));
    expect(moderateCard.text()).toContain(formatAmount(-65640, { precision: 2 }));
    expect(heavyCard.text()).toContain(formatAmount(-98000, { precision: 2 }));
    expect(lightCard.text()).toContain(
      formatPercent((-0.016035 - 0.0083925) / 2, { precision: 4, fromRatio: true }),
    );
    expect(page.find('[data-testid="stress-result-summary"]').text()).toContain('P2');

    await page.find('[data-testid="open-calc-proc-P1"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(page.find('[data-testid="detail-drawer"]').exists()).toBe(true);
    expect(page.find('[data-testid="calc-proc-content"]').text()).toContain(
      'ΔP=-D_mod×Δy×NAV=-3.000000×0.005000×1069000.000000=-16035.000000',
    );
    expect(page.findAll('[data-testid="calc-proc-steps"] .st-calc-step').length).toBe(2);
    expect(page.findAll('.st-calc-step__code .st-calc-token--accent').length).toBeGreaterThan(0);
    expect(page.find('[data-testid="calc-proc-items"]').text()).toContain('-32070.000000');
    const firstExplain = calls.filter((call) => call.path.endsWith('/explain')).at(-1);
    expect(firstExplain?.query.get('portId')).toBe('P1');
    expect(firstExplain?.query.get('indId')).toBe('NET_VALUE_FALL_AMT');
    await page.find('[data-testid="close-calc-proc"]').trigger('click');

    await page.find('[data-testid="open-calc-proc-P1-netValueFallLight"]').trigger('click');
    await flushPromises();
    await nextTick();
    const secondExplain = calls.filter((call) => call.path.endsWith('/explain')).at(-1);
    expect(secondExplain?.query.get('indId')).toBe('NET_VALUE_FALL_RATE');
    await page.find('[data-testid="close-calc-proc"]').trigger('click');

    await page.find('[data-testid="open-asset-calc-proc-S_BOND-fullMv"]').trigger('click');
    await flushPromises();
    await nextTick();
    const thirdExplain = calls.filter((call) => call.path.endsWith('/explain')).at(-1);
    expect(thirdExplain?.query.get('indId')).toBe('FULL_MV');
    expect(thirdExplain?.query.get('portId')).toBe('P1');
    page.unmount();
  });
});
