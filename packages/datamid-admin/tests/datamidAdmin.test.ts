import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ElMessageBox } from 'element-plus';
import {
  AclTaskMonitorPage,
  CacheAuditPage,
  DatasourceListPage,
  EtlPluginPage,
  ModelPlaygroundPage,
  SemanticViewAdminPage,
  createDatamidAdminRoutes,
  datamidAdminMeta,
} from '../src/index';

interface ApiCall {
  url: string;
  path: string;
  method: string;
  query: URLSearchParams;
  body: any;
}

function envelope(data: unknown) {
  return {
    code: '0',
    message: 'OK',
    data,
    traceId: 'trace-test',
    timestamp: '2026-12-29T00:00:00+08:00',
    path: '/api/v1/test',
  };
}

function installBackend(handler: (call: ApiCall) => unknown) {
  const calls: ApiCall[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const parsed = new URL(url, 'http://localhost');
    const call: ApiCall = {
      url,
      path: parsed.pathname,
      method: (init?.method ?? 'GET').toUpperCase(),
      query: parsed.searchParams,
      body:
        typeof init?.body === 'string' && init.body.length > 0
          ? JSON.parse(init.body)
          : init?.body ?? undefined,
    };
    calls.push(call);
    const data = handler(call);
    if (data instanceof Error) {
      throw data;
    }
    const text = JSON.stringify(envelope(data));
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: async () => text,
      json: async () => envelope(data),
    } as unknown as Response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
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

function installEventSource(): void {
  MockEventSource.instances = [];
  vi.stubGlobal('EventSource', MockEventSource);
}

function latestEventSource(): MockEventSource {
  const source = MockEventSource.instances[MockEventSource.instances.length - 1];
  if (!source) {
    throw new Error('no EventSource created');
  }
  return source;
}

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|js|mjs|vue)$/.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

