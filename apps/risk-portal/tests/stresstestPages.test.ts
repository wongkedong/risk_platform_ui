import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { httpClient, setPermissions } from '@risk-platform/shared-ui';
import StressConfigPage from '../src/pages/stresstest/StressConfigPage.vue';
import StressTaskPage from '../src/pages/stresstest/StressTaskPage.vue';
import StressResultPage from '../src/pages/stresstest/StressResultPage.vue';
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

class MockEventSource {
  static instances: MockEventSource[] = [];
  readonly url: string;
  closed = false;
  private listeners = new Map<string, Array<(event: MessageEvent) => void>>();

  constructor(url: string, _init?: unknown) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  close(): void {
    this.closed = true;
  }

  emit(type: string, payload: unknown): void {
    const event = { data: JSON.stringify(payload) } as MessageEvent;
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }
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
    'stresstest:config:view',
    'stresstest:config:write',
    'stresstest:task:view',
    'stresstest:result:view',
  ],
  menus: [],
};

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

const INITIAL_SCENARIOS = [
  {
    id: 101,
    scenarioCode: 'ST_SCENE_RATE_50BP',
    scenarioName: '利率+50bp',
    scenarioType: 'RATE',
    shockParams: { rateShiftBp: 50 },
    status: 'ACTIVE',
  },
  {
    id: 102,
    scenarioCode: 'ST_SCENE_CREDIT_80BP',
    scenarioName: '信用利差+80bp',
    scenarioType: 'CREDIT_SPREAD',
    shockParams: { creditSpreadBp: 80 },
    status: 'ACTIVE',
  },
];

const INITIAL_TEMPLATES = [
  {
    id: 201,
    templateCode: 'ST_TPL_RATE',
    templateName: '利率+50bp压测模板',
    scenarioIds: [101],
    outputIndicators: ['NET_VALUE_FALL_AMT', 'NET_VALUE_FALL_RATE'],
    portIds: ['DEMO_PTL_001'],
    isDefault: true,
  },
];

const INITIAL_LIQUIDITY = [
  {
    id: 301,
    assetClass: '利率债',
    termBucket: '1Y以内',
    conversionCoeff: 0.98,
    redemptionShockRate: 0.05,
    effectiveDate: '2026-12-30',
  },
];

const PORTFOLIOS_RESPONSE = {
  testId: 'sttask-demo-001',
  items: [
    {
      portId: 'DEMO_PTL_001',
      portfolioName: '演示稳健配置组合',
      managerName: '演示经理甲',
      netAsset: '1069000.000000',
      nvFallAmtLight: '-16035.000000',
      netValueFallLight: '-0.015000',
      pressNvLight: '1052965.000000',
      avgRemainDuraionCth: '3.000000',
    },
    {
      portId: 'DEMO_PTL_002',
      portfolioName: '演示另一组合',
      managerName: '演示经理乙',
      netAsset: '1119000.000000',
      nvFallAmtLight: '-16785.000000',
      netValueFallLight: '-0.015000',
      pressNvLight: '1102215.000000',
      avgRemainDuraionCth: '3.000000',
    },
  ],
  summary: {
    portfolioCount: 2,
    totalNetAsset: '2188000.000000',
    totalPnl: '-32820.000000',
    worstPortId: 'DEMO_PTL_002',
  },
  total: 2,
};

const ASSETS_RESPONSE = {
  items: [
    {
      portId: 'DEMO_PTL_001',
      secId: 'DEMO_PTL_001_BOND',
      code: 'BOND',
      mdate: '2029-12-30',
      stObjType: 'BOND',
      ouponSpecies: '固定利率',
      fullMv: '1069000.000000',
      mDuration: '3.000000',
      nvFallAmtLight: '-16035.000000',
      netValueFallLight: '-0.015000',
    },
  ],
  total: 1,
  pageNo: 1,
  pageSize: 20,
  hasMore: false,
};

