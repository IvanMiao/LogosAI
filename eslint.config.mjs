import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import reactEffects from 'eslint-plugin-react-you-might-not-need-an-effect';
import reactX from 'eslint-plugin-react-x';
import tseslint from 'typescript-eslint';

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
      'react-x/no-missing-key': 'error',
      'react-x/no-duplicate-key': 'error',
    },
  },
  {
    files: ['frontend/pages/workspace/**/*.{ts,tsx}', 'frontend/client-api/**/*.{ts,tsx}'],
    rules: { complexity: ['error', 10] },
  },
  {
    files: ['frontend/client-api/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['@/app/**', '@/components/**', '@/pages/**'],
          message: 'Transport modules may depend on domain types, not UI or page layers.',
        }],
      }],
    },
  },
  {
    files: ['frontend/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['@/app/**', '@/pages/**'],
          message: 'Feature modules must not depend on app or page layers.',
        }],
      }],
    },
  },
  {
    files: ['frontend/pages/**/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['@/client-api/**'],
          message: 'Presentation components receive domain types and callbacks from their page.',
        }],
      }],
    },
  },
);
