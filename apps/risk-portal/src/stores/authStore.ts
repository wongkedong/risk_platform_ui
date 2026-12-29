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

export interface AuthState {
  token: string | null;
  profile: PortalProfile | null;
  capabilities: CapabilityModule[];
  initialized: boolean;
  bootstrapping: boolean;
}

const state = reactive<AuthState>({
  token: httpClient.authTokenStore.getAccessToken(),
  profile: null,
  capabilities: [],
  initialized: false,
  bootstrapping: false,
});

let bootstrapPromise: Promise<void> | null = null;

function syncTokenFromStore(): void {
  state.token = httpClient.authTokenStore.getAccessToken();
}

async function login(payload: LoginPayload): Promise<void> {
  const tokens = await loginApi(payload);
  httpClient.setTokens(tokens);
  state.token = tokens.accessToken;
  state.initialized = false;
  state.profile = null;
  state.capabilities = [];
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

const permissions = computed(() => state.profile?.permissions ?? []);
const roles = computed(() => state.profile?.roles ?? []);
const user = computed(() => state.profile?.user ?? null);
const isAdmin = computed(() => Boolean(state.profile?.user?.admin));
const enabledModules = computed(() => state.capabilities.filter((module) => module.enabled));

export const authStore = {
  state,
  permissions,
  roles,
  user,
  isAdmin,
  enabledModules,
  login,
  bootstrap,
  logout,
  resetSession,
  hasToken,
  hasPermission,
  isModuleEnabled,
  syncTokenFromStore,
};

export function useAuthStore() {
  return authStore;
}
