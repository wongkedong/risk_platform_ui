/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{vue,ts}',
    '../../packages/shared-ui/src/**/*.{vue,ts}',
    '../../packages/datamid-admin/src/**/*.{vue,ts}',
  ],
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        'fin-bg': 'var(--fin-bg)',
        'fin-surface': 'var(--fin-surface)',
        'fin-border': 'var(--fin-border)',
        'fin-text': 'var(--fin-text)',
        'fin-text-secondary': 'var(--fin-text-secondary)',
        'fin-primary': 'var(--fin-primary)',
        'fin-up': 'var(--fin-up)',
        'fin-down': 'var(--fin-down)',
      },
      fontFamily: {
        mono: ['var(--fin-font-mono)'],
      },
    },
  },
  plugins: [],
};
