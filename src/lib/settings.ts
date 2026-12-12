import { useCallback, useEffect, useState } from 'react';
import type { Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  model: '',
  think: false,
  tools: true,
  useDocs: false,
  temperature: 0.7,
  numCtx: 16384,
  embedModel: 'qwen3-embedding:0.6b',
  preset: 'none',
  system: '',
  theme: 'system',
};

export const PRESETS: Record<string, { label: string; text: string | null }> = {
  none: { label: 'None', text: '' },
  concise: { label: 'Concise', text: 'Be concise and direct. Prefer short answers and bullet points. No filler, no emojis.' },
  coder: { label: 'Coder', text: 'You are an expert software engineer. Give correct, idiomatic code with brief explanations. Point out bugs, edge cases and security issues.' },
  tutor: { label: 'Tutor', text: 'You are a patient tutor. Explain step by step with simple examples, and check understanding before moving on.' },
  translator: { label: 'Translator', text: "Translate the user's text. If it is in English, translate it into the language they name (ask if unclear); otherwise translate it into English. Output only the translation." },
  editor: { label: 'Editor', text: "You are a careful editor. Improve clarity, grammar and flow while keeping the author's voice. Show the revised text, then list the main changes briefly." },
  custom: { label: 'Custom', text: null },
};

export const CONTEXT_SIZES = [
  { value: 4096, label: '4K tokens (Ollama default)' },
  { value: 8192, label: '8K tokens' },
  { value: 16384, label: '16K tokens (recommended)' },
  { value: 32768, label: '32K tokens' },
  { value: 40960, label: '40K tokens' },
];

const KEY = 'settings';

function load(): Settings {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const [settings, setSettings] = useState<Settings>(load);
  const update = useCallback((patch: Partial<Settings>) => {
    setSettings(prev => {
      const next = { ...prev, ...patch };
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  // Apply the theme to <html>.
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  return [settings, update];
}
