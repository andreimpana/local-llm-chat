// The chat loop: stream a reply, run any tools the model asks for, feed results back, repeat.
import { streamChat } from './ollama';
import { TOOLS, runTool, toolLabel } from './tools';
import type { AssistantMessage, Message, Settings, ToolCall, ToolMessage } from './types';

const MAX_STEPS = 8;

export function systemPrompt(s: Settings, toolsOn: boolean): string {
  const now = new Date();
  const parts = [
    `Current date and time: ${now.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })} (${Intl.DateTimeFormat().resolvedOptions().timeZone}).`,
  ];
  if (toolsOn) {
    parts.push('You have tools: web_search (for current events, prices, schedules or facts you are unsure of; your training data is out of date), fetch_url (to read a page in full), and calculator (for arithmetic). Use them when they would make your answer more accurate. When you use information from the web, cite the source URLs as Markdown links.');
  }
  if (s.system.trim()) parts.push(s.system.trim());
  return parts.join('\n\n');
}

// Convert our stored messages into what Ollama's /api/chat expects.
export function apiMessages(messages: Message[], s: Settings, opts: { toolsOn: boolean; vision: boolean }) {
  const out: Record<string, unknown>[] = [{ role: 'system', content: systemPrompt(s, opts.toolsOn) }];
  for (const m of messages) {
    if (m.role === 'user') {
      let content = m.content;
      if (m.files?.length) content += '\n\n' + m.files.map(f => `<file name="${f.name}">\n${f.text}\n</file>`).join('\n\n');
      if (m.context?.length) {
        content = "Relevant passages from the user's documents:\n\n" +
          m.context.map((c, i) => `[${i + 1}] From "${c.doc}":\n${c.text}`).join('\n\n') +
          '\n\n---\nUse these passages if they help, and say which document you used. If they are not relevant, ignore them.\n\n' + content;
      }
      const msg: Record<string, unknown> = { role: 'user', content };
      if (m.images?.length && opts.vision) msg.images = m.images.map(i => i.data);
      out.push(msg);
    } else if (m.role === 'assistant') {
      if (!m.content && !m.tool_calls?.length) continue;
      const msg: Record<string, unknown> = { role: 'assistant', content: m.content };
      if (m.tool_calls?.length) msg.tool_calls = m.tool_calls;
      out.push(msg);
    } else if (m.role === 'tool') {
      out.push({ role: 'tool', tool_name: m.tool_name, content: m.content });
    }
  }
  return out;
}

export interface AgentOptions {
  messages: Message[];         // mutated in place: new messages are appended
  settings: Settings;
  caps: string[];
  signal: AbortSignal;
  onUpdate: () => void;
}

export async function runAgent({ messages, settings, caps, signal, onUpdate }: AgentOptions) {
  const toolsOn = settings.tools && caps.includes('tools');
  const vision = caps.includes('vision');

  for (let step = 0; step < MAX_STEPS; step++) {
    const body: Record<string, unknown> = {
      model: settings.model,
      stream: true,
      messages: apiMessages(messages, settings, { toolsOn, vision }),
      options: { temperature: settings.temperature, num_ctx: settings.numCtx },
    };
    if (caps.includes('thinking')) body.think = settings.think;
    if (toolsOn && step < MAX_STEPS - 1) body.tools = TOOLS;   // last step: force an answer

    const msg: AssistantMessage = { role: 'assistant', content: '', thinking: '', model: settings.model, live: true };
    messages.push(msg);
    onUpdate();

    let thinkStart = 0;
    try {
      await streamChat(body, signal, j => {
        const m = j.message ?? {};
        if (m.thinking) {
          thinkStart ||= Date.now();
          msg.thinking += m.thinking;
        }
        if (m.content) {
          if (thinkStart && msg.thinkMs === undefined) msg.thinkMs = Date.now() - thinkStart;
          msg.content += m.content;
        }
        if (m.tool_calls) msg.tool_calls = [...(msg.tool_calls ?? []), ...(m.tool_calls as ToolCall[])];
        if (j.done) msg.stats = { prompt: j.prompt_eval_count ?? 0, eval: j.eval_count ?? 0, dur: j.eval_duration ?? 0 };
        onUpdate();
      });
    } finally {
      msg.live = false;
      if (thinkStart && msg.thinkMs === undefined) msg.thinkMs = Date.now() - thinkStart;
    }
    if (!msg.tool_calls?.length) return;

    for (const tc of msg.tool_calls) {
      const fn = tc.function;
      const t: ToolMessage = { role: 'tool', tool_name: fn.name, content: '', summary: toolLabel(fn.name, fn.arguments), running: true };
      messages.push(t);
      onUpdate();
      Object.assign(t, await runTool(fn.name, fn.arguments, signal), { running: false });
      onUpdate();
    }
  }
}
