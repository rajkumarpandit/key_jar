import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { EncryptedDraftBlob } from '../crypto/vaultCrypto.ts';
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

export type QuickUnlockMethods = Partial<Record<WrappedKeyMode, WrappedKeyRecord>>;

/** Older installs stored a single `WrappedKeyRecord` directly under the uid. */
export type StoredQuickUnlock = WrappedKeyRecord | { uid: string; methods: QuickUnlockMethods };

export function toQuickUnlockMethods(stored?: StoredQuickUnlock): QuickUnlockMethods {
  if (!stored) return {};
  return 'methods' in stored ? stored.methods : { [stored.mode]: stored };
}

export function withQuickUnlockMethod(
  stored: StoredQuickUnlock | undefined,
  record: WrappedKeyRecord,
): StoredQuickUnlock {
  return {
    uid: record.uid,
    methods: { ...toQuickUnlockMethods(stored), [record.mode]: record },
  };
}

/** Returns undefined when no method is left. */
export function withoutQuickUnlockMethod(
  stored: StoredQuickUnlock | undefined,
  mode: WrappedKeyMode,
): StoredQuickUnlock | undefined {
  if (!stored) return undefined;
  const methods = { ...toQuickUnlockMethods(stored) };
  delete methods[mode];
  return Object.keys(methods).length ? { uid: stored.uid, methods } : undefined;
}

export const OVERRIDE_DAY_OPTIONS = [3, 7, 9, 15, 30] as const;
export const REVEAL_SECOND_OPTIONS = [3, 5, 10] as const;

export type OverrideDays = (typeof OVERRIDE_DAY_OPTIONS)[number];
export type RevealSeconds = (typeof REVEAL_SECOND_OPTIONS)[number];

export interface UserSettingsRecord {
  uid: string;
  authGraceSeconds: number;
  idleLockSeconds: number;
  revealSeconds: RevealSeconds;
  overrideDays: OverrideDays;
  overrideExpiresAt?: string;
}

export const MIN_LOCK_SECONDS = 10;
export const MAX_LOCK_SECONDS = 600;

export const DEFAULT_USER_SETTINGS: Omit<UserSettingsRecord, 'uid'> = {
  authGraceSeconds: 30,
  idleLockSeconds: 60,
  revealSeconds: 3,
  overrideDays: 7,
  overrideExpiresAt: undefined,
};

export function clampLockSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_USER_SETTINGS.idleLockSeconds;
  return Math.min(MAX_LOCK_SECONDS, Math.max(MIN_LOCK_SECONDS, Math.round(seconds)));
}

/**
 * Normalizes stored settings and reverts to defaults when `overrideExpiresAt` has passed.
 */
export function resolveEffectiveSettings(
  stored?: Partial<Omit<UserSettingsRecord, 'uid'>> | null,
): Omit<UserSettingsRecord, 'uid'> {
  if (!stored) {
    return { ...DEFAULT_USER_SETTINGS };
  }

  if (stored.overrideExpiresAt) {
    const expiresAtMs = new Date(stored.overrideExpiresAt).getTime();
    if (!Number.isNaN(expiresAtMs) && Date.now() >= expiresAtMs) {
      return { ...DEFAULT_USER_SETTINGS };
    }
  }

  const revealSeconds = REVEAL_SECOND_OPTIONS.includes(stored.revealSeconds as RevealSeconds)
    ? (stored.revealSeconds as RevealSeconds)
    : DEFAULT_USER_SETTINGS.revealSeconds;

  const overrideDays = OVERRIDE_DAY_OPTIONS.includes(stored.overrideDays as OverrideDays)
    ? (stored.overrideDays as OverrideDays)
    : DEFAULT_USER_SETTINGS.overrideDays;

  return {
    authGraceSeconds:
      typeof stored.authGraceSeconds === 'number' && stored.authGraceSeconds >= 0
        ? stored.authGraceSeconds
        : DEFAULT_USER_SETTINGS.authGraceSeconds,
    idleLockSeconds: clampLockSeconds(stored.idleLockSeconds ?? DEFAULT_USER_SETTINGS.idleLockSeconds),
    revealSeconds,
    overrideDays,
    overrideExpiresAt: stored.overrideExpiresAt,
  };
}

