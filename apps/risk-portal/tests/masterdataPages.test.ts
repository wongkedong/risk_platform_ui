import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FinanceTable, httpClient, setPermissions } from '@risk-platform/shared-ui';
import PortfolioListPage from '../src/pages/masterdata/PortfolioListPage.vue';
import AssetListPage from '../src/pages/masterdata/AssetListPage.vue';
import ClassRulePage from '../src/pages/masterdata/ClassRulePage.vue';
import LabelSystemPage from '../src/pages/masterdata/LabelSystemPage.vue';
import BenchmarkCurvePage from '../src/pages/masterdata/BenchmarkCurvePage.vue';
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

const PORTFOLIOS = {
  items: [
    {
      portId: 'P1',
      portName: '稳健一号',
      portType: '专户',
      investType: '固收',
      ccy: 'CNY',
      riskLevel: 'PR2',
      managers: '张三',
      startDate: '2024-01-01',
      endDate: '2026-01-01',
      conBenchmark: '中债综合',
    },
    {
      portId: 'P2',
      portName: '进取二号',
      portType: '公募',
      investType: '权益',
      ccy: 'CNY',
      riskLevel: 'PR4',
      managers: '李四',
      startDate: '2024-03-01',
      endDate: '2028-03-01',
      conBenchmark: '沪深300',
    },
  ],
  total: 45,
  pageNo: 1,
  pageSize: 20,
  hasMore: true,
};

