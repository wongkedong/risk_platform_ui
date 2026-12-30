<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router';
import { useTheme } from '@risk-platform/shared-ui';
import DownloadCenterDrawer from '../components/DownloadCenterDrawer.vue';
import { changePassword, fetchBizDate, type BizDateView } from '../api/portalApi';
import { authStore, type WorkspaceTab } from '../stores/authStore';
import {
  adminMenuGroups,
  resetPortalRoutes,
  toAdminPath,
  type PortalMenuGroup,
  type PortalMenuLeaf,
} from '../router';

type TabItem = WorkspaceTab;

const route = useRoute();
const router = useRouter();
const { isDark, toggleTheme } = useTheme();

const sidebarCollapsed = ref(false);
const platformSpec = computed<'lite' | 'full'>(() => {
  const raw = String(import.meta.env.VITE_PLATFORM_SPEC ?? '').trim().toLowerCase();
  return raw === 'full' ? 'full' : 'lite';
});

function toggleSidebar(): void {
  sidebarCollapsed.value = !sidebarCollapsed.value;
}

const user = computed(() => authStore.user.value);
const roles = computed(() => authStore.roles.value);
const roleText = computed(() =>
  roles.value.length > 0 ? roles.value.map((role) => role.roleName).join(' / ') : '普通用户',
);
const canSwitchWorkspace = computed(() => authStore.canSwitchWorkspace.value);

const ADMIN_MODULE_ROUTE: Record<string, string> = {
  DM_DATASOURCE: '/admin/datasources',
  DM_MODEL: '/admin/models',
  DM_ETL: '/admin/etl',
  DM_TASK: '/admin/tasks',
  DM_CACHE: '/admin/cache',
  P4C_SEMANTIC: '/admin/semantic',
  P4C_ADMIN_USER: '/admin/users',
  P4C_ADMIN_ROLE: '/admin/roles',
  P4C_ADMIN_ORG: '/admin/orgs',
  P4C_ADMIN_MENU: '/admin/menus',
  P4C_DICT: '/admin/dicts',
  P4C_BIZDATE: '/admin/biz-date',
  P4C_DQ: '/admin/data-quality',
  P4C_CONFIGPACK: '/admin/config-packs',
};

function backendMenuPath(moduleId: string, urlPath: string | null): string {
  const mapped = ADMIN_MODULE_ROUTE[moduleId];
  if (mapped) {
    return mapped;
  }
  if (urlPath && urlPath.trim()) {
    return toAdminPath(urlPath.trim());
  }
  return `/admin/${moduleId.toLowerCase()}`;
}

function backendMenuGroup(moduleId: string): { key: string; title: string } {
  if (moduleId.startsWith('P4C_ADMIN_')) {
    return { key: 'rbac', title: '用户与权限' };
  }
  if (moduleId === 'P4C_DICT' || moduleId === 'P4C_BIZDATE') {
    return { key: 'platform', title: '平台配置' };
  }
  if (moduleId === 'P4C_DQ' || moduleId === 'P4C_CONFIGPACK') {
    return { key: 'governance', title: '数据治理' };
  }
  return { key: 'datamid', title: '中台配置' };
}

const adminSidebarGroups = computed<PortalMenuGroup[]>(() => {
  const groups: PortalMenuGroup[] = adminMenuGroups.value.map((group) => ({
    ...group,
    children: group.children.map((leaf) => ({ ...leaf })),
  }));
  const groupMap = new Map(groups.map((group) => [group.key, group]));
  const existingPaths = new Set(groups.flatMap((group) => group.children.map((leaf) => leaf.path)));
  const adminMenus = authStore.state.profile?.menusByWorkspace?.ADMIN ??
    authStore.state.profile?.menus ?? [];
  for (const node of adminMenus) {
    if (node.workspace && node.workspace !== 'ADMIN') {
      continue;
    }
    const moduleId = String(node.moduleId ?? '');
    if (!moduleId) {
      continue;
    }
    const path = backendMenuPath(moduleId, node.urlPath);
    if (existingPaths.has(path)) {
      continue;
    }
    const leaf: PortalMenuLeaf = {
      path,
      title: node.moduleName || moduleId,
      permission: node.permissionTag ?? undefined,
    };
    const groupMeta = backendMenuGroup(moduleId);
    let group = groupMap.get(groupMeta.key);
    if (!group) {
      group = { key: groupMeta.key, title: groupMeta.title, children: [] };
      groups.push(group);
      groupMap.set(groupMeta.key, group);
    }
    group.children.push(leaf);
    existingPaths.add(path);
  }
  return groups;
});

