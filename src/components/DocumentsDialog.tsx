import { useRef, useState } from 'react';
import { FileText, LoaderCircle, Trash2, Upload } from 'lucide-react';
import { db } from '../lib/db';
import { indexFile } from '../lib/docs';
import type { Doc, Settings } from '../lib/types';
import { Modal } from './Modal';

const fmtK = (n: number) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'K' : String(n));

interface Props {
  open: boolean;
  onClose: () => void;
  docs: Doc[];
  setDocs: (fn: (prev: Doc[]) => Doc[]) => void;
  settings: Settings;
  update: (p: Partial<Settings>) => void;
  toast: (msg: string) => void;
}

export function DocumentsDialog({ open, onClose, docs, setDocs, settings, update, toast }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  const [drag, setDrag] = useState(false);

  const add = async (files: File[]) => {
    for (const f of files) {
      try {
        const doc = await indexFile(f, settings.embedModel, setStatus);
        await db.saveDoc(doc);
        setDocs(prev => [...prev, doc]);
        if (!settings.useDocs) update({ useDocs: true });
      } catch (e) {
        toast(`Couldn't add ${f.name}: ${(e as Error).message}`);
      }
    }
    setStatus('');
  };

  const remove = async (d: Doc) => {
    await db.deleteDoc(d.id);
    setDocs(prev => prev.filter(x => x.id !== d.id));
  };

  return (
    <Modal open={open} title="Documents" onClose={onClose} id="documents">
      <div className={`dropzone ${drag ? 'drag' : ''}`}
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); e.stopPropagation(); setDrag(false); add([...e.dataTransfer.files]); }}
        onClick={() => input.current?.click()}>
        <Upload size={22} />
        <div><strong>Drop files here</strong> or click to choose</div>
        <div className="hint">PDF, text, Markdown, CSV, JSON, HTML or code</div>
        <input id="docInput" ref={input} type="file" multiple hidden
          accept=".pdf,.txt,.md,.markdown,.csv,.json,.html,.htm,.xml,.log,.py,.js,.ts,.tsx,.jsx,.java,.c,.cpp,.cs,.go,.rs,.rb,.php,.sql,.yaml,.yml,.ini,.toml"
          onChange={e => { add([...(e.target.files ?? [])]); e.target.value = ''; }} />
      </div>

      {status && <div className="status-line"><LoaderCircle size={14} className="spin" /> {status}</div>}

      <div className="doc-list" id="docList">
        {docs.length === 0 && !status && <p className="hint">No documents yet.</p>}
        {docs.map(d => {
          const stale = d.embedModel !== settings.embedModel;
          return (
            <div key={d.id} className="doc-row">
              <FileText size={16} />
              <span className="doc-name" title={d.name}>{d.name}</span>
              <span className="doc-meta">{stale ? `indexed with ${d.embedModel}: re-add to use` : `${d.chunks.length} passages · ${fmtK(d.chars)} chars`}</span>
              <button className="icon-btn sm danger" onClick={() => remove(d)} title="Remove" aria-label={`Remove ${d.name}`}><Trash2 size={14} /></button>
            </div>
          );
        })}
      </div>

      <p className="hint">
        Documents are split into passages and indexed locally with your embedding model. When <strong>Docs</strong> is on,
        the most relevant passages are added to each message you send.
      </p>
    </Modal>
  );
}
