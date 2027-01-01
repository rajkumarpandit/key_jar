import type { User } from 'firebase/auth';
import { create } from 'zustand';
import { encryptVault } from '../crypto/vaultCrypto.ts';
import { getDriveAccessToken } from '../services/authService.ts';
import {
  updateVaultFile,
  uploadNewVault,
  type DriveFileMeta,
} from '../services/driveService.ts';
import {
  DEFAULT_USER_SETTINGS,
  resolveEffectiveSettings,
  saveCachedVaultRecord,
  saveUserSettings,
  type UserSettingsRecord,
} from '../services/localDb.ts';
import { getCurrentModificationInfo } from '../services/tamperDetection.ts';
import type { KeyJarUserDoc } from '../types/user.ts';
import type {
  IdEntry,
  KeyJarVault,
  PasswordEntry,
  TemplateEntry,
  VaultEnvelope,
} from '../types/vault.ts';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export type AppRoute =
  | 'dashboard'
  | 'templates'
  | 'passwords'
  | 'ids'
  | 'settings'
  | 'admin';

export interface PendingTamperLoad {
  envelope: VaultEnvelope;
  meta: DriveFileMeta;
  reason: string;
  vault: KeyJarVault;
}

interface VaultState {
  user: User | null;
  userDoc: KeyJarUserDoc | null;
  vault: KeyJarVault | null;
  masterKey: string | null;
  driveFileId: string | null;
  envelopeRevision: number;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  route: AppRoute;
  activeUnmaskedFieldId: string | null;
  lastPageAuthAt: number | null;
  vaultLockAt: number | null;
  settings: Omit<UserSettingsRecord, 'uid'>;
  pendingTamperLoad: PendingTamperLoad | null;
  vaultMissingInDrive: boolean;
  accountDeleted: boolean;

  setSession: (user: User | null, userDoc: KeyJarUserDoc | null) => void;
  setAccountDeleted: (deleted: boolean) => void;
  setUserDoc: (userDoc: KeyJarUserDoc | null) => void;
  setRoute: (route: AppRoute) => void;
  setSettings: (settings: Omit<UserSettingsRecord, 'uid'>) => void;
  setVaultMissingInDrive: (missing: boolean) => void;
  setPendingTamperLoad: (pending: PendingTamperLoad | null) => void;
  setSyncMeta: (meta: {
    syncStatus: SyncStatus;
    syncError?: string | null;
    lastSyncedAt?: string | null;
  }) => void;
  setUnlockedVault: (payload: {
    vault: KeyJarVault;
    masterKey: string;
    driveFileId: string | null;
    envelopeRevision: number;
    lastSyncedAt: string | null;
    syncStatus: SyncStatus;
  }) => void;
  setActiveUnmaskedField: (fieldId: string | null) => void;
  markPageAuthenticated: () => void;
  setVaultLockAt: (lockAt: number | null) => void;
  lockVault: () => void;
  saveVault: (nextVault: KeyJarVault) => Promise<void>;
  upsertTemplate: (entry: Omit<TemplateEntry, 'id' | 'updatedAt'> & { id?: string }) => Promise<void>;
  deleteTemplate: (id: string) => Promise<void>;
  upsertPassword: (entry: Omit<PasswordEntry, 'id' | 'updatedAt'> & { id?: string }) => Promise<void>;
  deletePassword: (id: string) => Promise<void>;
  upsertIdEntry: (entry: Omit<IdEntry, 'id' | 'updatedAt'> & { id?: string }) => Promise<void>;
  deleteIdEntry: (id: string) => Promise<void>;
}

function createId(): string {
  return globalThis.crypto.randomUUID();
}

