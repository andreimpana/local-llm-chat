// Chat state: the chat list, the open chat, and running the model.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../lib/db';
import { retrieve, uid } from '../lib/docs';
import { runAgent } from '../lib/engine';
import type { Attachment, Chat, Doc, Settings, UserMessage } from '../lib/types';

const makeChat = (): Chat => ({ id: uid(), title: '', created: Date.now(), updated: Date.now(), messages: [] });

const upsert = (list: Chat[], chat: Chat) => {
  const i = list.findIndex(c => c.id === chat.id);
  if (i < 0) return [chat, ...list];
  const next = list.slice();
  next[i] = chat;
  return next;
};

const titleFor = (m: UserMessage) =>
  (m.content || m.files?.[0]?.name || 'Image').replace(/\s+/g, ' ').trim().slice(0, 60);

interface Deps {
  settings: Settings;
  caps: string[];
  docs: Doc[];
  toast: (msg: string) => void;
}

export function useChats({ settings, caps, docs, toast }: Deps) {
  const [chats, setChats] = useState<Chat[]>([]);
  const [blank, setBlank] = useState<Chat>(makeChat);
  const [activeId, setActiveId] = useState<string>(() => blank.id);
  const [busyId, setBusyId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Always read the latest values inside async work.
  const latest = useRef({ settings, caps, docs, toast });
  latest.current = { settings, caps, docs, toast };

  useEffect(() => {
    db.allChats().then(setChats).catch(e => toast('Could not load saved chats: ' + e.message));
  }, [toast]);

  const sorted = useMemo(() => [...chats].sort((a, b) => b.updated - a.updated), [chats]);
  const active = chats.find(c => c.id === activeId) ?? blank;

  // ---- publishing streamed updates (at most once per frame) ----
  // The engine mutates a working copy. We copy only the messages that can change
  // (index >= from) so earlier messages keep their identity and don't re-render.
  const pending = useRef<{ chat: Chat; from: number } | null>(null);
  const flush = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    const msgs = p.chat.messages;
    const snapshot: Chat = { ...p.chat, messages: [...msgs.slice(0, p.from), ...msgs.slice(p.from).map(m => ({ ...m }))] };
    setChats(prev => upsert(prev, snapshot));
  }, []);
  const schedule = useCallback((chat: Chat, from: number) => {
    const queued = pending.current !== null;
    pending.current = { chat, from };
    if (!queued) requestAnimationFrame(flush);
  }, [flush]);

  // ---- running the model ----
  type Prep = (signal: AbortSignal, update: () => void) => Promise<void>;
  const respond = useCallback(async (work: Chat, from: number, prep?: Prep) => {
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusyId(work.id);
    const { settings: s, caps: c } = latest.current;
    const update = () => schedule(work, from);
    pending.current = { chat: work, from };
    flush();   // show the new message right away (no empty frame for a brand-new chat)
    try {
      if (prep) await prep(ctrl.signal, update);
      await runAgent({ messages: work.messages, settings: s, caps: c, signal: ctrl.signal, onUpdate: update });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') work.messages.push({ role: 'error', content: (e as Error).message });
    } finally {
      for (const m of work.messages.slice(from)) {
        if (m.role === 'assistant') {
          m.live = false;
          if (!m.content && !m.tool_calls?.length) m.stopped = true;
        }
        if (m.role === 'tool' && m.running) { m.running = false; m.summary += ' (stopped)'; }
        if (m.role === 'user') m.searching = false;
      }
      work.updated = Date.now();
      pending.current = { chat: work, from };
      flush();
      try { await db.saveChat(work); } catch (e) { latest.current.toast('Could not save chat: ' + (e as Error).message); }
      abortRef.current = null;
      setBusyId(null);
    }
  }, [flush, schedule]);

  // Retrieval from documents, when enabled, before the model runs.
  const docsPrep = (m: UserMessage): Prep | undefined => {
    const { settings: s, docs: d } = latest.current;
    if (!s.useDocs || !m.content || !d.some(x => x.embedModel === s.embedModel)) return undefined;
    return async (signal, update) => {
      m.searching = true;
      update();
      try { m.context = await retrieve(m.content, d, s.embedModel, signal); }
      catch (e) {
        if ((e as Error).name === 'AbortError') throw e;
        latest.current.toast('Document search failed: ' + (e as Error).message);
      } finally { m.searching = false; update(); }
    };
  };

  const startTurn = (base: Chat, keep: number, m: UserMessage) => {
    const work: Chat = {
      ...base,
      title: base.title || titleFor(m),
      updated: Date.now(),
      messages: [...base.messages.slice(0, keep), m],
    };
    if (base.id === blank.id) setBlank(makeChat());   // the blank chat is now a real one
    void respond(work, work.messages.length - 1, docsPrep(m));
  };

  const send = (text: string, attachments: Attachment[]): boolean => {
    if (abortRef.current) return false;
    const m: UserMessage = {
      role: 'user',
      content: text.trim(),
      files: attachments.flatMap(a => (a.kind === 'text' ? [{ name: a.name, text: a.text }] : [])),
      images: attachments.flatMap(a => (a.kind === 'image' ? [{ name: a.name, mime: a.mime, data: a.data }] : [])),
    };
    startTurn(active, active.messages.length, m);
    return true;
  };

  const editAndResend = (index: number, text: string) => {
    if (abortRef.current) return;
    const old = active.messages[index] as UserMessage;
    startTurn(active, index, { role: 'user', content: text.trim(), files: old.files, images: old.images });
  };

  const regenerate = () => {
    if (abortRef.current) return;
    const msgs = active.messages;
    let i = msgs.length - 1;
    while (i >= 0 && msgs[i].role !== 'user') i--;
    if (i < 0) return;
    void respond({ ...active, messages: msgs.slice(0, i + 1) }, i + 1);
  };

  const stop = () => abortRef.current?.abort();

  const newChat = () => {
    if (!active.messages.length) return;   // already on an empty chat
    const b = makeChat();
    setBlank(b);
    setActiveId(b.id);
  };

  const deleteChat = async (id: string) => {
    if (busyId === id) stop();
    await db.deleteChat(id);
    setChats(prev => prev.filter(c => c.id !== id));
    if (id === activeId) {
      const b = makeChat();
      setBlank(b);
      setActiveId(b.id);
    }
  };

  const renameChat = async (id: string, title: string) => {
    const c = chats.find(x => x.id === id);
    if (!c || !title.trim()) return;
    const next = { ...c, title: title.trim() };
    setChats(prev => upsert(prev, next));
    await db.saveChat(next);
  };

  const deleteAll = async () => {
    stop();
    await db.clearChats();
    setChats([]);
    const b = makeChat();
    setBlank(b);
    setActiveId(b.id);
  };

  return {
    chats: sorted, active, activeId, busy: busyId !== null, busyId,
    open: setActiveId, send, editAndResend, regenerate, stop, newChat, deleteChat, renameChat, deleteAll,
  };
}
