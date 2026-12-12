import { useCallback, useEffect, useRef, useState } from 'react';
import { PanelLeft, RefreshCw, SquarePen, Upload, Unplug } from 'lucide-react';
import { Composer } from './components/Composer';
import { ContextMeter } from './components/ContextMeter';
import { DocumentsDialog } from './components/DocumentsDialog';
import { EmptyState } from './components/EmptyState';
import { MessageList } from './components/MessageList';
import { SettingsDialog } from './components/SettingsDialog';
import { Sidebar } from './components/Sidebar';
import { useChats } from './hooks/useChats';
import { useToast } from './hooks/useToast';
import { readAttachment } from './lib/attachments';
import { db } from './lib/db';
import { listModels } from './lib/ollama';
import { useSettings } from './lib/settings';
import type { Attachment, Doc, ModelInfo } from './lib/types';

const isNarrow = () => window.innerWidth <= 800;

export default function App() {
  const [settings, update] = useSettings();
  const [toastMsg, toast] = useToast();
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [ready, setReady] = useState(false);
  const [ollamaError, setOllamaError] = useState('');
  const [docs, setDocs] = useState<Doc[]>([]);
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(() => !isNarrow());
  const [dialog, setDialog] = useState<null | 'settings' | 'docs'>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const caps = models.find(m => m.name === settings.model)?.caps ?? [];
  const chat = useChats({ settings, caps, docs, toast });
  const usableDocs = docs.filter(d => d.embedModel === settings.embedModel).length;

  // ---- load models and documents ----
  const loadModels = useCallback(async () => {
    setOllamaError('');
    try {
      const list = await listModels();
      setModels(list);
      const chatModels = list.filter(m => m.caps.includes('completion')).map(m => m.name);
      const embedModels = list.filter(m => m.caps.includes('embedding') || /embed/i.test(m.name)).map(m => m.name);
      const patch: Parameters<typeof update>[0] = {};
      if (!chatModels.includes(settings.model)) patch.model = chatModels[0] ?? '';
      if (!embedModels.includes(settings.embedModel)) patch.embedModel = embedModels[0] ?? '';
      if (Object.keys(patch).length) update(patch);
      setReady(true);
    } catch (e) {
      setOllamaError((e as Error).message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void loadModels(); }, [loadModels]);
  useEffect(() => {
    db.allDocs().then(d => setDocs(d.sort((a, b) => a.added - b.added))).catch(() => {});
  }, []);

  // ---- keyboard: Esc stops generation ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && chat.busy && !dialog) chat.stop(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chat, dialog]);

  // ---- attachments ----
  const addFiles = async (files: File[]) => {
    const read = await Promise.all(files.map(f => readAttachment(f, toast)));
    setAttachments(prev => [...prev, ...read.filter((a): a is Attachment => a !== null)]);
    inputRef.current?.focus();
  };

  const send = () => {
    if (!ready) return;
    if (chat.send(draft, attachments)) { setDraft(''); setAttachments([]); }
  };

  const openChat = (id: string) => { chat.open(id); if (isNarrow()) setSidebarOpen(false); };
  const newChat = () => { chat.newChat(); setDraft(''); setAttachments([]); inputRef.current?.focus(); if (isNarrow()) setSidebarOpen(false); };

  const exportChats = () => {
    const blob = new Blob([JSON.stringify(chat.chats, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `chats-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const lastStats = [...chat.active.messages].reverse().find(m => m.role === 'assistant' && m.stats);
  const ctxUsed = lastStats?.role === 'assistant' && lastStats.stats ? lastStats.stats.prompt + lastStats.stats.eval : 0;

  return (
    <div className="app"
      onDragEnter={e => { if (e.dataTransfer.types.includes('Files') && !dialog) setDragging(true); }}>
      {sidebarOpen && (
        <>
          <Sidebar
            chats={chat.chats} activeId={chat.activeId} busyId={chat.busyId} docCount={docs.length}
            onNew={newChat} onOpen={openChat} onDelete={chat.deleteChat} onRename={chat.renameChat}
            onOpenDocs={() => setDialog('docs')} onOpenSettings={() => setDialog('settings')}
            onClose={() => setSidebarOpen(false)} />
          <div className="scrim" onClick={() => setSidebarOpen(false)} />
        </>
      )}

      <main className="main">
        <header className="topbar">
          {!sidebarOpen && (
            <>
              <button className="icon-btn" onClick={() => setSidebarOpen(true)} title="Open sidebar" aria-label="Open sidebar"><PanelLeft size={18} /></button>
              <button className="icon-btn" onClick={newChat} title="New chat" aria-label="New chat"><SquarePen size={18} /></button>
            </>
          )}
          <h1 className="chat-title">{chat.active.title || 'New chat'}</h1>
          <ContextMeter used={ctxUsed} max={settings.numCtx} />
        </header>

        {ollamaError ? (
          <div className="empty">
            <div className="empty-icon"><Unplug size={28} /></div>
            <h1>Can't reach Ollama</h1>
            <p>Make sure Ollama is running on this computer, then try again.<br /><code>{ollamaError}</code></p>
            <button className="btn primary" onClick={loadModels}><RefreshCw size={15} /> Try again</button>
          </div>
        ) : chat.active.messages.length ? (
          <MessageList chat={chat.active} busy={chat.busyId === chat.active.id}
            onEdit={chat.editAndResend} onRegenerate={chat.regenerate} />
        ) : (
          <div className="messages">
            <EmptyState model={settings.model} hasDocs={usableDocs > 0}
              onPick={t => { setDraft(t); inputRef.current?.focus(); }} />
          </div>
        )}

        <Composer ref={inputRef}
          value={draft} onChange={setDraft}
          attachments={attachments} onAddFiles={addFiles}
          onRemoveAttachment={i => setAttachments(prev => prev.filter((_, j) => j !== i))}
          onSend={send} onStop={chat.stop} busy={chat.busy} ready={ready}
          models={models} caps={caps} settings={settings} update={update}
          docCount={usableDocs} onOpenDocs={() => setDialog('docs')} />
      </main>

      <SettingsDialog open={dialog === 'settings'} onClose={() => setDialog(null)} settings={settings} update={update}
        models={models} onExport={exportChats} onDeleteAll={chat.deleteAll} />
      <DocumentsDialog open={dialog === 'docs'} onClose={() => setDialog(null)} docs={docs} setDocs={setDocs}
        settings={settings} update={update} toast={toast} />

      {dragging && (
        <div className="drop-overlay"
          onDragOver={e => e.preventDefault()}
          onDragLeave={e => { if (e.currentTarget === e.target) setDragging(false); }}
          onDrop={e => { e.preventDefault(); setDragging(false); void addFiles([...e.dataTransfer.files]); }}>
          <div className="drop-card"><Upload size={28} /><strong>Drop to attach</strong><span>Files and images are added to your next message</span></div>
        </div>
      )}

      <div className={`toast ${toastMsg ? 'show' : ''}`} role="status">{toastMsg}</div>
    </div>
  );
}
