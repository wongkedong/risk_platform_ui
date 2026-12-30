import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { httpClient, initTheme } from '@risk-platform/shared-ui';
import LoginPage from '../src/pages/LoginPage.vue';
import PortalLayout from '../src/layouts/PortalLayout.vue';
import DownloadCenterDrawer from '../src/components/DownloadCenterDrawer.vue';
import { createPortalRouter, portalMenuGroups, resetPortalRoutes } from '../src/router';
import { authStore } from '../src/stores/authStore';
import {
  getDashboardWidgets,
  getExtensionRoutes,
  listExtensions,
  registerExtension,
  resetExtensions,
  setupExtensions,
} from '../src/extensions/registry';
import smokeExtension from '../src/extensions/smokeExt';

interface ApiCall {
  path: string;
  method: string;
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

function mockResponse(data: unknown, status = 200) {
  const payload = JSON.stringify(envelope(data));
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    text: async () => payload,
    json: async () => envelope(data),
  } as unknown as Response;
}

function installBackend(handler: (call: ApiCall) => unknown | Response): ApiCall[] {
  const calls: ApiCall[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const parsed = new URL(url, 'http://localhost');
    const call: ApiCall = {
      path: parsed.pathname,
      method: (init?.method ?? 'GET').toUpperCase(),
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
    'datamid:datasource:view',
    'datamid:model:view',
    'datamid:etl:view',
    'datamid:task:view',
    'datamid:cache:view',
  ],
  menus: [],
};

const NORMAL_PROFILE = {
  user: {
    userId: 'u1001',
    username: '业务用户',
    orgId: 'ORG1',
    adminFlag: 'N',
    status: 1,
    admin: false,
  },
  roles: [{ roleId: 'R1', roleName: '业务查询' }],
  permissions: ['platform:dict:view'],
  menus: [],
};

function capabilities(modules: Array<{ moduleId: string; enabled?: boolean }> = []) {
  const base = [
    { moduleId: 'platform-core', name: 'Platform Core', version: '1.0.0', requiredModules: [], enabled: true },
    { moduleId: 'datamid-spi', name: 'DataMid SPI', version: '1.0.0', requiredModules: ['platform-core'], enabled: true },
    { moduleId: 'risk-ext-api', name: 'Risk Extension API', version: '1.0.0', requiredModules: ['platform-core'], enabled: true },
  ];
  const custom = modules.map((module) => ({
    moduleId: module.moduleId,
    name: module.moduleId,
    version: '1.0.0',
    requiredModules: ['platform-core'],
    enabled: module.enabled !== false,
  }));
  const merged = [...base];
  for (const module of custom) {
    const existing = merged.findIndex((item) => item.moduleId === module.moduleId);
    if (existing >= 0) {
      merged[existing] = module;
    } else {
      merged.push(module);
    }
  }
  return { modules: merged, total: merged.length };
}

beforeEach(() => {
  localStorage.clear();
  authStore.resetSession();
  resetPortalRoutes();
  resetExtensions();
  MockEventSource.instances = [];
  vi.stubGlobal('EventSource', MockEventSource);
});

afterEach(() => {
  authStore.resetSession();
  resetPortalRoutes();
  resetExtensions();
  localStorage.clear();
  initTheme('light');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('risk-portal guards and dynamic routes (T2-5-01 / T2-5-02)', () => {
  it('mounts datamid admin routes and menu groups for administrators', async () => {
    installBackend((call) => {
      if (call.path === '/api/v1/platform/profile') {
        return ADMIN_PROFILE;
      }
      if (call.path === '/api/v1/platform/capabilities') {
        return capabilities();
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });
    httpClient.setTokens({ accessToken: 'admin-token', refreshToken: 'admin-refresh' });

    const router = createPortalRouter({ history: createMemoryHistory() });
    await router.push('/home');
    await router.isReady();

    expect(router.currentRoute.value.path).toBe('/home');
    const paths = router.getRoutes().map((route) => route.path);
    expect(paths).toContain('/datamid/datasources');
    expect(paths).toContain('/datamid/models');
    expect(paths).toContain('/datamid/etl');
    expect(paths).toContain('/datamid/tasks');
    expect(paths).toContain('/datamid/cache');
    expect(paths).toContain('/datamid/semantic');

    const group = portalMenuGroups.value.find((item) => item.key === 'datamid');
    expect(group?.title).toBe('中台配置');
    expect(group?.children.map((leaf) => leaf.path)).toEqual([
      '/datamid/datasources',
      '/datamid/models',
      '/datamid/etl',
      '/datamid/tasks',
      '/datamid/cache',
      '/datamid/semantic',
    ]);

    await router.push('/datamid/datasources');
    expect(router.currentRoute.value.path).toBe('/datamid/datasources');
  });

  it('hides datamid menus and redirects direct URL access to /403 for normal users', async () => {
    installBackend((call) => {
      if (call.path === '/api/v1/platform/profile') {
        return NORMAL_PROFILE;
      }
      if (call.path === '/api/v1/platform/capabilities') {
        return capabilities();
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });
    httpClient.setTokens({ accessToken: 'user-token', refreshToken: 'user-refresh' });

    const router = createPortalRouter({ history: createMemoryHistory() });
    await router.push('/home');
    await router.isReady();

    expect(portalMenuGroups.value.some((group) => group.key === 'datamid')).toBe(false);
    const paths = router.getRoutes().map((route) => route.path);
    expect(paths).not.toContain('/datamid/datasources');

    await router.push('/datamid/datasources');
    expect(router.currentRoute.value.path).toBe('/403');
  });

  it('blocks routes whose capability module is disabled even for administrators', async () => {
    installBackend((call) => {
      if (call.path === '/api/v1/platform/profile') {
        return ADMIN_PROFILE;
      }
      if (call.path === '/api/v1/platform/capabilities') {
        return capabilities([{ moduleId: 'datamid-spi', enabled: false }]);
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });
    httpClient.setTokens({ accessToken: 'admin-token' });

    const router = createPortalRouter({ history: createMemoryHistory() });
    await router.push('/datamid/datasources');
    await router.isReady();

    expect(router.currentRoute.value.path).toBe('/403');
    expect(portalMenuGroups.value.some((group) => group.key === 'datamid')).toBe(false);
  });

  it('redirects unauthenticated access to login with redirect query', async () => {
    const router = createPortalRouter({ history: createMemoryHistory() });
    await router.push('/datamid/models');
    await router.isReady();

    expect(router.currentRoute.value.path).toBe('/login');
    expect(router.currentRoute.value.query.redirect).toBe('/datamid/models');
  });
});

describe('customer extension registry (T2-5-03)', () => {
  it('registers the smoke extension manifest with route and dashboard widget', async () => {
    await setupExtensions(smokeExtension);
    expect(listExtensions().map((item) => item.id)).toEqual(['smoke']);
    expect(getExtensionRoutes().map((route) => route.path)).toEqual(['/ext/smoke']);
    expect(getDashboardWidgets().map((widget) => widget.id)).toEqual(['smoke-ext-widget']);
    expect(() => registerExtension(smokeExtension)).toThrow(/already registered/);
  });

  it('mounts extension route only when VITE_CUST_EXT style manifest is registered and module enabled', async () => {
    installBackend((call) => {
      if (call.path === '/api/v1/platform/profile') {
        return ADMIN_PROFILE;
      }
      if (call.path === '/api/v1/platform/capabilities') {
        return capabilities([{ moduleId: 'cust-smoke', enabled: true }]);
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });
    await setupExtensions(smokeExtension);
    httpClient.setTokens({ accessToken: 'admin-token' });

    const router = createPortalRouter({ history: createMemoryHistory() });
    await router.push('/ext/smoke');
    await router.isReady();

    expect(router.currentRoute.value.path).toBe('/ext/smoke');
    const extGroup = portalMenuGroups.value.find((group) => group.key === 'extensions');
    expect(extGroup?.children.map((leaf) => leaf.path)).toEqual(['/ext/smoke']);
  });
});

describe('login page', () => {
  it('loads captcha and submits credentials with Enter-capable form then navigates to redirect target', async () => {
    const calls = installBackend((call) => {
      if (call.method === 'GET' && call.path === '/api/v1/auth/captcha') {
        return { captchaId: 'cap-1', imageBase64: 'data:image/png;base64,AAA', expiresInSeconds: 120 };
      }
      if (call.method === 'POST' && call.path === '/api/v1/auth/login') {
        if (call.body?.captchaCode === 'ABCD') {
          return { accessToken: 'token-1', refreshToken: 'refresh-1', expiresIn: 1800 };
        }
        return new Error('invalid captcha');
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/login', component: LoginPage },
        { path: '/home', component: { template: '<div>home</div>' } },
        { path: '/datamid/datasources', component: { template: '<div>ds</div>' } },
      ],
    });
    await router.push('/login?redirect=/datamid/datasources');
    await router.isReady();

    const wrapper = mount(LoginPage, { global: { plugins: [router] } });
    await flushPromises();
    await nextTick();

    expect(wrapper.find('[data-testid="login-page"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="login-theme-toggle"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="login-captcha-image"]').attributes('src')).toContain(
      'data:image/png;base64',
    );
    await wrapper.find('[data-testid="login-username"]').setValue('padmin');
    await wrapper.find('[data-testid="login-password"]').setValue('Admin@12345');
    await wrapper.find('[data-testid="login-captcha"]').setValue('ABCD');
    await wrapper.find('[data-testid="login-form"]').trigger('submit');
    await flushPromises();
    await nextTick();

    const loginCall = calls.find((call) => call.path === '/api/v1/auth/login');
    expect(loginCall?.body).toMatchObject({
      username: 'padmin',
      password: 'Admin@12345',
      captchaId: 'cap-1',
      captchaCode: 'ABCD',
    });
    expect(httpClient.authTokenStore.getAccessToken()).toBe('token-1');
    expect(router.currentRoute.value.path).toBe('/datamid/datasources');
    wrapper.unmount();
  });

  it('shows account locked message when backend returns 70004', async () => {
    installBackend((call) => {
      if (call.method === 'GET' && call.path === '/api/v1/auth/captcha') {
        return { captchaId: 'cap-2', imageBase64: 'data:image/png;base64,BBB', expiresInSeconds: 120 };
      }
      if (call.method === 'POST' && call.path === '/api/v1/auth/login') {
        const payload = JSON.stringify({
          code: '70004',
          message: '账号已锁定，请稍后再试',
          data: null,
          traceId: 'trace-lock',
          timestamp: '2026-12-29T00:00:00+08:00',
        });
        return {
          ok: false,
          status: 423,
          headers: { get: () => 'application/json' },
          text: async () => payload,
        } as unknown as Response;
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/login', component: LoginPage },
        { path: '/home', component: { template: '<div>home</div>' } },
      ],
    });
    await router.push('/login');
    await router.isReady();
    const wrapper = mount(LoginPage, { global: { plugins: [router] } });
    await flushPromises();

    await wrapper.find('[data-testid="login-username"]').setValue('padmin');
    await wrapper.find('[data-testid="login-password"]').setValue('wrong-pass1');
    await wrapper.find('[data-testid="login-captcha"]').setValue('ABCD');
    await wrapper.find('[data-testid="login-form"]').trigger('submit');
    await flushPromises();
    await nextTick();

    expect(wrapper.find('[data-testid="login-error"]').text()).toContain('账号已锁定');
    wrapper.unmount();
  });
});

describe('portal shell layout (T4B-1-03)', () => {
  it('renders business day, lite/full spec badge, theme switcher and download center interactions', async () => {
    const calls = installBackend((call) => {
      if (call.method === 'GET' && call.path === '/api/v1/platform/biz-date') {
        return { bizDate: '2026-12-29', sysDate: '2026-12-30', jxuSysDate: '2026-12-29' };
      }
      if (call.method === 'GET' && call.path === '/api/v1/platform/downloads') {
        return { records: [], total: 0, page: 1, pageSize: 10, totalPages: 0 };
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });
    authStore.state.profile = ADMIN_PROFILE as any;
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/',
          component: PortalLayout,
          children: [
            {
              path: 'home',
              component: { template: '<div>home</div>' },
              meta: { title: '工作台' },
            },
          ],
        },
      ],
    });
    await router.push('/home');
    await router.isReady();

    const wrapper = mount(PortalLayout, { global: { plugins: [router] } });
    await flushPromises();
    await nextTick();

    expect(wrapper.find('[data-testid="portal-layout"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="biz-date-pill"]').text()).toContain('2026-12-29');
    expect(wrapper.find('[data-testid="spec-badge"]').text().toLowerCase()).toMatch(/lite|full/);
    expect(wrapper.find('[data-testid="current-user"]').text()).toContain('超级管理员');
    expect(wrapper.find('[data-testid="open-download-center"]').exists()).toBe(true);

    await wrapper.find('[data-testid="toggle-sidebar"]').trigger('click');
    expect(wrapper.find('[data-testid="portal-layout"]').classes()).toContain(
      'portal-shell--collapsed',
    );

    await wrapper.find('[data-testid="toggle-theme"]').trigger('click');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await wrapper.find('[data-testid="open-download-center"]').trigger('click');
    await flushPromises();
    await nextTick();
    expect(wrapper.find('[data-testid="download-drawer"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="download-empty"]').exists()).toBe(true);
    expect(calls.some((call) => call.path === '/api/v1/platform/biz-date')).toBe(true);
    wrapper.unmount();
  });
});

describe('download center drawer', () => {
  function downloadRecord(overrides: Record<string, unknown> = {}) {
    return {
      taskId: 'task-run',
      taskType: 'EXPORT',
      source: 'export_task',
      name: '持仓导出',
      functionCode: 'EXPORT_HOLDING',
      fileType: 'xlsx',
      status: 'RUNNING',
      fileName: 'holding.xlsx',
      resultFile: null,
      reusltFile: '/export/holding.xlsx',
      fileSize: '1024',
      totalRows: 100,
      totalDataSize: null,
      currentProgress: '30',
      errorCode: null,
      errorMessage: null,
      createdAt: '2026-12-29 10:00:00',
      updatedAt: '2026-12-29 10:00:05',
      ...overrides,
    };
  }

  function downloadPage(records: unknown[]) {
    return {
      records,
      total: records.length,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    };
  }

  it('lists download tasks, tracks SSE progress and refreshes on terminal event', async () => {
    let listCalls = 0;
    installBackend((call) => {
      if (call.method === 'GET' && call.path === '/api/v1/platform/downloads') {
        listCalls += 1;
        const finished = listCalls > 1;
        return downloadPage([
          downloadRecord({
            status: finished ? 'SUCCEEDED' : 'RUNNING',
            currentProgress: finished ? '100' : '30',
          }),
          downloadRecord({
            taskId: 'task-done',
            taskType: 'DOWNLOAD',
            source: 'user_download_task',
            name: '已完成任务',
            status: 'SUCCEEDED',
            fileName: 'done.csv',
            reusltFile: null,
            currentProgress: '100',
          }),
        ]);
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });

    const wrapper = mount(DownloadCenterDrawer, { props: { modelValue: true } });
    await flushPromises();
    await nextTick();
    await nextTick();

    expect(wrapper.find('[data-testid="download-item-task-run"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="download-item-task-done"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="download-cancel-task-done"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="download-cancel-task-run"]').exists()).toBe(true);

    const source = MockEventSource.instances.at(-1);
    expect(source?.url).toBe('/api/v1/acl/tasks/task-run/events/stream');
    source?.emit('progress', {
      type: 'progress',
      taskId: 'task-run',
      seq: 1,
      state: 'RUNNING',
      phase: 'WRITE',
      progressPercent: 80,
      message: 'writing',
      timestamp: '2026-12-29T10:00:01Z',
    });
    await nextTick();
    expect(wrapper.find('[data-testid="download-sse-progress"]').text()).toContain('RUNNING');
    expect(wrapper.find('[data-testid="download-sse-progress"]').text()).toContain('WRITE');

    source?.emit('terminal', {
      type: 'terminal',
      taskId: 'task-run',
      seq: 2,
      state: 'SUCCEEDED',
      phase: 'TERMINAL',
      progressPercent: 100,
      message: 'done',
      timestamp: '2026-12-29T10:00:02Z',
    });
    await flushPromises();
    await nextTick();
    await nextTick();

    expect(listCalls).toBeGreaterThanOrEqual(2);
    expect(wrapper.find('[data-testid="download-notices"]').text()).toContain('task-run');
    wrapper.unmount();
  });

  it('cancels an active download task and refreshes the list', async () => {
    let cancelled = false;
    const calls = installBackend((call) => {
      if (call.method === 'GET' && call.path === '/api/v1/platform/downloads') {
        return downloadPage([
          downloadRecord({ status: cancelled ? 'CANCELLED' : 'RUNNING' }),
        ]);
      }
      if (call.method === 'POST' && call.path === '/api/v1/platform/downloads/task-run/cancel') {
        cancelled = true;
        return { taskId: 'task-run', cancelled: true, status: 'CANCELLED' };
      }
      return new Error(`unexpected call ${call.method} ${call.path}`);
    });

    const wrapper = mount(DownloadCenterDrawer, { props: { modelValue: true } });
    await flushPromises();
    await nextTick();
    await nextTick();

    await wrapper.find('[data-testid="download-cancel-task-run"]').trigger('click');
    await flushPromises();
    await nextTick();

    const cancelCall = calls.find((call) => call.path.endsWith('/downloads/task-run/cancel'));
    expect(cancelCall?.method).toBe('POST');
    expect(wrapper.find('[data-testid="download-notices"]').text()).toContain('task-run');
    expect(wrapper.find('[data-testid="download-cancel-task-run"]').exists()).toBe(false);
    wrapper.unmount();
  });
});
