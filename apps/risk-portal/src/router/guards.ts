import { ref } from 'vue';
import type { RouteMeta, RouteRecordRaw, Router } from 'vue-router';
import { authStore } from '../stores/authStore';
import { getExtensionRoutes, getMenuOverrides } from '../extensions/registry';

export interface PortalMenuLeaf {
  path: string;
  title: string;
  icon?: string;
  permission?: string;
  moduleId?: string;
}

export interface PortalMenuGroup {
  key: string;
  title: string;
  icon?: string;
  children: PortalMenuLeaf[];
}

export const PORTAL_ROOT_ROUTE_NAME = 'portal-root';
export const PORTAL_NOT_FOUND_NAME = 'not-found';

export const portalMenuGroups = ref<PortalMenuGroup[]>([]);

const dynamicRouteRemovers = new WeakMap<Router, Array<() => void>>();
let knownPortalPaths = new Set<string>(['/home', '/403']);

function normalizePath(path: string): string {
  if (!path.startsWith('/')) {
    return `/${path}`;
  }
  return path;
}

function toChildPath(path: string): string {
  return path.replace(/^\/+/, '');
}

function resolveRequiredModule(meta: RouteMeta): string | undefined {
  if (meta.moduleId) {
    return meta.moduleId;
  }
  if (meta.domain === 'datamid') {
    return 'datamid-spi';
  }
  return undefined;
}

export function canAccessRouteMeta(meta: RouteMeta): boolean {
  if (meta.permission && !authStore.hasPermission(meta.permission)) {
    return false;
  }
  const moduleId = resolveRequiredModule(meta);
  if (moduleId && !authStore.isModuleEnabled(moduleId)) {
    return false;
  }
  return true;
}

export function isKnownPortalPath(path: string): boolean {
  const normalized = normalizePath(path.split('?')[0].split('#')[0]);
  if (knownPortalPaths.has(normalized)) {
    return true;
  }
  return (
    normalized.startsWith('/datamid/') ||
    normalized.startsWith('/masterdata/') ||
    normalized === '/masterdata' ||
    normalized.startsWith('/monitoring/') ||
    normalized === '/monitoring' ||
    normalized.startsWith('/fivelevel/') ||
    normalized === '/fivelevel' ||
    normalized.startsWith('/threelist/') ||
    normalized === '/threelist' ||
    normalized.startsWith('/performance/') ||
    normalized === '/performance' ||
    normalized.startsWith('/stresstest/') ||
    normalized === '/stresstest'
  );
}

function clearDynamicRoutes(router: Router): void {
  const removers = dynamicRouteRemovers.get(router) ?? [];
  for (const remove of removers) {
    remove();
  }
  dynamicRouteRemovers.set(router, []);
}

export function resetPortalRoutes(router?: Router): void {
  if (router) {
    clearDynamicRoutes(router);
  }
  portalMenuGroups.value = [];
  knownPortalPaths = new Set<string>(['/home', '/403']);
}

function routeTitle(route: RouteRecordRaw): string {
  const meta = route.meta as RouteMeta | undefined;
  return meta?.title ?? String(route.name ?? route.path);
}

function resolveOverriddenTitle(
  overrides: Record<string, { title?: string; hidden?: boolean }>,
  route: RouteRecordRaw,
): { title: string; hidden: boolean } {
  const keys = [
    typeof route.name === 'string' ? route.name : '',
    normalizePath(route.path),
  ].filter((key) => key.length > 0);
  for (const key of keys) {
    const override = overrides[key];
    if (override) {
      return {
        title: override.title ?? routeTitle(route),
        hidden: override.hidden === true,
      };
    }
  }
  return { title: routeTitle(route), hidden: false };
}

async function loadDatamidAdminRoutes(): Promise<RouteRecordRaw[]> {
  const adminModule = await import('@risk-platform/datamid-admin');
  return adminModule.createDatamidAdminRoutes();
}

