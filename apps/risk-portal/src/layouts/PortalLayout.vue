<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router';
import { useTheme } from '@risk-platform/shared-ui';
import DownloadCenterDrawer from '../components/DownloadCenterDrawer.vue';
import { advanceBizDate, changePassword, fetchBizDate, type BizDateView } from '../api/portalApi';
import { authStore } from '../stores/authStore';
import { portalMenuGroups, resetPortalRoutes } from '../router';

interface TabItem {
  path: string;
  title: string;
  closable: boolean;
}

const route = useRoute();
const router = useRouter();
const { isDark, toggleTheme } = useTheme();

const user = computed(() => authStore.user.value);
const roles = computed(() => authStore.roles.value);
const roleText = computed(() =>
  roles.value.length > 0 ? roles.value.map((role) => role.roleName).join(' / ') : '普通用户',
);
const canAdvanceBizDate = computed(
  () =>
    authStore.isAdmin.value ||
    authStore.hasPermission('platform:bizdate:advance') ||
    authStore.hasPermission('platform:bizdate:update'),
);

const tabs = ref<TabItem[]>([{ path: '/home', title: '工作台', closable: false }]);
const currentTitle = computed(() => (route.meta.title as string | undefined) || '工作台');

const bizDate = ref<BizDateView | null>(null);
const bizDateLoading = ref(false);

const downloadVisible = ref(false);

const advanceVisible = ref(false);
const advanceTarget = ref('');
const advancing = ref(false);
const advanceError = ref<string | null>(null);

const passwordVisible = ref(false);
const oldPassword = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const changingPassword = ref(false);
const passwordError = ref<string | null>(null);
const passwordSuccess = ref<string | null>(null);

