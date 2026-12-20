import { basename } from 'node:path';

const ECOSYSTEM_NAMES = new Set([
  'README.md',
  'AGENTS.md',
  'Dockerfile',
  'Makefile',
  'LICENSE',
  'index.tsx',
  'index.ts',
  'index.html',
  'index.css',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'tsconfig.base.json',
  'wrangler.jsonc',
  'docker-compose.yml',
  'components.json',
  'ci.yml',
  'action.yml',
  'readiness.json',
]);

const PASCAL_COMPONENT = /^[A-Z][A-Za-z0-9]*\.tsx$/;
const HOOK_MODULE = /^use[A-Z][A-Za-z0-9]*\.tsx?$/;
const KEBAB_MODULE = /^[a-z0-9]+(-[a-z0-9]+)*(\.(test|d|config))?\.(ts|tsx|js|mjs|cjs)$/;
const KEBAB_DOC_OR_ASSET = /^[a-z0-9]+(-[a-z0-9]+)*\.[a-z0-9]+$/;
const MIGRATION_SQL = /^\d{4}_[a-z0-9_-]+\.sql$/;
const CODE_EXTENSIONS = /\.(ts|tsx|js|mjs|cjs)$/;

function isExemptName(relPath, name) {
  return (
    ECOSYSTEM_NAMES.has(name)
    || name.startsWith('.')
    || name.includes('.config.')
    || relPath.startsWith('docs/evals/')
  );
}

export function validateRepoPath(relPath) {
  const normalized = relPath.replaceAll('\\', '/');
  const name = basename(normalized);
  if (isExemptName(normalized, name)) return null;

  if (normalized.startsWith('backend/migrations/')) {
    return MIGRATION_SQL.test(name)
      ? null
      : `Migration filename must match NNNN_description.sql: ${normalized}`;
  }

  if (normalized.startsWith('docs/')) {
    return KEBAB_DOC_OR_ASSET.test(name)
      ? null
      : `Doc or asset filename must be lowercase kebab-case: ${normalized}`;
  }

  if (!CODE_EXTENSIONS.test(name)) return null;

  if (/\.test\.(ts|tsx|mjs)$/.test(name)) {
    return KEBAB_MODULE.test(name)
      ? null
      : `Test filename must be kebab-case.test.ts(x|mjs): ${normalized}`;
  }

  if (/^use[A-Z]/.test(name)) {
    return HOOK_MODULE.test(name)
      ? null
      : `React hook filename must be useCamelCase.ts(x): ${normalized}`;
  }

  if (name.endsWith('.tsx')) {
    if (normalized.startsWith('frontend/components/ui/')) {
      return KEBAB_MODULE.test(name)
        ? null
        : `UI primitive filename must be kebab-case.tsx: ${normalized}`;
    }
    return PASCAL_COMPONENT.test(name)
      ? null
      : `React component filename must be PascalCase.tsx: ${normalized}`;
  }

  return KEBAB_MODULE.test(name)
    ? null
    : `TS/JS module filename must be kebab-case: ${normalized}`;
}

export function validateLockfiles(paths) {
  const lockfiles = paths.filter((path) => basename(path) === 'package-lock.json');
  const errors = [];
  if (!lockfiles.includes('package-lock.json')) {
    errors.push('Missing root package-lock.json.');
  }
  for (const path of lockfiles) {
    if (path !== 'package-lock.json') {
      errors.push(`Workspace lockfile is forbidden (maintain one root package-lock.json): ${path}`);
    }
  }
  return errors;
}

export function validateTsconfigs(baseConfig, workspaceConfigs) {
  const errors = [];
  if (baseConfig?.compilerOptions?.strict !== true) {
    errors.push('tsconfig.base.json must set compilerOptions.strict = true.');
  }
  for (const { path, config } of workspaceConfigs) {
    if (typeof config?.extends !== 'string' || !config.extends.endsWith('tsconfig.base.json')) {
      errors.push(`${path} must extend tsconfig.base.json.`);
    }
    if (config?.compilerOptions?.strict === false) {
      errors.push(`${path} must not disable compilerOptions.strict.`);
    }
  }
  return errors;
}

const REMOTE_MIGRATION_PATTERN = /db:migrate:remote|d1\s+migrations\s+apply[^\n]*--remote/i;

export function validateCiWorkflows(workflows) {
  const errors = [];
  for (const { path, content } of workflows) {
    const activeLines = content
      .split('\n')
      .filter((line) => !/^\s*#/.test(line))
      .join('\n');
    if (REMOTE_MIGRATION_PATTERN.test(activeLines)) {
      errors.push(`CI workflow must never run remote D1 migrations: ${path}`);
    }
  }
  return errors;
}

function extractCssBlock(css, selector, label) {
  const match = selector.exec(css);
  if (!match?.[1]) {
    throw new Error(`Missing CSS block: ${label}`);
  }
  return match[1];
}

export function validateDesignTokens(css, classNameSource) {
  const errors = [];
  const themeBlock = extractCssBlock(css, /@theme\s*\{([^}]+)\}/, '@theme');
  const themeInline = extractCssBlock(css, /@theme inline\s*\{([^}]+)\}/, '@theme inline');
  const rootBlock = extractCssBlock(css, /:root\s*\{([^}]+)\}/, ':root');
  const darkBlock = extractCssBlock(css, /\.dark\s*\{([^}]+)\}/, '.dark');

  const colorRefs = [...themeInline.matchAll(/--color-[a-z0-9-]+:\s*var\((--[a-z0-9-]+)\)/g)]
    .map((match) => match[1]);
  const rootVars = new Set([...rootBlock.matchAll(/(--[a-z0-9-]+):/g)].map((match) => match[1]));
  const darkVars = new Set([...darkBlock.matchAll(/(--[a-z0-9-]+):/g)].map((match) => match[1]));

  for (const token of colorRefs) {
    if (!rootVars.has(token)) errors.push(`Theme token ${token} is missing in :root.`);
    if (!darkVars.has(token)) errors.push(`Theme token ${token} is missing in .dark.`);
  }

  const shadowNames = [...themeBlock.matchAll(/--shadow-([a-z0-9-]+):/g)].map((match) => match[1]);
  const registeredMatch = /shadow:\s*\[([^\]]*)\]/.exec(classNameSource);
  const registered = new Set(
    registeredMatch?.[1]
      ? [...registeredMatch[1].matchAll(/['"]([a-z0-9-]+)['"]/g)].map((match) => match[1])
      : [],
  );
  for (const shadow of shadowNames) {
    if (!registered.has(shadow)) {
      errors.push(`Custom shadow "${shadow}" in frontend/index.css must be registered in frontend/utils/class-name.ts.`);
    }
  }
  return errors;
}
