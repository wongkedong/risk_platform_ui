import { computed, ref } from 'vue';

export type PermissionRequirement =
  | string
  | string[]
  | {
      value: string | string[];
      mode?: 'some' | 'all';
    };

const permissionSet = ref<Set<string>>(new Set());
const superAdmin = ref(false);

export interface PermissionStateOptions {
  /** Super administrator bypasses individual permission checks. */
  admin?: boolean;
}

export function setPermissions(
  permissions: Iterable<string> | null | undefined,
  options: PermissionStateOptions = {},
): void {
  permissionSet.value = new Set(permissions ? Array.from(permissions) : []);
  superAdmin.value = Boolean(options.admin);
}

export function clearPermissions(): void {
  permissionSet.value = new Set();
  superAdmin.value = false;
}

export function normalizePermissionRequirement(requirement: PermissionRequirement): {
  values: string[];
  mode: 'some' | 'all';
} {
  if (typeof requirement === 'string') {
    return { values: [requirement], mode: 'some' };
  }
  if (Array.isArray(requirement)) {
    return { values: requirement, mode: 'some' };
  }
  const values = Array.isArray(requirement.value) ? requirement.value : [requirement.value];
  return { values, mode: requirement.mode ?? 'some' };
}

export function checkPermission(requirement: PermissionRequirement | null | undefined): boolean {
  if (requirement === null || requirement === undefined || requirement === '') {
    return true;
  }
  if (superAdmin.value) {
    return true;
  }
  const { values, mode } = normalizePermissionRequirement(requirement);
  if (values.length === 0) {
    return true;
  }
  const owned = permissionSet.value;
  if (owned.has('*')) {
    return true;
  }
  const matcher = (code: string): boolean => {
    if (owned.has(code)) {
      return true;
    }
    // Support domain wildcard such as `datamid:*` matching `datamid:model:view`.
    const segments = code.split(':');
    for (let index = segments.length - 1; index > 0; index -= 1) {
      const prefix = `${segments.slice(0, index).join(':')}:*`;
      if (owned.has(prefix)) {
        return true;
      }
    }
    return false;
  };
  return mode === 'all' ? values.every(matcher) : values.some(matcher);
}

export function usePermission() {
  const permissions = computed(() => Array.from(permissionSet.value));

  function hasPermission(requirement: PermissionRequirement | null | undefined): boolean {
    return checkPermission(requirement);
  }

  return {
    permissions,
    isSuperAdmin: computed(() => superAdmin.value),
    hasPermission,
    has: hasPermission,
    setPermissions,
    clearPermissions,
  };
}