const adminOverviewLinks = computed(() =>
  adminSidebarGroups.value.flatMap((group) => group.children),
);

const tabs = computed<TabItem[]>(() => authStore.state.adminTabs);
const currentTitle = computed(() => (route.meta.title as string | undefined) || '管理控制台');

const bizDate = ref<BizDateView | null>(null);
const bizDateLoading = ref(false);
const downloadVisible = ref(false);

const passwordVisible = ref(false);
const oldPassword = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const changingPassword = ref(false);
const passwordError = ref<string | null>(null);
const passwordSuccess = ref<string | null>(null);

function ensureTab(): void {
  const path = route.path;
  if (!path || !path.startsWith('/admin') || route.meta.notFound === true) {
    return;
  }
  authStore.ensureTab('ADMIN', path, currentTitle.value, path !== '/admin');
}

function activateTab(tab: TabItem): void {
  if (tab.path !== route.path) {
    void router.push(tab.path);
  }
}

function closeTab(tab: TabItem): void {
  if (!tab.closable) {
    return;
  }
  const index = tabs.value.findIndex((item) => item.path === tab.path);
  if (index < 0) {
    return;
  }
  authStore.closeTab('ADMIN', tab.path);
  if (route.path === tab.path) {
    const nextTabs = tabs.value;
    const fallback = nextTabs[index] ?? nextTabs[index - 1] ?? nextTabs[0];
    void router.push(fallback?.path ?? '/admin');
  }
}

function switchToBusiness(): void {
  authStore.switchWorkspace('BUSINESS');
  void router.push('/home');
}

async function loadBizDate(): Promise<void> {
  bizDateLoading.value = true;
  try {
    bizDate.value = await fetchBizDate();
  } catch {
    bizDate.value = null;
  } finally {
    bizDateLoading.value = false;
  }
}

function openPasswordDialog(): void {
  oldPassword.value = '';
  newPassword.value = '';
  confirmPassword.value = '';
  passwordError.value = null;
  passwordSuccess.value = null;
  passwordVisible.value = true;
}

async function submitPasswordChange(): Promise<void> {
  passwordError.value = null;
  passwordSuccess.value = null;
  if (!oldPassword.value || !newPassword.value) {
    passwordError.value = '请输入原密码和新密码';
    return;
  }
  if (!/^(?=.*[A-Za-z])(?=.*\d).{8,64}$/.test(newPassword.value)) {
    passwordError.value = '新密码必须为 8-64 位且同时包含字母和数字';
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    passwordError.value = '两次输入的新密码不一致';
    return;
  }
  changingPassword.value = true;
  try {
    await changePassword(oldPassword.value, newPassword.value);
    passwordSuccess.value = '密码修改成功';
    oldPassword.value = '';
    newPassword.value = '';
    confirmPassword.value = '';
  } catch (error) {
    passwordError.value = error instanceof Error ? error.message : String(error);
  } finally {
    changingPassword.value = false;
  }
}

async function handleLogout(): Promise<void> {
  await authStore.logout();
  resetPortalRoutes(router);
  await router.replace('/login');
}

watch(
  () => route.path,
  () => {
    ensureTab();
  },
  { immediate: true },
);

onMounted(() => {
  void loadBizDate();
});
</script>

