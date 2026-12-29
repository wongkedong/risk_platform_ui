<script setup lang="ts">
import { ElOption, ElSelect } from 'element-plus';
import { useDict, type DictSource } from '../composables/useDict';
import type { DictSelectValue } from './FinanceTable.types';

const props = withDefaults(
  defineProps<{
    source: DictSource;
    code: string;
    modelValue?: DictSelectValue;
    placeholder?: string;
    disabled?: boolean;
    clearable?: boolean;
    multiple?: boolean;
    filterable?: boolean;
    size?: 'large' | 'default' | 'small';
    immediate?: boolean;
  }>(),
  {
    placeholder: '请选择',
    disabled: false,
    clearable: true,
    multiple: false,
    filterable: true,
    size: 'small',
    immediate: true,
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: DictSelectValue): void;
  (e: 'change', value: DictSelectValue): void;
}>();

const { items, loading, refresh } = useDict(
  () => props.source,
  () => props.code,
  { immediate: props.immediate },
);

function handleChange(value: DictSelectValue): void {
  emit('update:modelValue', value);
  emit('change', value);
}

defineExpose({ refresh, items, loading });
</script>

<template>
  <ElSelect
    class="fin-dict-select"
    :model-value="modelValue"
    :placeholder="placeholder"
    :disabled="disabled"
    :clearable="clearable"
    :multiple="multiple"
    :filterable="filterable"
    :loading="loading"
    :size="size"
    @update:model-value="handleChange"
  >
    <ElOption
      v-for="item in items"
      :key="item.code"
      :label="item.label"
      :value="item.code"
    />
  </ElSelect>
</template>

<style scoped>
.fin-dict-select {
  min-width: 140px;
}
</style>
