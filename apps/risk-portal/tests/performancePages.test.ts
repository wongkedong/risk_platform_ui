import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { httpClient, setPermissions } from '@risk-platform/shared-ui';
import WinRateAnalysisPage from '../src/pages/performance/WinRateAnalysisPage.vue';
import AttributionPage from '../src/pages/performance/AttributionPage.vue';
import CompetitionGroupPage from '../src/pages/performance/CompetitionGroupPage.vue';
import PortfolioReportPage from '../src/pages/performance/PortfolioReportPage.vue';
import {
  sanitizeReportHtml,
  toSafePreviewText,
} from '../src/api/performanceApi';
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
    'performance:winrate:view',
    'performance:attribution:view',
    'performance:group:view',
    'performance:report:view',
  ],
  menus: [],
};

const WINRATE_SUMMARY = [
  {
    portId: 'DEMO_PTL_001',
    bizDate: '2026-12-30',
    portReturn1M: 0.0123,
    winRate1M: 0.61,
    nav: 1.08,
    sharpe1M: 1.15,
    maxDrawdown1M: 0.05,
  },
];

const WINRATE_TIMESERIES = [
  { validDate: '2026-12-29', nav: 1.07, portReturn1D: 0.0012, maxDrawdown1M: 0.049 },
  { validDate: '2026-12-30', nav: 1.08, portReturn1D: 0.0015, maxDrawdown1M: 0.05 },
];

const WINRATE_METRICS = {
  items: [
    {
      portId: 'DEMO_PTL_001',
      validDate: '2026-12-30',
      portReturn1M: 0.0123,
      winRate1M: 0.61,
      winRate3M: 0.63,
      winRate12M: 0.67,
      winRateTic: 0.74,
      sharpe1M: 1.15,
      semivar1M: 0.0011,
      maxDrawdown1M: 0.05,
    },
  ],
  total: 45,
  pageNo: 1,
  pageSize: 20,
  hasMore: true,
};

const BRINSON_DATA = {
  portId: 'DEMO_PTL_001',
  portfolio: [
    {
      portId: 'DEMO_PTL_001',
      portName: '演示稳健配置组合',
      benchmarkName: '演示基准一',
      portReturn: 0.052,
      benchmarkReturn: 0.0377,
      alphaReturn: 0.0143,
      arReturn: 0.008,
      srReturn: 0.0045,
      crossReturn: 0.0018,
    },
  ],
  sector: [
    {
      sectorId: 'S1',
      sectorName: '金融业',
      sectorPortW: 0.5,
      sectorBenchmarkW: 0.4,
      alphaReturn: 0.012,
      arReturn: 0.006,
      srReturn: 0.0035,
      carinoRatio: 0.77,
    },
  ],
  models: { cl: [], hm: [], tm: [] },
};

const CAMPISI_DATA = {
  portId: 'DEMO_PTL_001',
  portfolio: [
    {
      portId: 'DEMO_PTL_001',
      portName: '演示稳健配置组合',
      intIncome: 1.2,
      pxXy: 2.1,
      jgslXy: 0.6,
      zbld: 3.2,
      gzqxXy: 1.6,
      lcXy: 2.1,
      totalIncome: 12.9,
      totalRevenuePer: 0.129,
    },
  ],
  items: [],
};

const CONTRIBUTION_DATA = {
  portId: 'DEMO_PTL_001',
  assetAllocation: [
    {
      portId: 'DEMO_PTL_001',
      validDate: '2026-12-30',
      totalAssetRatioZq: 0.5,
      totalAssetRatioGmjj: 0.1,
      totalAssetRatioQyltz: 0.2,
    },
  ],
  contribution: [
    {
      portId: 'DEMO_PTL_001',
      validDate: '2026-12-30',
      conReturnPort: 0.02,
      conReturnLlz: 0.004,
      conReturnGmjj: 0.002,
      conReturnPtg: 0.001,
      conReturnQt: 0.001,
    },
  ],
};

