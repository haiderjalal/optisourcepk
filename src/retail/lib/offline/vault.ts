import { SNAPSHOT_VERSION } from "@/retail/features/offline/types";
import { logger } from "@/retail/lib/logger";

import {
  generateVaultKey,
  openText,
  sealText,
} from "@/retail/lib/offline/crypto";

import type { QueuedEntry } from "@/retail/features/offline/outboxTypes";
import type { SealedPayload } from "@/retail/lib/offline/crypto";
import type { ShopSnapshot } from "@/retail/features/offline/types";

// The vault is one IndexedDB database holding the encryption key, the sealed
// shop snapshot, and the queue of changes not yet sent. Clearing the vault at
// sign-out destroys all of it. Ending a session clears only the snapshot, so
// unsent changes survive until the person signs in again.
const DB_NAME = "retail-offline";
const DB_VERSION = 2;
const VAULT = "vault";
const OUTBOX = "outbox";
const KEY_RECORD = "key";
const SNAPSHOT_RECORD = "snapshot";

interface StoredSnapshot extends SealedPayload {
  savedAt: string;
}

interface StoredEntry extends SealedPayload {
  opId: string;
  createdAt: string;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(VAULT)) db.createObjectStore(VAULT);
      if (!db.objectStoreNames.contains(OUTBOX)) db.createObjectStore(OUTBOX);
    };
    request.onsuccess = () => {
      const db = request.result;
      // Let a sign-out in another tab delete the database without waiting on this one.
      db.onversionchange = () => db.close();
      resolve(db);
    };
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
    VAULT,
    "readonly",
    (s) => s.get(KEY_RECORD),
  );
  if (existing) return existing;
  const key = await generateVaultKey();
  await runRequest(db, VAULT, "readwrite", (s) => s.put(key, KEY_RECORD));
  return key;
}

/** Encrypts and stores the snapshot, replacing any earlier copy. */
export async function saveShopSnapshot(snapshot: ShopSnapshot): Promise<void> {
  const db = await openDatabase();
  try {
    const key = await getOrCreateKey(db);
    const sealed = await sealText(key, JSON.stringify(snapshot));
    const record: StoredSnapshot = { ...sealed, savedAt: snapshot.savedAt };
    await runRequest(db, VAULT, "readwrite", (s) =>
      s.put(record, SNAPSHOT_RECORD),
    );
  } finally {
    db.close();
  }
}

/** The saved snapshot, or null if there is none or it cannot be opened. */
export async function loadShopSnapshot(): Promise<ShopSnapshot | null> {
  const db = await openDatabase();
  try {
    const [record, key] = await Promise.all([
      runRequest<StoredSnapshot | undefined>(db, VAULT, "readonly", (s) =>
        s.get(SNAPSHOT_RECORD),
      ),
      runRequest<CryptoKey | undefined>(db, VAULT, "readonly", (s) =>
        s.get(KEY_RECORD),
      ),
    ]);
    if (!record || !key) return null;

    const snapshot = await openSealed(key, record);
    if (!snapshot || snapshot.version !== SNAPSHOT_VERSION) {
      // An old or unreadable copy is useless. Drop it, but keep any unsent changes.
      await clearSavedSnapshot();
      return null;
    }
    return snapshot;
  } finally {
    db.close();
  }
}

async function openSealed(
  key: CryptoKey,
  record: StoredSnapshot,
): Promise<ShopSnapshot | null> {
  try {
    return JSON.parse(await openText(key, record)) as ShopSnapshot;
  } catch (cause) {
    logger.error("Offline copy could not be opened", {
      reason: cause instanceof Error ? cause.name : "unknown",
    });
    return null;
  }
}

/** Removes the saved shop data only. Used when a session ends; unsent changes are kept. */
export async function clearSavedSnapshot(): Promise<void> {
  const db = await openDatabase();
  try {
    await runRequest(db, VAULT, "readwrite", (s) => s.delete(SNAPSHOT_RECORD));
  } finally {
    db.close();
  }
}

/**
 * Removes everything on this device: the key, the saved shop data and the
 * unsent changes. Clearing in a transaction first means the key is gone even if
 * the database is still held open elsewhere.
 */
export async function clearShopVault(): Promise<void> {
  try {
    const db = await openDatabase();
    await runRequest(db, VAULT, "readwrite", (s) => s.clear());
    await runRequest(db, OUTBOX, "readwrite", (s) => s.clear());
    db.close();
  } catch (cause) {
    logger.warn("Offline copy could not be cleared", {
      reason: cause instanceof Error ? cause.name : "unknown",
    });
  }
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

/** When the saved copy was taken, for the "showing data from" banner. */
export async function savedSnapshotTime(): Promise<string | null> {
  const db = await openDatabase();
  try {
    const record = await runRequest<StoredSnapshot | undefined>(
      db,
      VAULT,
      "readonly",
      (s) => s.get(SNAPSHOT_RECORD),
    );
    return record?.savedAt ?? null;
  } finally {
    db.close();
  }
}

// ─── Unsent changes ─────────────────────────────────────────────────────────

/** Every queued change, oldest first. Entries that cannot be opened are dropped. */
export async function readQueuedEntries(): Promise<QueuedEntry[]> {
  const db = await openDatabase();
  try {
    const [records, key] = await Promise.all([
      runRequest<StoredEntry[]>(db, OUTBOX, "readonly", (s) => s.getAll()),
      runRequest<CryptoKey | undefined>(db, VAULT, "readonly", (s) =>
        s.get(KEY_RECORD),
      ),
    ]);
    if (!key) return [];

    const entries: QueuedEntry[] = [];
    for (const record of records) {
      try {
        entries.push(JSON.parse(await openText(key, record)) as QueuedEntry);
      } catch {
        logger.error("Unsent change could not be opened", {
          reason: "decrypt",
        });
      }
    }
    return entries.sort((a, b) => (a.op.createdAt < b.op.createdAt ? -1 : 1));
  } finally {
    db.close();
  }
}

/** Stores or replaces one queued change. */
export async function writeQueuedEntry(entry: QueuedEntry): Promise<void> {
  const db = await openDatabase();
  try {
    const key = await getOrCreateKey(db);
    const sealed = await sealText(key, JSON.stringify(entry));
    const record: StoredEntry = {
      ...sealed,
      opId: entry.op.opId,
      createdAt: entry.op.createdAt,
    };
    await runRequest(db, OUTBOX, "readwrite", (s) =>
      s.put(record, entry.op.opId),
    );
  } finally {
    db.close();
  }
}

export async function deleteQueuedEntry(opId: string): Promise<void> {
  const db = await openDatabase();
  try {
    await runRequest(db, OUTBOX, "readwrite", (s) => s.delete(opId));
  } finally {
    db.close();
  }
}
