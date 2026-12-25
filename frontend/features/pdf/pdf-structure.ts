import type { StructTreeNode, TextContent, TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api';

interface Marker {
  id?: string;
  artifact?: boolean;
}

interface Position {
  order: number;
  block?: number;
  role?: string;
}

export interface Fragment extends Marker {
  item: TextItem;
  position?: Position;
}

// PDF.js emits the tag at runtime even though TextMarkedContent only declares type and id.
function marker(item: TextMarkedContent, parent?: Marker): Marker {
  return {
    id: item.id ?? parent?.id,
    artifact: parent?.artifact || ('tag' in item && item.tag === 'Artifact'),
  };
}

export function fragments(items: TextContent['items']): Fragment[] {
  const marked = new Set<string>();
  const stack: Marker[] = [];
  const result: Fragment[] = [];
  for (const item of items) {
    if ('str' in item) {
      if (item.str.trim()) result.push({ item, ...stack[stack.length - 1] });
    } else if (item.type === 'endMarkedContent') {
      stack.pop();
    } else {
      const next = marker(item, stack[stack.length - 1]);
      // Reusing a marked-content ID makes the position of its text ambiguous.
      if (item.id && marked.has(item.id)) next.id = undefined;
      if (item.id) marked.add(item.id);
      stack.push(next);
    }
  }
  return result;
}

const blockRole = /^(?:P|H[1-6]?|LI|LBody|Caption|Note|TD|TH|BlockQuote|Code)$/;

function positions(root: StructTreeNode): Map<string, Position> | undefined {
  const index = new Map<string, Position>();
  let block = 0;
  function visit(node: StructTreeNode, parent: Partial<Position>, depth: number): boolean {
    if (depth > 64) return false;
    const group = blockRole.test(node.role) ? { block: ++block, role: node.role } : parent;
    for (const child of node.children) {
      if ('role' in child) {
        if (!visit(child, group, depth + 1)) return false;
      } else if (child.type === 'content') {
        if (index.has(child.id)) return false;
        index.set(child.id, { ...group, order: index.size });
      }
    }
    return true;
  }
  return visit(root, {}, 0) ? index : undefined;
}

// Only trust the tree as a whole. A partial mapping must never prune untagged text.
export function applyStructure(runs: Fragment[], tree: StructTreeNode): boolean {
  const index = positions(tree);
  if (!index?.size) return false;
  const body = runs.filter((run) => !run.artifact);
  if (!body.length || body.some(({ id }) => !id || !index.has(id))) return false;
  for (const run of body) {
    if (run.id) run.position = index.get(run.id);
  }
  return true;
}