const INITIAL_MAPPINGS = [
  {
    fcType: '利率债',
    level1ModuleCode: 'L1_RATE',
    level2SectionName: '国债',
    rateClass: 'AAA',
    decisionRules: 'RULE_DEMO_001',
    yieldName: '中债国债收益率曲线',
    yieldCode: 'YC_GOV_AAA',
  },
];

const COMPETITION_GROUPS = {
  items: [
    {
      groupId: 'GRP_DEMO_001',
      groupName: '演示同业一组',
      validDate: '2026-12-30',
      return1M: 0.0125,
      sharpeMedian1M: 1.25,
      calmarMedian1M: 0.8,
    },
    {
      groupId: 'GRP_DEMO_002',
      groupName: '演示同业二组',
      validDate: '2026-12-30',
      return1M: 0.0105,
      sharpeMedian1M: 1.12,
      calmarMedian1M: 0.72,
    },
  ],
  total: 2,
  pageNo: 1,
  pageSize: 20,
  hasMore: false,
};

const GROUP_FUNDS: Record<string, Array<Record<string, unknown>>> = {
  GRP_DEMO_001: [
    {
      secId: 'DEMO_PTL_001',
      secName: '演示稳健配置组合',
      portfolioName: '演示稳健配置组合',
      return1M: 0.0123,
      sharp1M: 0.95,
      karma1M: 1.1,
    },
  ],
  GRP_DEMO_002: [
    {
      secId: 'DEMO_PTL_003',
      secName: '演示成长权益组合',
      portfolioName: '演示成长权益组合',
      return1M: 0.014,
      sharp1M: 1.02,
      karma1M: 1.2,
    },
  ],
};

const COMPETITION_RANKS = {
  items: [
    {
      portId: 'DEMO_PTL_001',
      portName: '演示稳健配置组合',
      portfolioName: '演示稳健配置组合',
      rank: 1,
      rankScore: 88.5,
      staticRank: 2,
      startDate: '2026-12-01T00:00:00',
      endDate: '2026-12-30T23:59:59',
    },
  ],
  total: 1,
  pageNo: 1,
  pageSize: 20,
  hasMore: false,
};

const INITIAL_SCALE_CONFIGS = [
  {
    id: 41,
    userId: 'padmin',
    configName: '演示规模分档-产品规模',
    intervalType: '左开右闭',
    thresholds: ['100', '500', '1000'],
    bucketingResult: ['≤100', '100-500', '500-1000', '>1000'],
  },
];

const REPORT_PANELS = [
  {
    panelId: 'DEMO_PANEL_001',
    panelName: '演示组合绩效报告面板',
    panelType: '01',
    panelClassify: '02',
    relateId: 'DEMO_HIS_001',
    content: '<p>安全面板内容</p>',
    createUser: 'padmin',
    createTime: '2026-12-30T09:00:00',
  },
];

const REPORT_HISTORIES = [
  {
    reportId: 'DEMO_HIS_001',
    panelId: 'DEMO_PANEL_001',
    reportName: '2026年度组合绩效报告快照',
    remark: '演示历史快照一',
    content: '<p>演示快照正文</p>',
    createUser: 'padmin',
    createTime: '2026-12-30T09:00:00',
  },
  {
    reportId: 'DEMO_HIS_XSS',
    panelId: 'DEMO_PANEL_001',
    reportName: 'XSS 模拟报告',
    remark: '安全测试',
    content:
      '<script>alert("xss")</script><img src=x onerror=alert(2)><p>安全报告内容</p>',
    createUser: 'padmin',
    createTime: '2026-12-30T09:00:00',
  },
];

const REPORT_TEMPLATES = [
  {
    id: 'DEMO_TPL_001',
    templateName: '演示季报模板',
    templateType: 'REPORT',
    templatePurpose: 'QUARTERLY',
    version: 1,
    tmCreater: 'padmin',
    tmCreateTime: '2026-12-30 09:00:00',
  },
];

const REPORT_CARDS = [
  { cardId: 'CARD_DEMO_001', cardName: '演示净值走势卡片', cardType1: 'CHART' },
];

