import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { httpClient, initTheme } from '@risk-platform/shared-ui';
import PortalLayout from '../src/layouts/PortalLayout.vue';
import AdminLayout from '../src/layouts/AdminLayout.vue';
import {
  adminMenuGroups,
  createPortalRouter,
  portalMenuGroups,
  resetPortalRoutes,
} from '../src/router';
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
    traceId: 'trace-workspace-test',
    timestamp: '2026-12-30T09:00:00+08:00',
    path: '/api/v1/test',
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

function capabilities() {
  const ids = [
    'platform-core',
    'datamid-spi',
    'risk-ext-api',
    'masterdata',
    'monitoring',
    'fivelevel',
    'threelist',
    'performance',
    'stresstest',
  ];
  const modules = ids.map((moduleId) => ({
    moduleId,
    name: moduleId,
    version: '1.0.0',
    requiredModules: ['platform-core'],
    enabled: true,
  }));
  return { modules, total: modules.length };
}

const ANALYST_PROFILE = {
  user: {
    userId: 'analyst',
    username: '业务分析员',
    orgId: 'ORG-1',
    adminFlag: 'N',
    status: 1,
    admin: false,
  },
  roles: [{ roleId: 'ROLE_ANALYST', roleName: '业务分析员角色' }],
  permissions: ['md:portfolio:view', 'monitoring:overview:view', 'performance:winrate:view'],
  workspaces: ['BUSINESS'],
  menus: [],
  menusByWorkspace: { BUSINESS: [] },
};

const SYSADMIN_PROFILE = {
  user: {
    userId: 'sysadmin',
    username: '系统管理员',
    orgId: 'ROOT',
    adminFlag: 'Y',
    status: 1,
    admin: false,
  },
  roles: [{ roleId: 'ROLE_SYSADMIN', roleName: '系统管理员角色' }],
  permissions: [
    'datamid:datasource:view',
    'datamid:model:view',
    'datamid:etl:view',
    'datamid:task:view',
    'datamid:cache:view',
    'datamid:semantic:write',
  ],
  workspaces: ['ADMIN'],
  menus: [],
  menusByWorkspace: { ADMIN: [] },
};

const DUAL_ADMIN_PROFILE = {
  user: {
    userId: 'admin',
    username: '双空间管理员',
    orgId: 'ROOT',
    adminFlag: 'S',
    status: 1,
    admin: true,
  },
  roles: [{ roleId: 'ROLE_DUAL', roleName: '双空间管理员角色' }],
  permissions: [
    'md:portfolio:view',
    'monitoring:overview:view',
    'performance:winrate:view',
    'datamid:datasource:view',
    'datamid:model:view',
    'datamid:etl:view',
    'datamid:task:view',
    'datamid:cache:view',
    'datamid:semantic:write',
  ],
  workspaces: ['BUSINESS', 'ADMIN'],
  menus: [],
  menusByWorkspace: { BUSINESS: [], ADMIN: [] },
};

