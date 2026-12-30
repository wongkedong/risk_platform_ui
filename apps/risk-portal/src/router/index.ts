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
import {
  attachPortalGuards,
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
    path: '/',
    name: PORTAL_ROOT_ROUTE_NAME,
    component: PortalLayout,
    redirect: '/home',
    meta: { requiresAuth: true },
    children: [
      {
        path: 'home',
        name: 'home',
        component: HomePage,
        meta: { title: '工作台', requiresAuth: true },
      },
      {
        path: '403',
        name: 'forbidden',
        component: ForbiddenPage,
        meta: { title: '无权限', requiresAuth: true },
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
  resetPortalRoutes,
  loadMasterDataRoutes,
  loadMonitoringRoutes,
  loadFiveLevelRoutes,
  loadThreeListRoutes,
  loadPerformanceRoutes,
  loadStressTestRoutes,
} from './guards';
export type { PortalMenuGroup, PortalMenuLeaf } from './guards';
