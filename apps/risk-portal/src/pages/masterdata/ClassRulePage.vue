<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  FinanceTable,
  useTablePreference,
  type FinanceTableColumn,
} from '@risk-platform/shared-ui';
import {
  createClass,
  deleteClass,
  describeError,
  getClassRules,
  getClassTree,
  saveClassRules,
  type ClassNodeView,
  type ClassRuleRequest,
  type ClassRuleView,
} from '../../api/masterdataApi';

const tablePreference = useTablePreference('md-class-rules');

const tree = ref<ClassNodeView[]>([]);
const treeLoading = ref(false);
const treeError = ref<string | null>(null);
const selectedCode = ref<string | null>(null);

const rules = ref<ClassRuleView[]>([]);
const ruleLogic = ref('');
const ruleMapedLogic = ref('');
const sqlText = ref('');
const topClassCode = ref('');
const btnClassCode = ref('');
const typeNames = ref('');
const rulesLoading = ref(false);
const rulesError = ref<string | null>(null);
const saving = ref(false);
const saveMessage = ref<string | null>(null);
const deleteError = ref<string | null>(null);

const createDialogVisible = ref(false);
const createSaving = ref(false);
const createError = ref<string | null>(null);
const createForm = reactive({
  code: '',
  parentCode: '',
  name: '',
  typeCode: '1',
  orderNo: '0',
});

const newRule = reactive({
  ruleCode: '',
  ruleType: 'FIELD',
  fieldCode: '',
  mtdCode: '',
  ruleOrder: '1',
  ruleTitle: '',
  groupId: '',
});

interface FlatNode {
  node: ClassNodeView;
  depth: number;
}

const flatTree = computed<FlatNode[]>(() => {
  const output: FlatNode[] = [];
  const walk = (nodes: ClassNodeView[], depth: number): void => {
    for (const node of nodes) {
      output.push({ node, depth });
      if (node.children && node.children.length > 0) {
        walk(node.children, depth + 1);
      }
    }
  };
  walk(tree.value, 0);
  return output;
});

const ruleColumns: FinanceTableColumn<ClassRuleView>[] = [
  { key: 'ruleCode', title: '规则编码', width: 140, sortable: true },
  { key: 'ruleType', title: '规则类型', width: 110 },
  { key: 'fieldCode', title: '字段编码', width: 140 },
  { key: 'mtdCode', title: '方法编码', width: 140 },
  { key: 'ruleOrder', title: '顺序', width: 80, align: 'right' },
  { key: 'ruleTitle', title: '规则名称', width: 160 },
  { key: 'groupId', title: '分组', width: 100 },
  { key: 'actions', title: '操作', width: 90, fixed: 'right', sortable: false },
];

async function loadTree(): Promise<void> {
  treeLoading.value = true;
  treeError.value = null;
  try {
    tree.value = await getClassTree();
    if (!selectedCode.value && flatTree.value.length > 0) {
      await selectClass(flatTree.value[0].node);
    }
  } catch (error) {
    tree.value = [];
    treeError.value = describeError(error).message;
  } finally {
    treeLoading.value = false;
  }
}

async function selectClass(node: ClassNodeView): Promise<void> {
  selectedCode.value = node.code;
  rulesError.value = null;
  saveMessage.value = null;
  deleteError.value = null;
  rulesLoading.value = true;
  try {
    const view = await getClassRules(node.code);
    rules.value = view.rules ?? [];
    ruleLogic.value = view.ruleLogic ?? '';
    ruleMapedLogic.value = view.ruleMapedLogic ?? '';
    sqlText.value = view.sqlText ?? '';
    topClassCode.value = view.topClassCode ?? '';
    btnClassCode.value = view.btnClassCode ?? '';
    typeNames.value = view.typeNames ?? '';
  } catch (error) {
    rules.value = [];
    rulesError.value = describeError(error).message;
  } finally {
    rulesLoading.value = false;
  }
}

