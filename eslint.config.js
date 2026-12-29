import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import vuePlugin from 'eslint-plugin-vue';

const AXIOX_MESSAGE = '禁止直接引入 axios，请统一使用 @risk-platform/shared-ui 导出的 httpClient';
const ECHARTS_MESSAGE = '禁止全量引入 echarts，请使用 echarts/core 按需注册图表组件';

export default [
  {
    ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', '**/pnpm-lock.yaml'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...vuePlugin.configs['flat/recommended'],
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx,vue}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'axios', message: AXIOX_MESSAGE },
            { name: 'echarts', message: ECHARTS_MESSAGE },
          ],
          patterns: [{ group: ['axios/*'], message: AXIOX_MESSAGE }],
        },
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'vue/multi-word-component-names': 'off',
      'vue/max-attributes-per-line': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/html-self-closing': 'off',
      'vue/attributes-order': 'off',
      'vue/no-v-html': 'off',
      'vue/require-default-prop': 'off',
    },
  },
  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: ['.vue'],
        sourceType: 'module',
      },
    },
  },
  {
    files: ['packages/shared-ui/**/*.{ts,tsx,vue,js}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'axios', message: AXIOX_MESSAGE },
            { name: 'echarts', message: ECHARTS_MESSAGE },
            {
              name: '@risk-platform/datamid-admin',
              message: 'shared-ui 严禁依赖 packages/datamid-admin，禁止包级反向依赖',
            },
            {
              name: '@risk-platform/risk-portal',
              message: 'shared-ui 严禁依赖 apps/risk-portal，禁止包级反向依赖',
            },
          ],
          patterns: [
            { group: ['axios/*'], message: AXIOX_MESSAGE },
            { group: ['**/apps/**'], message: 'shared-ui 严禁反向依赖 apps 下任何应用' },
            {
              group: ['**/datamid-admin/**'],
              message: 'shared-ui 严禁反向依赖 datamid-admin',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/datamid-admin/**/*.{ts,tsx,vue,js}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'axios', message: AXIOX_MESSAGE },
            { name: 'echarts', message: ECHARTS_MESSAGE },
            {
              name: '@risk-platform/risk-portal',
              message: 'datamid-admin 严禁依赖 apps/risk-portal',
            },
          ],
          patterns: [
            { group: ['axios/*'], message: AXIOX_MESSAGE },
            { group: ['**/apps/**'], message: 'datamid-admin 严禁依赖 apps 下任何应用' },
          ],
        },
      ],
    },
  },
];
