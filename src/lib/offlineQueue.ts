import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { SavingsInputRow } from '../features/savings/upsertLogic';

export interface QueuedSavingsPayload {
  meetingDate: string;
  venue: string;
  rows: SavingsInputRow[];
  groupId: string | null;
}

export interface QueuedAttendancePayload {
  meetingId: string;
  meetingDate: string;
  entries: Array<{ memberId: string; present: boolean }>;
  groupId: string | null;
}

export type OfflineQueueItem =
  | {
      id: string;
      kind: 'savings';
      payload: QueuedSavingsPayload;
      createdAt: string;
      attempts: number;
    }
  | {
      id: string;
      kind: 'attendance';
      payload: QueuedAttendancePayload;
      createdAt: string;
      attempts: number;
    };

interface ShgOfflineDB extends DBSchema {
  'sync-queue': {
    key: string;
    value: OfflineQueueItem;
  };
}

const DB_NAME = 'shg-offline-db';
const DB_VERSION = 1;
const STORE_NAME = 'sync-queue';

let dbPromise: Promise<IDBPDatabase<ShgOfflineDB>> | null = null;

function getDb(): Promise<IDBPDatabase<ShgOfflineDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ShgOfflineDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

/**
 * Enqueues a savings write into IndexedDB.
 * Uses deterministic id per (groupId, meetingDate) so repeated offline saves
 * for the same meeting UPDATE the queued entry instead of duplicating it.
 */
export async function enqueueSavingsWrite(
  payload: QueuedSavingsPayload,
): Promise<OfflineQueueItem> {
  const db = await getDb();
  const id = `savings::${payload.groupId ?? 'demo'}::${payload.meetingDate}`;
  const item: OfflineQueueItem = {
    id,
    kind: 'savings',
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  await db.put(STORE_NAME, item);
  return item;
}

/**
 * Enqueues an attendance write into IndexedDB (idempotent per meetingDate).
 */
export async function enqueueAttendanceWrite(
  payload: QueuedAttendancePayload,
): Promise<OfflineQueueItem> {
  const db = await getDb();
  const id = `attendance::${payload.groupId ?? 'demo'}::${payload.meetingDate}`;
  const item: OfflineQueueItem = {
    id,
    kind: 'attendance',
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  await db.put(STORE_NAME, item);
  return item;
}

export async function getPendingQueue(): Promise<OfflineQueueItem[]> {
  try {
    const db = await getDb();
    const all = await db.getAll(STORE_NAME);
    return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
  }
}

export async function removeQueuedItem(id: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete(STORE_NAME, id);
  } catch {
    // Ignore delete failures in restricted WebViews
  }
}

export async function incrementQueuedAttempts(item: OfflineQueueItem): Promise<void> {
  try {
    const db = await getDb();
    await db.put(STORE_NAME, { ...item, attempts: item.attempts + 1 });
  } catch {
    // Ignore update failures
  }
}

