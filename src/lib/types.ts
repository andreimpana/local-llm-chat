export interface FileAttachment { name: string; text: string }
export interface ImageAttachment { name: string; mime: string; data: string }   // data = base64, no prefix
export interface Passage { doc: string; text: string; score: number }
export interface Link { title: string; url: string }
export interface Stats { prompt: number; eval: number; dur: number }

export interface ToolCall {
  id?: string;
  function: { name: string; arguments: Record<string, unknown> | string; index?: number };
}

// Fields marked "transient" only exist while the model is working and are not saved.
export interface UserMessage {
  role: 'user';
  content: string;
  files?: FileAttachment[];
  images?: ImageAttachment[];
  context?: Passage[];
  searching?: boolean;          // transient
}
export interface AssistantMessage {
  role: 'assistant';
  content: string;
  thinking?: string;
  thinkMs?: number;
  tool_calls?: ToolCall[];
  stats?: Stats;
  model?: string;
  stopped?: boolean;
  live?: boolean;               // transient
}
export interface ToolMessage {
  role: 'tool';
  tool_name: string;
  content: string;
  summary: string;
  links?: Link[];
  running?: boolean;            // transient
}
export interface ErrorMessage { role: 'error'; content: string }
export type Message = UserMessage | AssistantMessage | ToolMessage | ErrorMessage;

export interface Chat {
  id: string;
  title: string;
  created: number;
  updated: number;
  messages: Message[];
}

export interface DocChunk { text: string; vec: Float32Array }
export interface Doc {
  id: string;
  name: string;
  chars: number;
  added: number;
  embedModel: string;
  chunks: DocChunk[];
}

export interface ModelInfo { name: string; caps: string[]; params?: string }

export type Theme = 'system' | 'light' | 'dark';
export interface Settings {
  model: string;
  think: boolean;
  tools: boolean;
  useDocs: boolean;
  temperature: number;
  numCtx: number;
  embedModel: string;
  preset: string;
  system: string;
  theme: Theme;
}

export type Attachment =
  | { kind: 'text'; name: string; text: string }
  | { kind: 'image'; name: string; mime: string; data: string };