const EXPLAIN_RESPONSE = {
  testId: 'sttask-demo-001',
  portId: 'DEMO_PTL_001',
  indId: 'NET_VALUE_FALL_AMT',
  calcProc:
    '利率冲击(50bp): Δy=50/10000=0.005000; ΔP=-D_mod×Δy×NAV=-3.000000×0.005000×1069000.000000=-16035.000000',
  items: [
    {
      portId: 'DEMO_PTL_001',
      code: 'RATE',
      indId: 'NET_VALUE_FALL_AMT',
      level: '轻',
      indValue: '-16035.000000',
      calcProc:
        '利率冲击(50bp): Δy=50/10000=0.005000; ΔP=-D_mod×Δy×NAV=-3.000000×0.005000×1069000.000000=-16035.000000',
    },
    {
      portId: 'DEMO_PTL_001',
      code: 'RATE',
      indId: 'NET_VALUE_FALL_AMT',
      level: '中',
      indValue: '-32070.000000',
      calcProc: '利率冲击(100bp): ΔP=-32070.000000',
    },
  ],
  total: 2,
};

function createBaseHandler() {
  const scenarioStore = [...INITIAL_SCENARIOS];
  const templateStore = [...INITIAL_TEMPLATES];
  const liquidityStore = [...INITIAL_LIQUIDITY];
  const taskStore = [
    {
      taskId: 'ST_DEMO_HIST_001',
      engineType: 'local-deterministic',
      status: 'SUCCEEDED',
      progress: 100,
      bizDate: '2026-12-30',
      portIds: ['DEMO_PTL_001', 'DEMO_PTL_002'],
      createdBy: 'padmin',
      createdAt: '2026-12-30T09:00:00',
    },
  ];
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
    // config: scenarios
    if (call.path === '/api/v1/stresstest/config/scenarios') {
      if (call.method === 'POST') {
        const created = { id: 104, ...call.body };
        scenarioStore.push(created);
        return created;
      }
      return scenarioStore;
    }
    if (call.path.startsWith('/api/v1/stresstest/config/scenarios/')) {
      const id = Number(call.path.split('/').pop());
      if (call.method === 'PUT') {
        const index = scenarioStore.findIndex((item) => item.id === id);
        if (index >= 0) {
          scenarioStore[index] = { ...scenarioStore[index], ...call.body };
          return scenarioStore[index];
        }
      }
      if (call.method === 'DELETE') {
        const index = scenarioStore.findIndex((item) => item.id === id);
        if (index >= 0) {
          scenarioStore.splice(index, 1);
        }
        return { id, deleted: true };
      }
    }
    // config: templates
    if (call.path === '/api/v1/stresstest/config/templates') {
      if (call.method === 'POST') {
        const created = { id: 202, ...call.body };
        templateStore.push(created);
        return created;
      }
      return templateStore;
    }
    if (call.path.startsWith('/api/v1/stresstest/config/templates/')) {
      const id = Number(call.path.split('/').pop());
      if (call.method === 'PUT') {
        const index = templateStore.findIndex((item) => item.id === id);
        if (index >= 0) {
          templateStore[index] = { ...templateStore[index], ...call.body };
          return templateStore[index];
        }
      }
      if (call.method === 'DELETE') {
        return { id, deleted: true };
      }
    }
    // config: liquidity coefficients
    if (call.path === '/api/v1/stresstest/config/liquidity-coeffs') {
      if (call.method === 'POST') {
        const created = { id: 302, ...call.body };
        liquidityStore.push(created);
        return created;
      }
      return liquidityStore;
    }
    if (call.path.startsWith('/api/v1/stresstest/config/liquidity-coeffs/')) {
      const id = Number(call.path.split('/').pop());
      if (call.method === 'PUT') {
        const index = liquidityStore.findIndex((item) => item.id === id);
        if (index >= 0) {
          liquidityStore[index] = { ...liquidityStore[index], ...call.body };
          return liquidityStore[index];
        }
      }
      if (call.method === 'DELETE') {
        return { id, deleted: true };
      }
    }
    // tasks
    if (call.path === '/api/v1/stresstest/tasks') {
      if (call.method === 'POST') {
        const taskId = 'sttask-demo-001';
        taskStore.push({
          taskId,
          engineType: call.body?.engineType ?? 'local-deterministic',
          status: 'QUEUED',
          progress: 0,
          bizDate: call.body?.bizDate ?? '2026-12-30',
          portIds: call.body?.portIds ?? [],
          createdBy: 'padmin',
          createdAt: '2026-12-30T10:00:00',
        });
        return { taskId, instanceId: 'inst-demo-001', taskType: 'STRESS_TEST', state: 'QUEUED', progress: 0 };
      }
      return { items: taskStore, total: taskStore.length, pageNo: 1, pageSize: 20, hasMore: false };
    }
    if (call.path === '/api/v1/stresstest/tasks/sttask-demo-001/cancel') {
      return { taskId: 'sttask-demo-001', state: 'CANCELLED', progress: 100 };
    }
    // results
    if (call.path.endsWith('/portfolios')) {
      const testId = call.path.split('/')[5] ?? 'sttask-demo-001';
      return { ...PORTFOLIOS_RESPONSE, testId };
    }
    if (call.path.endsWith('/assets')) {
      return ASSETS_RESPONSE;
    }
    if (call.path.endsWith('/explain')) {
      return EXPLAIN_RESPONSE;
    }
    if (call.path.endsWith('/exports') && call.method === 'POST') {
      return { taskId: 'stexport-001', state: 'QUEUED', taskType: 'STRESS_EXPORT' };
    }
    if (call.path === '/api/v1/stresstest/factor-calc/simulate' && call.method === 'POST') {
      const body = call.body ?? {};
      const baseNav = Number(body.baseNav ?? 1000000);
      const duration = Number(body.modifiedDuration ?? 4);
      const shockBp = Number(body.shockBp ?? 50);
      const pnl = -(duration * (shockBp / 10000) * baseNav);
      const shockedNav = baseNav + pnl;
      return {
        portId: body.portId,
        baseNav: baseNav.toFixed(6),
        shockedNav: shockedNav.toFixed(6),
        pnl: pnl.toFixed(6),
        drawdownPct: ((pnl / baseNav) * 100).toFixed(6),
        calcProc: `利率平行冲击: shockBp=${shockBp}bp; Δy=${shockBp}/10000=${(shockBp / 10000).toFixed(6)}; ΔP=-D_mod×Δy×NAV=-${duration.toFixed(6)}×${(shockBp / 10000).toFixed(6)}×${baseNav.toFixed(6)}=${pnl.toFixed(6)}; shockedNav=${shockedNav.toFixed(6)}`,
      };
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
  MockEventSource.instances = [];
  vi.stubGlobal('EventSource', MockEventSource);
  enableModules(['platform-core', 'stresstest', 'integration']);
});