function addLocalRule(): void {
  if (!newRule.ruleCode.trim()) {
    rulesError.value = '规则编码不能为空';
    return;
  }
  rulesError.value = null;
  rules.value = [
    ...rules.value,
    {
      ruleCode: newRule.ruleCode.trim(),
      classCode: selectedCode.value,
      ruleType: newRule.ruleType,
      fieldCode: newRule.fieldCode.trim(),
      mtdCode: newRule.mtdCode.trim(),
      ruleOrder: Number.parseInt(newRule.ruleOrder, 10) || 0,
      ruleTitle: newRule.ruleTitle.trim(),
      groupId: newRule.groupId.trim(),
    },
  ];
  newRule.ruleCode = '';
  newRule.fieldCode = '';
  newRule.mtdCode = '';
  newRule.ruleTitle = '';
}

function removeLocalRule(ruleCode: string): void {
  rules.value = rules.value.filter((rule) => rule.ruleCode !== ruleCode);
}

async function saveRules(): Promise<void> {
  if (!selectedCode.value) {
    return;
  }
  saving.value = true;
  saveMessage.value = null;
  rulesError.value = null;
  try {
    const payloadRules: ClassRuleRequest[] = rules.value.map((rule) => ({
      ruleCode: rule.ruleCode,
      ruleType: rule.ruleType ?? undefined,
      fieldCode: rule.fieldCode ?? undefined,
      mtdCode: rule.mtdCode ?? undefined,
      mtdParams: rule.mtdParams ?? undefined,
      ruleOrder: rule.ruleOrder ?? undefined,
      ruleTitle: rule.ruleTitle ?? undefined,
      groupId: rule.groupId ?? undefined,
    }));
    const saved = await saveClassRules(selectedCode.value, {
      rules: payloadRules,
      ruleLogic: ruleLogic.value,
      ruleMapedLogic: ruleMapedLogic.value,
      sqlText: sqlText.value,
      topClassCode: topClassCode.value,
      btnClassCode: btnClassCode.value,
      typeNames: typeNames.value,
    });
    rules.value = saved.rules ?? [];
    saveMessage.value = '分类规则已保存';
  } catch (error) {
    rulesError.value = describeError(error).message;
  } finally {
    saving.value = false;
  }
}

function openCreateDialog(): void {
  Object.assign(createForm, {
    code: '',
    parentCode: selectedCode.value ?? '',
    name: '',
    typeCode: '1',
    orderNo: '0',
  });
  createError.value = null;
  createDialogVisible.value = true;
}

async function submitCreate(): Promise<void> {
  if (!createForm.code.trim() || !createForm.name.trim()) {
    createError.value = '分类编码与名称不能为空';
    return;
  }
  createSaving.value = true;
  createError.value = null;
  try {
    const created = await createClass({
      code: createForm.code.trim(),
      parentCode: createForm.parentCode.trim() || undefined,
      name: createForm.name.trim(),
      typeCode: Number.parseInt(createForm.typeCode, 10) || 1,
      orderNo: Number.parseInt(createForm.orderNo, 10) || 0,
    });
    createDialogVisible.value = false;
    await loadTree();
    await selectClass(created);
  } catch (error) {
    createError.value = describeError(error).message;
  } finally {
    createSaving.value = false;
  }
}

async function removeSelected(): Promise<void> {
  if (!selectedCode.value) {
    return;
  }
  deleteError.value = null;
  const target = selectedCode.value;
  try {
    await deleteClass(target);
    selectedCode.value = null;
    await loadTree();
  } catch (error) {
    const info = describeError(error);
    deleteError.value = `${info.code ? `[${info.code}] ` : ''}${info.message}${
      info.traceId ? `（traceId: ${info.traceId}）` : ''
    }`;
  }
}

const selectedNode = computed(() => {
  if (!selectedCode.value) {
    return null;
  }
  return flatTree.value.find((item) => item.node.code === selectedCode.value)?.node ?? null;
});

onMounted(() => {
  void loadTree();
});
</script>

