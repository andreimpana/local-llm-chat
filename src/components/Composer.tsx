import { forwardRef, useLayoutEffect, useRef } from 'react';
import { ArrowUp, Brain, ChevronDown, FileText, Globe, Image as ImageIcon, Paperclip, Square, TriangleAlert, X } from 'lucide-react';
import type { Attachment, ModelInfo, Settings } from '../lib/types';

interface Props {
  value: string;
  onChange: (v: string) => void;
  attachments: Attachment[];
  onAddFiles: (files: File[]) => void;
  onRemoveAttachment: (i: number) => void;
  onSend: () => void;
  onStop: () => void;
  busy: boolean;
  ready: boolean;                      // models loaded
  models: ModelInfo[];
  caps: string[];
  settings: Settings;
  update: (p: Partial<Settings>) => void;
  docCount: number;
  onOpenDocs: () => void;
}

export const Composer = forwardRef<HTMLTextAreaElement, Props>(function Composer(p, ref) {
  const localRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const chatModels = p.models.filter(m => m.caps.includes('completion'));
  const canThink = p.caps.includes('thinking');
  const canTools = p.caps.includes('tools');
  const canSee = p.caps.includes('vision');
  const hasImages = p.attachments.some(a => a.kind === 'image');
  const canSend = p.ready && (p.value.trim() !== '' || p.attachments.length > 0);

  // Grow with the text, up to a limit.
  useLayoutEffect(() => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 240) + 'px';
  }, [p.value]);

  const toggleDocs = () => {
    if (!p.settings.useDocs && p.docCount === 0) return p.onOpenDocs();
    p.update({ useDocs: !p.settings.useDocs });
  };

  return (
    <div className="composer-wrap">
      <div className="composer">
        {p.attachments.length > 0 && (
          <div className="composer-attachments">
            {p.attachments.map((a, i) => (
              <span key={i} className={`attach-chip ${a.kind === 'image' && !canSee ? 'warn' : ''}`}
                title={a.kind === 'image' && !canSee ? `${p.settings.model} can't see images. Install a vision model such as qwen2.5vl or gemma3.` : a.name}>
                {a.kind === 'image'
                  ? <img src={`data:${a.mime};base64,${a.data}`} alt="" />
                  : <FileText size={14} />}
                <span className="name">{a.name}</span>
                <button onClick={() => p.onRemoveAttachment(i)} aria-label={`Remove ${a.name}`}><X size={13} /></button>
              </span>
            ))}
          </div>
        )}

        <textarea
          id="input"
          ref={el => {
            localRef.current = el;
            if (typeof ref === 'function') ref(el); else if (ref) ref.current = el;
          }}
          rows={1}
          value={p.value}
          placeholder={!p.ready ? 'Loading models…' : p.settings.model ? `Message ${p.settings.model.split(':')[0]}…` : 'Message…'}
          onChange={e => p.onChange(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!p.busy && canSend) p.onSend();
            }
          }}
          onPaste={e => {
            const files = [...e.clipboardData.files];
            if (files.length) { e.preventDefault(); p.onAddFiles(files); }
          }}
        />

        <div className="composer-bar">
          <div className="composer-left">
            <button className="icon-btn" title="Attach files or images" aria-label="Attach files" onClick={() => fileInput.current?.click()}>
              <Paperclip size={17} />
            </button>
            <input ref={fileInput} type="file" multiple hidden
              onChange={e => { p.onAddFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
            <Toggle on={p.settings.tools && canTools} disabled={!canTools} icon={<Globe size={15} />} label="Web"
              title={canTools ? 'Let the model search the web, read pages and use a calculator' : 'This model does not support tools'}
              onClick={() => p.update({ tools: !p.settings.tools })} id="tools" />
            <Toggle on={p.settings.useDocs} disabled={!p.settings.embedModel} icon={<FileText size={15} />}
              label={`Docs${p.docCount ? ` ${p.docCount}` : ''}`}
              title="Look up relevant passages in your documents for each message" onClick={toggleDocs} id="useDocs" />
            <Toggle on={p.settings.think && canThink} disabled={!canThink} icon={<Brain size={15} />} label="Think"
              title={canThink ? 'Reason step by step before answering (slower, often better)' : 'This model does not support thinking'}
              onClick={() => p.update({ think: !p.settings.think })} id="think" />
          </div>
          <div className="composer-right">
            <label className="model-select" title="Model">
              <select id="model" value={p.settings.model} onChange={e => p.update({ model: e.target.value })} disabled={!p.ready}>
                {!p.ready && <option value="">Loading…</option>}
                {chatModels.map(m => <option key={m.name} value={m.name}>{m.name}</option>)}
              </select>
              <ChevronDown size={14} />
            </label>
            {p.busy ? (
              <button id="send" className="send-btn stop" onClick={p.onStop} aria-label="Stop" title="Stop (Esc)"><Square size={14} fill="currentColor" /></button>
            ) : (
              <button id="send" className="send-btn" onClick={p.onSend} disabled={!canSend} aria-label="Send" title="Send (Enter)"><ArrowUp size={18} /></button>
            )}
          </div>
        </div>
      </div>
      <div className="composer-hint">
        {hasImages && !canSee
          ? <span className="warn"><TriangleAlert size={13} /> {p.settings.model} can't see images. Try a vision model like qwen2.5vl or gemma3. <ImageIcon size={13} /></span>
          : <span>Runs locally on your computer. Answers can be wrong, so check important facts.</span>}
      </div>
    </div>
  );
});

function Toggle({ on, disabled, icon, label, title, onClick, id }: {
  on: boolean; disabled?: boolean; icon: React.ReactNode; label: string; title: string; onClick: () => void; id: string;
}) {
  return (
    <button id={id} className={`toggle ${on ? 'on' : ''}`} disabled={disabled} title={title} aria-pressed={on} onClick={onClick}>
      {icon}<span>{label}</span>
    </button>
  );
}
