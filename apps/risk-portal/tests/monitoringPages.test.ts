import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { httpClient, setPermissions } from '@risk-platform/shared-ui';
import MonitoringOverviewPage from '../src/pages/monitoring/MonitoringOverviewPage.vue';
import IndicatorConfigPage from '../src/pages/monitoring/IndicatorConfigPage.vue';
import RectifyAndLogPage from '../src/pages/monitoring/RectifyAndLogPage.vue';
import FiveLevelWorkbenchPage from '../src/pages/fivelevel/FiveLevelWorkbenchPage.vue';
import ThreeListPage from '../src/pages/threelist/ThreeListPage.vue';
import { createPortalRouter, portalMenuGroups, resetPortalRoutes } from '../src/router';
import { authStore } from '../src/stores/authStore';
import { resetExtensions } from '../src/extensions/registry';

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
    traceId: 'trace-test',
    timestamp: '2026-12-29T00:00:00+08:00',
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

const OVERVIEW_SUMMARY = {
  bizDate: '2026-12-29',
  totalCount: 320,
  normalCount: 300,
  warningCount: 12,
  approvalCount: 5,
  violationCount: 3,
  warnCount: 12,
  approveCount: 5,
  foulCount: 3,
};

const OVERVIEW_TREND = [
  { date: '2026-12-28', warningCount: 2, approvalCount: 1, violationCount: 0 },
  { date: '2026-12-29', warningCount: 12, approvalCount: 5, violationCount: 3 },
];

const ANALYSIS_RESULTS = {
  items: [
    {
      portfolioId: 'P1',
      indId: 'IND01',
      supDate: '2026-12-29',
      supFrequency: '日终',
      supVal: 1.25,
      supStat: 'WARN',
      warnCond: '>1',
      approveCond: '>1.2',
      foulCond: '>1.5',
    },
  ],
  total: 45,
  pageNo: 1,
  pageSize: 20,
  hasMore: true,
};

const ANALYSIS_DETAILS = [
  {
    portfolioId: 'P1',
    indId: 'IND01',
    supDate: '2026-12-29',
    assetCode: 'SEC_A',
    assetName: '资产A',
    supVal: 1.3,
    supStat: 'WARN',
  },
];

const INDICATORS = [
  {
    indId: 'IND01',
    indName: '流动性比例',
    indType: 'LIQUIDITY',
    supType: 'SUPERVISION',
    expr: 'LA / TA',
    isEnabled: '是',
    status: 'E',
  },
];

const PARAMS = [
  {
    paraCode: 'PARA_RATIO',
    paraName: '流动性比例参数',
    modelCode: 'M1',
    paramDataType: 'DECIMAL',
    isForbid: '否',
    details: [{ paraGranularity: '日终', paraDisplayType: 'SQL', content: 'SELECT 1' }],
  },
];

const PORTFOLIO_INDICATORS = [
  { portfolioId: 'PTL_M1', indId: 'IND01', portfolioLevel: '单组合', startDate: '2026-12-29' },
];

const SPECIFIC_ASSETS = [
  {
    specificId: 'SPA_1',
    branch: 1,
    type1: 'A',
    type2: 'B',
    finprodId: 'SEC_1',
    isFlowLimited: 'N',
  },
];

const RECTIFICATIONS = {
  items: [
    {
      seqNo: 'R1',
      rectifyId: 'RECT_1',
      rectifyName: '年度整改',
      createUser: 'alice',
      createTime: '2026-12-29T10:00:00',
      inputType: 'MANUAL',
    },
  ],
  total: 1,
  pageNo: 1,
  pageSize: 20,
  hasMore: false,
};

const RECTIFY_DETAIL = {
  seqNo: 'R1',
  rectifyId: 'RECT_1',
  rectifyName: '年度整改',
  details: [
    {
      sn: 1,
      issueType: 'INDICATOR',
      issueSource: 'MONITOR',
      issueText: '问题描述A',
      rectifyPlan: '整改计划A',
      isRectify: 'N',
    },
  ],
};

