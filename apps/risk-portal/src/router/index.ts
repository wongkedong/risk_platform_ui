import { defineComponent, h } from 'vue';
import {
  createRouter,
  createWebHistory,
  type Router,
  type RouterHistory,
  type RouteRecordRaw,
} from 'vue-router';
import LoginPage from '../pages/LoginPage.vue';
import HomePage from '../pages/HomePage.vue';
import ForbiddenPage from '../pages/ForbiddenPage.vue';
import PortalLayout from '../layouts/PortalLayout.vue';
import AdminLayout from '../layouts/AdminLayout.vue';
import AdminModulePage from '../pages/admin/AdminModulePage.vue';
import {
  attachPortalGuards,
  ADMIN_ROOT_ROUTE_NAME,
  PORTAL_NOT_FOUND_NAME,
  PORTAL_ROOT_ROUTE_NAME,
} from './guards';

const NotFoundPage = defineComponent({
  name: 'NotFoundPage',
  setup() {
    return () =>
      h('section', { class: 'portal-not-found', 'data-testid': 'not-found-page' }, [
        h('h1', '404'),
        h('p', '您访问的页面不存在'),
        h('a', { class: 'portal-button portal-button--primary', href: '/home' }, '返回工作台'),
      ]);
  },
});

export const portalRoutes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: LoginPage,
    meta: { public: true, title: '登录' },
  },
  {
    path: '/403',
    name: 'forbidden',
    component: ForbiddenPage,
    meta: { title: '无权限', requiresAuth: true },
  },
  {
    path: '/',
    name: PORTAL_ROOT_ROUTE_NAME,
    component: PortalLayout,
    redirect: '/home',
    meta: { requiresAuth: true, workspace: 'BUSINESS' },
    children: [
      {
        path: 'home',
        name: 'home',
        component: HomePage,
        meta: { title: '工作台', requiresAuth: true, workspace: 'BUSINESS' },
      },
    ],
  },
  {
    path: '/admin',
    name: ADMIN_ROOT_ROUTE_NAME,
    component: AdminLayout,
    meta: { requiresAuth: true, workspace: 'ADMIN' },
    children: [
      {
        path: 'users',
        name: 'admin-users',
        component: AdminModulePage,
        meta: { title: '用户管理', requiresAuth: true, workspace: 'ADMIN', permission: 'rbac:user:view' },
      },
      {
        path: 'roles',
        name: 'admin-roles',
        component: AdminModulePage,
        meta: { title: '角色管理', requiresAuth: true, workspace: 'ADMIN', permission: 'rbac:role:view' },
      },
      {
        path: 'orgs',
        name: 'admin-orgs',
        component: AdminModulePage,
        meta: { title: '机构管理', requiresAuth: true, workspace: 'ADMIN', permission: 'rbac:org:view' },
      },
      {
        path: 'menus',
        name: 'admin-menus',
        component: AdminModulePage,
        meta: { title: '菜单与权限', requiresAuth: true, workspace: 'ADMIN', permission: 'rbac:menu:view' },
      },
      {
        path: 'dicts',
        name: 'admin-dicts',
        component: AdminModulePage,
        meta: { title: '统一字典', requiresAuth: true, workspace: 'ADMIN', permission: 'platform:dict:view' },
      },
      {
        path: 'biz-date',
        name: 'admin-biz-date',
        component: AdminModulePage,
        meta: { title: '平台日管理', requiresAuth: true, workspace: 'ADMIN', permission: 'platform:bizdate:update' },
      },
      {
        path: 'data-quality',
        name: 'admin-data-quality',
        component: AdminModulePage,
        meta: { title: '数据质量探针', requiresAuth: true, workspace: 'ADMIN', permission: 'platform:dq:view' },
      },
      {
        path: 'config-packs',
        name: 'admin-config-packs',
        component: AdminModulePage,
        meta: { title: '标品配置包', requiresAuth: true, workspace: 'ADMIN', permission: 'platform:configpack:view' },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    name: PORTAL_NOT_FOUND_NAME,
    component: NotFoundPage,
    meta: { title: '页面不存在', requiresAuth: true, notFound: true },
  },
];

export function createPortalRouter(options: { history?: RouterHistory } = {}): Router {
  const router = createRouter({
    history: options.history ?? createWebHistory(),
    routes: portalRoutes,
    scrollBehavior: () => ({ top: 0 }),
  });
  attachPortalGuards(router);
  return router;
}

export const router = createPortalRouter();

export {
  portalMenuGroups,
  adminMenuGroups,
  resetPortalRoutes,
  loadMasterDataRoutes,
  loadMonitoringRoutes,
  loadFiveLevelRoutes,
  loadThreeListRoutes,
  loadPerformanceRoutes,
  loadStressTestRoutes,
  workspaceOfPath,
  toAdminPath,
} from './guards';
export type { PortalMenuGroup, PortalMenuLeaf } from './guards';