function ensureTab(): void {
  const path = route.path;
  if (!path || path === '/login' || route.meta.notFound === true) {
    return;
  }
  const title = currentTitle.value;
  const existing = tabs.value.find((tab) => tab.path === path);
  if (existing) {
    existing.title = title;
    return;
  }
  tabs.value = [...tabs.value, { path, title, closable: path !== '/home' }];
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
  const nextTabs = tabs.value.filter((item) => item.path !== tab.path);
  tabs.value = nextTabs;
  if (route.path === tab.path) {
    const fallback = nextTabs[index] ?? nextTabs[index - 1] ?? nextTabs[0];
    void router.push(fallback?.path ?? '/home');
  }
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

function openAdvanceDialog(): void {
  advanceError.value = null;
  const current = bizDate.value?.bizDate;
  advanceTarget.value = current || new Date().toISOString().slice(0, 10);
  advanceVisible.value = true;
}

async function submitAdvance(): Promise<void> {
  if (!advanceTarget.value) {
    advanceError.value = '请选择目标平台日';
    return;
  }
  advancing.value = true;
  advanceError.value = null;
  try {
    bizDate.value = await advanceBizDate(advanceTarget.value);
    advanceVisible.value = false;
  } catch (error) {
    advanceError.value = error instanceof Error ? error.message : String(error);
  } finally {
    advancing.value = false;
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
  <div class="portal-shell" data-testid="portal-layout">
    <aside class="portal-sidebar">
      <div class="portal-sidebar__brand">
        <span class="portal-sidebar__mark">风</span>
        <span>风控数据平台</span>
      </div>
      <nav class="portal-sidebar__nav">
        <RouterLink
          class="portal-menu-link"
          :class="{ 'portal-menu-link--active': route.path === '/home' }"
          to="/home"
          data-testid="menu-home"
        >
          <span>⌂</span>
          <span>工作台</span>
        </RouterLink>

        <div
          v-for="group in portalMenuGroups"
          :key="group.key"
          class="portal-menu-group"
          :data-testid="`menu-group-${group.key}`"
        >
          <div class="portal-menu-group__title">
            <span>{{ group.icon }}</span>
            <span>{{ group.title }}</span>
          </div>
          <RouterLink
            v-for="leaf in group.children"
            :key="leaf.path"
            class="portal-menu-link"
            :class="{ 'portal-menu-link--active': route.path === leaf.path }"
            :to="leaf.path"
            :data-testid="`menu-item-${leaf.path}`"
          >
            <span>•</span>
            <span>{{ leaf.title }}</span>
          </RouterLink>
        </div>
      </nav>
    </aside>

    <div class="portal-main">
      <header class="portal-topbar">
        <span class="portal-pill">{{ currentTitle }}</span>
        <div class="portal-topbar__spacer"></div>

        <span class="portal-pill" data-testid="biz-date-pill">
          平台日：{{ bizDate?.bizDate || (bizDateLoading ? '加载中…' : '--') }}
        </span>
        <button
          v-if="canAdvanceBizDate"
          class="portal-button portal-button--small"
          type="button"
          data-testid="open-advance-biz-date"
          @click="openAdvanceDialog"
        >
          推进平台日
        </button>
        <button
          class="portal-button portal-button--small"
          type="button"
          data-testid="toggle-theme"
          @click="toggleTheme"
        >
          {{ isDark ? '浅色模式' : '深色模式' }}
        </button>
        <button
          class="portal-button portal-button--small"
          type="button"
          data-testid="open-download-center"
          @click="downloadVisible = true"
        >
          下载中心
        </button>

        <div class="portal-topbar__meta" data-testid="current-user">
          <strong>{{ user?.username || user?.userId || '未登录' }}</strong>
          <span>{{ roleText }}</span>
        </div>
        <button
          class="portal-button portal-button--small"
          type="button"
          data-testid="open-change-password"
          @click="openPasswordDialog"
        >
          修改密码
        </button>
        <button
          class="portal-button portal-button--small portal-button--danger"
          type="button"
          data-testid="logout-button"
          @click="handleLogout"
        >
          退出登录
        </button>
      </header>

      <nav class="portal-tabs" data-testid="portal-tabs">
        <button
          v-for="tab in tabs"
          :key="tab.path"
          type="button"
          class="portal-tab"
          :class="{ 'portal-tab--active': route.path === tab.path }"
          :data-testid="`tab-${tab.path}`"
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

      <main class="portal-content">
        <RouterView />
      </main>
    </div>

    <DownloadCenterDrawer v-model="downloadVisible" />

    <div
      v-if="advanceVisible"
      class="portal-overlay"
      data-testid="advance-biz-date-dialog"
      @click.self="advanceVisible = false"
    >
      <div class="portal-modal">
        <div class="portal-modal__header">
          <h3>推进平台日</h3>
          <button
            class="portal-button portal-button--ghost portal-button--small"
            type="button"
            @click="advanceVisible = false"
          >
            ×
          </button>
        </div>
        <p class="portal-muted" style="margin-top: 0">
          同步更新 sys_date 与 jxu_sys_date，并触发全局缓存 epoch 失效（L3）。
        </p>
        <div class="portal-field">
          <label for="advance-target-date">目标平台日</label>
          <input
            id="advance-target-date"
            v-model="advanceTarget"
            class="portal-input"
            type="date"
            data-testid="advance-target-date"
          />
        </div>
        <div v-if="advanceError" class="portal-alert portal-alert--error">{{ advanceError }}</div>
        <div class="portal-modal__footer">
          <button class="portal-button" type="button" @click="advanceVisible = false">取消</button>
          <button
            class="portal-button portal-button--primary"
            type="button"
            :disabled="advancing"
            data-testid="confirm-advance-biz-date"
            @click="submitAdvance"
          >
            {{ advancing ? '提交中…' : '确认推进' }}
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="passwordVisible"
      class="portal-overlay"
      data-testid="change-password-dialog"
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
          <label for="old-password">原密码</label>
          <input
            id="old-password"
            v-model="oldPassword"
            class="portal-input"
            type="password"
            autocomplete="current-password"
            data-testid="old-password"
          />
        </div>
        <div class="portal-field">
          <label for="new-password">新密码（8-64 位，含字母和数字）</label>
          <input
            id="new-password"
            v-model="newPassword"
            class="portal-input"
            type="password"
            autocomplete="new-password"
            data-testid="new-password"
          />
        </div>
        <div class="portal-field">
          <label for="confirm-password">确认新密码</label>
          <input
            id="confirm-password"
            v-model="confirmPassword"
            class="portal-input"
            type="password"
            autocomplete="new-password"
            data-testid="confirm-password"
          />
        </div>
        <div v-if="passwordError" class="portal-alert portal-alert--error" data-testid="password-error">
          {{ passwordError }}
        </div>
        <div
          v-if="passwordSuccess"
          class="portal-alert portal-alert--success"
          data-testid="password-success"
        >
          {{ passwordSuccess }}
        </div>
        <div class="portal-modal__footer">
          <button class="portal-button" type="button" @click="passwordVisible = false">取消</button>
          <button
            class="portal-button portal-button--primary"
            type="button"
            :disabled="changingPassword"
            data-testid="confirm-change-password"
            @click="submitPasswordChange"
          >
            {{ changingPassword ? '提交中…' : '确认修改' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