export async function loadMasterDataRoutes(): Promise<RouteRecordRaw[]> {
  const [portfolio, asset, classRule, label, benchmark] = await Promise.all([
    import('../pages/masterdata/PortfolioListPage.vue'),
    import('../pages/masterdata/AssetListPage.vue'),
    import('../pages/masterdata/ClassRulePage.vue'),
    import('../pages/masterdata/LabelSystemPage.vue'),
    import('../pages/masterdata/BenchmarkCurvePage.vue'),
  ]);
  return [
    {
      path: '/masterdata/portfolios',
      name: 'masterdata-portfolios',
      component: portfolio.default,
      meta: {
        title: '组合主数据',
        domain: 'masterdata',
        moduleId: 'masterdata',
        permission: 'md:portfolio:view',
      },
    },
    {
      path: '/masterdata/assets',
      name: 'masterdata-assets',
      component: asset.default,
      meta: {
        title: '标的主数据',
        domain: 'masterdata',
        moduleId: 'masterdata',
        permission: 'md:asset:view',
      },
    },
    {
      path: '/masterdata/classes',
      name: 'masterdata-classes',
      component: classRule.default,
      meta: {
        title: '分类维度规则',
        domain: 'masterdata',
        moduleId: 'masterdata',
        permission: 'md:class:view',
      },
    },
    {
      path: '/masterdata/labels',
      name: 'masterdata-labels',
      component: label.default,
      meta: {
        title: '标签体系',
        domain: 'masterdata',
        moduleId: 'masterdata',
        permission: 'md:label:view',
      },
    },
    {
      path: '/masterdata/benchmarks',
      name: 'masterdata-benchmarks',
      component: benchmark.default,
      meta: {
        title: '基准与曲线',
        domain: 'masterdata',
        moduleId: 'masterdata',
        permission: 'md:benchmark:view',
      },
    },
  ];
}

export async function loadMonitoringRoutes(): Promise<RouteRecordRaw[]> {
  const [overview, indicators, rectify] = await Promise.all([
    import('../pages/monitoring/MonitoringOverviewPage.vue'),
    import('../pages/monitoring/IndicatorConfigPage.vue'),
    import('../pages/monitoring/RectifyAndLogPage.vue'),
  ]);
  return [
    {
      path: '/monitoring/overview',
      name: 'monitoring-overview',
      component: overview.default,
      meta: {
        title: '监管概览',
        domain: 'monitoring',
        moduleId: 'monitoring',
        permission: 'monitoring:overview:view',
      },
    },
    {
      path: '/monitoring/indicators',
      name: 'monitoring-indicators',
      component: indicators.default,
      meta: {
        title: '指标配置',
        domain: 'monitoring',
        moduleId: 'monitoring',
        permission: 'monitoring:config:view',
      },
    },
    {
      path: '/monitoring/rectifications',
      name: 'monitoring-rectifications',
      component: rectify.default,
      meta: {
        title: '整改与监控日志',
        domain: 'monitoring',
        moduleId: 'monitoring',
        permission: 'monitoring:rectify:view',
      },
    },
  ];
}

export async function loadFiveLevelRoutes(): Promise<RouteRecordRaw[]> {
  const workbench = await import('../pages/fivelevel/FiveLevelWorkbenchPage.vue');
  return [
    {
      path: '/fivelevel/workbench',
      name: 'fivelevel-workbench',
      component: workbench.default,
      meta: {
        title: '五级分类工作台',
        domain: 'fivelevel',
        moduleId: 'fivelevel',
        permission: 'fivelevel:view',
      },
    },
  ];
}

export async function loadThreeListRoutes(): Promise<RouteRecordRaw[]> {
  const threeList = await import('../pages/threelist/ThreeListPage.vue');
  return [
    {
      path: '/threelist/overview',
      name: 'threelist-overview',
      component: threeList.default,
      meta: {
        title: '三单管理',
        domain: 'threelist',
        moduleId: 'threelist',
        permission: 'threelist:view',
      },
    },
  ];
}

export async function loadPerformanceRoutes(): Promise<RouteRecordRaw[]> {
  const [winRate, attribution, competitionGroup, report] = await Promise.all([
    import('../pages/performance/WinRateAnalysisPage.vue'),
    import('../pages/performance/AttributionPage.vue'),
    import('../pages/performance/CompetitionGroupPage.vue'),
    import('../pages/performance/PortfolioReportPage.vue'),
  ]);
  return [
    {
      path: '/performance/winrate',
      name: 'performance-winrate',
      component: winRate.default,
      meta: {
        title: '组合绩效与胜率分析',
        domain: 'performance',
        moduleId: 'performance',
        permission: 'performance:winrate:view',
      },
    },
    {
      path: '/performance/attribution',
      name: 'performance-attribution',
      component: attribution.default,
      meta: {
        title: '收益分解与归因',
        domain: 'performance',
        moduleId: 'performance',
        permission: 'performance:attribution:view',
      },
    },
    {
      path: '/performance/competition-groups',
      name: 'performance-competition-groups',
      component: competitionGroup.default,
      meta: {
        title: '同业竞争组对比',
        domain: 'performance',
        moduleId: 'performance',
        permission: 'performance:group:view',
      },
    },
    {
      path: '/performance/reports',
      name: 'performance-reports',
      component: report.default,
      meta: {
        title: '组合报告工作台',
        domain: 'performance',
        moduleId: 'performance',
        permission: 'performance:report:view',
      },
    },
  ];
}

