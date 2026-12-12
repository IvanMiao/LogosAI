import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import reactEffects from 'eslint-plugin-react-you-might-not-need-an-effect';
import reactX from 'eslint-plugin-react-x';
import tseslint from 'typescript-eslint';
import { importBoundaries } from './tooling/import-boundaries.mjs';

export default defineConfig(
  globalIgnores(['**/dist/**', '**/.wrangler/**', '**/coverage/**', 'docs/**', '.agents/**', '.codex/**', '.aws/**']),
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['{frontend,backend,packages}/**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    plugins: { project: { rules: { 'import-boundaries': importBoundaries } } },
    rules: { 'project/import-boundaries': 'error' },
  },
  {
    files: ['frontend/**/*.{ts,tsx}'],
    extends: [
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite,
      reactEffects.configs.recommended,
    ],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-x': reactX },
    rules: {
      'react-hooks/exhaustive-deps': 'error',
      'react-you-might-not-need-an-effect/no-chain-state-updates': 'error',
      'react-you-might-not-need-an-effect/no-derived-state': 'error',
      'react-x/no-missing-key': 'error',
      'react-x/no-duplicate-key': 'error',
    },
  },
  {
    files: ['frontend/**/*.{ts,tsx}', 'backend/src/**/*.ts', 'packages/shared/src/**/*.ts'],
    ignores: ['**/tests/**', '**/*.config.ts', '**/*.d.ts'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-shadow': 'error',
      '@typescript-eslint/no-non-null-assertion': 'warn',
      'eqeqeq': ['error', 'always', { null: 'ignore' }],
      'complexity': ['error', 10],
      'max-depth': ['error', 3],
      'max-params': ['warn', 4],
      'max-lines': ['warn', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['warn', { max: 50, skipBlankLines: true, skipComments: true }],
      'no-nested-ternary': 'error',
      'no-else-return': 'error',
    },
  },
  {
    files: ['frontend/**/*.tsx'],
    ignores: ['**/tests/**'],
    rules: {
      'react-x/no-implicit-key': 'error',
      'react-x/no-leaked-conditional-rendering': 'error',
      'react-x/no-unstable-context-value': 'error',
      'react-x/no-unstable-default-props': 'error',
      'react-x/no-nested-component-definitions': 'error',
    },
  },
);
