<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { httpClient } from '@risk-platform/shared-ui';
import {
  advanceBizDate,
  fetchBizDate,
  type BizDateView,
} from '../../api/portalApi';
import { authStore } from '../../stores/authStore';

interface OrgNode {
  orgId?: string;
  orgName?: string;
  children?: OrgNode[];
}

interface DictItem {
  code?: string;
  name?: string;
  value?: string;
  label?: string;
}

const route = useRoute();
const routeName = computed(() => String(route.name ?? ''));
const title = computed(() => String(route.meta.title ?? '管理功能'));

const descriptions: Record<string, string> = {
  'admin-users': '管理平台用户账号与状态。',
  'admin-roles': '管理平台角色及其授权范围。',
  'admin-orgs': '查看机构层级结构。',
  'admin-menus': '管理菜单与按钮权限标识。',
  'admin-dicts': '查询统一字典数据。',
  'admin-biz-date': '查看并推进平台业务日期。',
  'admin-data-quality': '查看数据质量规则并执行巡检。',
  'admin-config-packs': '导出标品配置包。',
};

const description = computed(() => descriptions[routeName.value] ?? '管理功能');
const currentUser = computed(() => authStore.user.value);
const currentRoles = computed(() => authStore.roles.value);

const loading = ref(false);
const errorMessage = ref<string | null>(null);
const notice = ref<string | null>(null);

const bizDate = ref<BizDateView | null>(null);
const targetDate = ref('');

const orgTree = ref<OrgNode[]>([]);

const dictSource = ref('upms');
const dictCode = ref('');
const dictItems = ref<DictItem[]>([]);

const dqRules = ref<Record<string, unknown>[]>([]);
const dqLatest = ref<Record<string, unknown> | null>(null);

const packResult = ref<unknown>(null);

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function loadBizDate(): Promise<void> {
  bizDate.value = await fetchBizDate();
  targetDate.value = bizDate.value?.bizDate ?? '';
}

async function submitAdvance(): Promise<void> {
  if (!targetDate.value) {
    errorMessage.value = '请选择目标平台日';
    return;
  }
  loading.value = true;
  errorMessage.value = null;
  notice.value = null;
  try {
    bizDate.value = await advanceBizDate(targetDate.value);
    notice.value = `平台日已更新为 ${bizDate.value.bizDate ?? targetDate.value}`;
  } catch (error) {
    errorMessage.value = errorText(error);
  } finally {
    loading.value = false;
  }
}

async function loadOrgs(): Promise<void> {
  const data = await httpClient.get<OrgNode[] | { items?: OrgNode[]; records?: OrgNode[] }>(
    '/api/v1/platform/orgs/tree',
  );
  if (Array.isArray(data)) {
    orgTree.value = data;
  } else {
    orgTree.value = data?.items ?? data?.records ?? [];
  }
}

async function queryDict(): Promise<void> {
  if (!dictSource.value.trim() || !dictCode.value.trim()) {
    errorMessage.value = '请输入字典来源与字典编码';
    return;
  }
  loading.value = true;
  errorMessage.value = null;
  try {
    dictItems.value = await httpClient.get<DictItem[]>(
      `/api/v1/platform/dicts/${encodeURIComponent(dictSource.value.trim())}/${encodeURIComponent(dictCode.value.trim())}`,
    );
  } catch (error) {
    errorMessage.value = errorText(error);
  } finally {
    loading.value = false;
  }
}

async function loadDq(): Promise<void> {
  const [rules, latest] = await Promise.all([
    httpClient.get<Record<string, unknown>[]>('/api/v1/platform/dq/rules'),
    httpClient.get<Record<string, unknown>>('/api/v1/platform/dq/runs/latest'),
  ]);
  dqRules.value = Array.isArray(rules) ? rules : [];
  dqLatest.value = latest ?? null;
}

