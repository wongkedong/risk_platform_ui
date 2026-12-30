import { computed, reactive } from 'vue';
import {
  checkPermission,
  clearPermissions,
  httpClient,
  setPermissions,
} from '@risk-platform/shared-ui';
import {
  fetchCapabilities,
  fetchProfile,
  login as loginApi,
  logout as logoutApi,
  type CapabilityModule,
  type LoginPayload,
  type PortalProfile,
} from '../api/portalApi';

export type WorkspaceCode = 'BUSINESS' | 'ADMIN';

export interface WorkspaceTab {
  path: string;
  title: string;
  closable: boolean;
}

export interface AuthState {
  token: string | null;
  profile: PortalProfile | null;
  capabilities: CapabilityModule[];
  initialized: boolean;
  bootstrapping: boolean;
  workspaces: WorkspaceCode[];
  activeWorkspace: WorkspaceCode;
  bizTabs: WorkspaceTab[];
  adminTabs: WorkspaceTab[];
}

function initialBizTabs(): WorkspaceTab[] {
  return [{ path: '/home', title: '工作台', closable: false }];
}

function initialAdminTabs(): WorkspaceTab[] {
  return [{ path: '/admin', title: '管理概览', closable: false }];
}

const state = reactive<AuthState>({
  token: httpClient.authTokenStore.getAccessToken(),
  profile: null,
  capabilities: [],
  initialized: false,
  bootstrapping: false,
  workspaces: [],
  activeWorkspace: 'BUSINESS',
  bizTabs: initialBizTabs(),
  adminTabs: initialAdminTabs(),
});

let bootstrapPromise: Promise<void> | null = null;

function syncTokenFromStore(): void {
  state.token = httpClient.authTokenStore.getAccessToken();
}

function resolveWorkspaces(profile: PortalProfile | null): WorkspaceCode[] {
  const declared = Array.isArray(profile?.workspaces) ? profile?.workspaces ?? [] : [];
  const normalized = declared
    .map((item) => String(item).toUpperCase())
    .filter((item): item is WorkspaceCode => item === 'BUSINESS' || item === 'ADMIN');
  if (normalized.length > 0) {
    return Array.from(new Set(normalized));
  }
  const adminFlag = String(profile?.user?.adminFlag ?? '').toUpperCase();
  if (profile?.user?.admin || adminFlag === 'S' || profile?.user?.userId === 'padmin') {
    return ['BUSINESS', 'ADMIN'];
  }
  if (adminFlag === 'Y') {
    return ['ADMIN'];
  }
  return ['BUSINESS'];
}

function resetWorkspaceState(): void {
  state.workspaces = [];
  state.activeWorkspace = 'BUSINESS';
  state.bizTabs = initialBizTabs();
  state.adminTabs = initialAdminTabs();
}

async function login(payload: LoginPayload): Promise<void> {
  const tokens = await loginApi(payload);
  httpClient.setTokens(tokens);
  state.token = tokens.accessToken;
  state.initialized = false;
  state.profile = null;
  state.capabilities = [];
  resetWorkspaceState();
  clearPermissions();
}

async function bootstrap(force = false): Promise<void> {
  if (state.initialized && !force) {
    return;
  }
  if (bootstrapPromise) {
    return bootstrapPromise;
  }
  state.bootstrapping = true;
  bootstrapPromise = (async () => {
    try {
      const [profile, capabilities] = await Promise.all([fetchProfile(), fetchCapabilities()]);
      state.profile = profile;
      state.capabilities = Array.isArray(capabilities?.modules) ? capabilities.modules : [];
      setPermissions(profile?.permissions ?? [], { admin: Boolean(profile?.user?.admin) });
      state.workspaces = resolveWorkspaces(profile);
      if (!state.workspaces.includes(state.activeWorkspace)) {
        state.activeWorkspace = state.workspaces[0] ?? 'BUSINESS';
      }
      state.initialized = true;
      syncTokenFromStore();
    } finally {
      state.bootstrapping = false;
      bootstrapPromise = null;
    }
  })();
  return bootstrapPromise;
}