export async function loadStressTestRoutes(): Promise<RouteRecordRaw[]> {
  const [config, tasks, results] = await Promise.all([
    import('../pages/stresstest/StressConfigPage.vue'),
    import('../pages/stresstest/StressTaskPage.vue'),
    import('../pages/stresstest/StressResultPage.vue'),
  ]);
  return [
    {
      path: '/stresstest/config',
      name: 'stresstest-config',
      component: config.default,
      meta: {
        title: '压测情景与模板配置',
        domain: 'stresstest',
        moduleId: 'stresstest',
        permission: 'stresstest:config:view',
      },
    },
    {
      path: '/stresstest/tasks',
      name: 'stresstest-tasks',
      component: tasks.default,
      meta: {
        title: '压测任务与进度',
        domain: 'stresstest',
        moduleId: 'stresstest',
        permission: 'stresstest:task:view',
      },
    },
    {
      path: '/stresstest/results',
      name: 'stresstest-results',
      component: results.default,
      meta: {
        title: '压测结果与解释',
        domain: 'stresstest',
        moduleId: 'stresstest',
        permission: 'stresstest:result:view',
      },
    },
  ];
}

export async function installDynamicRoutes(router: Router): Promise<void> {
  clearDynamicRoutes(router);
  portalMenuGroups.value = [];
  knownPortalPaths = new Set<string>(['/home', '/403']);

  const datamidRoutes = await loadDatamidAdminRoutes();
  const masterDataRoutes = await loadMasterDataRoutes();
  const monitoringRoutes = await loadMonitoringRoutes();
  const fiveLevelRoutes = await loadFiveLevelRoutes();
  const threeListRoutes = await loadThreeListRoutes();
  const performanceRoutes = await loadPerformanceRoutes();
  const stressTestRoutes = await loadStressTestRoutes();
  const extensionRoutes = getExtensionRoutes();
  const overrides = getMenuOverrides();
  const removers: Array<() => void> = [];

  const datamidMenu: PortalMenuLeaf[] = [];
  const masterDataMenu: PortalMenuLeaf[] = [];
  const monitoringMenu: PortalMenuLeaf[] = [];
  const fiveLevelMenu: PortalMenuLeaf[] = [];
  const threeListMenu: PortalMenuLeaf[] = [];
  const performanceMenu: PortalMenuLeaf[] = [];
  const stressTestMenu: PortalMenuLeaf[] = [];
  const extensionMenu: PortalMenuLeaf[] = [];

  for (const route of [
    ...datamidRoutes,
    ...masterDataRoutes,
    ...monitoringRoutes,
    ...fiveLevelRoutes,
    ...threeListRoutes,
    ...performanceRoutes,
    ...stressTestRoutes,
  ]) {
    knownPortalPaths.add(normalizePath(route.path));
    if (!canAccessRouteMeta((route.meta ?? {}) as RouteMeta)) {
      continue;
    }
    const { title, hidden } = resolveOverriddenTitle(overrides, route);
    const remove = router.addRoute(PORTAL_ROOT_ROUTE_NAME, {
      ...route,
      path: toChildPath(route.path),
      meta: { ...(route.meta ?? {}), title },
    });
    removers.push(remove);
    if (!hidden) {
      const leaf: PortalMenuLeaf = {
        path: normalizePath(route.path),
        title,
        permission: route.meta?.permission as string | undefined,
        moduleId: (route.meta?.moduleId as string | undefined) ?? 'datamid-spi',
      };
      const domain = route.meta?.domain as string | undefined;
      if (domain === 'masterdata') {
        masterDataMenu.push(leaf);
      } else if (domain === 'monitoring') {
        monitoringMenu.push(leaf);
      } else if (domain === 'fivelevel') {
        fiveLevelMenu.push(leaf);
      } else if (domain === 'threelist') {
        threeListMenu.push(leaf);
      } else if (domain === 'performance') {
        performanceMenu.push(leaf);
      } else if (domain === 'stresstest') {
        stressTestMenu.push(leaf);
      } else {
        datamidMenu.push(leaf);
      }
    }
  }

  for (const route of extensionRoutes) {
    knownPortalPaths.add(normalizePath(route.path));
    if (!canAccessRouteMeta((route.meta ?? {}) as RouteMeta)) {
      continue;
    }
    const { title, hidden } = resolveOverriddenTitle(overrides, route);
    const remove = router.addRoute(PORTAL_ROOT_ROUTE_NAME, {
      ...route,
      path: toChildPath(route.path),
      meta: { ...(route.meta ?? {}), title },
    });
    removers.push(remove);
    if (!hidden) {
      extensionMenu.push({
        path: normalizePath(route.path),
        title,
        icon: '✦',
        permission: route.meta?.permission as string | undefined,
        moduleId: route.meta?.moduleId as string | undefined,
      });
    }
  }

  dynamicRouteRemovers.set(router, removers);

  const groups: PortalMenuGroup[] = [];
  if (datamidMenu.length > 0) {
    groups.push({ key: 'datamid', title: '中台配置', icon: '⚙', children: datamidMenu });
  }
  if (masterDataMenu.length > 0) {
    groups.push({ key: 'masterdata', title: '主数据管理', icon: '🗂', children: masterDataMenu });
  }
  if (monitoringMenu.length > 0) {
    groups.push({ key: 'monitoring', title: '风险监控', icon: '📈', children: monitoringMenu });
  }
  if (fiveLevelMenu.length > 0) {
    groups.push({ key: 'fivelevel', title: '五级分类', icon: '🏷', children: fiveLevelMenu });
  }
  if (threeListMenu.length > 0) {
    groups.push({ key: 'threelist', title: '三单管理', icon: '📋', children: threeListMenu });
  }
  if (performanceMenu.length > 0) {
    groups.push({ key: 'performance', title: '绩效分析', icon: '📊', children: performanceMenu });
  }
  if (stressTestMenu.length > 0) {
    groups.push({ key: 'stresstest', title: '压力测试', icon: '🧪', children: stressTestMenu });
  }
  if (extensionMenu.length > 0) {
    groups.push({ key: 'extensions', title: '扩展应用', icon: '🧩', children: extensionMenu });
  }
  portalMenuGroups.value = groups;
}