const MONITOR_LOGS = {
  items: [
    {
      logId: 'L1',
      functionId: 'F1',
      portfolioId: 'P1',
      indId: 'IND01',
      logLvl: 'WARN',
      message: '日志内容A',
      logTime: '2026-12-29T10:00:00',
      createUser: 'alice',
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

const FIVELEVEL_HISTORY = [
  {
    secId: 'SEC_F1',
    fundSource: 'FUND_A',
    acctType: 'ACCT_1',
    assetManDept: 'DEPT_1',
    periodReviewRes: '3',
    batchDate: '20261228',
    classNeweast: '3',
    createUser: 'alice',
    inputType: 'MANUAL',
  },
];

const FIVELEVEL_LOGS = [
  {
    secId: 'SEC_F1',
    commentMsg: '历史点评',
    commentTime: '2026-12-29T10:00:00',
    warnLevel: 'HIGH',
  },
];

const THREELIST_SUMMARY = {
  items: [
    {
      customerId: 'C1',
      batch: '2026-12-29',
      riskLevel: '关注',
      custerName: '客户甲',
      groupCompany: '集团A',
      amountChange: 100.5,
      isSubmit: '0',
    },
  ],
  total: 45,
  pageNo: 1,
  pageSize: 20,
  hasMore: true,
};

const THREELIST_ITEMS = {
  items: [
    {
      customerId: 'C1',
      secId: 'SEC1',
      batch: '2026-12-29',
      custerName: '客户甲',
      lastPeriodBanlance: 88.88,
      riskClass: 'B',
      department: '金融市场部',
      isSubmit: '0',
    },
  ],
  total: 1,
  pageNo: 1,
  pageSize: 20,
  hasMore: false,
};

const THREELIST_BATCHES = [
  { batch: '2026-12-29', isValid: '1' },
  { batch: '2026-12-30', isValid: '0' },
];

const THREELIST_LOGS = [
  {
    secId: '0',
    customerId: 'C1',
    riskType: '0',
    commentMsg: '历史三单日志',
    commentTime: '2026-12-29T10:00:00',
    warnLevel: 'HIGH',
  },
];

function baseHandler(call: ApiCall): unknown | Response {
  if (call.path.startsWith('/api/v1/platform/preferences/table-sort/')) {
    if (call.method === 'PUT') {
      return { userId: 'u1', tableId: 't', columns: call.body?.columns, configured: true };
    }
    return { userId: 'u1', tableId: 't', columns: null, configured: false };
  }
  if (call.path.startsWith('/api/v1/platform/dicts/')) {
    return [];
  }
  // monitoring runtime
  if (call.path === '/api/v1/monitoring/runtime/overview/summary') {
    return OVERVIEW_SUMMARY;
  }
  if (call.path === '/api/v1/monitoring/runtime/overview/trend') {
    return OVERVIEW_TREND;
  }
  if (call.path === '/api/v1/monitoring/runtime/analysis/results') {
    return ANALYSIS_RESULTS;
  }
  if (call.path === '/api/v1/monitoring/runtime/analysis/results/IND01/details') {
    return ANALYSIS_DETAILS;
  }
  if (call.path === '/api/v1/monitoring/runtime/rectifications' && call.method === 'GET') {
    return RECTIFICATIONS;
  }
  if (call.path === '/api/v1/monitoring/runtime/rectifications/R1' && call.method === 'GET') {
    return RECTIFY_DETAIL;
  }
  if (call.path === '/api/v1/monitoring/runtime/rectifications/R1/details' && call.method === 'POST') {
    return RECTIFY_DETAIL;
  }
  if (call.path === '/api/v1/monitoring/runtime/logs') {
    return MONITOR_LOGS;
  }
  // monitoring config
  if (call.path === '/api/v1/monitoring/config/indicators' && call.method === 'GET') {
    return INDICATORS;
  }
  if (call.path === '/api/v1/monitoring/config/indicators' && call.method === 'POST') {
    return { ...INDICATORS[0], ...call.body };
  }
  if (call.path === '/api/v1/monitoring/config/indicators/IND01' && call.method === 'PUT') {
    return { ...INDICATORS[0], ...call.body };
  }
  if (call.path === '/api/v1/monitoring/config/indicators/params') {
    if (call.method === 'PUT') {
      return { ...call.body };
    }
    return PARAMS;
  }
  if (call.path === '/api/v1/monitoring/config/portfolio-indicators') {
    if (call.method === 'POST') {
      return { ...call.body };
    }
    return PORTFOLIO_INDICATORS;
  }
  if (call.path === '/api/v1/monitoring/config/packages') {
    return [{ ptlBagId: 'BAG_1', ptlBagName: '产品包A' }];
  }
  if (call.path === '/api/v1/monitoring/config/specific-assets') {
    if (call.method === 'POST') {
      return { ...call.body };
    }
    return SPECIFIC_ASSETS;
  }
  // fivelevel
  if (call.path === '/api/v1/fivelevel/classifications' && call.method === 'GET') {
    return FIVELEVEL_ROWS;
  }
  if (call.path === '/api/v1/fivelevel/classifications/SEC_F1/confirm' && call.method === 'POST') {
    return { ...FIVELEVEL_ROWS.items[0], ...call.body };
  }
  if (call.path === '/api/v1/fivelevel/classifications/batch-confirm' && call.method === 'POST') {
    return { confirmedCount: call.body?.items?.length ?? 0, batchDate: call.body?.batchDate };
  }
  if (call.path === '/api/v1/fivelevel/classifications/history') {
    return FIVELEVEL_HISTORY;
  }
  if (call.path === '/api/v1/fivelevel/logs') {
    if (call.method === 'POST') {
      return { ...call.body, commentTime: '2026-12-29T12:00:00' };
    }
    return FIVELEVEL_LOGS;
  }
  if (call.path === '/api/v1/fivelevel/exports' && call.method === 'POST') {
    return { taskId: 'flf-001', state: 'QUEUED', totalRows: 1 };
  }
  // threelist
  if (call.path === '/api/v1/threelist/summary' && call.method === 'GET') {
    return THREELIST_SUMMARY;
  }
  if (call.path === '/api/v1/threelist/items' && call.method === 'GET') {
    return THREELIST_ITEMS;
  }
  if (call.path === '/api/v1/threelist/batches' && call.method === 'GET') {
    return THREELIST_BATCHES;
  }
  if (
    call.path.startsWith('/api/v1/threelist/batches/') &&
    call.path.endsWith('/activate') &&
    call.method === 'POST'
  ) {
    return { batch: '2026-12-30', isValid: '1' };
  }
  if (call.path === '/api/v1/threelist/risk-logs') {
    if (call.method === 'POST') {
      return { ...call.body, commentTime: '2026-12-29T12:00:00' };
    }
    return THREELIST_LOGS;
  }
  if (call.path === '/api/v1/threelist/exports' && call.method === 'POST') {
    return { taskId: 'thl-001', state: 'QUEUED', totalRows: 1 };
  }
  return new Error(`unexpected call ${call.method} ${call.path}`);
}

beforeEach(() => {
  localStorage.clear();
  authStore.resetSession();
  resetPortalRoutes();
  resetExtensions();
  setPermissions([]);
  enableModules(['platform-core', 'monitoring', 'fivelevel', 'threelist', 'integration']);
});

afterEach(() => {
  authStore.resetSession();
  resetPortalRoutes();
  resetExtensions();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('five core monitoring workspaces (T3B-5-01)', () => {
  it('renders all five pages with filter, pagination, trend chart, batch confirm modal and theme switch', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const calls = installBackend((call) => baseHandler(call));

    // 1) MonitoringOverviewPage
    const overview = mount(MonitoringOverviewPage, {
      global: {
        stubs: {
          FinanceChart: {
            name: 'FinanceChart',
            template: '<div data-testid="finance-chart-stub"></div>',
          },
        },
      },
    });
    await flushPromises();
    await nextTick();
    expect(overview.find('[data-testid="monitoring-overview-page"]').exists()).toBe(true);
    expect(overview.find('[data-testid="kpi-total"]').text()).toContain('320');
    expect(overview.find('[data-testid="kpi-warning"]').text()).toContain('12');
    expect(overview.find('[data-testid="kpi-violation"]').text()).toContain('3');
    expect(overview.find('[data-testid="monitoring-trend-chart"]').exists()).toBe(true);
    expect(overview.find('[data-testid="monitoring-distribution-chart"]').exists()).toBe(true);
    expect(calls.some((call) => call.path === '/api/v1/monitoring/runtime/overview/trend')).toBe(true);
    expect(overview.find('.fin-table').attributes('data-row-count')).toBe('1');

    await overview.find('[data-testid="monitoring-keyword"]').setValue('IND01');
    await overview.find('[data-testid="query-filter-search"]').trigger('click');
    await flushPromises();
    expect(
      calls.filter((call) => call.path === '/api/v1/monitoring/runtime/analysis/results').at(-1)
        ?.query.get('keyword'),
    ).toBe('IND01');
    await overview.find('[data-testid="monitoring-next-page"]').trigger('click');
    await flushPromises();
    expect(
      calls.filter((call) => call.path === '/api/v1/monitoring/runtime/analysis/results').at(-1)
        ?.query.get('page'),
    ).toBe('2');

    await overview.find('[data-testid="monitoring-drilldown-P1-IND01"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(overview.find('[data-testid="monitoring-drilldown-drawer"]').exists()).toBe(true);
    expect(overview.find('[data-testid="monitoring-drilldown-table"]').text()).toContain('资产A');

    const beforeTheme = document.documentElement.dataset.theme;
    await overview.find('[data-testid="monitoring-toggle-theme"]').trigger('click');
    await nextTick();
    expect(document.documentElement.dataset.theme).not.toBe(beforeTheme);
    overview.unmount();

    // 2) IndicatorConfigPage
    const indicatorPage = mount(IndicatorConfigPage);
    await flushPromises();
    await nextTick();
    expect(indicatorPage.find('[data-testid="indicator-config-page"]').text()).toContain('流动性比例');
    await indicatorPage.find('[data-testid="indicator-keyword"]').setValue('LIQ');
    await indicatorPage.find('[data-testid="query-filter-search"]').trigger('click');
    await flushPromises();
    expect(
      calls.filter((call) => call.path === '/api/v1/monitoring/config/indicators').at(-1)
        ?.query.get('keyword'),
    ).toBe('LIQ');

    await indicatorPage.find('[data-testid="indicator-create-button"]').trigger('click');
    await nextTick();
    await indicatorPage.find('[data-testid="indicator-form-indId"]').setValue('IND_NEW');
    await indicatorPage.find('[data-testid="indicator-form-indName"]').setValue('新增指标');
    await indicatorPage.find('[data-testid="indicator-form-expr"]').setValue('A / B');
    await indicatorPage.find('[data-testid="save-indicator-button"]').trigger('click');
    await flushPromises();
    expect(
      calls.find(
        (call) =>
          call.path === '/api/v1/monitoring/config/indicators' && call.method === 'POST',
      )?.body.indId,
    ).toBe('IND_NEW');

    await indicatorPage.find('[data-testid="tab-indicator-params"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(indicatorPage.find('[data-testid="params-table"]').text()).toContain('PARA_RATIO');
    await indicatorPage.find('[data-testid="tab-portfolio-binding"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(indicatorPage.find('[data-testid="portfolio-indicators-table"]').text()).toContain('PTL_M1');
    await indicatorPage.find('[data-testid="tab-specific-assets"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(indicatorPage.find('[data-testid="specific-assets-table"]').text()).toContain('SPA_1');
    indicatorPage.unmount();

    // 3) RectifyAndLogPage
    const rectifyPage = mount(RectifyAndLogPage);
    await flushPromises();
    await nextTick();
    expect(rectifyPage.find('[data-testid="rectify-log-page"]').text()).toContain('年度整改');
    await rectifyPage.find('[data-testid="view-rectify-R1"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(rectifyPage.find('[data-testid="rectify-detail-drawer"]').exists()).toBe(true);
    expect(rectifyPage.find('[data-testid="rectify-detail-table"]').text()).toContain('问题描述A');
    await rectifyPage.find('[data-testid="rectify-detail-issueText"]').setValue('新增问题');
    await rectifyPage.find('[data-testid="submit-rectify-detail"]').trigger('click');
    await flushPromises();
    expect(
      calls.find(
        (call) =>
          call.path === '/api/v1/monitoring/runtime/rectifications/R1/details' &&
          call.method === 'POST',
      )?.body.issueText,
    ).toBe('新增问题');
    await rectifyPage.find('[data-testid="close-rectify-detail"]').trigger('click');
    await rectifyPage.find('[data-testid="tab-monitor-logs"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(rectifyPage.find('[data-testid="rectify-log-page"]').text()).toContain('日志内容A');
    rectifyPage.unmount();

    // 4) FiveLevelWorkbenchPage
    const fiveLevelPage = mount(FiveLevelWorkbenchPage);
    await flushPromises();
    await nextTick();
    expect(fiveLevelPage.find('[data-testid="fivelevel-workbench-page"]').text()).toContain('国债2401');
    await fiveLevelPage.find('[data-testid="open-fivelevel-history-drawer"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(fiveLevelPage.find('[data-testid="fivelevel-history-drawer"]').text()).toContain('20261228');
    await fiveLevelPage.find('[data-testid="close-fivelevel-history-drawer"]').trigger('click');
    await fiveLevelPage.find('[data-testid="fivelevel-fundSource"]').setValue('FUND_A');
    await fiveLevelPage.find('[data-testid="query-filter-search"]').trigger('click');
    await flushPromises();
    expect(
      calls.filter((call) => call.path === '/api/v1/fivelevel/classifications').at(-1)
        ?.query.get('fundSource'),
    ).toBe('FUND_A');

    await fiveLevelPage.find('[data-testid="confirm-fivelevel-SEC_F1"]').trigger('click');
    await nextTick();
    expect(fiveLevelPage.find('[data-testid="fivelevel-confirm-modal"]').exists()).toBe(true);
    await fiveLevelPage.find('[data-testid="single-confirm-res"]').setValue('4');
    await fiveLevelPage.find('[data-testid="submit-single-confirm"]').trigger('click');
    await flushPromises();
    expect(
      calls.find(
        (call) =>
          call.path === '/api/v1/fivelevel/classifications/SEC_F1/confirm' &&
          call.method === 'POST',
      )?.body.periodReviewRes,
    ).toBe('4');

    await fiveLevelPage.find('[data-testid="open-batch-confirm-dialog"]').trigger('click');
    await nextTick();
    expect(fiveLevelPage.find('[data-testid="fivelevel-batch-confirm-modal"]').exists()).toBe(true);
    await fiveLevelPage.find('[data-testid="batch-confirm-res-SEC_F1"]').setValue('5');
    await fiveLevelPage.find('[data-testid="batch-confirm-date"]').setValue('2026-12-30');
    await fiveLevelPage.find('[data-testid="submit-batch-confirm"]').trigger('click');
    await flushPromises();
    const batchCall = calls.find(
      (call) =>
        call.path === '/api/v1/fivelevel/classifications/batch-confirm' &&
        call.method === 'POST',
    );
    expect(batchCall?.body.batchDate).toBe('2026-12-30');
    expect(batchCall?.body.items[0]).toMatchObject({ secId: 'SEC_F1', periodReviewRes: '5' });

    await fiveLevelPage.find('[data-testid="open-fivelevel-log-drawer"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(fiveLevelPage.find('[data-testid="fivelevel-log-drawer"]').exists()).toBe(true);
    await fiveLevelPage.find('[data-testid="fivelevel-log-secId"]').setValue('SEC_F1');
    await fiveLevelPage.find('[data-testid="fivelevel-log-comment"]').setValue('风险点评');
    await fiveLevelPage.find('[data-testid="submit-fivelevel-log"]').trigger('click');
    await flushPromises();
    expect(
      calls.find(
        (call) => call.path === '/api/v1/fivelevel/logs' && call.method === 'POST',
      )?.body,
    ).toMatchObject({ secId: 'SEC_F1', commentMsg: '风险点评' });
    await fiveLevelPage.find('[data-testid="fivelevel-export-button"]').trigger('click');
    await flushPromises();
    expect(fiveLevelPage.find('[data-testid="fivelevel-export-notice"]').text()).toContain('flf-001');
    fiveLevelPage.unmount();

    // 5) ThreeListPage
    const threeListPage = mount(ThreeListPage);
    await flushPromises();
    await nextTick();
    expect(threeListPage.find('[data-testid="threelist-page"]').text()).toContain('客户甲');
    expect(threeListPage.find('[data-testid="threelist-active-batch"]').text()).toContain('2026-12-29');
    await threeListPage.find('[data-testid="threelist-customerId"]').setValue('C1');
    await threeListPage.find('[data-testid="query-filter-search"]').trigger('click');
    await flushPromises();
    expect(
      calls.filter((call) => call.path === '/api/v1/threelist/summary').at(-1)?.query.get('customerId'),
    ).toBe('C1');
    await threeListPage.find('[data-testid="threelist-summary-next"]').trigger('click');
    await flushPromises();
    expect(
      calls.filter((call) => call.path === '/api/v1/threelist/summary').at(-1)?.query.get('page'),
    ).toBe('2');

    await threeListPage.find('[data-testid="tab-threelist-items"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(threeListPage.find('[data-testid="threelist-items-table"]').text()).toContain('88.88');

    await threeListPage
      .find('[data-testid="threelist-batch-select"]')
      .setValue('2026-12-30');
    await threeListPage.find('[data-testid="activate-batch-button"]').trigger('click');
    await flushPromises();
    expect(
      calls.some(
        (call) =>
          call.path === '/api/v1/threelist/batches/2026-12-30/activate' && call.method === 'POST',
      ),
    ).toBe(true);

    await threeListPage.find('[data-testid="open-threelist-log-drawer"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(threeListPage.find('[data-testid="threelist-log-drawer"]').exists()).toBe(true);
    await threeListPage.find('[data-testid="threelist-log-customerId"]').setValue('C1');
    await threeListPage.find('[data-testid="threelist-log-comment"]').setValue('三单点评');
    await threeListPage.find('[data-testid="submit-threelist-risk-log"]').trigger('click');
    await flushPromises();
    expect(
      calls.find(
        (call) => call.path === '/api/v1/threelist/risk-logs' && call.method === 'POST',
      )?.body,
    ).toMatchObject({ riskType: '0', customerId: 'C1', commentMsg: '三单点评' });

    await threeListPage.find('[data-testid="import-export-export-button"]').trigger('click');
    await flushPromises();
    await nextTick();
    const exportNotice = threeListPage.find('[data-testid="async-export-notice"]');
    expect(exportNotice.exists()).toBe(true);
    expect(exportNotice.text()).toContain('下载中心');
    expect(exportNotice.text()).toContain('thl-001');
    expect(
      calls.find((call) => call.path === '/api/v1/threelist/exports' && call.method === 'POST')?.body
        .type,
    ).toBe('items');
    threeListPage.unmount();

    expect(errorSpy).not.toHaveBeenCalled();
  });
});

describe('monitoring slice capability toggle (T3B-5-02)', () => {
  it('hides fivelevel/threelist menus and denies direct access when only monitoring capability is enabled', async () => {
    const profile = {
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
        'monitoring:overview:view',
        'monitoring:config:view',
        'monitoring:rectify:view',
        'fivelevel:view',
        'threelist:view',
      ],
      menus: [],
    };
    installBackend((call) => {
      if (call.path === '/api/v1/platform/profile') {
        return profile;
      }
      if (call.path === '/api/v1/platform/capabilities') {
        return {
          modules: capabilities([
            { moduleId: 'platform-core' },
            { moduleId: 'monitoring', enabled: true },
          ]),
          total: 2,
        };
      }
      return baseHandler(call);
    });
    httpClient.setTokens({ accessToken: 'admin-token' });

    const router = createPortalRouter({ history: createMemoryHistory() });
    await router.push('/home');
    await router.isReady();
    await flushPromises();

    const monitoringGroup = portalMenuGroups.value.find((group) => group.key === 'monitoring');
    expect(monitoringGroup?.children.map((leaf) => leaf.path)).toEqual([
      '/monitoring/overview',
      '/monitoring/indicators',
      '/monitoring/rectifications',
    ]);
    expect(portalMenuGroups.value.some((group) => group.key === 'fivelevel')).toBe(false);
    expect(portalMenuGroups.value.some((group) => group.key === 'threelist')).toBe(false);

    const paths = router.getRoutes().map((route) => route.path);
    expect(paths).toContain('/monitoring/overview');
    expect(paths).toContain('/monitoring/indicators');
    expect(paths).toContain('/monitoring/rectifications');
    expect(paths).not.toContain('/fivelevel/workbench');
    expect(paths).not.toContain('/threelist/overview');

    await router.push('/fivelevel/workbench');
    expect(router.currentRoute.value.path).toBe('/403');
    await router.push('/threelist/overview');
    expect(router.currentRoute.value.path).toBe('/403');
    await router.push('/monitoring/overview');
    expect(router.currentRoute.value.path).toBe('/monitoring/overview');
  });
});
