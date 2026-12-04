import type { AnalyticsPayload } from '@/lib/types';

const DB_NAME = 'beyonder_offline_v1';
const DB_VERSION = 1;
const STORE_ANALYTICS = 'analytics_cache';
const STORE_PICKLIST_QUEUE = 'picklist_queue';

export interface CachedAnalyticsRecord {
  key: string;
  eventCode: string;
  season: number;
  savedAt: number;
  payload: AnalyticsPayload;
}

export interface QueuedPicklistMutation {
  id: number;
  eventCode: string;
  body: Record<string, unknown>;
  createdAt: number;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_ANALYTICS)) {
          db.createObjectStore(STORE_ANALYTICS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_PICKLIST_QUEUE)) {
          db.createObjectStore(STORE_PICKLIST_QUEUE, {
            keyPath: 'id',
            autoIncrement: true,
          });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function analyticsKey(season: number, eventCode: string): string {
  return `${season}:${eventCode.trim().toUpperCase()}`;
}

export async function getCachedAnalytics(
  season: number,
  eventCode: string
): Promise<{ payload: AnalyticsPayload; savedAt: number } | null> {
  const db = await openDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_ANALYTICS, 'readonly');
      const store = tx.objectStore(STORE_ANALYTICS);
      const req = store.get(analyticsKey(season, eventCode));
      req.onsuccess = () => {
        const rec = req.result as CachedAnalyticsRecord | undefined;
        if (rec?.payload && rec.payload.success) {
          resolve({ payload: rec.payload, savedAt: rec.savedAt });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setCachedAnalytics(
  season: number,
  eventCode: string,
  payload: AnalyticsPayload
): Promise<void> {
  if (!payload?.success) return;
  const db = await openDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_ANALYTICS, 'readwrite');
      const store = tx.objectStore(STORE_ANALYTICS);
      const record: CachedAnalyticsRecord = {
        key: analyticsKey(season, eventCode),
        eventCode: eventCode.trim().toUpperCase(),
        season,
        savedAt: Date.now(),
        payload,
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function enqueuePicklistMutation(
  eventCode: string,
  body: Record<string, unknown>
): Promise<number> {
  const db = await openDb();
  if (!db) return 0;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PICKLIST_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_PICKLIST_QUEUE);
      const req = store.add({
        eventCode: eventCode.trim().toUpperCase(),
        body,
        createdAt: Date.now(),
      });
      req.onsuccess = () => resolve(Number(req.result) || 1);
      req.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export async function getQueuedPicklistMutations(): Promise<QueuedPicklistMutation[]> {
  const db = await openDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PICKLIST_QUEUE, 'readonly');
      const store = tx.objectStore(STORE_PICKLIST_QUEUE);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result || []) as QueuedPicklistMutation[];
        items.sort((a, b) => a.id - b.id);
        resolve(items);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteQueuedPicklistMutation(id: number): Promise<void> {
  const db = await openDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PICKLIST_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_PICKLIST_QUEUE);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function countQueuedPicklistMutations(): Promise<number> {
  const db = await openDb();
  if (!db) return 0;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PICKLIST_QUEUE, 'readonly');
      const store = tx.objectStore(STORE_PICKLIST_QUEUE);
      const req = store.count();
      req.onsuccess = () => resolve(Number(req.result) || 0);
      req.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}
