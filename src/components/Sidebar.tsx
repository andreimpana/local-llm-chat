import { useState } from 'react';
import { FileText, LoaderCircle, PanelLeftClose, Pencil, Search, Settings, SquarePen, Trash2 } from 'lucide-react';
import type { Chat } from '../lib/types';

interface Props {
  chats: Chat[];
  activeId: string;
  busyId: string | null;
  docCount: number;
  onNew: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onOpenDocs: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

function groupOf(ts: number) {
  const today = new Date().setHours(0, 0, 0, 0);
  const day = 864e5;
  if (ts >= today) return 'Today';
  if (ts >= today - day) return 'Yesterday';
  if (ts >= today - 7 * day) return 'Previous 7 days';
  if (ts >= today - 30 * day) return 'Previous 30 days';
  return 'Older';
}

export function Sidebar(p: Props) {
  const [query, setQuery] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState('');

  const q = query.trim().toLowerCase();
  const shown = p.chats.filter(c => !q || c.title.toLowerCase().includes(q) ||
    c.messages.some(m => 'content' in m && m.content.toLowerCase().includes(q)));

  let lastGroup = '';
  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <div className="brand"><img src="/favicon.svg" alt="" /> Local LLM Chat</div>
        <button className="icon-btn" onClick={p.onClose} title="Close sidebar" aria-label="Close sidebar"><PanelLeftClose size={18} /></button>
      </div>

      <button id="newChat" className="new-chat" onClick={p.onNew}><SquarePen size={16} /> New chat</button>

      <label className="search">
        <Search size={15} />
        <input placeholder="Search chats" value={query} onChange={e => setQuery(e.target.value)} />
      </label>

      <nav className="chat-list">
        {shown.length === 0 && <div className="list-empty">{q ? 'No matching chats' : 'Your chats will appear here'}</div>}
        {shown.map(c => {
          const g = groupOf(c.updated);
          const header = g !== lastGroup ? <div className="group-label">{g}</div> : null;
          lastGroup = g;
          const isRenaming = renaming === c.id;
          const commit = () => { if (name.trim()) p.onRename(c.id, name); setRenaming(null); };
          return (
            <div key={c.id}>
              {header}
              <div className={`chat-item ${c.id === p.activeId ? 'active' : ''}`} onClick={() => !isRenaming && p.onOpen(c.id)}
                onDoubleClick={() => { setName(c.title); setRenaming(c.id); }}>
                {isRenaming ? (
                  <input className="rename" autoFocus value={name} onChange={e => setName(e.target.value)} onBlur={commit}
                    onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setRenaming(null); }}
                    onClick={e => e.stopPropagation()} />
                ) : (
                  <>
                    {p.busyId === c.id && <LoaderCircle size={14} className="spin muted" />}
                    <span className="title">{c.title || 'New chat'}</span>
                    <span className="item-actions">
                      <button className="icon-btn sm" title="Rename" aria-label="Rename"
                        onClick={e => { e.stopPropagation(); setName(c.title); setRenaming(c.id); }}><Pencil size={14} /></button>
                      <button className="icon-btn sm danger" title="Delete" aria-label="Delete"
                        onClick={e => { e.stopPropagation(); if (confirm(`Delete “${c.title}”?`)) p.onDelete(c.id); }}><Trash2 size={14} /></button>
                    </span>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="sidebar-bottom">
        <button className="side-link" onClick={p.onOpenDocs}><FileText size={16} /> Documents {p.docCount > 0 && <span className="count">{p.docCount}</span>}</button>
        <button className="side-link" onClick={p.onOpenSettings}><Settings size={16} /> Settings</button>
      </div>
    </aside>
  );
}
