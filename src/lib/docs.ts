// Documents: reading files, splitting into passages, embedding and retrieval.
import { embed } from './ollama';
import type { Doc, Passage } from './types';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function chunkText(text: string, size = 1200, overlap = 200): string[] {
  text = text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const out: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + size, text.length);
    if (end < text.length) {
      const cut = [text.lastIndexOf('\n\n', end), text.lastIndexOf('. ', end) + 1, text.lastIndexOf(' ', end)]
        .find(p => p > start + size * 0.5);
      if (cut) end = cut;
    }
    out.push(text.slice(start, end).trim());
    if (end >= text.length) break;
    start = Math.max(end - overlap, start + 1);
    const sp = text.indexOf(' ', start);
    if (sp !== -1 && sp < end) start = sp + 1;
  }
  return out.filter(Boolean);
}

export const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

async function pdfToText(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const tc = await (await pdf.getPage(p)).getTextContent();
    pages.push(tc.items.map(it => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join(''));
  }
  return pages.join('\n\n');
}

export const fileToText = (f: File) => (isPdf(f) ? pdfToText(f) : f.text());

export async function indexFile(file: File, embedModel: string, onProgress: (msg: string) => void): Promise<Doc> {
  onProgress(`Reading ${file.name}…`);
  const text = await fileToText(file);
  if (!text.trim()) throw new Error('no text found (scanned PDFs need OCR first)');
  const chunks = chunkText(text);
  const vecs: Float32Array[] = [];
  for (let i = 0; i < chunks.length; i += 16) {
    onProgress(`Indexing ${file.name}: ${Math.min(i + 16, chunks.length)} / ${chunks.length} passages…`);
    vecs.push(...await embed(embedModel, chunks.slice(i, i + 16)));
  }
  return {
    id: uid(), name: file.name, chars: text.length, added: Date.now(), embedModel,
    chunks: chunks.map((t, i) => ({ text: t, vec: vecs[i] })),
  };
}

const dot = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

// Measured with qwen3-embedding: relevant passages scored 0.40+, unrelated ones up to 0.30.
const MIN_SCORE = 0.35;

export async function retrieve(query: string, docs: Doc[], embedModel: string, signal?: AbortSignal, k = 5): Promise<Passage[]> {
  const pool = docs.filter(d => d.embedModel === embedModel);
  if (!pool.length) return [];
  const [q] = await embed(embedModel, ['Instruct: Given a question, retrieve passages from documents that help answer it\nQuery: ' + query], signal);
  const scored: Passage[] = [];
  for (const d of pool) for (const c of d.chunks) scored.push({ doc: d.name, text: c.text, score: dot(q, c.vec) });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, k).filter(x => x.score > MIN_SCORE).map(x => ({ ...x, score: +x.score.toFixed(3) }));
}
