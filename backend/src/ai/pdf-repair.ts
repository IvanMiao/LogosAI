import { MARKER_LINE } from '@logosai/shared/markers';
import { markerProblem, normalizeMarkers } from './close-reading';
import { GenerationError, type GeminiClient, type Generation } from './gemini-client';
import { languageName } from './prompts';

function bodies(text: string) {
  const markers = Array.from(text.matchAll(MARKER_LINE));
  const result = new Map<string, string>();
  for (const [i, marker] of markers.entries()) {
    const body = text.slice(marker.index + marker[0].length, markers[i + 1]?.index).trim();
    result.set(marker[1], result.has(marker[1]) ? '' : body);
  }
  return result;
}

function usable(body: string | undefined, target: string) {
  if (!body) return false;
  return target !== 'Chinese' || /\p{Script=Han}/u.test(body.replace(/`[^`]*`/g, ''));
}

export function pdfReading(text: string, tags: string[], language: string) {
  const target = languageName(language);
  const expected = ['OVERVIEW', ...tags, 'SYNTHESIS'];
  const saved = bodies(text);
  const missing = expected.filter(tag => !usable(saved.get(tag), target));
  function render() {
    if (!missing.length && !markerProblem(text, tags)) return text;
    return expected.map(tag => `[[${tag}]]\n${saved.get(tag)}`).join('\n\n');
  }
  async function repair(client: GeminiClient, request: Generation) {
    const retry = `Repair only these blocks: ${missing.map(tag => '[[' + tag + ']]').join(' ')}.
Use the full input for context. Override the usual full output structure for this repair.
Return ONLY the listed tags in order, each followed immediately by its own commentary in ${target}.
Never stack tags or repeat a completed block. Include overview or synthesis only if listed.`;
    let output = '';
    for await (const event of client.stream({ ...request, retry })) {
      if (event.event === 'chunk') output += event.delta;
    }
    const patch = bodies(normalizeMarkers(output));
    for (const tag of missing) {
      const body = patch.get(tag);
      if (!body || !usable(body, target)) {
        throw new GenerationError('Could not align the reading with the PDF paragraphs. Try again.');
      }
      saved.set(tag, body);
    }
    return render();
  }
  return { missing, repair, render };
}
