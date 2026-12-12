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
    files: ['frontend/pages/workspace/**/*.{ts,tsx}', 'frontend/client-api/**/*.{ts,tsx}'],
    rules: { complexity: ['error', 10] },
  },
);