async function runDq(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  notice.value = null;
  try {
    await httpClient.post('/api/v1/platform/dq/run', {
      bizDate: (bizDate.value?.bizDate ?? targetDate.value) || undefined,
    });
    await loadDq();
    notice.value = '数据质量巡检已执行';
  } catch (error) {
    errorMessage.value = errorText(error);
  } finally {
    loading.value = false;
  }
}

async function exportPack(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  notice.value = null;
  try {
    packResult.value = await httpClient.post('/api/v1/platform/config-packs/export', {});
    notice.value = '配置包已生成';
  } catch (error) {
    errorMessage.value = errorText(error);
  } finally {
    loading.value = false;
  }
}

function flattenOrgNames(nodes: OrgNode[]): string[] {
  const names: string[] = [];
  for (const node of nodes) {
    if (node.orgName) {
      names.push(node.orgName);
    }
    if (node.children?.length) {
      names.push(...flattenOrgNames(node.children));
    }
  }
  return names;
}

const orgNames = computed(() => flattenOrgNames(orgTree.value));

onMounted(async () => {
  loading.value = true;
  errorMessage.value = null;
  try {
    if (routeName.value === 'admin-biz-date') {
      await loadBizDate();
    } else if (routeName.value === 'admin-orgs') {
      await loadOrgs();
    } else if (routeName.value === 'admin-data-quality') {
      await Promise.all([loadBizDate(), loadDq()]);
    } else if (routeName.value === 'admin-config-packs') {
      await loadBizDate();
    }
  } catch (error) {
    errorMessage.value = errorText(error);
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <section class="portal-page admin-module-page" :data-testid="`admin-page-${routeName}`">
    <header class="admin-module-page__header">
      <div>
        <h2 class="portal-page__title">{{ title }}</h2>
        <p class="portal-page__desc">{{ description }}</p>
      </div>
    </header>

    <div v-if="errorMessage" class="portal-alert portal-alert--error">{{ errorMessage }}</div>
    <div v-if="notice" class="portal-alert portal-alert--success">{{ notice }}</div>

    <template v-if="routeName === 'admin-users'">
      <section class="admin-module-card">
        <h3>当前账号</h3>
        <dl class="admin-module-kv">
          <div>
            <dt>用户账号</dt>
            <dd>{{ currentUser?.username || currentUser?.userId || '-' }}</dd>
          </div>
          <div>
            <dt>用户编号</dt>
            <dd>{{ currentUser?.userId || '-' }}</dd>
          </div>
          <div>
            <dt>所属机构</dt>
            <dd>{{ currentUser?.orgId || '-' }}</dd>
          </div>
          <div>
            <dt>管理标识</dt>
            <dd>{{ currentUser?.adminFlag || '-' }}</dd>
          </div>
        </dl>
      </section>
    </template>

    <template v-else-if="routeName === 'admin-roles'">
      <section class="admin-module-card">
        <h3>当前角色</h3>
        <table class="admin-module-table">
          <thead>
            <tr>
              <th>角色编号</th>
              <th>角色名称</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="role in currentRoles" :key="role.roleId">
              <td>{{ role.roleId }}</td>
              <td>{{ role.roleName }}</td>
            </tr>
            <tr v-if="currentRoles.length === 0">
              <td colspan="2">当前账号未分配角色</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>

    <template v-else-if="routeName === 'admin-orgs'">
      <section class="admin-module-card">
        <h3>机构列表</h3>
        <ul class="admin-module-list">
          <li v-for="(name, index) in orgNames" :key="`${name}-${index}`">{{ name }}</li>
          <li v-if="orgNames.length === 0">暂无机构数据</li>
        </ul>
      </section>
    </template>

    <template v-else-if="routeName === 'admin-menus'">
      <section class="admin-module-card">
        <h3>已授权菜单</h3>
        <ul class="admin-module-list">
          <li v-for="group in authStore.state.profile?.menusByWorkspace?.ADMIN ?? []" :key="group.moduleId">
            {{ group.moduleName }}
          </li>
        </ul>
      </section>
    </template>

    <template v-else-if="routeName === 'admin-dicts'">
      <section class="admin-module-card">
        <div class="portal-row">
          <div class="portal-field admin-module-field">
            <label for="admin-dict-source">字典来源</label>
            <input id="admin-dict-source" v-model="dictSource" class="portal-input" />
          </div>
          <div class="portal-field admin-module-field">
            <label for="admin-dict-code">字典编码</label>
            <input id="admin-dict-code" v-model="dictCode" class="portal-input" />
          </div>
          <button
            type="button"
            class="portal-button portal-button--primary"
            :disabled="loading"
            @click="queryDict"
          >
            查询
          </button>
        </div>
        <table class="admin-module-table">
          <thead>
            <tr>
              <th>编码</th>
              <th>名称</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, index) in dictItems" :key="index">
              <td>{{ item.code ?? item.value ?? '-' }}</td>
              <td>{{ item.name ?? item.label ?? '-' }}</td>
            </tr>
            <tr v-if="dictItems.length === 0">
              <td colspan="2">暂无字典数据</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>

    <template v-else-if="routeName === 'admin-biz-date'">
      <section class="admin-module-card">
        <h3>平台业务日期</h3>
        <dl class="admin-module-kv">
          <div>
            <dt>平台日</dt>
            <dd class="fin-tabular-nums">{{ bizDate?.bizDate || '-' }}</dd>
          </div>
          <div>
            <dt>系统日</dt>
            <dd class="fin-tabular-nums">{{ bizDate?.sysDate || '-' }}</dd>
          </div>
        </dl>
        <div class="portal-row">
          <div class="portal-field admin-module-field">
            <label for="admin-biz-date-target">目标平台日</label>
            <input
              id="admin-biz-date-target"
              v-model="targetDate"
              class="portal-input"
              type="date"
            />
          </div>
          <button
            type="button"
            class="portal-button portal-button--primary"
            :disabled="loading"
            @click="submitAdvance"
          >
            推进平台日
          </button>
        </div>
      </section>
    </template>

    <template v-else-if="routeName === 'admin-data-quality'">
      <section class="admin-module-card">
        <div class="portal-row">
          <button
            type="button"
            class="portal-button portal-button--primary"
            :disabled="loading"
            @click="runDq"
          >
            执行巡检
          </button>
          <span class="portal-muted">规则数量：{{ dqRules.length }}</span>
        </div>
        <p v-if="dqLatest" class="admin-module-pre">
          {{ JSON.stringify(dqLatest, null, 2) }}
        </p>
      </section>
    </template>

    <template v-else-if="routeName === 'admin-config-packs'">
      <section class="admin-module-card">
        <div class="portal-row">
          <button
            type="button"
            class="portal-button portal-button--primary"
            :disabled="loading"
            @click="exportPack"
          >
            导出配置包
          </button>
        </div>
        <p v-if="packResult" class="admin-module-pre">
          {{ JSON.stringify(packResult, null, 2) }}
        </p>
      </section>
    </template>
  </section>
</template>

<style scoped>
.admin-module-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.admin-module-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.admin-module-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface);
}

.admin-module-card h3 {
  margin: 0;
  font-size: 14px;
}

.admin-module-field {
  margin-bottom: 0;
  min-width: 180px;
}

.admin-module-kv {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 10px;
  margin: 0;
}

.admin-module-kv div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
}

.admin-module-kv dt {
  color: var(--fin-text-secondary);
  font-size: 12px;
  white-space: nowrap;
}

.admin-module-kv dd {
  margin: 0;
  font-weight: 600;
}

.admin-module-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
}

.admin-module-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.admin-module-table th,
.admin-module-table td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--fin-border);
  text-align: left;
}

.admin-module-table th {
  background: var(--fin-table-header-bg);
  color: var(--fin-text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.admin-module-pre {
  margin: 0;
  padding: 10px;
  max-height: 320px;
  overflow: auto;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius-sm);
  background: var(--fin-surface-muted);
  font-family: var(--fin-font-mono);
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