export const useVaultStore = create<VaultState>((set, get) => ({
  user: null,
  userDoc: null,
  vault: null,
  masterKey: null,
  driveFileId: null,
  envelopeRevision: 0,
  syncStatus: 'idle',
  syncError: null,
  lastSyncedAt: null,
  route: 'dashboard',
  activeUnmaskedFieldId: null,
  lastPageAuthAt: null,
  vaultLockAt: null,
  settings: { ...DEFAULT_USER_SETTINGS },
  pendingTamperLoad: null,
  vaultMissingInDrive: false,
  accountDeleted: false,

  setSession: (user, userDoc) =>
    set((state) => ({ user, userDoc, accountDeleted: user ? false : state.accountDeleted })),
  setAccountDeleted: (accountDeleted) => set({ accountDeleted }),
  setUserDoc: (userDoc) => set({ userDoc }),
  setRoute: (route) => set({ route, activeUnmaskedFieldId: null }),
  setSettings: (settings) => set({ settings }),
  setVaultMissingInDrive: (vaultMissingInDrive) => set({ vaultMissingInDrive }),
  setPendingTamperLoad: (pendingTamperLoad) => set({ pendingTamperLoad }),
  setSyncMeta: ({ syncStatus, syncError = null, lastSyncedAt }) =>
    set((state) => ({
      syncStatus,
      syncError,
      lastSyncedAt: lastSyncedAt !== undefined ? lastSyncedAt : state.lastSyncedAt,
    })),

  setUnlockedVault: ({
    vault,
    masterKey,
    driveFileId,
    envelopeRevision,
    lastSyncedAt,
    syncStatus,
  }) =>
    set((state) => {
      const nextSettings = vault.settings
        ? resolveEffectiveSettings(vault.settings)
        : state.settings;
      if (vault.settings && state.user) {
        void saveUserSettings({ uid: state.user.uid, ...nextSettings });
      }
      return {
        vault,
        masterKey,
        driveFileId,
        envelopeRevision,
        lastSyncedAt,
        syncStatus,
        syncError: null,
        route: 'dashboard',
        activeUnmaskedFieldId: null,
        lastPageAuthAt: Date.now(),
        vaultMissingInDrive: false,
        settings: nextSettings,
      };
    }),

  setActiveUnmaskedField: (activeUnmaskedFieldId) => set({ activeUnmaskedFieldId }),
  markPageAuthenticated: () => set({ lastPageAuthAt: Date.now() }),
  setVaultLockAt: (vaultLockAt) => set({ vaultLockAt }),

  lockVault: () =>
    set({
      vault: null,
      masterKey: null,
      activeUnmaskedFieldId: null,
      lastPageAuthAt: null,
      vaultLockAt: null,
      route: 'dashboard',
      pendingTamperLoad: null,
    }),

  saveVault: async (nextVault) => {
    const { user, masterKey, driveFileId, envelopeRevision } = get();
    if (!user || !masterKey) {
      throw new Error('Vault is locked.');
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      set({
        syncStatus: 'offline',
        syncError: 'You are offline. Reconnect to save changes to Google Drive.',
      });
      throw new Error('Cannot save changes while offline. Reconnect to sync with Google Drive.');
    }

    set({ syncStatus: 'syncing', syncError: null });
    try {
      const stampedVault: KeyJarVault = {
        ...nextVault,
        lastModifiedBy: getCurrentModificationInfo(),
      };
      const envelope = await encryptVault(stampedVault, masterKey, envelopeRevision);
      const token = await getDriveAccessToken(user.email ?? undefined);

      let nextFileId = driveFileId;
      let meta: DriveFileMeta;
      if (nextFileId) {
        meta = await updateVaultFile(token, nextFileId, envelope);
      } else {
        const uploaded = await uploadNewVault(token, envelope);
        nextFileId = uploaded.fileId;
        meta = uploaded.meta;
      }

      const now = new Date().toISOString();
      await saveCachedVaultRecord({
        uid: user.uid,
        envelope,
        driveFileId: nextFileId,
        lastKnownRevision: envelope.revision,
        lastKnownHmac: envelope.hmac,
        lastKnownDriveHeadRevisionId: meta.headRevisionId,
        lastSyncedAt: now,
      });

      set({
        vault: stampedVault,
        driveFileId: nextFileId,
        envelopeRevision: envelope.revision,
        lastSyncedAt: now,
        syncStatus: 'synced',
        syncError: null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to sync vault to Google Drive.';
      set({ syncStatus: 'error', syncError: message });
      throw err;
    }
  },

  upsertTemplate: async (entry) => {
    const { vault, saveVault } = get();
    if (!vault) throw new Error('Vault is locked.');
    const now = new Date().toISOString();
    const id = entry.id ?? createId();
    const nextEntry: TemplateEntry = {
      id,
      pseudoName: entry.pseudoName.trim(),
      password: entry.password,
      updatedAt: now,
    };
    const exists = vault.templates.some((t) => t.id === id);
    const templates = exists
      ? vault.templates.map((t) => (t.id === id ? nextEntry : t))
      : [nextEntry, ...vault.templates];
    await saveVault({ ...vault, templates });
  },

  deleteTemplate: async (id) => {
    const { vault, saveVault } = get();
    if (!vault) throw new Error('Vault is locked.');
    await saveVault({
      ...vault,
      templates: vault.templates.filter((t) => t.id !== id),
    });
  },

  upsertPassword: async (entry) => {
    const { vault, saveVault } = get();
    if (!vault) throw new Error('Vault is locked.');
    const now = new Date().toISOString();
    const id = entry.id ?? createId();
    const nextEntry: PasswordEntry = {
      id,
      category: entry.category ?? 'utilities_others',
      serviceApp: entry.serviceApp.trim(),
      keyUsername: entry.keyUsername,
      password: entry.password,
      linkedEmail: entry.linkedEmail?.trim() || undefined,
      dateCreated: entry.dateCreated || undefined,
      expiryDate: entry.expiryDate || undefined,
      linkedPhone: entry.linkedPhone?.trim() || undefined,
      linkedUrl: entry.linkedUrl?.trim() || undefined,
      remarks: entry.remarks?.trim() || undefined,
      details: entry.details
        ? Object.fromEntries(Object.entries(entry.details).filter(([, value]) => value.trim()))
        : undefined,
      updatedAt: now,
    };
    const exists = vault.passwords.some((p) => p.id === id);
    const passwords = exists
      ? vault.passwords.map((p) => (p.id === id ? nextEntry : p))
      : [nextEntry, ...vault.passwords];
    await saveVault({ ...vault, passwords });
  },

  deletePassword: async (id) => {
    const { vault, saveVault } = get();
    if (!vault) throw new Error('Vault is locked.');
    await saveVault({
      ...vault,
      passwords: vault.passwords.filter((p) => p.id !== id),
    });
  },

  upsertIdEntry: async (entry) => {
    const { vault, saveVault } = get();
    if (!vault) throw new Error('Vault is locked.');
    const now = new Date().toISOString();
    const id = entry.id ?? createId();

    const cleanedDetails = entry.details
      ? Object.fromEntries(
          Object.entries(entry.details)
            .map(([k, v]) => [k, v.trim()])
            .filter(([, v]) => v.length > 0),
        )
      : undefined;

    const nextEntry: IdEntry = {
      id,
      category: entry.category ?? 'others',
      serviceName: entry.serviceName.trim(),
      idNumber: entry.idNumber,
      issueDate: entry.issueDate || undefined,
      expiryDate: entry.expiryDate || undefined,
      details: cleanedDetails && Object.keys(cleanedDetails).length > 0 ? cleanedDetails : undefined,
      additionalInfo: entry.additionalInfo?.trim() || undefined,
      updatedAt: now,
    };
    const exists = vault.ids.some((i) => i.id === id);
    const ids = exists
      ? vault.ids.map((i) => (i.id === id ? nextEntry : i))
      : [nextEntry, ...vault.ids];
    await saveVault({ ...vault, ids });
  },

  deleteIdEntry: async (id) => {
    const { vault, saveVault } = get();
    if (!vault) throw new Error('Vault is locked.');
    await saveVault({
      ...vault,
      ids: vault.ids.filter((i) => i.id !== id),
    });
  },
}));
