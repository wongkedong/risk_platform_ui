import type { Directive, DirectiveBinding } from 'vue';
import {
  checkPermission,
  type PermissionRequirement,
} from '../composables/usePermission';

function applyPermission(el: HTMLElement, binding: DirectiveBinding<PermissionRequirement>): void {
  const allowed = checkPermission(binding.value);
  if (!allowed) {
    // Remove from DOM so the control cannot be triggered via devtools/layout tricks.
    el.style.display = 'none';
    el.setAttribute('aria-hidden', 'true');
    el.dataset.permissionDenied = 'true';
    el.remove();
  }
}

/**
 * `v-permission="'datamid:datasource:view'"` or `v-permission="['a', 'b']"`.
 * When permission is missing the element is removed from DOM.
 */
export const vPermission: Directive<HTMLElement, PermissionRequirement> = {
  mounted(el, binding) {
    applyPermission(el, binding);
  },
  updated(el, binding) {
    if (binding.value !== binding.oldValue) {
      applyPermission(el, binding);
    }
  },
};

export const permissionDirective = vPermission;

export default vPermission;
