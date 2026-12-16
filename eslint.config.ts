import { globalIgnores } from 'eslint/config'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import pluginVue from 'eslint-plugin-vue'
import pluginPlaywright from 'eslint-plugin-playwright'
import pluginVitest from '@vitest/eslint-plugin'
import skipFormatting from 'eslint-config-prettier/flat'

export default defineConfigWithVueTs(
  { name: 'app/files-to-lint', files: ['**/*.{vue,ts,mts}'] },
  globalIgnores([
    '**/dist/**',
    '**/coverage/**',
    'playwright-report/**',
    'test-results/**',
    'data/raw/**',
    'data/interim/**',
    'data/build/**',
    'data/reports/**',
    '.venv-data/**',
  ]),
  ...pluginVue.configs['flat/recommended'],
  vueTsConfigs.strict,
  {
    rules: {
      'vue/multi-word-component-names': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // Offline data scripts: they validate the feed up front and abort on malformed input,
    // so indexing into rows that have already been checked is allowed here. The data-pipeline
    // and unit tests follow the same rule: a missing element there is already a failing assertion.
    files: ['scripts/**/*.ts', 'tests/unit/**/*.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  { ...pluginPlaywright.configs['flat/recommended'], files: ['tests/e2e/**/*.ts'] },
  { ...pluginVitest.configs.recommended, files: ['tests/unit/**/*.ts'] },
  skipFormatting,
)
