import {
  generateVaultKey,
  openText,
  sealText,
} from "@/retail/lib/offline/crypto";

import type { InquiryInput } from "@/lib/validations/inquiry";
import type { SealedPayload } from "@/retail/lib/offline/crypto";

// Trade inquiries that could not be sent yet, kept on this visitor's device.
// Each record is encrypted with a non-extractable key stored beside it, and is
// deleted once the server accepts the inquiry. The crypto helpers are shared
// with the retail offline copy.

const DB_NAME = "osp-inquiry-outbox";
const DB_VERSION = 1;
const KEYS = "keys";
const ENTRIES = "entries";
const KEY_RECORD = "key";

export interface InquiryRequestBody {
  form: InquiryInput;
  lines: { productId: string; quantity: number }[];
}

export type QueuedStatus = "waiting" | "rejected";

export interface QueuedInquiry {
  /** Client-made id, sent on every attempt so the server can recognise a repeat. */
  requestId: string;
  createdAt: string;
  body: InquiryRequestBody;
  status: QueuedStatus;
  /** Set when the server refused the inquiry for a reason a retry will not fix. */
  message?: string;
  attempts: number;
}

interface StoredEntry extends SealedPayload {
  requestId: string;
  createdAt: string;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore(KEYS);
      db.createObjectStore(ENTRIES);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function runRequest<T>(
  db: IDBDatabase,
  store: string,
  mode: IDBTransactionMode,
  operation: (objectStore: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = operation(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function getOrCreateKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await runRequest<CryptoKey | undefined>(
    db,
    KEYS,
    "readonly",
    (s) => s.get(KEY_RECORD),
  );
  if (existing) return existing;
  const key = await generateVaultKey();
  await runRequest(db, KEYS, "readwrite", (s) => s.put(key, KEY_RECORD));
  return key;
}

/** Every queued inquiry, oldest first. Records that cannot be opened are skipped. */
export async function readQueuedInquiries(): Promise<QueuedInquiry[]> {
  const db = await openDatabase();
  try {
    const [records, key] = await Promise.all([
      runRequest<StoredEntry[]>(db, ENTRIES, "readonly", (s) => s.getAll()),
      runRequest<CryptoKey | undefined>(db, KEYS, "readonly", (s) =>
        s.get(KEY_RECORD),
      ),
    ]);
    if (!key) return [];

    const entries: QueuedInquiry[] = [];
    for (const record of records) {
      try {
        entries.push(JSON.parse(await openText(key, record)) as QueuedInquiry);
      } catch {
        // An unreadable record cannot be sent or shown. It is left for the next full clear.
      }
    }
    return entries.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  } finally {
    db.close();
  }
}

/** Stores or replaces one queued inquiry. */
export async function writeQueuedInquiry(entry: QueuedInquiry): Promise<void> {
  const db = await openDatabase();
  try {
    const key = await getOrCreateKey(db);
    const sealed = await sealText(key, JSON.stringify(entry));
    const record: StoredEntry = {
      ...sealed,
      requestId: entry.requestId,
      createdAt: entry.createdAt,
    };
    await runRequest(db, ENTRIES, "readwrite", (s) =>
      s.put(record, entry.requestId),
    );
  } finally {
    db.close();
  }
}

export async function deleteQueuedInquiry(requestId: string): Promise<void> {
  const db = await openDatabase();
  try {
    await runRequest(db, ENTRIES, "readwrite", (s) => s.delete(requestId));
  } finally {
    db.close();
  }
}
