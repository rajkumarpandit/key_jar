import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { VaultEnvelope } from '../types/vault.ts';
import type { CachedVaultSnapshot } from './tamperDetection.ts';

export interface CachedVaultRecord extends CachedVaultSnapshot {
  uid: string;
  envelope: VaultEnvelope;
  driveFileId: string;
  lastSyncedAt: string;
}

export type WrappedKeyMode = 'webauthn-prf' | 'device-pin';

export interface WrappedKeyRecord {
  uid: string;
  credentialId: string;
  salt: string;
  iv: string;
  wrappedMasterKey: string;
  mode: WrappedKeyMode;
  createdAt: string;
}

export interface UserSettingsRecord {
  uid: string;
  authGraceSeconds: number;
  idleLockSeconds: number;
}

export const MIN_LOCK_SECONDS = 10;
export const MAX_LOCK_SECONDS = 600;

export const DEFAULT_USER_SETTINGS: Omit<UserSettingsRecord, 'uid'> = {
  authGraceSeconds: 30,
  idleLockSeconds: 60,
};

export function clampLockSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_USER_SETTINGS.idleLockSeconds;
  return Math.min(MAX_LOCK_SECONDS, Math.max(MIN_LOCK_SECONDS, Math.round(seconds)));
}

interface KeyJarLocalDB extends DBSchema {
  vaultCache: {
    key: string;
    value: CachedVaultRecord;
  };
  wrappedKeys: {
    key: string;
    value: WrappedKeyRecord;
  };
  settings: {
    key: string;
    value: UserSettingsRecord;
  };
}

const DB_NAME = 'keyjar-local';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<KeyJarLocalDB>> | null = null;

function getLocalDb(): Promise<IDBPDatabase<KeyJarLocalDB>> {
  if (!dbPromise) {
    dbPromise = openDB<KeyJarLocalDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('vaultCache')) {
          db.createObjectStore('vaultCache', { keyPath: 'uid' });
        }
        if (!db.objectStoreNames.contains('wrappedKeys')) {
          db.createObjectStore('wrappedKeys', { keyPath: 'uid' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'uid' });
        }
      },
    });
  }
  return dbPromise;
}

export async function getCachedVaultRecord(uid: string): Promise<CachedVaultRecord | undefined> {
  const db = await getLocalDb();
  return db.get('vaultCache', uid);
}

export async function saveCachedVaultRecord(record: CachedVaultRecord): Promise<void> {
  const db = await getLocalDb();
  await db.put('vaultCache', record);
}

export async function clearCachedVaultRecord(uid: string): Promise<void> {
  const db = await getLocalDb();
  await db.delete('vaultCache', uid);
}

export async function getWrappedKeyRecord(uid: string): Promise<WrappedKeyRecord | undefined> {
  const db = await getLocalDb();
  return db.get('wrappedKeys', uid);
}

export async function saveWrappedKeyRecord(record: WrappedKeyRecord): Promise<void> {
  const db = await getLocalDb();
  await db.put('wrappedKeys', record);
}

export async function deleteWrappedKeyRecord(uid: string): Promise<void> {
  const db = await getLocalDb();
  await db.delete('wrappedKeys', uid);
}

export async function getUserSettings(uid: string): Promise<UserSettingsRecord> {
  const db = await getLocalDb();
  const stored = await db.get('settings', uid);
  if (!stored) {
    return { uid, ...DEFAULT_USER_SETTINGS };
  }
  return {
    ...stored,
    idleLockSeconds: clampLockSeconds(stored.idleLockSeconds),
  };
}

export async function saveUserSettings(settings: UserSettingsRecord): Promise<void> {
  const db = await getLocalDb();
  await db.put('settings', settings);
}
