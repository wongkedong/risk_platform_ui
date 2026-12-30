import type { RouteRecordRaw } from 'vue-router';
import DatasourceListPage from './pages/DatasourceListPage.vue';
import ModelPlaygroundPage from './pages/ModelPlaygroundPage.vue';
import EtlPluginPage from './pages/EtlPluginPage.vue';
import AclTaskMonitorPage from './pages/AclTaskMonitorPage.vue';
import CacheAuditPage from './pages/CacheAuditPage.vue';
import SemanticViewAdminPage from './pages/SemanticViewAdminPage.vue';

export const DATAMID_ADMIN_PACKAGE = '@risk-platform/datamid-admin';

export interface DatamidAdminPageMeta {
  path: string;
  title: string;
  permission: string;
}

export const DATAMID_ADMIN_PAGES: readonly DatamidAdminPageMeta[] = [
  {
    path: '/datamid/datasources',
    title: '数据源管理',
    permission: 'datamid:datasource:view',
  },
  {
    path: '/datamid/models',
    title: '模型调试与试跑',
    permission: 'datamid:model:view',
  },
  {
    path: '/datamid/etl',
    title: 'ETL 插件与跑批',
    permission: 'datamid:etl:view',
  },
  {
    path: '/datamid/tasks',
    title: 'ACL 异步任务监控',
    permission: 'datamid:task:view',
  },
  {
    path: '/datamid/cache',
    title: '缓存治理与失效审计',
    permission: 'datamid:cache:view',
  },
  {
    path: '/datamid/semantic',
    title: '语义视图配置与试跑',
    permission: 'datamid:semantic:write',
  },
] as const;

export const datamidAdminMeta = {
  name: DATAMID_ADMIN_PACKAGE,
  domain: 'datamid',
  version: '0.1.0',
  pages: DATAMID_ADMIN_PAGES,
} as const;

export function createDatamidAdminRoutes(): RouteRecordRaw[] {
  return [
    {
      path: '/datamid/datasources',
      name: 'datamid-datasources',
      component: DatasourceListPage,
      meta: {
        title: '数据源管理',
        domain: 'datamid',
        permission: 'datamid:datasource:view',
      },
    },
    {
      path: '/datamid/models',
      name: 'datamid-models',
      component: ModelPlaygroundPage,
      meta: {
        title: '模型调试与试跑',
        domain: 'datamid',
        permission: 'datamid:model:view',
      },
    },
    {
      path: '/datamid/etl',
      name: 'datamid-etl',
      component: EtlPluginPage,
      meta: {
        title: 'ETL 插件与跑批',
        domain: 'datamid',
        permission: 'datamid:etl:view',
      },
    },
    {
      path: '/datamid/tasks',
      name: 'datamid-tasks',
      component: AclTaskMonitorPage,
      meta: {
        title: 'ACL 异步任务监控',
        domain: 'datamid',
        permission: 'datamid:task:view',
      },
    },
    {
      path: '/datamid/cache',
      name: 'datamid-cache',
      component: CacheAuditPage,
      meta: {
        title: '缓存治理与失效审计',
        domain: 'datamid',
        permission: 'datamid:cache:view',
      },
    },
    {
      path: '/datamid/semantic',
      name: 'datamid-semantic',
      component: SemanticViewAdminPage,
      meta: {
        title: '语义视图配置与试跑',
        domain: 'datamid',
        permission: 'datamid:semantic:write',
      },
    },
  ];
}

export { DatasourceListPage, ModelPlaygroundPage, EtlPluginPage, AclTaskMonitorPage, CacheAuditPage, SemanticViewAdminPage };
export * from './api/datamidApi';