export function attachPortalGuards(router: Router): void {
  router.beforeEach(async (to) => {
    if (to.meta.public === true) {
      if (to.path === '/login' && authStore.hasToken()) {
        return { path: '/home' };
      }
      return true;
    }

    if (!authStore.hasToken()) {
      const redirect = to.fullPath && to.fullPath !== '/' ? to.fullPath : undefined;
      return {
        path: '/login',
        query: redirect ? { redirect } : {},
      };
    }

    if (!authStore.state.initialized) {
      try {
        await authStore.bootstrap();
        await installDynamicRoutes(router);
      } catch {
        authStore.resetSession();
        resetPortalRoutes(router);
        return {
          path: '/login',
          query: { redirect: to.fullPath },
        };
      }

      const resolved = router.resolve(to.fullPath);
      if (resolved.matched.length === 0 || resolved.name === PORTAL_NOT_FOUND_NAME) {
        if (isKnownPortalPath(to.path)) {
          return { path: '/403', replace: true };
        }
        return true;
      }
      if (to.name === PORTAL_NOT_FOUND_NAME) {
        return { path: to.fullPath, replace: true };
      }
    }

    if (to.path === '/') {
      return { path: '/home', replace: true };
    }

    const requiredPermission = to.meta.permission;
    if (requiredPermission && !authStore.hasPermission(requiredPermission)) {
      return { path: '/403', replace: true };
    }
    const requiredModule = resolveRequiredModule(to.meta);
    if (requiredModule && !authStore.isModuleEnabled(requiredModule)) {
      return { path: '/403', replace: true };
    }
    if (to.name === PORTAL_NOT_FOUND_NAME && isKnownPortalPath(to.path)) {
      return { path: '/403', replace: true };
    }
    return true;
  });
}
