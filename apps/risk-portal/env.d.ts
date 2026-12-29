/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CUST_EXT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, any>;
  export default component;
}

declare module 'virtual:cust-extension' {
  import type { ExtensionManifest } from './src/extensions/registry';
  const manifest: ExtensionManifest | null;
  export default manifest;
}