function resetSession(): void {
  httpClient.clearTokens();
  clearPermissions();
  state.token = null;
  state.profile = null;
  state.capabilities = [];
  state.initialized = false;
  state.bootstrapping = false;
  resetWorkspaceState();
}

async function logout(): Promise<void> {
  try {
    if (hasToken()) {
      await logoutApi();
    }
  } catch {
    // Logout must always clear local credentials even when revocation call fails.
  } finally {
    resetSession();
  }
}

function hasToken(): boolean {
  const current = state.token ?? httpClient.authTokenStore.getAccessToken();
  return typeof current === 'string' && current.length > 0;
}

function hasPermission(code: string | null | undefined): boolean {
  if (!code) {
    return true;
  }
  if (state.profile?.user?.admin) {
    return true;
  }
  return checkPermission(code);
}

function isModuleEnabled(moduleId: string | null | undefined): boolean {
  if (!moduleId) {
    return true;
  }
  return state.capabilities.some((module) => module.moduleId === moduleId && module.enabled === true);
}

function canAccessWorkspace(workspace: WorkspaceCode): boolean {
  return state.workspaces.includes(workspace);
}

function setActiveWorkspace(workspace: WorkspaceCode): void {
  if (canAccessWorkspace(workspace)) {
    state.activeWorkspace = workspace;
  }
}

function switchWorkspace(workspace: WorkspaceCode): boolean {
  if (!canAccessWorkspace(workspace)) {
    return false;
  }
  state.activeWorkspace = workspace;
  return true;
}

function defaultLandingPath(): string {
  if (canAccessWorkspace('BUSINESS')) {
    return '/home';
  }
  if (canAccessWorkspace('ADMIN')) {
    return '/admin';
  }
  return '/home';
}

function tabListOf(workspace: WorkspaceCode): WorkspaceTab[] {
  return workspace === 'ADMIN' ? state.adminTabs : state.bizTabs;
}

function ensureTab(
  workspace: WorkspaceCode,
  path: string,
  title: string,
  closable: boolean,
): void {
  if (!path || path === '/login') {
    return;
  }
  const tabs = tabListOf(workspace);
  const existing = tabs.find((tab) => tab.path === path);
  if (existing) {
    existing.title = title;
    return;
  }
  const next = [...tabs, { path, title, closable }];
  if (workspace === 'ADMIN') {
    state.adminTabs = next;
  } else {
    state.bizTabs = next;
  }
}

function closeTab(workspace: WorkspaceCode, path: string): void {
  const tabs = tabListOf(workspace);
  const next = tabs.filter((tab) => tab.path !== path);
  if (workspace === 'ADMIN') {
    state.adminTabs = next;
  } else {
    state.bizTabs = next;
  }
}

const permissions = computed(() => state.profile?.permissions ?? []);
const roles = computed(() => state.profile?.roles ?? []);
const user = computed(() => state.profile?.user ?? null);
const isAdmin = computed(() => Boolean(state.profile?.user?.admin));
const enabledModules = computed(() => state.capabilities.filter((module) => module.enabled));
const workspaces = computed(() => state.workspaces);
const activeWorkspace = computed(() => state.activeWorkspace);
const bizTabs = computed(() => state.bizTabs);
const adminTabs = computed(() => state.adminTabs);
const canSwitchWorkspace = computed(
  () => state.workspaces.includes('BUSINESS') && state.workspaces.includes('ADMIN'),
);

export const authStore = {
  state,
  permissions,
  roles,
  user,
  isAdmin,
  enabledModules,
  workspaces,
  activeWorkspace,
  bizTabs,
  adminTabs,
  canSwitchWorkspace,
  login,
  bootstrap,
  logout,
  resetSession,
  hasToken,
  hasPermission,
  isModuleEnabled,
  canAccessWorkspace,
  setActiveWorkspace,
  switchWorkspace,
  defaultLandingPath,
  ensureTab,
  closeTab,
  syncTokenFromStore,
};

export function useAuthStore() {
  return authStore;
}
