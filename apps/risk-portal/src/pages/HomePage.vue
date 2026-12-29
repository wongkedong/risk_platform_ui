<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { authStore } from '../stores/authStore';
import { getDashboardWidgets } from '../extensions/registry';
import { portalMenuGroups } from '../router';

const router = useRouter();

const user = computed(() => authStore.user.value);
const roles = computed(() => authStore.roles.value);
const permissions = computed(() => authStore.permissions.value);
const modules = computed(() => authStore.enabledModules.value);
const extensionWidgets = computed(() => getDashboardWidgets());
const quickLinks = computed(() =>
  portalMenuGroups.value.flatMap((group) =>
    group.children.map((leaf) => ({ ...leaf, group: group.title })),
  ),
);

function openPath(path: string): void {
  void router.push(path);
}
</script>

<template>
  <div class="portal-column" data-testid="home-page">
    <section class="portal-page">
      <h2 class="portal-page__title">
        欢迎回来，{{ user?.username || user?.userId || '用户' }}
      </h2>
      <p class="portal-page__desc">
        统一门户工作台已就绪，当前登录身份与权限由服务端 JWT 与合并 RBAC 菜单实时驱动。
      </p>
      <div class="portal-grid">
        <div class="portal-card">
          <h3>当前用户</h3>
          <div class="portal-stat">{{ user?.userId || '-' }}</div>
          <div class="portal-muted">机构：{{ user?.orgId || '-' }}</div>
          <div class="portal-row" style="margin-top: 8px">
            <span class="portal-tag" :class="user?.admin ? 'portal-tag--success' : ''">
              {{ user?.admin ? '管理员' : '普通用户' }}
            </span>
            <span v-for="role in roles" :key="role.roleId" class="portal-tag">
              {{ role.roleName || role.roleId }}
            </span>
          </div>
        </div>
        <div class="portal-card">
          <h3>权限与能力</h3>
          <div class="portal-stat">{{ permissions.length }}</div>
          <div class="portal-muted">已授予权限码数量</div>
          <div class="portal-row" style="margin-top: 8px">
            <span class="portal-tag portal-tag--success">
              已启用模块 {{ modules.length }}
            </span>
          </div>
        </div>
        <div class="portal-card">
          <h3>可用快捷入口</h3>
          <div class="portal-stat">{{ quickLinks.length }}</div>
          <div class="portal-muted">按权限与能力裁剪后的菜单</div>
        </div>
      </div>
    </section>

    <section v-if="quickLinks.length > 0" class="portal-page">
      <h2 class="portal-page__title">快捷入口</h2>
      <p class="portal-page__desc">点击卡片可在当前工作台内无缝切换到对应功能页。</p>
      <div class="portal-grid">
        <button
          v-for="link in quickLinks"
          :key="link.path"
          type="button"
          class="portal-card"
          style="text-align: left; cursor: pointer"
          :data-testid="`quick-link-${link.path}`"
          @click="openPath(link.path)"
        >
          <h3>{{ link.title }}</h3>
          <div class="portal-muted">{{ link.group }} · {{ link.path }}</div>
        </button>
      </div>
    </section>

    <section v-if="extensionWidgets.length > 0" class="portal-page" data-testid="extension-widgets">
      <h2 class="portal-page__title">扩展看板</h2>
      <p class="portal-page__desc">由 registerExtension 扩展槽注册的客户定制看板组件。</p>
      <div class="portal-grid">
        <div v-for="widget in extensionWidgets" :key="widget.id" class="portal-card">
          <h3>{{ widget.title }}</h3>
          <p class="portal-muted">{{ widget.description || '客户扩展看板' }}</p>
          <div class="portal-row" style="margin-top: 8px">
            <span class="portal-tag">{{ widget.moduleId || 'extension' }}</span>
            <button
              v-if="widget.route"
              class="portal-button portal-button--small portal-button--primary"
              type="button"
              @click="openPath(widget.route)"
            >
              打开
            </button>
          </div>
        </div>
      </div>
    </section>

    <section class="portal-page">
      <h2 class="portal-page__title">已激活能力模块</h2>
      <p class="portal-page__desc">来源：GET /api/v1/platform/capabilities</p>
      <div class="portal-grid">
        <div v-for="module in modules" :key="module.moduleId" class="portal-card">
          <h3>{{ module.name }}</h3>
          <div class="portal-muted">{{ module.moduleId }} · v{{ module.version }}</div>
          <div class="portal-row" style="margin-top: 8px">
            <span class="portal-tag portal-tag--success">已启用</span>
            <span v-if="module.requiredModules.length > 0" class="portal-tag">
              依赖：{{ module.requiredModules.join(', ') }}
            </span>
          </div>
        </div>
        <div v-if="modules.length === 0" class="portal-card portal-muted">暂无已启用能力模块</div>
      </div>
    </section>
  </div>
</template>