<template>
  <div
    class="portal-shell portal-shell--admin"
    :class="{ 'portal-shell--collapsed': sidebarCollapsed }"
    data-testid="admin-layout"
  >
    <aside class="portal-sidebar admin-sidebar">
      <div class="portal-sidebar__brand">
        <span class="portal-sidebar__mark">管</span>
        <span class="portal-sidebar__brand-text">管理控制台</span>
      </div>
      <nav class="portal-sidebar__nav">
        <RouterLink
          class="portal-menu-link"
          :class="{ 'portal-menu-link--active': route.path === '/admin' }"
          to="/admin"
          title="管理概览"
          data-testid="admin-menu-home"
        >
          <span class="portal-menu-link__text">管理概览</span>
        </RouterLink>

        <div
          v-for="group in adminSidebarGroups"
          :key="group.key"
          class="portal-menu-group"
          :data-testid="`admin-menu-group-${group.key}`"
        >
          <div class="portal-menu-group__title" :title="group.title">
            <span class="portal-menu-group__text">{{ group.title }}</span>
          </div>
          <RouterLink
            v-for="leaf in group.children"
            :key="leaf.path"
            class="portal-menu-link"
            :class="{ 'portal-menu-link--active': route.path === leaf.path }"
            :to="leaf.path"
            :title="leaf.title"
            :data-testid="`admin-menu-item-${leaf.path}`"
          >
            <span class="portal-menu-link__text">{{ leaf.title }}</span>
          </RouterLink>
        </div>
      </nav>
    </aside>

    <div class="portal-main">
      <header class="portal-topbar">
        <button
          class="portal-button portal-button--small portal-button--ghost portal-topbar__collapse"
          type="button"
          :aria-label="sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'"
          data-testid="admin-toggle-sidebar"
          @click="toggleSidebar"
        >
          {{ sidebarCollapsed ? '>' : '<' }}
        </button>
        <span class="portal-pill portal-pill--page">{{ currentTitle }}</span>
        <span class="portal-pill portal-pill--admin-workspace" data-testid="workspace-badge">
          管理控制台
        </span>
        <div class="portal-topbar__spacer"></div>

        <span class="portal-pill" data-testid="admin-biz-date-pill">
          <span class="portal-pill__label">平台日</span>
          <span class="fin-tabular-nums">
            {{ bizDate?.bizDate || (bizDateLoading ? '加载中…' : '--') }}
          </span>
        </span>
        <span
          class="portal-pill portal-pill--spec"
          :class="`portal-pill--spec-${platformSpec}`"
          data-testid="admin-spec-badge"
        >
          {{ platformSpec }}
        </span>
        <button
          v-if="canSwitchWorkspace"
          class="portal-button portal-button--small"
          type="button"
          data-testid="workspace-switch"
          @click="switchToBusiness"
        >
          业务工作台
        </button>
        <button
          class="portal-button portal-button--small"
          type="button"
          data-testid="admin-toggle-theme"
          @click="toggleTheme"
        >
          {{ isDark ? '浅色模式' : '深色模式' }}
        </button>
        <button
          class="portal-button portal-button--small"
          type="button"
          data-testid="admin-open-download-center"
          @click="downloadVisible = true"
        >
          下载中心
        </button>

        <div class="portal-topbar__meta" data-testid="admin-current-user">
          <strong>{{ user?.username || user?.userId || '未登录' }}</strong>
          <span>{{ roleText }}</span>
        </div>
        <button
          class="portal-button portal-button--small"
          type="button"
          data-testid="admin-open-change-password"
          @click="openPasswordDialog"
        >
          修改密码
        </button>
        <button
          class="portal-button portal-button--small portal-button--danger"
          type="button"
          data-testid="admin-logout-button"
          @click="handleLogout"
        >
          退出登录
        </button>
      </header>

      <nav class="portal-tabs portal-tabs--admin" data-testid="admin-tabs">
        <button
          v-for="tab in tabs"
          :key="tab.path"
          type="button"
          class="portal-tab"
          :class="{ 'portal-tab--active': route.path === tab.path }"
          :data-testid="`admin-tab-${tab.path}`"
          @click="activateTab(tab)"
        >
          <span>{{ tab.title }}</span>
          <span
            v-if="tab.closable"
            class="portal-tab__close"
            role="button"
            aria-label="关闭标签"
            @click.stop="closeTab(tab)"
          >
            ×
          </span>
        </button>
      </nav>

      <main class="portal-content admin-content">
        <section
          v-if="route.path === '/admin'"
          class="portal-page admin-overview"
          data-testid="admin-overview-page"
        >
          <h1 class="portal-page__title">管理控制台</h1>
          <p class="portal-page__desc">
            系统管理与数据中台运维统一入口，请从左侧选择需要操作的管理功能。
          </p>
          <div class="admin-overview__links">
            <RouterLink
              v-for="leaf in adminOverviewLinks"
              :key="leaf.path"
              class="admin-overview__link"
              :to="leaf.path"
            >
              {{ leaf.title }}
            </RouterLink>
          </div>
        </section>
        <RouterView v-else />
      </main>
    </div>

    <DownloadCenterDrawer v-model="downloadVisible" />

    <div
      v-if="passwordVisible"
      class="portal-overlay"
      data-testid="admin-change-password-dialog"
      @click.self="passwordVisible = false"
    >
      <div class="portal-modal">
        <div class="portal-modal__header">
          <h3>修改密码</h3>
          <button
            class="portal-button portal-button--ghost portal-button--small"
            type="button"
            @click="passwordVisible = false"
          >
            ×
          </button>
        </div>
        <div class="portal-field">
          <label for="admin-old-password">原密码</label>
          <input
            id="admin-old-password"
            v-model="oldPassword"
            class="portal-input"
            type="password"
            autocomplete="current-password"
            data-testid="admin-old-password"
          />
        </div>
        <div class="portal-field">
          <label for="admin-new-password">新密码（8-64 位，含字母和数字）</label>
          <input
            id="admin-new-password"
            v-model="newPassword"
            class="portal-input"
            type="password"
            autocomplete="new-password"
            data-testid="admin-new-password"
          />
        </div>
        <div class="portal-field">
          <label for="admin-confirm-password">确认新密码</label>
          <input
            id="admin-confirm-password"
            v-model="confirmPassword"
            class="portal-input"
            type="password"
            autocomplete="new-password"
            data-testid="admin-confirm-password"
          />
        </div>
        <div
          v-if="passwordError"
          class="portal-alert portal-alert--error"
          data-testid="admin-password-error"
        >
          {{ passwordError }}
        </div>
        <div
          v-if="passwordSuccess"
          class="portal-alert portal-alert--success"
          data-testid="admin-password-success"
        >
          {{ passwordSuccess }}
        </div>
        <div class="portal-modal__footer">
          <button class="portal-button" type="button" @click="passwordVisible = false">
            取消
          </button>
          <button
            class="portal-button portal-button--primary"
            type="button"
            :disabled="changingPassword"
            data-testid="admin-confirm-change-password"
            @click="submitPasswordChange"
          >
            {{ changingPassword ? '提交中…' : '确认修改' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.portal-shell--admin .portal-sidebar,
.admin-sidebar {
  background: var(--fin-surface-muted);
  border-right-color: var(--fin-border-strong);
}

.portal-pill--admin-workspace {
  border-color: var(--fin-border-strong);
  background: var(--fin-surface);
  color: var(--fin-text);
  font-weight: 600;
}

.portal-tabs--admin {
  background: var(--fin-surface);
}

.admin-content {
  background: var(--fin-bg);
}

.portal-shell--collapsed {
  grid-template-columns: 54px 1fr;
}

.portal-shell--collapsed .portal-sidebar__brand {
  justify-content: center;
  padding: 0;
}

.portal-shell--collapsed .portal-sidebar__brand-text,
.portal-shell--collapsed .portal-menu-link__text,
.portal-shell--collapsed .portal-menu-group__text {
  display: none;
}

.portal-shell--collapsed .portal-menu-link {
  justify-content: center;
  padding: 7px 0;
}

.portal-shell--collapsed .portal-menu-group__title {
  justify-content: center;
  padding: 6px 0;
}

.portal-topbar__collapse {
  width: 26px;
  padding: 0;
  color: var(--fin-text-secondary);
}

.portal-pill--page {
  font-weight: 600;
}

.portal-pill__label {
  color: var(--fin-text-secondary);
}

.portal-pill--spec {
  font-family: var(--fin-font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.portal-pill--spec-lite {
  border-color: color-mix(in srgb, var(--fin-primary) 35%, transparent);
  background: var(--fin-primary-soft);
  color: var(--fin-primary);
}

.portal-pill--spec-full {
  border-color: color-mix(in srgb, var(--fin-success) 35%, transparent);
  background: color-mix(in srgb, var(--fin-success) 10%, transparent);
  color: var(--fin-success);
}

.portal-menu-link__icon,
.portal-menu-group__icon {
  flex-shrink: 0;
  width: 14px;
  text-align: center;
}

.portal-menu-link__text,
.portal-menu-group__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

<style>
.admin-overview__links {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 8px;
  margin-top: 14px;
}

.admin-overview__link {
  display: block;
  padding: 10px 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface);
  color: var(--fin-text);
  font-size: 13px;
}

.admin-overview__link:hover {
  border-color: var(--fin-primary);
  color: var(--fin-primary);
}
</style>
