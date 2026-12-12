import { dirname, relative, resolve, sep } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const projectPath = (file) => relative(root, file).split(sep).join('/');

function resolveImport(file, specifier) {
  if (specifier.startsWith('@/')) return projectPath(resolve(root, 'frontend', specifier.slice(2)));
  if (/^(app|pages|components|client-api|features)\//.test(specifier)) return 'frontend/' + specifier;
  if (specifier.startsWith('.')) return projectPath(resolve(dirname(file), specifier));
  return specifier;
}

const boundaries = [
  [/^frontend\//, /^(backend|example-worker)(\/|$)/, 'Frontend and backend share contracts through @logosai/shared.'],
  [/^backend\//, /^frontend(\/|$)/, 'Backend modules cannot import frontend code.'],
  [/^frontend\/client-api\//, /^frontend\/(app|components|pages)(\/|$)/, 'Transport modules cannot import UI layers.'],
  [/^frontend\/features\//, /^frontend\/(app|pages)(\/|$)/, 'Features cannot depend on the app or pages.'],
  [/^frontend\/pages\/(.*\/)?components\//, /^frontend\/client-api(\/|$)/, 'Pass data and callbacks to presentation components.'],
  [/^packages\/shared\/src\//, /^(?!packages\/shared\/src\/|@logosai\/shared\/)/, 'Keep shared contracts independent of the runtime.'],
  [/^backend\/src\/ai\/(?!ai-routes\.)/, /^(hono|backend\/src\/(account|auth|env|reading|workspace))(\/|\.|$)/, 'Keep HTTP and persistence in the AI route adapter.'],
];

// Check the resolved layer so aliases, relative imports and re-exports agree.
export const importBoundaries = {
  meta: { type: 'problem', schema: [] },
  create(context) {
    const source = projectPath(context.filename);
    const rules = boundaries.filter(([pattern]) => pattern.test(source));
    function check(node) {
      const specifier = node.source?.value;
      if (typeof specifier !== 'string') return;
      const target = resolveImport(context.filename, specifier);
      const violation = rules.find(([, forbidden]) => forbidden.test(target));
      if (violation) context.report({ node: node.source, message: violation[2] });
    }
    return {
      ImportDeclaration: check,
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
      ImportExpression: check,
    };
  },
};