afterEach(() => {
  authStore.resetSession();
  resetPortalRoutes();
  resetExtensions();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('three core stress-test pages (T3D-5-01 / T3D-5-02)', () => {
  it('renders config, task and result pages with CRUD, SSE progress, result drill-down and factor simulation', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const calls = installBackend(createBaseHandler());

    // 1) StressConfigPage
    const config = mount(StressConfigPage);
    await flushPromises();
    await nextTick();
    expect(config.find('[data-testid="stresstest-config-page"]').exists()).toBe(true);
    expect(config.find('[data-testid="config-scenarios-table"]').text()).toContain('ST_SCENE_RATE_50BP');
    expect(config.find('[data-testid="config-templates-table"]').text()).toContain('ST_TPL_RATE');
    expect(config.find('[data-testid="config-liquidity-table"]').text()).toContain('利率债');

    await config.find('[data-testid="tab-config-templates"]').trigger('click');
    await nextTick();
    await config.find('[data-testid="tab-config-liquidity"]').trigger('click');
    await nextTick();
    await config.find('[data-testid="tab-config-scenarios"]').trigger('click');
    await nextTick();

    await config.find('[data-testid="new-scenario-button"]').trigger('click');
    await nextTick();
    expect(config.find('[data-testid="scenario-drawer"]').exists()).toBe(true);
    await config.find('[data-testid="scenario-code"]').setValue('ST_SCENE_EQUITY_20');
    await config.find('[data-testid="scenario-name"]').setValue('权益回撤20%');
    await config.find('[data-testid="scenario-type"]').setValue('EQUITY');
    await config.find('[data-testid="scenario-shock-value"]').setValue('20');
    await config.find('[data-testid="save-scenario"]').trigger('click');
    await flushPromises();
    const scenarioPost = calls.find(
      (call) =>
        call.path === '/api/v1/stresstest/config/scenarios' && call.method === 'POST',
    );
    expect(scenarioPost?.body).toMatchObject({
      scenarioCode: 'ST_SCENE_EQUITY_20',
      scenarioName: '权益回撤20%',
      scenarioType: 'EQUITY',
      shockParams: { equityDropPct: 20 },
      status: 'ACTIVE',
    });
    expect(config.find('[data-testid="config-scenarios-table"]').text()).toContain('ST_SCENE_EQUITY_20');

    await config.find('[data-testid="edit-scenario-ST_SCENE_RATE_50BP"]').trigger('click');
    await nextTick();
    await config.find('[data-testid="scenario-shock-value"]').setValue('75');
    await config.find('[data-testid="save-scenario"]').trigger('click');
    await flushPromises();
    const scenarioPut = calls.find(
      (call) =>
        call.path === '/api/v1/stresstest/config/scenarios/101' && call.method === 'PUT',
    );
    expect(scenarioPut?.body.shockParams).toMatchObject({ rateShiftBp: 75 });

    await config.find('[data-testid="tab-config-liquidity"]').trigger('click');
    await nextTick();
    await config.find('[data-testid="new-liquidity-button"]').trigger('click');
    await nextTick();
    await config.find('[data-testid="liquidity-asset-class"]').setValue('信用债');
    await config.find('[data-testid="liquidity-term-bucket"]').setValue('3-5Y');
    await config.find('[data-testid="liquidity-conversion-coeff"]').setValue('0.9');
    await config.find('[data-testid="liquidity-redemption-rate"]').setValue('0.15');
    await config.find('[data-testid="save-liquidity"]').trigger('click');
    await flushPromises();
    const liquidityPost = calls.find(
      (call) =>
        call.path === '/api/v1/stresstest/config/liquidity-coeffs' && call.method === 'POST',
    );
    expect(liquidityPost?.body).toMatchObject({
      assetClass: '信用债',
      termBucket: '3-5Y',
      conversionCoeff: '0.9',
      redemptionShockRate: '0.15',
    });
    config.unmount();

    // 2) StressTaskPage with SSE progress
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
    expect(taskPage.find('[data-testid="stresstest-task-page"]').exists()).toBe(true);
    expect(taskPage.find('[data-testid="stress-task-table"]').text()).toContain('ST_DEMO_HIST_001');

    await taskPage.find('[data-testid="open-stress-task-drawer"]').trigger('click');
    await nextTick();
    await taskPage.find('[data-testid="task-template"]').setValue('201');
    await taskPage.find('[data-testid="task-scenario"]').setValue('101');
    await taskPage.find('[data-testid="task-port-ids"]').setValue('DEMO_PTL_001,DEMO_PTL_002');
    await taskPage.find('[data-testid="task-engine-type"]').setValue('local-deterministic');
    await taskPage.find('[data-testid="submit-stress-task"]').trigger('click');
    await flushPromises();
    await nextTick();
    const taskPost = calls.find(
      (call) => call.path === '/api/v1/stresstest/tasks' && call.method === 'POST',
    );
    expect(taskPost?.body).toMatchObject({
      templateId: 201,
      scenarioId: 101,
      portIds: ['DEMO_PTL_001', 'DEMO_PTL_002'],
      bizDate: '2026-12-30',
      engineType: 'local-deterministic',
    });
    const source = MockEventSource.instances.find((instance) =>
      instance.url.includes('/api/v1/acl/tasks/sttask-demo-001/events/stream'),
    );
    expect(source).toBeTruthy();
    source?.emit('snapshot', {
      type: 'snapshot',
      taskId: 'sttask-demo-001',
      seq: 1,
      state: 'QUEUED',
      phase: 'QUEUED',
      progressPercent: 0,
      message: '已排队',
    });
    source?.emit('progress', {
      type: 'progress',
      taskId: 'sttask-demo-001',
      seq: 2,
      state: 'RUNNING',
      phase: 'CALCULATING',
      progressPercent: 60,
      message: '压测计算中',
    });
    await nextTick();
    expect(taskPage.find('[data-testid="stress-task-progress"]').text()).toContain('60%');
    expect(taskPage.find('[data-testid="stress-task-progress"]').text()).toContain('CALCULATING');

    source?.emit('terminal', {
      type: 'terminal',
      taskId: 'sttask-demo-001',
      seq: 3,
      state: 'SUCCEEDED',
      phase: 'TERMINAL',
      progressPercent: 100,
      message: '执行成功',
    });
    await flushPromises();
    await nextTick();
    expect(taskPage.find('[data-testid="stress-task-progress"]').text()).toContain('100%');
    expect(taskPage.find('[data-testid="stress-open-result"]').exists()).toBe(true);
    await taskPage.find('[data-testid="stress-open-result"]').trigger('click');
    await flushPromises();
    expect(taskRouter.currentRoute.value.path).toBe('/stresstest/results');
    expect(taskRouter.currentRoute.value.query.testId).toBe('sttask-demo-001');
    taskPage.unmount();

    // 3) StressResultPage with CALC_PROC drawer, assets drill-down, export and factor calc
    const resultRouter = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/stresstest/results', component: { template: '<div />' } }],
    });
    await resultRouter.push('/stresstest/results?testId=sttask-demo-001');
    await resultRouter.isReady();
    const result = mount(StressResultPage, {
      global: {
        plugins: [resultRouter],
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
    await nextTick();
    expect(result.find('[data-testid="stresstest-result-page"]').exists()).toBe(true);
    expect(result.find('[data-testid="stress-result-summary"]').text()).toContain('DEMO_PTL_002');
    expect(result.find('[data-testid="stress-result-chart"]').exists()).toBe(true);
    expect(
      result.find('[data-testid="stress-result-chart"]').findComponent({ name: 'FinanceChart' }).exists(),
    ).toBe(true);
    expect(result.find('[data-testid="stress-asset-table"]').text()).toContain('DEMO_PTL_001_BOND');
    expect(result.find('[data-testid="stress-asset-table"]').text()).toContain('固定利率');
    expect(
      calls
        .filter((call) => call.path === '/api/v1/stresstest/results/sttask-demo-001/assets')
        .at(-1)
        ?.query.get('portId'),
    ).toBe('DEMO_PTL_001');

    await result.find('[data-testid="open-calc-proc-DEMO_PTL_001"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(result.find('[data-testid="calc-proc-drawer"]').exists()).toBe(true);
    expect(result.find('[data-testid="calc-proc-content"]').text()).toContain(
      'ΔP=-D_mod×Δy×NAV=-3.000000×0.005000×1069000.000000=-16035.000000',
    );
    expect(result.find('[data-testid="calc-proc-items"]').text()).toContain('-32070.000000');
    const explainCall = calls.find(
      (call) => call.path === '/api/v1/stresstest/results/sttask-demo-001/explain',
    );
    expect(explainCall?.query.get('portId')).toBe('DEMO_PTL_001');
    expect(explainCall?.query.get('indId')).toBe('NET_VALUE_FALL_AMT');
    await result.find('[data-testid="close-calc-proc"]').trigger('click');

    await result.find('[data-testid="view-assets-DEMO_PTL_001"]').trigger('click');
    await flushPromises();
    expect(
      calls
        .filter((call) => call.path === '/api/v1/stresstest/results/sttask-demo-001/assets')
        .at(-1)
        ?.query.get('portId'),
    ).toBe('DEMO_PTL_001');

    await result.find('[data-testid="import-export-export-button"]').trigger('click');
    await flushPromises();
    await nextTick();
    const exportNotice = result.find('[data-testid="async-export-notice"]');
    expect(exportNotice.exists()).toBe(true);
    expect(exportNotice.text()).toContain('下载中心');
    expect(exportNotice.text()).toContain('stexport-001');
    expect(
      calls.find(
        (call) =>
          call.path === '/api/v1/stresstest/results/sttask-demo-001/exports' &&
          call.method === 'POST',
      )?.body.exportName,
    ).toBe('压测结果明细导出');

    await result.find('[data-testid="tab-factor-calc"]').trigger('click');
    await nextTick();
    expect(result.find('[data-testid="stress-factor-calc-panel"]').exists()).toBe(true);
    await result.find('[data-testid="factor-port-id"]').setValue('DEMO_PTL_001');
    await result.find('[data-testid="factor-base-nav"]').setValue('1000000');
    await result.find('[data-testid="factor-modified-duration"]').setValue('4');
    await result.find('[data-testid="factor-type"]').setValue('RATE');
    await result.find('[data-testid="factor-shock"]').setValue('50');
    await result.find('[data-testid="factor-simulate-button"]').trigger('click');
    await flushPromises();
    const factorPost = calls.find(
      (call) =>
        call.path === '/api/v1/stresstest/factor-calc/simulate' && call.method === 'POST',
    );
    expect(factorPost?.body).toMatchObject({
      portId: 'DEMO_PTL_001',
      factorType: 'RATE',
      baseNav: '1000000',
      modifiedDuration: '4',
      shockBp: '50',
    });
    expect(result.find('[data-testid="factor-pnl"]').text()).toContain('-20000.000000');
    expect(result.find('[data-testid="factor-shocked-nav"]').text()).toContain('980000.000000');
    expect(result.find('[data-testid="factor-calc-proc"]').text()).toContain(
      'ΔP=-D_mod×Δy×NAV=-4.000000×0.005000×1000000.000000=-20000.000000',
    );
    result.unmount();

    expect(errorSpy).not.toHaveBeenCalled();
  });
});

describe('stress-test slice capability toggle (T3D-5-03)', () => {
  it('hides stress-test menus and redirects direct URL access to /403 when capability is absent', async () => {
    installBackend((call) => {
      if (call.path === '/api/v1/platform/profile') {
        return ADMIN_PROFILE;
      }
      if (call.path === '/api/v1/platform/capabilities') {
        return {
          modules: capabilities([
            { moduleId: 'platform-core' },
            { moduleId: 'stresstest', enabled: false },
          ]),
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

    expect(portalMenuGroups.value.some((group) => group.key === 'stresstest')).toBe(false);
    const paths = router.getRoutes().map((route) => route.path);
    expect(paths).not.toContain('/stresstest/config');
    expect(paths).not.toContain('/stresstest/tasks');
    expect(paths).not.toContain('/stresstest/results');

    await router.push('/stresstest/config');
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/403');

    await router.push('/stresstest/tasks');
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/403');

    await router.push('/stresstest/results');
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/403');
  });

  it('mounts three stress-test routes and menu group when capability and permissions match', async () => {
    installBackend((call) => {
      if (call.path === '/api/v1/platform/profile') {
        return ADMIN_PROFILE;
      }
      if (call.path === '/api/v1/platform/capabilities') {
        return {
          modules: capabilities([
            { moduleId: 'platform-core' },
            { moduleId: 'stresstest', enabled: true },
          ]),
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

    const stressGroup = portalMenuGroups.value.find((group) => group.key === 'stresstest');
    expect(stressGroup?.title).toBe('压力测试');
    expect(stressGroup?.children.map((leaf) => leaf.path)).toEqual([
      '/stresstest/config',
      '/stresstest/tasks',
      '/stresstest/results',
    ]);
    expect(stressGroup?.children.map((leaf) => leaf.permission)).toEqual([
      'stresstest:config:view',
      'stresstest:task:view',
      'stresstest:result:view',
    ]);
    const paths = router.getRoutes().map((route) => route.path);
    expect(paths).toContain('/stresstest/config');
    expect(paths).toContain('/stresstest/tasks');
    expect(paths).toContain('/stresstest/results');
  });
});

describe('Phase 3D README documentation (T3D-5-04)', () => {
  it('documents stress-test routes, 22 core pages and backend toggles/tables/decommission/reconciliation', () => {
    const uiReadme = readFileSync(resolve(process.cwd(), '../../README.md'), 'utf8');
    for (const expected of [
      '5.4.2',
      '22 页',
      '/stresstest/config',
      '/stresstest/tasks',
      '/stresstest/results',
      'stresstest:config:view',
      'stresstest:task:view',
      'stresstest:result:view',
      'StressConfigPage.vue',
      'StressTaskPage.vue',
      'StressResultPage.vue',
      'CALC_PROC',
      'riskfactorcalc',
    ]) {
      expect(uiReadme).toContain(expected);
    }
    const backendReadmePath = resolve(
      process.cwd(),
      '../../../risk-platform-backend/README.md',
    );
    const backendReadme = readFileSync(backendReadmePath, 'utf8');
    for (const expected of [
      'features.stresstest.enabled',
      'FEATURES_STRESSTEST_ENABLED',
      'FEATURES_STRESSTEST_DEFAULT_ENGINE',
      'local-deterministic',
      'fin-remote',
      'V3_4_0__init_stresstest_tables.sql',
      'st_scenario',
      'st_template',
      'st_liquidity_coeff',
      'st_task_run',
      'st_factor_calc_preset',
      'tag_st_port_ind_value',
      'tag_st_asset_ind_value',
      'tag_st_port_ind_value_exp',
      'tag_ptl_liquidity_risk',
      'stt_*',
      'tag_zjx*',
      'st_ind_sub',
      'scene_template*',
      'scene_redeem_rate',
      'simulated_combination',
      'var_sign',
      'tools/reconciliation-tool/fixtures/phase3-suite/manifest.json',
      'tolerance-profile.json',
      'features.masterdata.enabled',
      'features.integration.enabled',
      'features.monitoring.enabled',
      'features.fivelevel.enabled',
      'features.threelist.enabled',
      'features.performance.enabled',
      'stresstest:config:view',
      'stresstest:task:view',
      'stresstest:result:view',
    ]) {
      expect(backendReadme).toContain(expected);
    }
  });
});