const INITIAL_COMMENTS = [
  {
    seqNo: 'CMT_DEMO_001',
    reportId: 'DEMO_HIS_001',
    cardId: 'CARD_DEMO_001',
    cardProp: 'panel-1-card-1',
    comment: '演示评论：结论清晰',
    createUser: 'padmin',
    createTime: '2026-12-30T09:00:00',
  },
];

function createBaseHandler() {
  const mappingStore = [...INITIAL_MAPPINGS];
  const scaleStore = [...INITIAL_SCALE_CONFIGS];
  const commentStore = [...INITIAL_COMMENTS];
  return (call: ApiCall): unknown | Response => {
    if (call.path.startsWith('/api/v1/platform/preferences/table-sort/')) {
      if (call.method === 'PUT') {
        return { userId: 'alice', tableId: 't', columns: call.body?.columns, configured: true };
      }
      return { userId: 'alice', tableId: 't', columns: null, configured: false };
    }
    if (call.path.startsWith('/api/v1/platform/dicts/')) {
      return [];
    }
    // scale config
    if (call.path === '/api/v1/performance/scale-configs') {
      if (call.method === 'POST') {
        const created = { id: 99, ...call.body };
        scaleStore.push(created);
        return created;
      }
      return scaleStore;
    }
    if (
      call.path.startsWith('/api/v1/performance/scale-configs/') &&
      call.method === 'DELETE'
    ) {
      const id = Number(call.path.split('/').pop());
      const index = scaleStore.findIndex((item) => item.id === id);
      if (index >= 0) {
        scaleStore.splice(index, 1);
      }
      return { id, deleted: true };
    }
    // competition group
    if (call.path === '/api/v1/performance/competition-groups') {
      return COMPETITION_GROUPS;
    }
    if (
      call.path.startsWith('/api/v1/performance/competition-groups/') &&
      call.path.endsWith('/funds')
    ) {
      const groupId = call.path.split('/')[5];
      return GROUP_FUNDS[groupId] ?? [];
    }
    if (call.path === '/api/v1/performance/competition-groups/ranks') {
      return COMPETITION_RANKS;
    }
    // win rate
    if (call.path === '/api/v1/performance/winrate/summary') {
      return WINRATE_SUMMARY;
    }
    if (call.path === '/api/v1/performance/winrate/timeseries') {
      return WINRATE_TIMESERIES;
    }
    if (call.path === '/api/v1/performance/winrate/metrics') {
      const page = Number(call.query.get('page') ?? 1);
      return { ...WINRATE_METRICS, pageNo: page };
    }
    // attribution
    if (call.path === '/api/v1/performance/attribution/brinson') {
      return BRINSON_DATA;
    }
    if (call.path === '/api/v1/performance/attribution/campisi') {
      return CAMPISI_DATA;
    }
    if (call.path === '/api/v1/performance/attribution/contributions') {
      return CONTRIBUTION_DATA;
    }
    if (call.path === '/api/v1/performance/attribution/campisi-mappings') {
      if (call.method === 'POST') {
        const created = { ...call.body };
        mappingStore.push(created);
        return created;
      }
      return mappingStore;
    }
    if (
      call.path.startsWith('/api/v1/performance/attribution/campisi-mappings/') &&
      call.method === 'DELETE'
    ) {
      const decisionRules = decodeURIComponent(call.path.split('/').pop() ?? '');
      const index = mappingStore.findIndex((item) => item.decisionRules === decisionRules);
      if (index >= 0) {
        mappingStore.splice(index, 1);
      }
      return { decisionRules, deleted: true };
    }
    if (call.path === '/api/v1/performance/attribution/recalculate' && call.method === 'POST') {
      return { taskId: 'recalc-001', state: 'QUEUED', taskType: 'ATTRIBUTION_RECALC' };
    }
    // report
    if (call.path === '/api/v1/performance/reports/panels') {
      return REPORT_PANELS;
    }
    if (call.path === '/api/v1/performance/reports/histories') {
      return REPORT_HISTORIES;
    }
    if (call.path === '/api/v1/performance/reports/templates') {
      return REPORT_TEMPLATES;
    }
    if (call.path === '/api/v1/performance/reports/cards') {
      return REPORT_CARDS;
    }
    if (
      call.path.startsWith('/api/v1/performance/reports/cards/') &&
      call.path.endsWith('/comments')
    ) {
      if (call.method === 'POST') {
        const created = {
          seqNo: 'CMT_NEW_001',
          reportId: call.body?.reportId,
          cardId: 'CARD_DEMO_001',
          cardProp: call.body?.cardProp,
          comment: call.body?.comment,
          createUser: 'alice',
          createTime: '2026-12-30T10:00:00',
        };
        commentStore.push(created);
        return created;
      }
      return commentStore;
    }
    if (call.path === '/api/v1/performance/reports/exports' && call.method === 'POST') {
      return { taskId: 'rpt-001', state: 'QUEUED', taskType: 'REPORT_EXPORT' };
    }
    return new Error(`unexpected call ${call.method} ${call.path}`);
  };
}