<template>
  <section class="md-class-page" data-testid="class-rule-page">
    <header class="md-page__header">
      <div>
        <h2 class="md-page__title">分类维度与规则配置</h2>
        <p class="md-page__subtitle">左侧分类树选择节点，右侧维护维度规则与逻辑表达式。</p>
      </div>
      <div class="portal-row">
        <button
          type="button"
          class="portal-button portal-button--small"
          data-testid="create-class-button"
          @click="openCreateDialog"
        >
          新增分类
        </button>
        <button
          type="button"
          class="portal-button portal-button--small portal-button--danger"
          data-testid="delete-class-button"
          :disabled="!selectedCode"
          @click="removeSelected"
        >
          删除当前分类
        </button>
      </div>
    </header>

    <div v-if="deleteError" class="portal-alert portal-alert--error" data-testid="class-delete-error">
      {{ deleteError }}
    </div>

    <div class="md-class-layout">
      <aside class="md-class-tree" data-testid="class-tree-panel">
        <div class="md-class-tree__title">分类树</div>
        <div v-if="treeError" class="portal-alert portal-alert--error">{{ treeError }}</div>
        <div v-if="treeLoading" class="portal-muted md-class-tree__empty">加载中…</div>
        <div v-else-if="flatTree.length === 0" class="portal-muted md-class-tree__empty">
          暂无分类节点
        </div>
        <button
          v-for="item in flatTree"
          :key="item.node.code"
          type="button"
          class="md-class-node"
          :class="{ 'md-class-node--active': item.node.code === selectedCode }"
          :style="{ paddingLeft: `${10 + item.depth * 14}px` }"
          :data-testid="`class-node-${item.node.code}`"
          @click="selectClass(item.node)"
        >
          <span>{{ item.node.name }}</span>
          <span class="md-class-node__code">{{ item.node.code }}</span>
        </button>
      </aside>

      <div class="md-class-detail" data-testid="class-rule-panel">
        <template v-if="selectedNode">
          <div class="md-class-detail__header">
            <div>
              <strong>{{ selectedNode.name }}</strong>
              <span class="portal-muted">（{{ selectedNode.code }}）</span>
            </div>
            <button
              type="button"
              class="portal-button portal-button--primary portal-button--small"
              :disabled="saving || rulesLoading"
              data-testid="save-class-rules-button"
              @click="saveRules"
            >
              {{ saving ? '保存中…' : '保存规则与逻辑' }}
            </button>
          </div>

          <div v-if="rulesError" class="portal-alert portal-alert--error" data-testid="class-rules-error">
            {{ rulesError }}
          </div>
          <div v-if="saveMessage" class="portal-alert portal-alert--success" data-testid="class-rules-saved">
            {{ saveMessage }}
          </div>

          <FinanceTable
            :columns="ruleColumns"
            :data="rules"
            row-key="ruleCode"
            table-id="md-class-rules"
            :loading="rulesLoading"
            :height="240"
            :preference-loader="tablePreference.preferenceLoader"
            :preference-saver="tablePreference.preferenceSaver"
          >
            <template #cell-actions="{ row }">
              <button
                type="button"
                class="portal-button portal-button--small portal-button--danger"
                :data-testid="`remove-rule-${row.ruleCode}`"
                @click.stop="removeLocalRule(row.ruleCode)"
              >
                移除
              </button>
            </template>
          </FinanceTable>

          <div class="md-rule-add" data-testid="class-rule-add-form">
            <span class="md-rule-add__title">新增维度规则</span>
            <input
              v-model="newRule.ruleCode"
              class="portal-input md-rule-add__input"
              placeholder="规则编码"
              data-testid="new-rule-code"
            />
            <input
              v-model="newRule.ruleType"
              class="portal-input md-rule-add__input"
              placeholder="规则类型"
            />
            <input
              v-model="newRule.fieldCode"
              class="portal-input md-rule-add__input"
              placeholder="字段编码"
            />
            <input
              v-model="newRule.mtdCode"
              class="portal-input md-rule-add__input"
              placeholder="方法编码"
            />
            <input
              v-model="newRule.ruleTitle"
              class="portal-input md-rule-add__input"
              placeholder="规则名称"
            />
            <button
              type="button"
              class="portal-button portal-button--small"
              data-testid="add-rule-button"
              @click="addLocalRule"
            >
              添加规则
            </button>
          </div>

          <div class="md-logic-grid">
            <label class="md-logic-field">
              <span>规则逻辑（ruleLogic）</span>
              <textarea
                v-model="ruleLogic"
                class="portal-input md-logic-textarea"
                rows="3"
                data-testid="class-rule-logic"
              ></textarea>
            </label>
            <label class="md-logic-field">
              <span>映射逻辑（ruleMapedLogic）</span>
              <textarea
                v-model="ruleMapedLogic"
                class="portal-input md-logic-textarea"
                rows="3"
                data-testid="class-rule-maped-logic"
              ></textarea>
            </label>
            <label class="md-logic-field">
              <span>SQL 规则文本</span>
              <textarea
                v-model="sqlText"
                class="portal-input md-logic-textarea"
                rows="3"
              ></textarea>
            </label>
            <div class="md-logic-grid md-logic-grid--compact">
              <label class="md-logic-field">
                <span>顶级分类编码</span>
                <input v-model="topClassCode" class="portal-input" />
              </label>
              <label class="md-logic-field">
                <span>按钮分类编码</span>
                <input v-model="btnClassCode" class="portal-input" />
              </label>
              <label class="md-logic-field">
                <span>类型名称</span>
                <input v-model="typeNames" class="portal-input" />
              </label>
            </div>
          </div>
        </template>
        <div v-else class="portal-muted md-class-tree__empty">请选择左侧分类节点</div>
      </div>
    </div>

    <div
      v-if="createDialogVisible"
      class="portal-overlay"
      data-testid="create-class-dialog"
      @click.self="createDialogVisible = false"
    >
      <div class="portal-modal">
        <div class="portal-modal__header">
          <h3>新增分类节点</h3>
        </div>
        <div class="portal-field">
          <label for="cc-code">分类编码</label>
          <input id="cc-code" v-model="createForm.code" class="portal-input" data-testid="create-class-code" />
        </div>
        <div class="portal-field">
          <label for="cc-name">分类名称</label>
          <input id="cc-name" v-model="createForm.name" class="portal-input" data-testid="create-class-name" />
        </div>
        <div class="portal-field">
          <label for="cc-parent">父级编码</label>
          <input id="cc-parent" v-model="createForm.parentCode" class="portal-input" />
        </div>
        <div v-if="createError" class="portal-alert portal-alert--error">{{ createError }}</div>
        <div class="portal-modal__footer">
          <button class="portal-button" type="button" @click="createDialogVisible = false">取消</button>
          <button
            class="portal-button portal-button--primary"
            type="button"
            :disabled="createSaving"
            data-testid="submit-create-class"
            @click="submitCreate"
          >
            {{ createSaving ? '保存中…' : '创建' }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.md-class-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.md-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.md-page__title {
  margin: 0;
  font-size: 17px;
}

.md-page__subtitle {
  margin: 4px 0 0;
  color: var(--fin-text-secondary);
  font-size: 12px;
}

.md-class-layout {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}

.md-class-tree {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
  max-height: 620px;
  overflow: auto;
}

.md-class-tree__title {
  font-size: 12px;
  font-weight: 600;
  color: var(--fin-text-secondary);
  margin-bottom: 4px;
}

.md-class-tree__empty {
  padding: 12px 4px;
  font-size: 12px;
}

.md-class-node {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--fin-radius-sm);
  background: transparent;
  color: var(--fin-text);
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}

.md-class-node:hover {
  background: var(--fin-surface-muted);
}

.md-class-node--active {
  background: var(--fin-primary-soft);
  color: var(--fin-primary);
  font-weight: 600;
}

.md-class-node__code {
  color: var(--fin-text-secondary);
  font-size: 11px;
}

.md-class-detail {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--fin-border);
  border-radius: var(--fin-radius);
  background: var(--fin-surface);
}

.md-class-detail__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.md-rule-add {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.md-rule-add__title {
  font-size: 12px;
  font-weight: 600;
  color: var(--fin-text-secondary);
}

.md-rule-add__input {
  width: 140px;
  min-width: 120px;
  max-width: 100%;
}

.md-logic-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.md-logic-grid--compact {
  grid-template-columns: 1fr;
}

.md-logic-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--fin-text-secondary);
}

.md-logic-textarea {
  height: auto;
  padding: 6px 8px;
  resize: vertical;
  font-family: var(--fin-font-mono);
}
</style>
