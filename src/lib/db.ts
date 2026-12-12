// Tiny IndexedDB wrapper. Chats and documents live in the browser.
import type { Chat, Doc } from './types';

type StoreName = 'chats' | 'docs';
let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    // Named before the app was renamed; changing it would lose existing chats.
    const req = indexedDB.open('qwen-chat', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('chats', { keyPath: 'id' });
      req.result.createObjectStore('docs', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
  });
}

const TRANSIENT = new Set(['live', 'running', 'searching']);

export const db = {
  allChats: async () => ((await tx<Chat[]>('chats', 'readonly', s => s.getAll() as IDBRequest<Chat[]>)) ?? []),
  allDocs: async () => ((await tx<Doc[]>('docs', 'readonly', s => s.getAll() as IDBRequest<Doc[]>)) ?? []),
  // Strip UI-only fields before saving.
  saveChat: (c: Chat) => tx('chats', 'readwrite', s => s.put(JSON.parse(JSON.stringify(c, (k, v) => (TRANSIENT.has(k) ? undefined : v))))),
  deleteChat: (id: string) => tx('chats', 'readwrite', s => s.delete(id)),
  clearChats: () => tx('chats', 'readwrite', s => s.clear()),
  saveDoc: (d: Doc) => tx('docs', 'readwrite', s => s.put(d)),
  deleteDoc: (id: string) => tx('docs', 'readwrite', s => s.delete(id)),
};