export interface EncryptedIdDraftRecord {
  uid: string;
  blob: EncryptedDraftBlob;
  updatedAt: string;
}

export interface EncryptedPasswordDraftRecord extends EncryptedIdDraftRecord {}

interface KeyJarLocalDB extends DBSchema {
  vaultCache: {
    key: string;
    value: CachedVaultRecord;
  };
  wrappedKeys: {
    key: string;
    value: StoredQuickUnlock;
  };
  settings: {
    key: string;
    value: UserSettingsRecord;
  };
  idDrafts: {
    key: string;
    value: EncryptedIdDraftRecord;
  };
  passwordDrafts: {
    key: string;
    value: EncryptedPasswordDraftRecord;
  };
}

const DB_NAME = 'keyjar-local';
const DB_VERSION = 3;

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
        if (!db.objectStoreNames.contains('idDrafts')) {
          db.createObjectStore('idDrafts', { keyPath: 'uid' });
        }
        if (!db.objectStoreNames.contains('passwordDrafts')) {
          db.createObjectStore('passwordDrafts', { keyPath: 'uid' });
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

export async function clearLocalUserData(uid: string): Promise<void> {
  const db = await getLocalDb();
  await Promise.all([
    db.delete('vaultCache', uid),
    db.delete('wrappedKeys', uid),
    db.delete('settings', uid),
    db.delete('idDrafts', uid),
    db.delete('passwordDrafts', uid),
  ]);
}

export async function getQuickUnlockMethods(uid: string): Promise<QuickUnlockMethods> {
  const db = await getLocalDb();
  return toQuickUnlockMethods(await db.get('wrappedKeys', uid));
}

/** Adds or replaces one method, keeping the others. */
export async function saveWrappedKeyRecord(record: WrappedKeyRecord): Promise<void> {
  const db = await getLocalDb();
  const tx = db.transaction('wrappedKeys', 'readwrite');
  await tx.store.put(withQuickUnlockMethod(await tx.store.get(record.uid), record));
  await tx.done;
}

export async function deleteWrappedKeyRecord(uid: string, mode: WrappedKeyMode): Promise<void> {
  const db = await getLocalDb();
  const tx = db.transaction('wrappedKeys', 'readwrite');
  const next = withoutQuickUnlockMethod(await tx.store.get(uid), mode);
  if (next) {
    await tx.store.put(next);
  } else {
    await tx.store.delete(uid);
  }
  await tx.done;
}

export async function clearWrappedKeyRecords(uid: string): Promise<void> {
  const db = await getLocalDb();
  await db.delete('wrappedKeys', uid);
}

export async function getUserSettings(uid: string): Promise<UserSettingsRecord> {
  const db = await getLocalDb();
  const stored = await db.get('settings', uid);
  const resolved = resolveEffectiveSettings(stored);
  if (stored?.overrideExpiresAt && !resolved.overrideExpiresAt) {
    await db.put('settings', { uid, ...resolved });
  }
  return { uid, ...resolved };
}

export async function saveUserSettings(settings: UserSettingsRecord): Promise<void> {
  const db = await getLocalDb();
  await db.put('settings', settings);
}

export async function getIdDraftRecord(uid: string): Promise<EncryptedIdDraftRecord | undefined> {
  const db = await getLocalDb();
  return db.get('idDrafts', uid);
}

export async function saveIdDraftRecord(record: EncryptedIdDraftRecord): Promise<void> {
  const db = await getLocalDb();
  await db.put('idDrafts', record);
}

export async function clearIdDraftRecord(uid: string): Promise<void> {
  const db = await getLocalDb();
  await db.delete('idDrafts', uid);
}

export async function getPasswordDraftRecord(
  uid: string,
): Promise<EncryptedPasswordDraftRecord | undefined> {
  const db = await getLocalDb();
  return db.get('passwordDrafts', uid);
}

export async function savePasswordDraftRecord(record: EncryptedPasswordDraftRecord): Promise<void> {
  const db = await getLocalDb();
  await db.put('passwordDrafts', record);
}

export async function clearPasswordDraftRecord(uid: string): Promise<void> {
  const db = await getLocalDb();
  await db.delete('passwordDrafts', uid);
}
