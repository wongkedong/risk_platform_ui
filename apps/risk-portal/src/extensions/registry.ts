import { ref } from 'vue';
import type { RouteRecordRaw } from 'vue-router';

export interface ExtensionDashboardWidget {
  id: string;
  title: string;
  description?: string;
  route?: string;
  endpoint?: string;
  moduleId?: string;
  order?: number;
}

export interface ExtensionMenuOverride {
  title?: string;
  hidden?: boolean;
}

export interface ExtensionSetupContext {
  appName: string;
  version: string;
}

export interface ExtensionManifest {
  id: string;
  name: string;
  version?: string;
  routes?: RouteRecordRaw[];
  menuOverrides?: Record<string, ExtensionMenuOverride>;
  dashboardWidgets?: ExtensionDashboardWidget[];
  setup?: (context: ExtensionSetupContext) => void | Promise<void>;
}

const manifests = ref<ExtensionManifest[]>([]);

export function registerExtension(manifest: ExtensionManifest): ExtensionManifest {
  if (!manifest || !manifest.id || !manifest.name) {
    throw new Error('ExtensionManifest requires id and name');
  }
  if (manifests.value.some((item) => item.id === manifest.id)) {
    throw new Error(`Extension "${manifest.id}" is already registered`);
  }
  manifests.value = [...manifests.value, manifest];
  return manifest;
}

export function listExtensions(): ExtensionManifest[] {
  return manifests.value;
}

export function getExtensionRoutes(): RouteRecordRaw[] {
  return manifests.value.flatMap((manifest) => manifest.routes ?? []);
}

export function getDashboardWidgets(): ExtensionDashboardWidget[] {
  return manifests.value
    .flatMap((manifest) => manifest.dashboardWidgets ?? [])
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function getMenuOverrides(): Record<string, ExtensionMenuOverride> {
  return manifests.value.reduce<Record<string, ExtensionMenuOverride>>((acc, manifest) => {
    return { ...acc, ...(manifest.menuOverrides ?? {}) };
  }, {});
}

export function resetExtensions(): void {
  manifests.value = [];
}

export async function setupExtensions(
  extension: ExtensionManifest | null | undefined,
  context: ExtensionSetupContext = { appName: 'risk-portal', version: '0.1.0' },
): Promise<void> {
  if (!extension) {
    return;
  }
  registerExtension(extension);
  await extension.setup?.(context);
}
