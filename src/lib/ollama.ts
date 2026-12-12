// Talking to Ollama through the local server's /api proxy.
import type { ModelInfo } from './types';

export async function listModels(): Promise<ModelInfo[]> {
  const r = await fetch('/api/tags');
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  const models: { name: string; details?: { parameter_size?: string } }[] = j.models || [];
  return Promise.all(models.map(async m => {
    let caps: string[] | null = null;
    try {
      const s = await (await fetch('/api/show', { method: 'POST', body: JSON.stringify({ model: m.name }) })).json();
      caps = s.capabilities || null;
    } catch { /* older Ollama */ }
    if (!caps) caps = /embed/i.test(m.name) ? ['embedding'] : ['completion'];
    return { name: m.name, caps, params: m.details?.parameter_size };
  }));
}

export interface ChatChunk {
  message?: { content?: string; thinking?: string; tool_calls?: unknown[] };
  done?: boolean;
  prompt_eval_count?: number;
  eval_count?: number;
  eval_duration?: number;
  error?: string;
}

// POST /api/chat with stream: true and call onChunk for every NDJSON line.
export async function streamChat(body: unknown, signal: AbortSignal, onChunk: (c: ChatChunk) => void) {
  const res = await fetch('/api/chat', { method: 'POST', signal, body: JSON.stringify(body) });
  if (!res.ok || !res.body) {
    const t = await res.text();
    let msg = t;
    try { msg = JSON.parse(t).error || t; } catch { /* raw text */ }
    throw new Error(msg || `HTTP ${res.status}`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      const j: ChatChunk = JSON.parse(line);
      if (j.error) throw new Error(j.error);
      onChunk(j);
    }
  }
}

const normalize = (v: number[]) => {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return Float32Array.from(v, x => x / n);
};

export async function embed(model: string, texts: string[], signal?: AbortSignal): Promise<Float32Array[]> {
  if (!model) throw new Error('No embedding model installed. Run: ollama pull qwen3-embedding:0.6b');
  const r = await fetch('/api/embed', { method: 'POST', signal, body: JSON.stringify({ model, input: texts }) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return (j.embeddings as number[][]).map(normalize);
}