const packageRoot = process.cwd();

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  expect(consoleErrorSpy).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('datamid-admin routes and architecture gates (T2-4-04)', () => {
  it('exports five decoupled routes with domain meta and permission codes', () => {
    const routes = createDatamidAdminRoutes();
    expect(routes).toHaveLength(6);
    expect(routes.map((route) => route.path)).toEqual([
      '/datamid/datasources',
      '/datamid/models',
      '/datamid/etl',
      '/datamid/tasks',
      '/datamid/cache',
      '/datamid/semantic',
    ]);
    const permissions: Record<string, string> = {
      '/datamid/datasources': 'datamid:datasource:view',
      '/datamid/models': 'datamid:model:view',
      '/datamid/etl': 'datamid:etl:view',
      '/datamid/tasks': 'datamid:task:view',
      '/datamid/cache': 'datamid:cache:view',
      '/datamid/semantic': 'datamid:semantic:write',
    };
    for (const route of routes) {
      expect(route.meta?.domain).toBe('datamid');
      expect(route.meta?.permission).toBe(permissions[route.path]);
      expect(typeof route.meta?.title).toBe('string');
      expect(route.component).toBeTruthy();
    }
    expect(datamidAdminMeta.pages).toHaveLength(6);
    expect(createDatamidAdminRoutes()).not.toBe(routes);
    expect(SemanticViewAdminPage).toBeTruthy();
  });

  it('keeps runtime dependencies minimal and free of apps/legacy coupling', () => {
    const pkg = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf-8')) as Record<
      string,
      any
    >;
    expect(Object.keys(pkg.dependencies ?? {}).sort()).toEqual([
      '@risk-platform/shared-ui',
      'element-plus',
      'vue',
      'vue-router',
    ]);
    const devDeps = Object.keys(pkg.devDependencies ?? {});
    expect(devDeps).not.toContain('@risk-platform/risk-portal');

    const files = collectSourceFiles(join(packageRoot, 'src'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const content = readFileSync(file, 'utf-8');
      expect(content, file).not.toMatch(/from\s+['"]@risk-platform\/risk-portal['"]/);
      expect(content, file).not.toMatch(/from\s+['"][^'"]*apps\/[^'"]*['"]/);
      expect(content, file).not.toMatch(/from\s+['"]axios(?:\/[^'"]*)?['"]/);
      expect(content, file).not.toMatch(/from\s+['"]echarts['"]/);
    }

    for (const page of [
      'DatasourceListPage.vue',
      'ModelPlaygroundPage.vue',
      'EtlPluginPage.vue',
      'AclTaskMonitorPage.vue',
      'CacheAuditPage.vue',
      'SemanticViewAdminPage.vue',
    ]) {
      const content = readFileSync(join(packageRoot, 'src', 'pages', page), 'utf-8');
      expect(content, page).toContain('<FinanceTable');
      expect(content, page).not.toMatch(/https?:\/\/(localhost|127\.0\.0\.1)/);
    }

    const apiSource = readFileSync(join(packageRoot, 'src', 'api', 'datamidApi.ts'), 'utf-8');
    expect(apiSource).toContain('/api/v1/admin/');
    expect(apiSource).toContain('/api/v1/platform/models/');
    expect(apiSource).toContain('/api/v1/acl/tasks/');
  });
});

describe('datamid-admin pages (T2-4-01 / T2-4-02 / T2-4-03)', () => {
  it('renders datasource list with masked credentials and probe result', async () => {
    const backend = installBackend((call) => {
      if (call.method === 'GET' && call.path === '/api/v1/admin/datasources') {
        return [
          {
            id: 'dsd1',
            dataSourceId: 'dsd1',
            name: '主数据源',
            type: 'MYSQL',
            jdbcUrl: 'jdbc:mysql://demo_user:SuperSecretPass!@127.0.0.1:3306/demo',
            username: 'demo_user',
            maxConnections: 8,
            minConnections: 1,
            readOnly: true,
            hasPassword: true,
          },
        ];
      }
      if (call.method === 'POST' && call.path === '/api/v1/admin/datasources/dsd1/test') {
        return {
          dataSourceId: 'dsd1',
          reachable: true,
          success: true,
          latencyMs: 37,
          testedAt: '2026-12-29T10:00:00Z',
        };
      }
      throw new Error(`unexpected call ${call.method} ${call.path}`);
    });

    const wrapper = mount(DatasourceListPage);
    await flushPromises();
    await nextTick();

    expect(wrapper.text()).toContain('主数据源');
    expect(wrapper.text()).toContain('已配置');
    expect(wrapper.text()).toContain('jdbc:mysql://***:***@127.0.0.1:3306/demo');
    expect(wrapper.text()).not.toContain('SuperSecretPass!');

    await wrapper.find('[data-testid="probe-datasource-dsd1"]').trigger('click');
    await flushPromises();
    await nextTick();

    expect(wrapper.text()).toContain('连通正常');
    expect(wrapper.find('[data-testid="probe-result-dsd1"]').text()).toContain('37 ms');
    const probeCall = backend.calls.find(
      (call) => call.method === 'POST' && call.path.endsWith('/datasources/dsd1/test'),
    );
    expect(probeCall).toBeTruthy();
    wrapper.unmount();
  });

  it('renders model playground, runs query with params and shows truncation/cache metrics', async () => {
    const backend = installBackend((call) => {
      if (call.method === 'GET' && call.path === '/api/v1/admin/models') {
        return {
          records: [
            {
              modelCode: 'mdl_single',
              modelName: '单元模型',
              modelDesc: '单模型描述',
              modelKind: 'SINGLE',
              modelType: 'SQL',
              readDbType: 'MYSQL',
              writeDbType: 'MYSQL',
              indLevel: null,
            },
            {
              modelCode: 'mdl_composite',
              modelName: '复合模型',
              modelDesc: '复合模型描述',
              modelKind: 'COMPOSITE',
              modelType: null,
              readDbType: null,
              writeDbType: null,
              indLevel: 'DAY',
            },
          ],
          total: 2,
          page: 1,
          pageSize: 200,
          totalPages: 1,
        };
      }
      if (call.method === 'GET' && call.path === '/api/v1/admin/models/mdl_single') {
        return {
          modelKind: 'SINGLE',
          modelCode: 'mdl_single',
          modelName: '单元模型',
          modelDesc: '单模型描述',
          readInfo: {
            readInfoId: 'ri1',
            dataSourceId: 'dsd1',
            dbType: 'MYSQL',
            sql: 'SELECT f1, amount FROM demo WHERE f1 = :P1',
          },
          params: [
            {
              param: 'P1',
              desc: '参数一',
              paramType: 'STRING',
              defaultValue: 'A',
              mustNotEmpty: true,
            },
          ],
          fields: [],
        };
      }
      if (call.method === 'POST' && call.path === '/api/v1/platform/models/mdl_single/query') {
        return {
          columns: [
            { name: 'f1', label: '字段一', typeName: 'STRING', nullable: false },
            { name: 'amount', label: '金额', typeName: 'DECIMAL', nullable: true },
          ],
          rows: [
            { f1: 'v1', amount: 100 },
            { f1: 'v2', amount: 200 },
          ],
          totalRows: 300,
          truncated: true,
          metrics: { elapsedMs: 42, cacheHit: true, maxRows: 2 },
        };
      }
      throw new Error(`unexpected call ${call.method} ${call.path}`);
    });

    const wrapper = mount(ModelPlaygroundPage);
    await flushPromises();
    await nextTick();
    await flushPromises();

    expect(wrapper.text()).toContain('mdl_single');
    expect(wrapper.text()).toContain('mdl_composite');
    expect(wrapper.find('[data-testid="model-sql"]').text()).toContain(
      'SELECT f1, amount FROM demo WHERE f1 = :P1',
    );
    const paramInput = wrapper.find('[data-testid="param-input-P1"]');
    expect(paramInput.exists()).toBe(true);
    await paramInput.setValue('B');
    await wrapper.find('[data-testid="run-model-query"]').trigger('click');
    await flushPromises();
    await nextTick();

    const queryCall = backend.calls.find(
      (call) => call.method === 'POST' && call.path === '/api/v1/platform/models/mdl_single/query',
    );
    expect(queryCall?.body?.params).toEqual({ P1: 'B' });
    expect(queryCall?.body?.maxRows).toBe(200);

    expect(wrapper.find('[data-testid="model-query-result"]').text()).toContain('字段一');
    expect(wrapper.find('[data-testid="model-query-result"]').text()).toContain('v1');
    expect(wrapper.find('[data-testid="truncated-alert"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="truncated-alert"]').text()).toContain('结果已截断');
    expect(wrapper.find('[data-testid="cache-hit-tag"]').text()).toContain('缓存命中');
    expect(wrapper.find('[data-testid="query-elapsed"]').text()).toContain('42 ms');
    wrapper.unmount();
  });

  it('renders ETL plugins with conflict diagnostics, triggers sample A and paginates logs', async () => {
    const backend = installBackend((call) => {
      if (call.method === 'GET' && call.path === '/api/v1/admin/plugins') {
        return {
          plugins: [
            {
              pluginId: 'dwd-ast-info-processor',
              pluginName: 'DWD AST Info Processor',
              pluginVersion: '1.0.0',
              spiVersion: '1.0',
              pluginKind: 'PROCESSOR',
              sourceType: 'BUILTIN',
              artifactLocation: 'classpath:dwd',
              provider: 'builtin',
              entryPoint: 'com.jxdatamid.plugin.etl.sample.DwdAstInfoProcessorPlugin',
              priority: 0,
              requires: [],
              capabilities: {},
              enabled: true,
            },
            {
              pluginId: 'external-demo',
              pluginName: 'External Demo',
              pluginVersion: '2.1.0',
              spiVersion: '1.0',
              pluginKind: 'DIALECT',
              sourceType: 'EXTERNAL_JAR',
              artifactLocation: '/opt/plugins/external-demo.jar',
              provider: 'external',
              entryPoint: 'demo.ExternalDialect',
              priority: 1,
              requires: [],
              capabilities: {},
              enabled: true,
            },
          ],
          total: 2,
          conflicts: [
            {
              pluginId: 'dup-plugin',
              message: 'Plugin conflict blocked: pluginId=dup-plugin',
              firstLocation: '/opt/plugins/a.jar',
              secondLocation: '/opt/plugins/b.jar',
              firstVersion: '1.0.0',
              secondVersion: '1.1.0',
              conflictLocations: ['/opt/plugins/a.jar', '/opt/plugins/b.jar'],
            },
          ],
          pluginDir: './plugins',
        };
      }
      if (call.method === 'POST' && call.path === '/api/v1/admin/etl/dwd-ast-info-processor/trigger') {
        return {
          pluginId: 'dwd-ast-info-processor',
          taskId: 'task-sample-a',
          executed: true,
        };
      }
      if (call.method === 'GET' && call.path === '/api/v1/admin/etl/logs') {
        const page = call.query.get('page') ?? '1';
        return {
          records: [
            {
              logId: page === '2' ? 'task-page-2' : 'task-1',
              source: 'JX_ACL_TASK',
              taskId: page === '2' ? 'task-page-2' : 'task-1',
              name: 'default',
              taskType: 'ETL',
              status: page === '2' ? 'RUNNING' : 'SUCCEEDED',
              progressPercent: page === '2' ? 50 : 100,
              startedAt: '2026-12-29 10:00:00',
              endedAt: '2026-12-29 10:01:00',
              successCount: null,
              failedCount: null,
              errorCode: null,
              message: null,
              instanceId: null,
            },
          ],
          total: 25,
          page: Number(page),
          pageSize: 10,
          totalPages: 3,
        };
      }
      throw new Error(`unexpected call ${call.method} ${call.path}`);
    });

    const wrapper = mount(EtlPluginPage);
    await flushPromises();
    await nextTick();

    expect(wrapper.text()).toContain('DWD AST Info Processor');
    expect(wrapper.find('[data-testid="plugin-dir"]').text()).toContain('./plugins');
    expect(wrapper.findAll('[data-testid="plugin-conflict-warning"]')).toHaveLength(1);
    expect(wrapper.find('[data-testid="plugin-conflict-warning"]').text()).toContain('dup-plugin');
    expect(wrapper.text()).toContain('task-1');

    await wrapper.find('[data-testid="trigger-sample-a"]').trigger('click');
    await flushPromises();
    await nextTick();

    const triggerCall = backend.calls.find(
      (call) => call.method === 'POST' && call.path.endsWith('/etl/dwd-ast-info-processor/trigger'),
    );
    expect(triggerCall?.body?.sourceRef).toBe('DWD_AST_INFO');
    expect(triggerCall?.body?.targetTable).toBe('DWD_AST_INFO');
    expect(wrapper.find('[data-testid="etl-trigger-message"]').text()).toContain('task-sample-a');

    const pageTwo = wrapper.findAll('.el-pager li').find((item) => item.text() === '2');
    expect(pageTwo).toBeTruthy();
    await pageTwo?.trigger('click');
    await flushPromises();
    await nextTick();

    const pageTwoCall = backend.calls.find(
      (call) => call.method === 'GET' && call.path === '/api/v1/admin/etl/logs' && call.query.get('page') === '2',
    );
    expect(pageTwoCall).toBeTruthy();
    expect(wrapper.text()).toContain('task-page-2');
    wrapper.unmount();
  });

  it('renders cache invalidation audit logs and evicts namespace', async () => {
    const backend = installBackend((call) => {
      if (call.method === 'GET' && call.path === '/api/v1/admin/cache/invalidation-logs') {
        return {
          records: [
            {
              id: 3,
              eventId: 'EVT-3',
              eventType: 'PLATFORM_DATE_ADVANCED',
              namespace: 'risk',
              invalidationLevel: 'L3',
              affectedTables: '*',
              affectedDates: null,
              modelRefs: null,
              tags: null,
              evictedCount: 0,
              forcedEpoch: 4,
              reason: 'wildcard event',
              createdAt: '2026-12-29 10:03:00',
            },
            {
              id: 2,
              eventId: 'EVT-2',
              eventType: 'ETL_SUCCESS',
              namespace: 'risk',
              invalidationLevel: 'L2',
              affectedTables: 'DWD_AST_INFO',
              affectedDates: '2026-12-29',
              modelRefs: null,
              tags: null,
              evictedCount: 12,
              forcedEpoch: null,
              reason: 'no locatable scope',
              createdAt: '2026-12-29 10:02:00',
            },
            {
              id: 1,
              eventId: 'EVT-1',
              eventType: 'ETL_SUCCESS',
              namespace: 'default',
              invalidationLevel: 'L1',
              affectedTables: 'DWD_AST_INFO',
              affectedDates: '2026-12-29',
              modelRefs: 'mdl_single',
              tags: 'DWD_AST_INFO',
              evictedCount: 5,
              forcedEpoch: null,
              reason: 'precise eviction',
              createdAt: '2026-12-29 10:01:00',
            },
          ],
          total: 3,
          page: 1,
          pageSize: 10,
          totalPages: 1,
        };
      }
      if (call.method === 'POST' && call.path === '/api/v1/admin/cache/evict') {
        return {
          namespace: call.body?.namespace ?? 'default',
          evicted: 12,
          level: 'L2',
          reason: 'MANUAL_EVICT',
          occurredAt: '2026-12-29T10:05:00Z',
        };
      }
      throw new Error(`unexpected call ${call.method} ${call.path}`);
    });

    const wrapper = mount(CacheAuditPage);
    await flushPromises();
    await nextTick();

    expect(wrapper.text()).toContain('EVT-3');
    expect(wrapper.text()).toContain('EVT-2');
    expect(wrapper.text()).toContain('EVT-1');
    expect(wrapper.text()).toContain('L3');

    const namespaceInput = wrapper.find('[data-testid="cache-evict-namespace"]');
    await namespaceInput.setValue('risk:ns');
    await wrapper.find('[data-testid="evict-cache-button"]').trigger('click');
    await flushPromises();
    await nextTick();

    const evictCall = backend.calls.find(
      (call) => call.method === 'POST' && call.path === '/api/v1/admin/cache/evict',
    );
    expect(evictCall?.body?.namespace).toBe('risk:ns');
    expect(wrapper.find('[data-testid="cache-evict-result"]').text()).toContain('risk:ns');
    expect(wrapper.find('[data-testid="cache-evict-result"]').text()).toContain('清理 12 条');

    const filterInput = wrapper.find('[data-testid="cache-filter-namespace"]');
    await filterInput.setValue('risk');
    await wrapper.find('[data-testid="cache-filter-apply"]').trigger('click');
    await flushPromises();
    await nextTick();
    const filteredCall = backend.calls
      .filter((call) => call.method === 'GET' && call.path.endsWith('/cache/invalidation-logs'))
      .at(-1);
    expect(filteredCall?.query.get('namespace')).toBe('risk');
    wrapper.unmount();
  });

  it('monitors ACL tasks with SSE progress -> terminal refresh and guarded cancel', async () => {
    installEventSource();
    let listCalls = 0;
    const backend = installBackend((call) => {
      if (call.method === 'GET' && call.path === '/api/v1/admin/etl/logs') {
        listCalls += 1;
        const finished = listCalls > 1;
        return {
          records: [
            {
              logId: 'task-run',
              source: 'JX_ACL_TASK',
              taskId: 'task-run',
              name: 'fin-heavy',
              taskType: 'STRESS',
              status: finished ? 'SUCCEEDED' : 'RUNNING',
              progressPercent: finished ? 100 : 30,
              startedAt: '2026-12-29 10:00:00',
              endedAt: '2026-12-29 10:00:05',
              successCount: null,
              failedCount: null,
              errorCode: null,
              message: null,
              instanceId: null,
            },
            {
              logId: 'task-done',
              source: 'JX_ACL_TASK',
              taskId: 'task-done',
              name: 'default',
              taskType: 'EXPORT',
              status: 'SUCCEEDED',
              progressPercent: 100,
              startedAt: '2026-12-29 09:00:00',
              endedAt: '2026-12-29 09:00:10',
              successCount: null,
              failedCount: null,
              errorCode: null,
              message: null,
              instanceId: null,
            },
            {
              logId: 'adpt-1',
              source: 'ADPT_INTERFACELOG',
              taskId: 'adpt-1',
              name: 'adpt_interfacelog',
              taskType: null,
              status: 'SUCCESS',
              progressPercent: null,
              startedAt: '2026-12-29 08:00:00',
              endedAt: '2026-12-29 08:00:10',
              successCount: 5,
              failedCount: 0,
              errorCode: null,
              message: null,
              instanceId: 'inst-1',
            },
          ],
          total: 3,
          page: 1,
          pageSize: 10,
          totalPages: 1,
        };
      }
      if (call.method === 'POST' && call.path === '/api/v1/acl/tasks/task-run/cancel') {
        return {
          taskId: 'task-run',
          instanceId: null,
          parentInstanceId: null,
          taskType: 'STRESS',
          state: 'CANCELLING',
          progressPercent: 30,
          retryCount: 0,
          maxRetry: 0,
          submittedAt: null,
          startedAt: null,
          finishedAt: null,
          cancelable: true,
          errorCode: null,
          errorMessage: null,
        };
      }
      throw new Error(`unexpected call ${call.method} ${call.path}`);
    });

    const wrapper = mount(AclTaskMonitorPage);
    await flushPromises();
    await nextTick();

    expect(wrapper.text()).toContain('task-run');
    expect(wrapper.text()).toContain('task-done');
    expect(wrapper.text()).not.toContain('adpt-1');
    const doneCancel = wrapper.find('[data-testid="row-cancel-task-done"]');
    expect(doneCancel.attributes('disabled')).toBeDefined();
    const runningCancel = wrapper.find('[data-testid="row-cancel-task-run"]');
    expect(runningCancel.attributes('disabled')).toBeUndefined();
    expect(listCalls).toBe(1);

    const firstRow = wrapper.find('.fin-table__row[data-row-index="0"]');
    await firstRow.trigger('click');
    await flushPromises();
    await nextTick();
    await nextTick();

    expect(wrapper.find('[data-testid="acl-task-drawer-content"]').exists()).toBe(true);
    const stream = latestEventSource();
    expect(stream.url).toBe('/api/v1/acl/tasks/task-run/events/stream');
    expect(wrapper.find('[data-testid="cancel-task-button"]').attributes('disabled')).toBeUndefined();

    stream.emit('progress', {
      type: 'progress',
      taskId: 'task-run',
      seq: 1,
      state: 'RUNNING',
      phase: 'CALC',
      progressPercent: 60,
      message: 'halfway',
      timestamp: '2026-12-29T10:00:01Z',
    });
    await nextTick();
    expect(wrapper.find('[data-testid="drawer-task-progress"]').attributes('aria-valuenow')).toBe('60');
    expect(wrapper.find('[data-testid="drawer-task-phase"]').text()).toContain('CALC');
    expect(wrapper.find('[data-testid="cancel-task-button"]').attributes('disabled')).toBeUndefined();

    stream.emit('terminal', {
      type: 'terminal',
      taskId: 'task-run',
      seq: 2,
      state: 'SUCCEEDED',
      phase: 'TERMINAL',
      progressPercent: 100,
      message: 'done',
      timestamp: '2026-12-29T10:00:02Z',
    });
    await nextTick();
    await flushPromises();
    await nextTick();

    expect(stream.closed).toBe(true);
    expect(wrapper.find('[data-testid="drawer-task-progress"]').attributes('aria-valuenow')).toBe('100');
    expect(wrapper.find('[data-testid="drawer-task-state"]').text()).toContain('成功');
    expect(wrapper.find('[data-testid="cancel-task-button"]').attributes('disabled')).toBeDefined();
    expect(wrapper.find('[data-testid="task-event-log"]').text()).toContain('terminal');
    expect(listCalls).toBeGreaterThanOrEqual(2);

    // Secondary confirmation is required before calling the cancel endpoint.
    const confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any);
    const rowCancelReload = wrapper.find('[data-testid="row-cancel-task-run"]');
    // After terminal refresh the row is SUCCEEDED, so cancel remains disabled.
    expect(rowCancelReload.attributes('disabled')).toBeDefined();
    expect(confirmSpy).not.toHaveBeenCalled();
    wrapper.unmount();

    // Fresh mount: RUNNING task cancel is enabled, requires confirmation, then posts cancel.
    listCalls = 0;
    const cancelBackend = installBackend((call) => {
      if (call.method === 'GET' && call.path === '/api/v1/admin/etl/logs') {
        listCalls += 1;
        return {
          records: [
            {
              logId: 'task-run',
              source: 'JX_ACL_TASK',
              taskId: 'task-run',
              name: 'fin-heavy',
              taskType: 'STRESS',
              status: 'RUNNING',
              progressPercent: 30,
              startedAt: '2026-12-29 10:00:00',
              endedAt: '2026-12-29 10:00:05',
              successCount: null,
              failedCount: null,
              errorCode: null,
              message: null,
              instanceId: null,
            },
          ],
          total: 1,
          page: 1,
          pageSize: 10,
          totalPages: 1,
        };
      }
      if (call.method === 'POST' && call.path === '/api/v1/acl/tasks/task-run/cancel') {
        return {
          taskId: 'task-run',
          instanceId: null,
          parentInstanceId: null,
          taskType: 'STRESS',
          state: 'CANCELLING',
          progressPercent: 30,
          retryCount: 0,
          maxRetry: 0,
          submittedAt: null,
          startedAt: null,
          finishedAt: null,
          cancelable: true,
          errorCode: null,
          errorMessage: null,
        };
      }
      throw new Error(`unexpected call ${call.method} ${call.path}`);
    });
    const wrapper2 = mount(AclTaskMonitorPage);
    await flushPromises();
    await nextTick();
    confirmSpy.mockClear();
    await wrapper2.find('[data-testid="row-cancel-task-run"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    const cancelCall = cancelBackend.calls.find((call) => call.method === 'POST');
    expect(cancelCall?.path).toBe('/api/v1/acl/tasks/task-run/cancel');
    expect(cancelCall?.body?.reason).toBe('manual cancel from datamid-admin');
    expect(wrapper2.find('[data-testid="acl-task-action-message"]').exists()).toBe(true);
    expect(listCalls).toBeGreaterThanOrEqual(2);
    expect(backend.calls.length).toBeGreaterThan(0);
    wrapper2.unmount();
  });
});