beforeEach(() => {
  localStorage.clear();
  authStore.resetSession();
  resetPortalRoutes();
  resetExtensions();
  setPermissions([]);
  enableModules(['platform-core', 'performance', 'integration']);
});

afterEach(() => {
  authStore.resetSession();
  resetPortalRoutes();
  resetExtensions();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('four core performance pages (T3C-5-01 / T3C-5-03)', () => {
  it('renders win-rate, attribution, competition group and portfolio report pages with mock API interactions', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const calls = installBackend(createBaseHandler());

    // 1) WinRateAnalysisPage
    const winRate = mount(WinRateAnalysisPage, {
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
    expect(winRate.find('[data-testid="winrate-analysis-page"]').exists()).toBe(true);
    expect(winRate.find('[data-testid="winrate-kpi-return1m"]').text()).toContain('0.0123');
    expect(winRate.find('[data-testid="winrate-kpi-winrate1m"]').text()).toContain('0.61');
    expect(winRate.find('[data-testid="winrate-trend-chart"]').exists()).toBe(true);
    expect(winRate.find('[data-testid="winrate-trend-chart"]').findComponent({ name: 'FinanceChart' }).exists()).toBe(true);
    expect(winRate.find('[data-testid="winrate-metrics-table"]').text()).toContain('0.0123');

    await winRate.find('[data-testid="winrate-port-id"]').setValue('DEMO_PTL_002');
    await winRate.find('[data-testid="query-filter-search"]').trigger('click');
    await flushPromises();
    const summaryCall = calls
      .filter((call) => call.path === '/api/v1/performance/winrate/summary')
      .at(-1);
    expect(summaryCall?.query.get('portIds')).toBe('DEMO_PTL_002');
    await winRate.find('[data-testid="winrate-next-page"]').trigger('click');
    await flushPromises();
    expect(
      calls.filter((call) => call.path === '/api/v1/performance/winrate/metrics').at(-1)?.query.get('page'),
    ).toBe('2');
    winRate.unmount();

    // 2) AttributionPage
    const attribution = mount(AttributionPage, {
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
    expect(attribution.find('[data-testid="attribution-page"]').exists()).toBe(true);
    expect(attribution.find('[data-testid="attribution-brinson-table"]').text()).toContain('0.0143');
    expect(attribution.find('[data-testid="attribution-brinson-chart"]').findComponent({ name: 'FinanceChart' }).exists()).toBe(true);

    await attribution.find('[data-testid="tab-attribution-campisi"]').trigger('click');
    await nextTick();
    expect(attribution.find('[data-testid="attribution-campisi-table"]').text()).toContain('12.9');
    await attribution.find('[data-testid="tab-attribution-contribution"]').trigger('click');
    await nextTick();
    expect(attribution.find('[data-testid="attribution-contribution-table"]').text()).toContain('0.02');

    await attribution.find('[data-testid="open-campisi-mapping-drawer"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(attribution.find('[data-testid="campisi-mapping-drawer"]').exists()).toBe(true);
    expect(attribution.find('[data-testid="campisi-mapping-list"]').text()).toContain('RULE_DEMO_001');
    await attribution.find('[data-testid="campisi-mapping-decisionRules"]').setValue('RULE_NEW');
    await attribution.find('[data-testid="campisi-mapping-fcType"]').setValue('信用债');
    await attribution.find('[data-testid="campisi-mapping-rateClass"]').setValue('AA');
    await attribution.find('[data-testid="campisi-mapping-yieldName"]').setValue('中债信用债曲线');
    await attribution.find('[data-testid="campisi-mapping-yieldCode"]').setValue('YC_CREDIT_AA');
    await attribution.find('[data-testid="save-campisi-mapping"]').trigger('click');
    await flushPromises();
    const mappingPost = calls.find(
      (call) =>
        call.path === '/api/v1/performance/attribution/campisi-mappings' && call.method === 'POST',
    );
    expect(mappingPost?.body).toMatchObject({
      decisionRules: 'RULE_NEW',
      fcType: '信用债',
      rateClass: 'AA',
      yieldName: '中债信用债曲线',
      yieldCode: 'YC_CREDIT_AA',
    });
    expect(attribution.find('[data-testid="campisi-mapping-list"]').text()).toContain('RULE_NEW');
    await attribution.find('[data-testid="delete-campisi-mapping-RULE_DEMO_001"]').trigger('click');
    await flushPromises();
    expect(
      calls.some(
        (call) =>
          call.path === '/api/v1/performance/attribution/campisi-mappings/RULE_DEMO_001' &&
          call.method === 'DELETE',
      ),
    ).toBe(true);
    await attribution.find('[data-testid="close-campisi-mapping"]').trigger('click');

    await attribution.find('[data-testid="attribution-recalculate-button"]').trigger('click');
    await flushPromises();
    expect(attribution.find('[data-testid="attribution-recalculate-notice"]').text()).toContain('recalc-001');
    expect(
      calls.find(
        (call) =>
          call.path === '/api/v1/performance/attribution/recalculate' && call.method === 'POST',
      )?.body.portId,
    ).toBe('DEMO_PTL_001');
    attribution.unmount();

    // 3) CompetitionGroupPage
    const group = mount(CompetitionGroupPage);
    await flushPromises();
    await nextTick();
    expect(group.find('[data-testid="competition-group-page"]').exists()).toBe(true);
    expect(group.find('[data-testid="competition-group-table"]').text()).toContain('演示同业一组');
    expect(group.find('[data-testid="competition-member-table"]').text()).toContain('DEMO_PTL_001');
    expect(group.find('[data-testid="competition-rank-table"]').text()).toContain('88.5');
    await group.find('[data-testid="view-group-members-GRP_DEMO_002"]').trigger('click');
    await flushPromises();
    expect(
      calls.some((call) => call.path === '/api/v1/performance/competition-groups/GRP_DEMO_002/funds'),
    ).toBe(true);
    expect(group.find('[data-testid="competition-member-table"]').text()).toContain('DEMO_PTL_003');

    await group.find('[data-testid="open-scale-config-drawer"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(group.find('[data-testid="scale-config-drawer"]').exists()).toBe(true);
    expect(group.find('[data-testid="scale-config-list"]').text()).toContain('演示规模分档-产品规模');
    await group.find('[data-testid="scale-config-name"]').setValue('新规模分档');
    await group.find('[data-testid="scale-config-thresholds"]').setValue('100,500');
    await group.find('[data-testid="scale-config-bucketing"]').setValue('≤100,100-500,>500');
    await group.find('[data-testid="save-scale-config"]').trigger('click');
    await flushPromises();
    const scalePost = calls.find(
      (call) => call.path === '/api/v1/performance/scale-configs' && call.method === 'POST',
    );
    expect(scalePost?.body).toMatchObject({
      configName: '新规模分档',
      thresholds: ['100', '500'],
      bucketingResult: ['≤100', '100-500', '>500'],
    });
    expect(group.find('[data-testid="scale-config-list"]').text()).toContain('新规模分档');
    await group.find('[data-testid="delete-scale-config-41"]').trigger('click');
    await flushPromises();
    expect(
      calls.some(
        (call) =>
          call.path === '/api/v1/performance/scale-configs/41' && call.method === 'DELETE',
      ),
    ).toBe(true);
    group.unmount();

    // 4) PortfolioReportPage
    const report = mount(PortfolioReportPage);
    await flushPromises();
    await nextTick();
    expect(report.find('[data-testid="portfolio-report-page"]').exists()).toBe(true);
    expect(report.find('[data-testid="report-panel-table"]').text()).toContain('演示组合绩效报告面板');
    expect(report.find('[data-testid="report-history-table"]').text()).toContain('2026年度组合绩效报告快照');
    expect(report.find('[data-testid="report-template-table"]').text()).toContain('演示季报模板');

    await report.find('[data-testid="preview-report-panel-DEMO_PANEL_001"]').trigger('click');
    await nextTick();
    expect(report.find('[data-testid="report-preview"]').exists()).toBe(true);
    expect(report.find('[data-testid="report-preview-text"]').text()).toContain('安全面板内容');

    await report.find('[data-testid="preview-report-history-DEMO_HIS_XSS"]').trigger('click');
    await nextTick();
    expect(report.find('[data-testid="report-preview-text"]').text()).toContain('安全报告内容');
    expect(report.find('[data-testid="report-preview-text"]').text()).not.toContain('alert');
    expect(report.find('[data-testid="report-preview"]').html()).not.toContain('<script');
    expect(attribution.find('[data-testid="attribution-page"]').html()).not.toContain('v-html');

    await report.find('[data-testid="open-report-comments-DEMO_HIS_001"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(report.find('[data-testid="report-comment-drawer"]').exists()).toBe(true);
    expect(report.find('[data-testid="report-comment-list"]').text()).toContain('演示评论：结论清晰');
    await report.find('[data-testid="report-comment-input"]').setValue('新增评论结论');
    await report.find('[data-testid="submit-report-comment"]').trigger('click');
    await flushPromises();
    const commentPost = calls.find(
      (call) =>
        call.path === '/api/v1/performance/reports/cards/CARD_DEMO_001/comments' &&
        call.method === 'POST',
    );
    expect(commentPost?.body).toMatchObject({
      reportId: 'DEMO_HIS_001',
      comment: '新增评论结论',
    });
    expect(report.find('[data-testid="report-comment-list"]').text()).toContain('新增评论结论');
    await report.find('[data-testid="close-report-comments"]').trigger('click');

    await report.find('[data-testid="import-export-export-button"]').trigger('click');
    await flushPromises();
    await nextTick();
    const exportNotice = report.find('[data-testid="async-export-notice"]');
    expect(exportNotice.exists()).toBe(true);
    expect(exportNotice.text()).toContain('下载中心');
    expect(exportNotice.text()).toContain('rpt-001');
    expect(
      calls.find(
        (call) => call.path === '/api/v1/performance/reports/exports' && call.method === 'POST',
      )?.body.exportType,
    ).toBe('REPORT');
    report.unmount();

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('sanitizes report HTML and never uses raw v-html in report preview page', () => {
    const raw =
      '<script>alert(1)</script><img src=x onerror=alert(2)><p>安全报告内容</p><a href="javascript:alert(3)">链接</a>';
    const sanitized = sanitizeReportHtml(raw);
    expect(sanitized).toContain('<p>安全报告内容</p>');
    expect(sanitized).not.toContain('<script');
    expect(sanitized).not.toContain('onerror');
    expect(sanitized).not.toContain('javascript:');
    const previewText = toSafePreviewText(raw);
    expect(previewText).toContain('安全报告内容');
    expect(previewText).not.toContain('alert');
    expect(sanitizeReportHtml('<iframe src="https://evil"></iframe><div>正常内容</div>')).toBe(
      '<div>正常内容</div>',
    );
    const source = readFileSync(
      resolve(process.cwd(), 'src/pages/performance/PortfolioReportPage.vue'),
      'utf8',
    );
    expect(source).not.toContain('v-html');
    expect(source).toContain('toSafePreviewText');
  });
});

describe('performance slice capability toggle (T3C-5-02)', () => {
  it('hides performance menus and redirects direct URL access to /403 when capability is absent', async () => {
    installBackend((call) => {
      if (call.path === '/api/v1/platform/profile') {
        return ADMIN_PROFILE;
      }
      if (call.path === '/api/v1/platform/capabilities') {
        return {
          modules: capabilities([{ moduleId: 'platform-core' }, { moduleId: 'performance', enabled: false }]),
          total: 2,
        };
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });
    httpClient.setTokens({ accessToken: 'admin-token' });

    const router = createPortalRouter({ history: createMemoryHistory() });
    await router.push('/home');
    await router.isReady();
    await flushPromises();

    expect(portalMenuGroups.value.some((group) => group.key === 'performance')).toBe(false);
    const paths = router.getRoutes().map((route) => route.path);
    expect(paths).not.toContain('/performance/winrate');
    expect(paths).not.toContain('/performance/attribution');
    expect(paths).not.toContain('/performance/competition-groups');
    expect(paths).not.toContain('/performance/reports');

    await router.push('/performance/reports');
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/403');
  });

  it('mounts four performance routes and menu group when capability and permissions match', async () => {
    installBackend((call) => {
      if (call.path === '/api/v1/platform/profile') {
        return ADMIN_PROFILE;
      }
      if (call.path === '/api/v1/platform/capabilities') {
        return {
          modules: capabilities([{ moduleId: 'platform-core' }, { moduleId: 'performance', enabled: true }]),
          total: 2,
        };
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });
    httpClient.setTokens({ accessToken: 'admin-token' });

    const router = createPortalRouter({ history: createMemoryHistory() });
    await router.push('/home');
    await router.isReady();
    await flushPromises();

    const performanceGroup = portalMenuGroups.value.find((group) => group.key === 'performance');
    expect(performanceGroup?.title).toBe('绩效分析');
    expect(performanceGroup?.children.map((leaf) => leaf.path)).toEqual([
      '/performance/winrate',
      '/performance/attribution',
      '/performance/competition-groups',
      '/performance/reports',
    ]);
    expect(performanceGroup?.children.map((leaf) => leaf.permission)).toEqual([
      'performance:winrate:view',
      'performance:attribution:view',
      'performance:group:view',
      'performance:report:view',
    ]);
    const paths = router.getRoutes().map((route) => route.path);
    expect(paths).toContain('/performance/winrate');
    expect(paths).toContain('/performance/attribution');
    expect(paths).toContain('/performance/competition-groups');
    expect(paths).toContain('/performance/reports');
  });
});

describe('Phase 3C README documentation (T3C-5-04)', () => {
  it('documents performance routes and permissions in UI README and toggle/tables/locks in backend README', () => {
    const uiReadme = readFileSync(resolve(process.cwd(), '../../README.md'), 'utf8');
    for (const expected of [
      '/performance/winrate',
      '/performance/attribution',
      '/performance/competition-groups',
      '/performance/reports',
      'performance:winrate:view',
      'performance:attribution:view',
      'performance:group:view',
      'performance:report:view',
      '5.4.1',
    ]) {
      expect(uiReadme).toContain(expected);
    }
    const backendReadmePath = resolve(
      process.cwd(),
      '../../../risk-platform-backend/README.md',
    );
    const backendReadme = readFileSync(backendReadmePath, 'utf8');
    for (const expected of [
      'features.performance.enabled',
      'FEATURES_PERFORMANCE_ENABLED',
      'MySQL 增量 10 张',
      'ClickHouse 增量 26 张',
      'SHARP_RTIO_THIS',
      'dwd_brinson_data',
      'ptl_portfolio',
      'tag_ptl_perform_dailysr0bcxmk',
    ]) {
      expect(backendReadme).toContain(expected);
    }
  });
});
