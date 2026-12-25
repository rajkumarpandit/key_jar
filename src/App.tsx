import { useCallback, useEffect, useState } from 'react';
import { TamperWarningModal } from './components/TamperWarningModal.tsx';
import { decryptVault } from './crypto/vaultCrypto.ts';
import { AdminPage } from './pages/AdminPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { IdsPage } from './pages/IdsPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { OnboardingPage } from './pages/OnboardingPage.tsx';
import { PasswordsPage } from './pages/PasswordsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { TemplatesPage } from './pages/TemplatesPage.tsx';
import { UnlockPage } from './pages/UnlockPage.tsx';
import {
  fetchUserDoc,
  getDriveAccessToken,
  subscribeAuthState,
  upsertUserDoc,
} from './services/authService.ts';
import { downloadVaultEnvelope, findVaultFile } from './services/driveService.ts';
import {
  getCachedVaultRecord,
  getUserSettings,
  saveCachedVaultRecord,
} from './services/localDb.ts';
import { detectExternalModification } from './services/tamperDetection.ts';
import { useVaultStore } from './store/useVaultStore.ts';
import { VaultEnvelopeSchema } from './types/vault.ts';

type DiscoveryState = 'loading' | 'needs-onboarding' | 'ready-to-unlock';

export function App() {
  const user = useVaultStore((s) => s.user);
  const userDoc = useVaultStore((s) => s.userDoc);
  const vault = useVaultStore((s) => s.vault);
  const masterKey = useVaultStore((s) => s.masterKey);
  const driveFileId = useVaultStore((s) => s.driveFileId);
  const route = useVaultStore((s) => s.route);
  const settings = useVaultStore((s) => s.settings);
  const setSession = useVaultStore((s) => s.setSession);
  const setSettings = useVaultStore((s) => s.setSettings);
  const setVaultMissingInDrive = useVaultStore((s) => s.setVaultMissingInDrive);
  const setUnlockedVault = useVaultStore((s) => s.setUnlockedVault);
  const setSyncMeta = useVaultStore((s) => s.setSyncMeta);
  const setPendingTamperLoad = useVaultStore((s) => s.setPendingTamperLoad);
  const lockVault = useVaultStore((s) => s.lockVault);

  const [authBootstrapped, setAuthBootstrapped] = useState(false);
  const [discoveryState, setDiscoveryState] = useState<DiscoveryState>('loading');
  const [driveFileIdHint, setDriveFileIdHint] = useState<string | null>(null);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);

  const discoverVault = useCallback(async () => {
    const activeUser = useVaultStore.getState().user;
    const activeDoc = useVaultStore.getState().userDoc;
    if (!activeUser || !activeDoc || activeDoc.status === 'suspended') return;

    setDiscoveryState('loading');
    setDiscoveryError(null);
    setVaultMissingInDrive(false);

    try {
      const [userSettings, localCache] = await Promise.all([
        getUserSettings(activeUser.uid),
        getCachedVaultRecord(activeUser.uid),
      ]);
      setSettings({
        authGraceSeconds: userSettings.authGraceSeconds,
        idleLockSeconds: userSettings.idleLockSeconds,
      });

      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      if (!online) {
        if (localCache) {
          setDriveFileIdHint(localCache.driveFileId);
          setDiscoveryState('ready-to-unlock');
        } else {
          setDiscoveryError('You are offline and no local vault cache exists on this device yet.');
          setDiscoveryState('ready-to-unlock');
        }
        return;
      }

      const token = await getDriveAccessToken(activeUser.email ?? undefined);
      const found = await findVaultFile(token);

      if (found) {
        setDriveFileIdHint(found.id);
        setDiscoveryState('ready-to-unlock');
        return;
      }

      if (activeDoc.vaultInitialized || localCache) {
        setVaultMissingInDrive(true);
      }
      setDriveFileIdHint(null);
      setDiscoveryState('needs-onboarding');
    } catch (err) {
      const localCache = await getCachedVaultRecord(activeUser.uid);
      if (localCache) {
        setDriveFileIdHint(localCache.driveFileId);
        setDiscoveryState('ready-to-unlock');
      } else {
        setDiscoveryError(err instanceof Error ? err.message : 'Failed to check Google Drive.');
        setDiscoveryState('ready-to-unlock');
      }
    }
  }, [setSettings, setVaultMissingInDrive]);

  useEffect(() => {
    const unsub = subscribeAuthState(async (firebaseUser) => {
      if (!firebaseUser) {
        lockVault();
        setSession(null, null);
        setAuthBootstrapped(true);
        return;
      }

      try {
        let docData = await fetchUserDoc(firebaseUser.uid);
        if (!docData) {
          docData = await upsertUserDoc(firebaseUser);
        }
        setSession(firebaseUser, docData);
        setAuthBootstrapped(true);
        if (docData.status === 'active') {
          await discoverVault();
        }
      } catch {
        setSession(firebaseUser, null);
        setAuthBootstrapped(true);
      }
    });
    return unsub;
  }, [discoverVault, lockVault, setSession]);

  // Wipe decrypted vault when the page is actually closed/unloaded.
  useEffect(() => {
    if (!vault) return;

    const handlePageHide = () => {
      lockVault();
    };

    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [vault, lockVault]);

  // Fixed-duration auto-lock timer (clamped 10s–600s, default 60s).
  // Also checks expiry on visibilitychange in case the browser throttled timers while tabbed away.
  useEffect(() => {
    if (!vault) return;

    const durationMs = Math.min(600, Math.max(10, settings.idleLockSeconds || 60)) * 1000;
    const lockAt = Date.now() + durationMs;
    const timer = window.setTimeout(() => lockVault(), durationMs);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() >= lockAt) {
        lockVault();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [vault, settings.idleLockSeconds, lockVault]);

  const handleManualSync = useCallback(async () => {
    if (!user || !masterKey || !driveFileId) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncMeta({
        syncStatus: 'offline',
        syncError: 'You are offline. Connect to the internet to sync.',
      });
      return;
    }

    setSyncMeta({ syncStatus: 'syncing', syncError: null });
    try {
      const token = await getDriveAccessToken(user.email ?? undefined);
      const [{ envelope: rawEnvelope, meta }, localCache] = await Promise.all([
        downloadVaultEnvelope(token, driveFileId),
        getCachedVaultRecord(user.uid),
      ]);

      const parsed = VaultEnvelopeSchema.safeParse(rawEnvelope);
      if (!parsed.success) {
        throw new Error('Remote vault envelope is invalid.');
      }

      const decrypted = await decryptVault(parsed.data, masterKey);
      const tamper = detectExternalModification(localCache, parsed.data, {
        headRevisionId: meta.headRevisionId,
      });

      if (tamper.modifiedExternally) {
        setPendingTamperLoad({
          envelope: parsed.data,
          meta,
          reason: tamper.reason ?? 'external_change',
          vault: decrypted,
        });
        setSyncMeta({ syncStatus: 'idle' });
        return;
      }

      const now = new Date().toISOString();
      await saveCachedVaultRecord({
        uid: user.uid,
        envelope: parsed.data,
        driveFileId,
        lastKnownRevision: parsed.data.revision,
        lastKnownHmac: parsed.data.hmac,
        lastKnownDriveHeadRevisionId: meta.headRevisionId,
        lastSyncedAt: now,
      });

      setUnlockedVault({
        vault: decrypted,
        masterKey,
        driveFileId,
        envelopeRevision: parsed.data.revision,
        lastSyncedAt: now,
        syncStatus: 'synced',
      });
    } catch (err) {
      setSyncMeta({
        syncStatus: 'error',
        syncError: err instanceof Error ? err.message : 'Manual sync failed.',
      });
    }
  }, [user, masterKey, driveFileId, setSyncMeta, setPendingTamperLoad, setUnlockedVault]);

  if (!authBootstrapped) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        Loading PassPocket…
      </main>
    );
  }

  if (!user || !userDoc || userDoc.status === 'suspended') {
    return <LoginPage onSignedIn={discoverVault} />;
  }

  if (!vault || !masterKey) {
    if (discoveryState === 'loading') {
      return (
        <main className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
          Checking your Google Drive vault…
        </main>
      );
    }

    if (discoveryState === 'needs-onboarding') {
      return <OnboardingPage onRecheckDrive={discoverVault} />;
    }

    return (
      <>
        {discoveryError && (
          <div className="bg-amber-500/15 px-4 py-2 text-center text-xs text-amber-200">
            {discoveryError}
          </div>
        )}
        <UnlockPage driveFileIdHint={driveFileIdHint} />
      </>
    );
  }

  return (
    <>
      <TamperWarningModal masterKey={masterKey} />
      {route === 'dashboard' && <DashboardPage onManualSync={handleManualSync} />}
      {route === 'templates' && <TemplatesPage onManualSync={handleManualSync} />}
      {route === 'passwords' && <PasswordsPage onManualSync={handleManualSync} />}
      {route === 'ids' && <IdsPage onManualSync={handleManualSync} />}
      {route === 'settings' && <SettingsPage onManualSync={handleManualSync} />}
      {route === 'admin' && <AdminPage onManualSync={handleManualSync} />}
    </>
  );
}

export default App;
