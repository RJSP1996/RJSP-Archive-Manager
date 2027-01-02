import type { VfsNode } from '../types/archive';

const DB_NAME = 'rjsp-archive-manager-db';
const DB_VERSION = 1;
const STORE_NAME = 'workspace';
const WORKSPACE_KEY = 'vfs-nodes-v2';

interface PersistedWorkspaceRecord {
  key: string;
  savedAt: number;
  nodes: VfsNode[];
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openWorkspaceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open workspace IndexedDB'));
  });
}

export async function loadPersistedWorkspace(): Promise<VfsNode[] | null> {
  if (!hasIndexedDb()) return null;
  let db: IDBDatabase | null = null;
  try {
    db = await openWorkspaceDb();
    return await new Promise<VfsNode[] | null>((resolve) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(WORKSPACE_KEY);
      req.onsuccess = () => {
        const record = req.result as PersistedWorkspaceRecord | undefined;
        if (!record || !Array.isArray(record.nodes) || record.nodes.length === 0) {
          resolve(null);
          return;
        }
        // Normalize Uint8Array payloads without unnecessary copies when Structured Clone preserves Uint8Array
        const restored = record.nodes.map((node) => ({
          ...node,
          data:
            node.data instanceof Uint8Array
              ? node.data
              : node.data
                ? new Uint8Array(node.data)
                : undefined,
        }));
        resolve(restored);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function savePersistedWorkspace(nodes: VfsNode[]): Promise<void> {
  if (!hasIndexedDb()) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const payload: PersistedWorkspaceRecord = {
        key: WORKSPACE_KEY,
        savedAt: Date.now(),
        nodes,
      };
      store.put(payload);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to persist workspace'));
    });
  } catch {
    // Ignore storage quota or private browsing write failures cleanly
  } finally {
    db?.close();
  }
}

export async function clearPersistedWorkspace(): Promise<void> {
  if (!hasIndexedDb()) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openWorkspaceDb();
    await new Promise<void>((resolve) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(WORKSPACE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  } finally {
    db?.close();
  }
}