function installBackend(profile: unknown): ApiCall[] {
  const calls: ApiCall[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const parsed = new URL(url, 'http://localhost');
    const call: ApiCall = {
      path: parsed.pathname,
      method: (init?.method ?? 'GET').toUpperCase(),
    };
    calls.push(call);
    if (call.path === '/api/v1/platform/profile') {
      return mockResponse(profile);
    }
    if (call.path === '/api/v1/platform/capabilities') {
      return mockResponse(capabilities());
    }
    if (call.path === '/api/v1/platform/biz-date') {
      return mockResponse({ bizDate: '2026-12-30', sysDate: '2026-12-30', jxuSysDate: '2026-12-30' });
    }
    if (call.path === '/api/v1/platform/downloads') {
      return mockResponse({ records: [], total: 0, page: 1, pageSize: 10, totalPages: 0 });
    }
    return new Error(`unexpected call ${call.method} ${call.path}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

beforeEach(() => {
  localStorage.clear();
  authStore.resetSession();
  resetPortalRoutes();
  initTheme('light');
});

afterEach(() => {
  authStore.resetSession();
  resetPortalRoutes();
  localStorage.clear();
  initTheme('light');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Phase 4C dual workspace separation (T4C-2-01 / 02 / 03)', () => {
  it('T4C-2-01 analyst only sees business menus, has no admin switch and is blocked from /admin/**', async () => {
    installBackend(ANALYST_PROFILE);
    httpClient.setTokens({ accessToken: 'analyst-token', refreshToken: 'analyst-refresh' });

    const router = createPortalRouter({ history: createMemoryHistory() });
    await router.push('/home');
    await router.isReady();
    await flushPromises();

    expect(router.currentRoute.value.path).toBe('/home');
    expect(authStore.state.workspaces).toEqual(['BUSINESS']);
    expect(authStore.state.activeWorkspace).toBe('BUSINESS');
    expect(portalMenuGroups.value.some((group) => group.key === 'masterdata')).toBe(true);
    expect(portalMenuGroups.value.some((group) => group.key === 'datamid')).toBe(false);
    expect(adminMenuGroups.value).toHaveLength(0);

    const wrapper = mount(PortalLayout, {
      global: { plugins: [router], stubs: { RouterView: true } },
    });
    await flushPromises();
    await nextTick();

    expect(wrapper.find('[data-testid="portal-layout"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="menu-group-masterdata"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="workspace-switch"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="admin-menu-group-datamid"]').exists()).toBe(false);
    wrapper.unmount();

    await router.push('/admin/datasources');
    expect(router.currentRoute.value.path).toBe('/403');
  });

  it('T4C-2-02 sysadmin lands in /admin and only renders admin menus without business menus', async () => {
    installBackend(SYSADMIN_PROFILE);
    httpClient.setTokens({ accessToken: 'sysadmin-token', refreshToken: 'sysadmin-refresh' });

    const router = createPortalRouter({ history: createMemoryHistory() });
    await router.push('/');
    await router.isReady();
    await flushPromises();

    expect(router.currentRoute.value.path).toBe('/admin');
    expect(authStore.state.workspaces).toEqual(['ADMIN']);
    expect(authStore.state.activeWorkspace).toBe('ADMIN');
    expect(portalMenuGroups.value).toHaveLength(0);
    expect(adminMenuGroups.value.find((group) => group.key === 'datamid')?.children.length).toBe(6);

    const wrapper = mount(AdminLayout, {
      global: { plugins: [router], stubs: { RouterView: true } },
    });
    await flushPromises();
    await nextTick();

    expect(wrapper.find('[data-testid="admin-layout"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="workspace-badge"]').text()).toContain('管理控制台');
    expect(wrapper.find('[data-testid="admin-menu-group-datamid"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="menu-group-masterdata"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="workspace-switch"]').exists()).toBe(false);
    wrapper.unmount();

    await router.push('/masterdata/portfolios');
    expect(router.currentRoute.value.path).toBe('/admin');
  });

  it('T4C-2-03 dual-workspace admin switches spaces with isolated business/admin tabs', async () => {
    installBackend(DUAL_ADMIN_PROFILE);
    httpClient.setTokens({ accessToken: 'admin-token', refreshToken: 'admin-refresh' });

    const router = createPortalRouter({ history: createMemoryHistory() });
    await router.push('/home');
    await router.isReady();
    await flushPromises();

    expect(router.currentRoute.value.path).toBe('/home');
    expect(authStore.state.workspaces).toEqual(['BUSINESS', 'ADMIN']);
    expect(authStore.state.activeWorkspace).toBe('BUSINESS');

    const portal = mount(PortalLayout, {
      global: { plugins: [router], stubs: { RouterView: true } },
    });
    await flushPromises();
    await nextTick();

    const switchButton = portal.find('[data-testid="workspace-switch"]');
    expect(switchButton.exists()).toBe(true);
    expect(switchButton.text()).toContain('管理控制台');
    expect(authStore.state.bizTabs.map((tab) => tab.path)).toEqual(['/home']);
    expect(authStore.state.adminTabs.map((tab) => tab.path)).toEqual(['/admin']);

    await switchButton.trigger('click');
    await flushPromises();
    await nextTick();
    expect(router.currentRoute.value.path).toBe('/admin');
    expect(authStore.state.activeWorkspace).toBe('ADMIN');
    portal.unmount();

    const admin = mount(AdminLayout, {
      global: { plugins: [router], stubs: { RouterView: true } },
    });
    await flushPromises();
    await nextTick();
    expect(admin.find('[data-testid="workspace-badge"]').text()).toContain('管理控制台');
    const backButton = admin.find('[data-testid="workspace-switch"]');
    expect(backButton.exists()).toBe(true);
    expect(backButton.text()).toContain('业务工作台');
    expect(admin.find('[data-testid="admin-menu-group-datamid"]').exists()).toBe(true);

    await router.push('/admin/datasources');
    await flushPromises();
    await nextTick();
    expect(router.currentRoute.value.path).toBe('/admin/datasources');
    expect(authStore.state.adminTabs.map((tab) => tab.path)).toContain('/admin/datasources');
    expect(authStore.state.bizTabs.map((tab) => tab.path)).not.toContain('/admin/datasources');

    await backButton.trigger('click');
    await flushPromises();
    await nextTick();
    expect(router.currentRoute.value.path).toBe('/home');
    expect(authStore.state.activeWorkspace).toBe('BUSINESS');
    expect(authStore.state.bizTabs.map((tab) => tab.path)).toContain('/home');
    expect(authStore.state.bizTabs.map((tab) => tab.path)).not.toContain('/admin/datasources');
    expect(authStore.state.adminTabs.map((tab) => tab.path)).toContain('/admin/datasources');
    admin.unmount();
  });
});
