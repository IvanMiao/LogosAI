import type { PDFPageProxy } from 'pdfjs-dist/types/src/display/api';
import type { Line } from './pdf-layout';

interface CanvasFactory {
  create(width: number, height: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D };
  destroy(target: { canvas: HTMLCanvasElement }): void;
}

// PDF.js declares document.canvasFactory as object in both browser and Node.
function isCanvasFactory(value: object): value is CanvasFactory {
  return 'create' in value && typeof value.create === 'function'
    && 'destroy' in value && typeof value.destroy === 'function';
}

function hasCentralInk(context: CanvasRenderingContext2D, width: number, height: number): boolean {
  const { data } = context.getImageData(width * 0.1, height * 0.2, width * 0.8, height * 0.6);
  let dark = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] + data[i + 1] + data[i + 2] < 3 * 225) dark++;
  }
  return dark > data.length / 4 * 0.01;
}

async function probe(page: PDFPageProxy, factory: CanvasFactory, signal: AbortSignal): Promise<boolean> {
  const view = page.getViewport({ scale: 1 });
  const scale = 192 / Math.max(view.width, view.height);
  const viewport = page.getViewport({ scale });
  const width = Math.ceil(viewport.width);
  const height = Math.ceil(viewport.height);
  const target = factory.create(width, height);
  try {
    const task = page.render({ canvas: target.canvas, viewport });
    const cancel = () => task.cancel();
    signal.addEventListener('abort', cancel, { once: true });
    try {
      await task.promise;
      return hasCentralInk(target.context, width, height);
    } finally {
      signal.removeEventListener('abort', cancel);
    }
  } finally {
    factory.destroy(target);
  }
}

// A cover with one short title is valid. Only distrust marginal labels when
// the rendered interior contains material missing from the text layer.
export async function missingBody(
  lines: Line[],
  page: PDFPageProxy,
  factory: object,
  signal: AbortSignal,
): Promise<boolean> {
  if (!lines.length || lines.length > 4 || !isCanvasFactory(factory)) return false;
  if (lines.some((line) => !line.edge || line.text.length > 100 || line.role)) return false;
  signal.throwIfAborted();
  try {
    return await probe(page, factory, signal);
  } catch {
    signal.throwIfAborted();
    return false;
  }
}
