import { SNAPSHOT_VERSION } from "@/retail/features/offline/types";
import { logger } from "@/retail/lib/logger";

import {
  generateVaultKey,
  openText,
  sealText,
} from "@/retail/lib/offline/crypto";

import type { SealedPayload } from "@/retail/lib/offline/crypto";
import type { ShopSnapshot } from "@/retail/features/offline/types";

// The vault is one IndexedDB database holding the encryption key and the
// sealed snapshot. Clearing it (at sign-out) destroys both, so the data cannot
// be recovered from the device afterwards.
const DB_NAME = "retail-offline";
const DB_VERSION = 1;
const STORE = "vault";
const KEY_RECORD = "key";
const SNAPSHOT_RECORD = "snapshot";

interface StoredSnapshot extends SealedPayload {
  savedAt: string;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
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
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = operation(transaction.objectStore(STORE));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function getOrCreateKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await runRequest<CryptoKey | undefined>(
    db,
    "readonly",
    (s) => s.get(KEY_RECORD),
  );
  if (existing) return existing;
  const key = await generateVaultKey();
  await runRequest(db, "readwrite", (s) => s.put(key, KEY_RECORD));
  return key;
}

/** Encrypts and stores the snapshot, replacing any earlier copy. */
export async function saveShopSnapshot(snapshot: ShopSnapshot): Promise<void> {
  const db = await openDatabase();
  try {
    const key = await getOrCreateKey(db);
    const sealed = await sealText(key, JSON.stringify(snapshot));
    const record: StoredSnapshot = { ...sealed, savedAt: snapshot.savedAt };
    await runRequest(db, "readwrite", (s) => s.put(record, SNAPSHOT_RECORD));
  } finally {
    db.close();
  }
}

/** The saved snapshot, or null if there is none or it cannot be opened. */
export async function loadShopSnapshot(): Promise<ShopSnapshot | null> {
  const db = await openDatabase();
  try {
    const [record, key] = await Promise.all([
      runRequest<StoredSnapshot | undefined>(db, "readonly", (s) =>
        s.get(SNAPSHOT_RECORD),
      ),
      runRequest<CryptoKey | undefined>(db, "readonly", (s) =>
        s.get(KEY_RECORD),
      ),
    ]);
    if (!record || !key) return null;

    const snapshot = await openSealed(key, record);
    if (!snapshot || snapshot.version !== SNAPSHOT_VERSION) {
      // A copy from an older app version, or one that fails to open, is useless. Drop it.
      await clearShopVault();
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

/**
 * Removes the key and the snapshot. Records are cleared in a transaction first,
 * so the key is gone even if the database itself is still held open elsewhere.
 */
export async function clearShopVault(): Promise<void> {
  try {
    const db = await openDatabase();
    await runRequest(db, "readwrite", (s) => s.clear());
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
      "readonly",
      (s) => s.get(SNAPSHOT_RECORD),
    );
    return record?.savedAt ?? null;
  } finally {
    db.close();
  }
}
