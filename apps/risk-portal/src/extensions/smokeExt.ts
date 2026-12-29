import { defineComponent, h, ref } from 'vue';
import { httpClient } from '@risk-platform/shared-ui';
import type { ExtensionManifest } from './registry';

interface SmokePingResponse {
  moduleId: string;
  status: string;
}

const SmokeExtensionPage = defineComponent({
  name: 'SmokeExtensionPage',
  setup() {
    const pingMessage = ref('尚未调用后端冒烟接口');
    const pingLoading = ref(false);

    async function ping(): Promise<void> {
      pingLoading.value = true;
      try {
        const data = await httpClient.get<SmokePingResponse>('/api/v1/ext/smoke/ping');
        pingMessage.value = `moduleId=${data.moduleId}, status=${data.status}`;
      } catch (error) {
        pingMessage.value = error instanceof Error ? error.message : String(error);
      } finally {
        pingLoading.value = false;
      }
    }

    return () =>
      h(
        'section',
        { class: 'fin-card portal-page', 'data-testid': 'smoke-ext-page' },
        [
          h('h2', { class: 'portal-page__title' }, '客户扩展冒烟页面'),
          h(
            'p',
            { class: 'portal-page__desc' },
            '该页面由 VITE_CUST_EXT=smoke 在打包期装配，标品构建不包含此扩展代码。',
          ),
          h(
            'div',
            { class: 'portal-row' },
            [
              h(
                'button',
                {
                  class: 'portal-button portal-button--primary',
                  type: 'button',
                  disabled: pingLoading.value,
                  'data-testid': 'smoke-ext-ping',
                  onClick: () => void ping(),
                },
                pingLoading.value ? '调用中…' : '调用 /api/v1/ext/smoke/ping',
              ),
              h('span', { class: 'portal-muted', 'data-testid': 'smoke-ext-result' }, pingMessage.value),
            ],
          ),
        ],
      );
  },
});

const smokeExtension: ExtensionManifest = {
  id: 'smoke',
  name: '客户冒烟扩展',
  version: '0.1.0',
  routes: [
    {
      path: '/ext/smoke',
      name: 'ext-smoke',
      component: SmokeExtensionPage,
      meta: {
        title: '客户扩展冒烟',
        domain: 'ext',
        moduleId: 'cust-smoke',
        permission: 'ext:smoke:view',
      },
    },
  ],
  menuOverrides: {},
  dashboardWidgets: [
    {
      id: 'smoke-ext-widget',
      title: '客户外挂冒烟看板',
      description: '验证客户扩展路由、菜单与首页看板槽位装配',
      route: '/ext/smoke',
      endpoint: '/api/v1/ext/smoke/ping',
      moduleId: 'cust-smoke',
      order: 1,
    },
  ],
  setup: () => undefined,
};

export default smokeExtension;
