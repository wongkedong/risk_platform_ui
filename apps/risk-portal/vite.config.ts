import { defineConfig, type Plugin } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';

const CUST_EXTENSIONS: Record<string, string> = {
  smoke: fileURLToPath(new URL('./src/extensions/smokeExt.ts', import.meta.url)),
};

/**
 * Build-time customer extension loader. When VITE_CUST_EXT is not set the virtual module
 * resolves to null, so no customer extension code enters the standard bundle graph.
 */
function customerExtensionPlugin(extensionId: string | undefined): Plugin {
  const virtualId = 'virtual:cust-extension';
  const resolvedId = `\0${virtualId}`;
  return {
    name: 'risk-portal-customer-extension',
    resolveId(id) {
      if (id === virtualId) {
        return resolvedId;
      }
      return null;
    },
    load(id) {
      if (id !== resolvedId) {
        return null;
      }
      const file = extensionId ? CUST_EXTENSIONS[extensionId] : undefined;
      if (!file) {
        return 'export default null;';
      }
      return `export { default } from ${JSON.stringify(file)};`;
    },
  };
}

export default defineConfig(() => {
  const extensionId = process.env.VITE_CUST_EXT?.trim() || undefined;
  return {
    plugins: [vue(), customerExtensionPlugin(extensionId)],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: process.env.VITE_API_TARGET || 'http://127.0.0.1:8080',
          changeOrigin: true,
        },
      },
    },
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 1200,
    },
    test: {
      environment: 'happy-dom',
      include: ['tests/**/*.test.ts'],
      css: false,
      restoreMocks: true,
    },
  };
});
