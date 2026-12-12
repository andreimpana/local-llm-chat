import { Download, Monitor, Moon, Sun, Trash2 } from 'lucide-react';
import { CONTEXT_SIZES, PRESETS } from '../lib/settings';
import type { ModelInfo, Settings, Theme } from '../lib/types';
import { Modal } from './Modal';

interface Props {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  update: (p: Partial<Settings>) => void;
  models: ModelInfo[];
  onExport: () => void;
  onDeleteAll: () => void;
}

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

export function SettingsDialog({ open, onClose, settings: s, update, models, onExport, onDeleteAll }: Props) {
  const embedModels = models.filter(m => m.caps.includes('embedding') || /embed/i.test(m.name));

  const setSystem = (text: string) => {
    const match = Object.entries(PRESETS).find(([, p]) => p.text === text);
    update({ system: text, preset: match ? match[0] : 'custom' });
  };

  return (
    <Modal open={open} title="Settings" onClose={onClose} id="settings">
      <section className="field">
        <div className="field-label">Appearance</div>
        <div className="segmented">
          {THEMES.map(({ value, label, icon: Icon }) => (
            <button key={value} className={s.theme === value ? 'on' : ''} onClick={() => update({ theme: value })}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      </section>

      <section className="field">
        <div className="field-label">System prompt</div>
        <div className="chips">
          {Object.entries(PRESETS).filter(([k]) => k !== 'custom').map(([k, p]) => (
            <button key={k} className={`chip ${s.preset === k ? 'on' : ''}`} onClick={() => update({ preset: k, system: p.text ?? '' })}>{p.label}</button>
          ))}
          {s.preset === 'custom' && <span className="chip on">Custom</span>}
        </div>
        <textarea value={s.system} onChange={e => setSystem(e.target.value)}
          placeholder="Instructions the model follows for the whole conversation, e.g. “Be concise. Answer in French.”" />
        <p className="hint">Sent at the start of every chat. Today's date and tool instructions are added automatically.</p>
      </section>

      <section className="field">
        <div className="field-label">Temperature <span className="value">{s.temperature.toFixed(2)}</span></div>
        <div className="range-row">
          <span>Precise</span>
          <input type="range" min={0} max={1.5} step={0.05} value={s.temperature} onChange={e => update({ temperature: +e.target.value })} />
          <span>Creative</span>
        </div>
      </section>

      <section className="field">
        <div className="field-label">Context window</div>
        <select value={s.numCtx} onChange={e => update({ numCtx: +e.target.value })}>
          {CONTEXT_SIZES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <p className="hint">How much of the conversation the model can see at once. Bigger uses more GPU memory. At 32K and above, a 14B model may not fit fully on a 16 GB card, and will slow down.</p>
      </section>

      <section className="field">
        <div className="field-label">Embedding model (for documents)</div>
        <select value={s.embedModel} onChange={e => update({ embedModel: e.target.value })}>
          {embedModels.length === 0 && <option value="">None installed: run “ollama pull qwen3-embedding:0.6b”</option>}
          {embedModels.map(m => <option key={m.name} value={m.name}>{m.name}</option>)}
        </select>
        <p className="hint">Changing this means re-adding your documents.</p>
      </section>

      <section className="field">
        <div className="field-label">Web search</div>
        <p className="hint">
          The app uses search100x, which combines several free search engines (DuckDuckGo, Bing, Wikipedia and others).
          They sometimes rate-limit automated searches, so results can be uneven.
        </p>
      </section>

      <section className="field">
        <div className="field-label">Your data</div>
        <div className="row">
          <button className="btn" onClick={onExport}><Download size={15} /> Export chats</button>
          <button className="btn danger" onClick={() => { if (confirm('Delete ALL chats? This cannot be undone.')) onDeleteAll(); }}>
            <Trash2 size={15} /> Delete all chats
          </button>
        </div>
        <p className="hint">Chats and documents are stored in this browser only.</p>
      </section>
    </Modal>
  );
}
