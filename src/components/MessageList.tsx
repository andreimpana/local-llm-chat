import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDown, Brain, Calculator, ChevronRight, FileText, Globe, LoaderCircle, Pencil, RefreshCw, Search, Sparkles,
  TriangleAlert, Wrench,
} from 'lucide-react';
import type { AssistantMessage, Chat, Message, ToolMessage, UserMessage } from '../lib/types';
import { CopyButton } from './CopyButton';
import { Markdown } from './Markdown';

type Turn =
  | { kind: 'user'; index: number; message: UserMessage }
  | { kind: 'assistant'; items: Message[] };

function toTurns(messages: Message[]): Turn[] {
  const turns: Turn[] = [];
  messages.forEach((m, index) => {
    if (m.role === 'user') turns.push({ kind: 'user', index, message: m });
    else {
      const last = turns[turns.length - 1];
      if (last?.kind === 'assistant') last.items.push(m);
      else turns.push({ kind: 'assistant', items: [m] });
    }
  });
  return turns;
}

interface Props {
  chat: Chat;
  busy: boolean;
  onEdit: (index: number, text: string) => void;
  onRegenerate: () => void;
}

export function MessageList({ chat, busy, onEdit, onRegenerate }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);   // follow new output while the user is at the bottom
  const [showJump, setShowJump] = useState(false);
  const turns = toTurns(chat.messages);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    stick.current = atBottom;
    setShowJump(!atBottom);
  };
  const toBottom = (smooth = false) => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  };

  useEffect(() => { stick.current = true; toBottom(); }, [chat.id]);
  useLayoutEffect(() => { if (stick.current) toBottom(); });

  return (
    <div className="messages" ref={scroller} onScroll={onScroll}>
      <div className="thread">
        {turns.map((t, i) => t.kind === 'user'
          ? <UserTurn key={t.index} message={t.message} index={t.index} canEdit={!busy} onEdit={onEdit} />
          : <AssistantTurn key={`a${i}`} items={t.items} isLast={i === turns.length - 1} busy={busy} onRegenerate={onRegenerate} />)}
      </div>
      {showJump && (
        <button className="jump-btn" onClick={() => toBottom(true)} aria-label="Scroll to bottom"><ArrowDown size={16} /></button>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ user
const UserTurn = memo(function UserTurn({ message: m, index, canEdit, onEdit }: {
  message: UserMessage; index: number; canEdit: boolean; onEdit: (index: number, text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(m.content);

  if (editing) {
    const save = () => { if (draft.trim()) { setEditing(false); onEdit(index, draft); } };
    return (
      <div className="turn user">
        <div className="edit-box">
          <textarea autoFocus value={draft} onChange={e => setDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); }
              if (e.key === 'Escape') setEditing(false);
            }} />
          <div className="edit-actions">
            <button className="btn" onClick={() => setEditing(false)}>Cancel</button>
            <button className="btn primary" onClick={save}>Save & send</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="turn user">
      {(m.images?.length || m.files?.length) ? (
        <div className="attachments">
          {m.images?.map((img, i) => <img key={i} className="thumb" src={`data:${img.mime};base64,${img.data}`} alt={img.name} title={img.name} />)}
          {m.files?.map((f, i) => <span key={i} className="file-chip"><FileText size={14} />{f.name}</span>)}
        </div>
      ) : null}
      {m.searching && <div className="status-line"><LoaderCircle size={14} className="spin" /> Searching your documents…</div>}
      {m.context?.length ? <Passages context={m.context} /> : null}
      {m.content && <div className="bubble">{m.content}</div>}
      <div className="turn-actions">
        <CopyButton getText={() => m.content} />
        {canEdit && (
          <button className="icon-btn" title="Edit" aria-label="Edit" onClick={() => { setDraft(m.content); setEditing(true); }}>
            <Pencil size={15} />
          </button>
        )}
      </div>
    </div>
  );
});

function Passages({ context }: { context: NonNullable<UserMessage['context']> }) {
  const [open, setOpen] = useState(false);
  const docs = [...new Set(context.map(c => c.doc))].join(', ');
  return (
    <div className={`passages ${open ? 'open' : ''}`}>
      <button className="passages-head" onClick={() => setOpen(!open)}>
        <ChevronRight size={14} className="chev" />
        Used {context.length} passage{context.length > 1 ? 's' : ''} from {docs}
      </button>
      {open && context.map((c, i) => <blockquote key={i} title={`${c.doc} · similarity ${c.score}`}>{c.text}</blockquote>)}
    </div>
  );
}

// ------------------------------------------------------------------ assistant
const sameItems = (a: Message[], b: Message[]) => a.length === b.length && a.every((m, i) => m === b[i]);

const AssistantTurn = memo(function AssistantTurn({ items, isLast, busy, onRegenerate }: {
  items: Message[]; isLast: boolean; busy: boolean; onRegenerate: () => void;
}) {
  const live = isLast && busy;
  const answers = items.filter((m): m is AssistantMessage => m.role === 'assistant');
  const text = answers.map(m => m.content).filter(Boolean).join('\n\n');
  const stats = [...answers].reverse().find(m => m.stats);

  return (
    <div className="turn assistant">
      <div className="avatar" aria-hidden><Sparkles size={16} /></div>
      <div className="assistant-body">
        {items.map((m, i) => {
          if (m.role === 'assistant') return <AssistantPart key={i} m={m} />;
          if (m.role === 'tool') return <ToolCard key={i} m={m} />;
          if (m.role === 'error') return <div key={i} className="error-card"><TriangleAlert size={16} /><span>{m.content}</span></div>;
          return null;
        })}
        {!live && (
          <div className="turn-footer">
            <div className="turn-actions">
              <CopyButton getText={() => text} />
              {isLast && (
                <button className="icon-btn" title="Regenerate" aria-label="Regenerate" onClick={onRegenerate}><RefreshCw size={15} /></button>
              )}
            </div>
            {stats?.stats?.eval ? (
              <span className="meta">
                {stats.model} · {stats.stats.eval} tokens
                {stats.stats.dur ? ` · ${(stats.stats.eval / (stats.stats.dur / 1e9)).toFixed(1)} tok/s` : ''}
              </span>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}, (a, b) => a.isLast === b.isLast && a.busy === b.busy && sameItems(a.items, b.items));

function AssistantPart({ m }: { m: AssistantMessage }) {
  return (
    <>
      {m.thinking ? <Thinking m={m} /> : null}
      {m.content ? <Markdown text={m.content} />
        : m.live && !m.thinking ? <div className="typing"><span /><span /><span /></div>
          : m.stopped ? <div className="meta">Stopped</div> : null}
    </>
  );
}

function Thinking({ m }: { m: AssistantMessage }) {
  const [userOpen, setUserOpen] = useState<boolean | null>(null);
  const thinkingNow = !!m.live && !m.content;
  const open = userOpen ?? thinkingNow;
  const secs = m.thinkMs ? Math.max(1, Math.round(m.thinkMs / 1000)) : 0;
  return (
    <div className={`think ${open ? 'open' : ''}`}>
      <button className="think-head" onClick={() => setUserOpen(!open)}>
        <Brain size={14} />
        <span className={thinkingNow ? 'shimmer' : ''}>{thinkingNow ? 'Thinking…' : secs ? `Thought for ${secs}s` : 'Thought process'}</span>
        <ChevronRight size={14} className="chev" />
      </button>
      {open && <div className="think-body">{m.thinking}</div>}
    </div>
  );
}

const TOOL_ICON: Record<string, typeof Search> = { web_search: Search, fetch_url: Globe, calculator: Calculator };

function ToolCard({ m }: { m: ToolMessage }) {
  const [open, setOpen] = useState(false);
  const Icon = TOOL_ICON[m.tool_name] ?? Wrench;
  const failed = /fail|couldn't|could not|error|no results/i.test(m.summary) && !m.running;
  return (
    <div className={`tool-card ${open ? 'open' : ''} ${failed ? 'failed' : ''}`}>
      <button className="tool-head" onClick={() => setOpen(!open)} disabled={m.running}>
        {m.running ? <LoaderCircle size={14} className="spin" /> : <Icon size={14} />}
        <span className="tool-summary">{m.summary}</span>
        {!m.running && <ChevronRight size={14} className="chev" />}
      </button>
      {open && (
        m.links?.length ? (
          <ul className="tool-links">
            {m.links.map((l, i) => {
              let host = l.url;
              try { host = new URL(l.url).hostname.replace(/^www\./, ''); } catch { /* keep */ }
              return (
                <li key={i}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer">{l.title || l.url}</a>
                  <span className="host">{host}</span>
                </li>
              );
            })}
          </ul>
        ) : <pre className="tool-raw">{m.content.slice(0, 3000)}</pre>
      )}
    </div>
  );
}
