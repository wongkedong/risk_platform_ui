import 'vue-router';

declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean;
    requiresAuth?: boolean;
    title?: string;
    permission?: string;
    domain?: string;
    moduleId?: string;
    showInMenu?: boolean;
    notFound?: boolean;
  }
}
