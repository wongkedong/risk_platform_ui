<script setup lang="ts">
import { computed } from 'vue';
import { ElTag } from 'element-plus';
import type { StatusTagType } from './FinanceTable.types';

interface StatusMeta {
  label: string;
  type: StatusTagType;
}

const STATUS_META: Record<string, StatusMeta> = {
  PENDING_SUBMIT: { label: '待提交', type: 'info' },
  QUEUED: { label: '排队中', type: 'info' },
  RUNNING: { label: '运行中', type: 'primary' },
  CANCELLING: { label: '取消中', type: 'warning' },
  SUCCEEDED: { label: '成功', type: 'success' },
  FAILED: { label: '失败', type: 'danger' },
  CANCELLED: { label: '已取消', type: 'info' },
  TIMEOUT: { label: '超时', type: 'danger' },
  SUCCESS: { label: '成功', type: 'success' },
  ERROR: { label: '异常', type: 'danger' },
  FAIL: { label: '失败', type: 'danger' },
  ENABLED: { label: '启用', type: 'success' },
  DISABLED: { label: '停用', type: 'info' },
  ACTIVE: { label: '有效', type: 'success' },
  INACTIVE: { label: '无效', type: 'info' },
};

const props = defineProps<{
  value?: string | null;
  label?: string;
  type?: StatusTagType;
  effect?: 'dark' | 'light' | 'plain';
  size?: 'large' | 'default' | 'small';
}>();

const normalized = computed(() => (props.value ?? '').trim().toUpperCase());
const meta = computed<StatusMeta>(() => {
  if (props.value && STATUS_META[normalized.value]) {
    return STATUS_META[normalized.value];
  }
  return {
    label: props.value ? String(props.value) : '-',
    type: 'info',
  };
});
const displayLabel = computed(() => props.label ?? meta.value.label);
const tagType = computed<StatusTagType>(() => props.type ?? meta.value.type);
</script>

<template>
  <ElTag
    class="fin-status-tag"
    :type="tagType"
    :effect="effect ?? 'light'"
    :size="size ?? 'small'"
    disable-transitions
  >
    {{ displayLabel }}
  </ElTag>
</template>

<style scoped>
.fin-status-tag {
  font-weight: 500;
  letter-spacing: 0.2px;
}
</style>
