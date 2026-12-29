import { createApp } from 'vue';
import '@risk-platform/shared-ui/theme/tokens.css';
import extensionManifest from 'virtual:cust-extension';
import App from './App.vue';
import { router } from './router';
import { setupExtensions } from './extensions/registry';
import { initTheme } from '@risk-platform/shared-ui';
import './styles.css';

async function bootstrap(): Promise<void> {
  initTheme();
  await setupExtensions(extensionManifest);
  const app = createApp(App);
  app.use(router);
  app.mount('#app');
}

void bootstrap();