const ASSETS = {
  items: [
    {
      secId: 'S1',
      secName: '国债 2401',
      secType: 'BOND',
      ccy: 'CNY',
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

const CLASS_TREE = [
  {
    code: 'C1',
    parentCode: null,
    name: '固收分类',
    typeCode: 1,
    level: 1,
    orderNo: 1,
    active: true,
    children: [
      {
        code: 'C11',
        parentCode: 'C1',
        name: '利率债',
        typeCode: 1,
        level: 2,
        orderNo: 1,
        active: true,
        children: [],
      },
    ],
  },
];

const CLASS_RULES = {
  classCode: 'C1',
  rules: [
    {
      ruleCode: 'R1',
      classCode: 'C1',
      ruleType: 'FIELD',
      fieldCode: 'SEC_TYPE',
      mtdCode: 'EQ',
      ruleOrder: 1,
      ruleTitle: '标的方向',
      groupId: 'G1',
    },
  ],
  ruleLogic: '1',
  ruleMapedLogic: '1',
  sqlText: '',
  topClassCode: 'C1',
  btnClassCode: '',
  typeNames: '固收',
};

const LABELS = {
  items: [
    {
      labelId: 'L1',
      labelName: '低波',
      labelDesc: '低波动组合',
      labelType: 'CUSTOM',
      labelSourceTable: 'tag_label_info',
      dynamic: false,
      sortOrder: 1,
      dateDim: 'DAY',
    },
  ],
  total: 1,
  pageNo: 1,
  pageSize: 20,
  hasMore: false,
};

const SCHEMES = [
  {
    seqno: 'BS1',
    schemeName: '中债基准方案',
    classCode: 'C1',
    effectiveDate: '2026-01-01',
    effectFlag: true,
  },
];

const CURVES = [
  {
    curveId: 'CURVE1',
    curveName: '国债收益率曲线',
    curveVariety: '国债',
    effectFlag: 'E',
    remark: '测试曲线',
  },
];

const QUOTES = [
  { curveId: 'CURVE1', validDate: '2026-01-01', kPoint: 12, yield: 1.82, nPoint: 1 },
  { curveId: 'CURVE1', validDate: '2026-02-01', kPoint: 12, yield: 1.9, nPoint: 2 },
];

function baseHandler(call: ApiCall): unknown | Response {
  if (call.path.startsWith('/api/v1/platform/preferences/table-sort/')) {
    return { userId: 'u1', tableId: 't', columns: null, configured: false };
  }
  if (call.path === '/api/v1/md/portfolios' && call.method === 'GET') {
    return PORTFOLIOS;
  }
  if (call.path === '/api/v1/md/assets' && call.method === 'GET') {
    return ASSETS;
  }
  if (call.path === '/api/v1/md/assets/S1/redemptions' && call.method === 'GET') {
    return [{ seqNo: 'SEQ1', openType: 'OPEN', vdate: '2026-01-01' }];
  }
  if (call.path === '/api/v1/md/classes/tree') {
    return CLASS_TREE;
  }
  if (call.path === '/api/v1/md/classes/C1/rules') {
    return CLASS_RULES;
  }
  if (call.path === '/api/v1/md/labels' && call.method === 'GET') {
    return LABELS;
  }
  if (call.path === '/api/v1/md/benchmarks/schemes' && call.method === 'GET') {
    return SCHEMES;
  }
  if (call.path === '/api/v1/md/curves' && call.method === 'GET') {
    return CURVES;
  }
  if (call.path === '/api/v1/md/curves/CURVE1/quotes' && call.method === 'GET') {
    return QUOTES;
  }
  return new Error(`unexpected call ${call.method} ${call.path}`);
}

beforeEach(() => {
  localStorage.clear();
  authStore.resetSession();
  resetPortalRoutes();
  resetExtensions();
  setPermissions([]);
  enableModules(['platform-core', 'masterdata', 'integration']);
});

afterEach(() => {
  authStore.resetSession();
  resetPortalRoutes();
  resetExtensions();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('masterdata pages rendering and interactions (T3A-5-01)', () => {
  it('renders all five pages and supports filter, pagination, edit drawer and delete guard 61001', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const calls = installBackend((call) => {
      if (call.path === '/api/v1/md/portfolios/P1' && call.method === 'PUT') {
        return { ...PORTFOLIOS.items[0], ...call.body };
      }
      if (call.path === '/api/v1/md/portfolios/P1' && call.method === 'DELETE') {
        return mockResponse(null, 409, {
          code: '61001',
          message: '实体被下游引用，禁止删除',
          traceId: 'trace-guard-01',
        });
      }
      if (call.path === '/api/v1/md/assets/S1' && call.method === 'PUT') {
        return { ...ASSETS.items[0], ...call.body };
      }
      if (call.path === '/api/v1/md/assets/S1/redemptions' && call.method === 'POST') {
        return [{ seqNo: 'SEQ2', openType: 'OPEN' }];
      }
      if (call.path === '/api/v1/md/classes/C1/rules' && call.method === 'PUT') {
        return { ...CLASS_RULES, ...call.body };
      }
      if (call.path === '/api/v1/md/labels' && call.method === 'POST') {
        return { labelId: 'L2', labelName: '高波' };
      }
      if (call.path === '/api/v1/md/labels/batch-assign' && call.method === 'POST') {
        return [{ labelId: 'L1', labelName: '低波' }];
      }
      if (call.path === '/api/v1/md/benchmarks/schemes' && call.method === 'POST') {
        return { seqno: 'BS2', schemeName: '新方案' };
      }
      return baseHandler(call);
    });

    const portfolio = mount(PortfolioListPage);
    await flushPromises();
    await nextTick();
    expect(portfolio.find('[data-testid="portfolio-list-page"]').exists()).toBe(true);
    expect(portfolio.text()).toContain('稳健一号');

    await portfolio.find('[data-testid="portfolio-keyword"]').setValue('稳健');
    await portfolio.find('[data-testid="query-filter-search"]').trigger('click');
    await flushPromises();
    const filtered = calls.filter((call) => call.path === '/api/v1/md/portfolios');
    expect(filtered.at(-1)?.query.get('keyword')).toBe('稳健');

    await portfolio.find('[data-testid="portfolio-next-page"]').trigger('click');
    await flushPromises();
    expect(calls.filter((call) => call.path === '/api/v1/md/portfolios').at(-1)?.query.get('page')).toBe('2');

    await portfolio.find('[data-testid="edit-portfolio-P1"]').trigger('click');
    await nextTick();
    expect(portfolio.find('[data-testid="portfolio-edit-drawer"]').exists()).toBe(true);
    await portfolio.find('[data-testid="portfolio-form-portName"]').setValue('稳健一号增强');
    await portfolio.find('[data-testid="save-portfolio-button"]').trigger('click');
    await flushPromises();
    const putCall = calls.find(
      (call) => call.path === '/api/v1/md/portfolios/P1' && call.method === 'PUT',
    );
    expect(putCall?.body.portName).toBe('稳健一号增强');

    await portfolio.find('[data-testid="delete-portfolio-P1"]').trigger('click');
    await nextTick();
    await portfolio.find('[data-testid="confirm-delete-portfolio"]').trigger('click');
    await flushPromises();
    await nextTick();
    const deleteError = portfolio.find('[data-testid="delete-portfolio-error"]');
    expect(deleteError.exists()).toBe(true);
    expect(deleteError.text()).toContain('61001');
    expect(deleteError.text()).toContain('实体被下游引用，禁止删除');
    expect(portfolio.find('[data-testid="delete-portfolio-error-trace"]').text()).toContain(
      'trace-guard-01',
    );
    portfolio.unmount();

    const asset = mount(AssetListPage);
    await flushPromises();
    await nextTick();
    expect(asset.find('[data-testid="asset-list-page"]').text()).toContain('国债 2401');
    await asset.find('[data-testid="edit-asset-S1"]').trigger('click');
    await nextTick();
    await asset.find('[data-testid="asset-form-secName"]').setValue('国债 2401 新');
    await asset.find('[data-testid="save-asset-button"]').trigger('click');
    await flushPromises();
    expect(
      calls.find((call) => call.path === '/api/v1/md/assets/S1' && call.method === 'PUT')?.body
        .secName,
    ).toBe('国债 2401 新');
    await asset.find('[data-testid="redemption-asset-S1"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(asset.find('[data-testid="redemption-drawer"]').exists()).toBe(true);
    expect(asset.text()).toContain('SEQ1');
    await asset.find('[data-testid="redemption-form-seqNo"]').setValue('SEQ2');
    await asset.find('[data-testid="submit-redemption-button"]').trigger('click');
    await flushPromises();
    expect(
      calls.find(
        (call) =>
          call.path === '/api/v1/md/assets/S1/redemptions' && call.method === 'POST',
      )?.body.seqNo,
    ).toBe('SEQ2');
    asset.unmount();

    const classPage = mount(ClassRulePage);
    await flushPromises();
    await nextTick();
    expect(classPage.find('[data-testid="class-rule-page"]').exists()).toBe(true);
    expect(classPage.find('[data-testid="class-node-C1"]').exists()).toBe(true);
    expect(classPage.find('[data-testid="class-node-C11"]').exists()).toBe(true);
    expect(
      (classPage.find('[data-testid="class-rule-logic"]').element as HTMLTextAreaElement).value,
    ).toBe('1');
    await classPage.find('[data-testid="class-rule-logic"]').setValue('1 AND 2');
    await classPage.find('[data-testid="save-class-rules-button"]').trigger('click');
    await flushPromises();
    expect(
      calls.find(
        (call) => call.path === '/api/v1/md/classes/C1/rules' && call.method === 'PUT',
      )?.body.ruleLogic,
    ).toBe('1 AND 2');
    classPage.unmount();

    const labels = mount(LabelSystemPage);
    await flushPromises();
    await nextTick();
    expect(labels.find('[data-testid="label-system-page"]').text()).toContain('低波');
    await labels.find('[data-testid="create-label-button"]').trigger('click');
    await nextTick();
    await labels.find('[data-testid="label-form-labelId"]').setValue('L2');
    await labels.find('[data-testid="label-form-labelName"]').setValue('高波');
    await labels.find('[data-testid="save-label-button"]').trigger('click');
    await flushPromises();
    expect(
      calls.find((call) => call.path === '/api/v1/md/labels' && call.method === 'POST')?.body
        .labelName,
    ).toBe('高波');
    await labels.find('[data-testid="select-label-L1"]').trigger('change');
    await labels.find('[data-testid="open-batch-assign-button"]').trigger('click');
    await nextTick();
    await labels.find('[data-testid="batch-label-group"]').setValue('G1');
    await labels.find('[data-testid="submit-batch-assign"]').trigger('click');
    await flushPromises();
    expect(
      calls.find(
        (call) => call.path === '/api/v1/md/labels/batch-assign' && call.method === 'POST',
      )?.body,
    ).toMatchObject({ labelIds: ['L1'], labelGroupNo: 'G1' });
    labels.unmount();

    const benchmark = mount(BenchmarkCurvePage, {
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
    expect(benchmark.find('[data-testid="benchmark-curve-page"]').text()).toContain(
      '中债基准方案',
    );
    expect(benchmark.find('[data-testid="curve-panel"]').text()).toContain('国债收益率曲线');
    expect(benchmark.find('[data-testid="curve-chart-container"]').exists()).toBe(true);
    await benchmark.find('[data-testid="query-curve-quotes-button"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(
      calls.filter(
        (call) => call.path === '/api/v1/md/curves/CURVE1/quotes' && call.method === 'GET',
      ).length,
    ).toBeGreaterThan(0);
    expect(benchmark.text()).toContain('1.82');
    benchmark.unmount();

    expect(errorSpy).not.toHaveBeenCalled();
  });
});

describe('table preference persistence (T3A-5-02)', () => {
  it('persists column visibility and sorting then restores on reload', async () => {
    let savedColumns: unknown = null;
    const calls = installBackend((call) => {
      if (call.path === '/api/v1/platform/preferences/table-sort/md-portfolios') {
        if (call.method === 'PUT') {
          savedColumns = call.body?.columns ?? null;
          return {
            userId: 'u1',
            tableId: 'md-portfolios',
            columns: savedColumns,
            configured: true,
          };
        }
        return {
          userId: 'u1',
          tableId: 'md-portfolios',
          columns: savedColumns,
          configured: savedColumns !== null,
        };
      }
      return baseHandler(call);
    });

    const first = mount(PortfolioListPage);
    await flushPromises();
    await nextTick();
    expect(first.find('[data-testid="portfolio-list-page"]').text()).toContain('稳健一号');

    const table = first.findComponent(FinanceTable);
    (table.vm as unknown as { setColumnVisibility: (value: Record<string, boolean>) => void })
      .setColumnVisibility({ managers: false });
    await flushPromises();
    await nextTick();

    await first
      .find('.fin-table__cell--header[data-column-key="portName"]')
      .trigger('click');
    await flushPromises();
    await nextTick();

    const putCall = calls.find(
      (call) =>
        call.path === '/api/v1/platform/preferences/table-sort/md-portfolios' &&
        call.method === 'PUT',
    );
    expect(putCall?.body.columns.columnVisibility.managers).toBe(false);
    expect(savedColumns).toMatchObject({
      columnVisibility: { managers: false },
      sorting: [{ id: 'portName', desc: false }],
    });
    first.unmount();

    const second = mount(PortfolioListPage);
    await flushPromises();
    await nextTick();
    await flushPromises();
    expect(second.find('.fin-table__cell--header[data-column-key="managers"]').exists()).toBe(
      false,
    );
    expect(second.find('.fin-table__cell--header[data-column-key="portName"]').text()).toContain(
      '▲',
    );
    second.unmount();
  });
});

describe('portfolio import and async export (T3A-5-03)', () => {
  it('shows import validation error details and prompts download center after async export', async () => {
    let importAttempt = 0;
    const calls = installBackend((call) => {
      if (call.path === '/api/v1/integration/portfolios/import' && call.method === 'POST') {
        importAttempt += 1;
        if (importAttempt === 1) {
          return mockResponse(
            {
              success: false,
              totalRows: 2,
              successRows: 1,
              failedRows: 1,
              importedPortIds: [],
              errors: [{ rowNo: 3, field: 'PORT_NAME', reason: '产品名称不能为空' }],
            },
            400,
            {
              code: '65001',
              message: '导入数据校验失败',
              traceId: 'trace-import-01',
              details: [
                { field: 'PORT_NAME', reason: '第3行: 产品名称不能为空', retryable: false },
              ],
            },
          );
        }
        return {
          success: true,
          totalRows: 2,
          successRows: 2,
          failedRows: 0,
          importedPortIds: ['P3', 'P4'],
          errors: [],
        };
      }
      if (call.path === '/api/v1/integration/exports/py' && call.method === 'POST') {
        return { taskId: 'task-export-01', state: 'QUEUED' };
      }
      return baseHandler(call);
    });

    const wrapper = mount(PortfolioListPage);
    await flushPromises();
    await nextTick();

    await wrapper.find('[data-testid="open-import-dialog"]').trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="import-upload-dialog"]').exists()).toBe(true);

    const input = wrapper.find('[data-testid="import-file-input"]');
    const file = new File(['bad-content'], 'portfolios.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    Object.defineProperty(input.element, 'files', {
      value: [file],
      configurable: true,
    });
    await input.trigger('change');
    await nextTick();
    await wrapper.find('[data-testid="import-submit"]').trigger('click');
    await flushPromises();
    await nextTick();

    const errorTable = wrapper.find('[data-testid="import-error-table"]');
    expect(errorTable.exists()).toBe(true);
    expect(errorTable.text()).toContain('3');
    expect(errorTable.text()).toContain('PORT_NAME');
    expect(errorTable.text()).toContain('产品名称不能为空');
    expect(wrapper.find('[data-testid="import-error-message"]').text()).toContain(
      '导入数据校验失败',
    );
    expect(wrapper.find('[data-testid="import-error-trace-id"]').text()).toContain(
      'trace-import-01',
    );

    const input2 = wrapper.find('[data-testid="import-file-input"]');
    Object.defineProperty(input2.element, 'files', {
      value: [file],
      configurable: true,
    });
    await input2.trigger('change');
    await nextTick();
    await wrapper.find('[data-testid="import-submit"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(wrapper.find('[data-testid="import-result-summary"]').text()).toContain('成功 2 行');

    await wrapper.find('[data-testid="import-export-export-button"]').trigger('click');
    await flushPromises();
    await nextTick();
    const exportNotice = wrapper.find('[data-testid="async-export-notice"]');
    expect(exportNotice.exists()).toBe(true);
    expect(exportNotice.text()).toContain('下载中心');
    expect(exportNotice.text()).toContain('task-export-01');
    const exportCall = calls.find(
      (call) => call.path === '/api/v1/integration/exports/py' && call.method === 'POST',
    );
    expect(exportCall?.body.resource).toBeTruthy();
    wrapper.unmount();
  });
});

describe('integration capability toggle (T3A-5-04)', () => {
  it('hides import/export bar when integration capability is absent while masterdata still works', async () => {
    enableModules(['platform-core', 'masterdata']);
    installBackend((call) => {
      if (call.path === '/api/v1/md/portfolios/P1' && call.method === 'PUT') {
        return { ...PORTFOLIOS.items[0], ...call.body };
      }
      return baseHandler(call);
    });

    const wrapper = mount(PortfolioListPage);
    await flushPromises();
    await nextTick();

    expect(wrapper.find('[data-testid="import-export-bar"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="import-export-export-button"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="open-import-dialog"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="portfolio-list-page"]').text()).toContain('稳健一号');

    await wrapper.find('[data-testid="edit-portfolio-P1"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-testid="portfolio-form-portName"]').setValue('稳健一号增强');
    await wrapper.find('[data-testid="save-portfolio-button"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="portfolio-form-error"]').exists()).toBe(false);
    wrapper.unmount();
  });
});

describe('masterdata dynamic routes', () => {
  it('mounts five routes and menu only when permissions and masterdata capability are present', async () => {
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
        'md:portfolio:view',
        'md:asset:view',
        'md:class:view',
        'md:label:view',
        'md:benchmark:view',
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
            { moduleId: 'masterdata' },
            { moduleId: 'integration' },
          ]),
          total: 3,
        };
      }
      return baseHandler(call);
    });
    httpClient.setTokens({ accessToken: 'admin-token' });

    const router = createPortalRouter({ history: createMemoryHistory() });
    await router.push('/home');
    await router.isReady();
    await flushPromises();

    const paths = router.getRoutes().map((route) => route.path);
    expect(paths).toContain('/masterdata/portfolios');
    expect(paths).toContain('/masterdata/assets');
    expect(paths).toContain('/masterdata/classes');
    expect(paths).toContain('/masterdata/labels');
    expect(paths).toContain('/masterdata/benchmarks');
    const group = portalMenuGroups.value.find((item) => item.key === 'masterdata');
    expect(group?.children.map((leaf) => leaf.path)).toEqual([
      '/masterdata/portfolios',
      '/masterdata/assets',
      '/masterdata/classes',
      '/masterdata/labels',
      '/masterdata/benchmarks',
    ]);
  });

  it('hides masterdata menu and denies direct access when masterdata capability is disabled', async () => {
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
      permissions: ['md:portfolio:view'],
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
            { moduleId: 'masterdata', enabled: false },
          ]),
          total: 2,
        };
      }
      return baseHandler(call);
    });
    httpClient.setTokens({ accessToken: 'admin-token' });

    const router = createPortalRouter({ history: createMemoryHistory() });
    await router.push('/masterdata/portfolios');
    await router.isReady();
    await flushPromises();

    expect(portalMenuGroups.value.some((item) => item.key === 'masterdata')).toBe(false);
    expect(router.currentRoute.value.path).toBe('/403');
  });
});
