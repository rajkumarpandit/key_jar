import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  APP_VERSION,
  GOOGLE_DRIVE_SCOPE,
  GOOGLE_OAUTH_CLIENT_ID,
  auth,
  db,
  googleProvider,
} from '../config/firebase.ts';
import type { KeyJarUserDoc } from '../types/user.ts';

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string; hint?: string }) => void;
}

interface GisWindow {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          hint?: string;
          prompt?: string;
          callback: (response: GisTokenResponse) => void;
          error_callback?: (error: { type?: string; message?: string }) => void;
        }) => GisTokenClient;
      };
    };
  };
}

const USERS_COLLECTION = 'keyjar_users';
const TOKEN_SAFETY_MARGIN_MS = 120_000;
const DEFAULT_OAUTH_TTL_MS = 55 * 60 * 1000;
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;
let gisScriptPromise: Promise<void> | null = null;

export interface SignInResult {
  user: User;
  userDoc: KeyJarUserDoc;
  suspended: boolean;
}

export function clearCachedDriveToken(): void {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
}

function setCachedDriveToken(token: string, expiresInSeconds?: number): void {
  cachedAccessToken = token;
  const ttlMs = expiresInSeconds
    ? Math.max(60_000, expiresInSeconds * 1000 - TOKEN_SAFETY_MARGIN_MS)
    : DEFAULT_OAUTH_TTL_MS;
  cachedTokenExpiresAt = Date.now() + ttlMs;
}

function loadGisScript(): Promise<void> {
  const win = window as unknown as GisWindow;
  if (win.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisScriptPromise) {
    return gisScriptPromise;
  }

  gisScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`,
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Google Identity Services script.')),
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisScriptPromise = null;
      reject(new Error('Failed to load Google Identity Services script.'));
    };
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}

/**
 * Fetches `keyjar_users/{uid}` from Firestore, or returns null if not found.
 */
export async function fetchUserDoc(uid: string): Promise<KeyJarUserDoc | null> {
  const snap = await getDoc(doc(db, USERS_COLLECTION, uid));
  if (!snap.exists()) {
    return null;
  }
  return snap.data() as KeyJarUserDoc;
}

/**
 * Creates or updates `keyjar_users/{uid}` respecting Firestore security rules.
 */
export async function upsertUserDoc(user: User): Promise<KeyJarUserDoc> {
  const userRef = doc(db, USERS_COLLECTION, user.uid);
  const existing = await getDoc(userRef);

  const displayName = user.displayName || user.email || 'KeyJar User';
  const photoURL = user.photoURL || undefined;

  if (!existing.exists()) {
    const newDocPayload = {
      uid: user.uid,
      email: user.email ?? '',
      displayName,
      ...(photoURL ? { photoURL } : {}),
      status: 'active',
      role: 'user',
      vaultInitialized: false,
      appVersion: APP_VERSION,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    };
    await setDoc(userRef, newDocPayload);
  } else {
    const updatePayload = {
      displayName,
      ...(photoURL ? { photoURL } : {}),
      lastLoginAt: serverTimestamp(),
      appVersion: APP_VERSION,
    };
    await updateDoc(userRef, updatePayload);
  }

  const refreshed = await getDoc(userRef);
  if (!refreshed.exists()) {
    throw new Error('Failed to read user profile after sign-in.');
  }
  return refreshed.data() as KeyJarUserDoc;
}

/**
 * Signs in with Google, caches the Drive OAuth access token in memory,
 * upserts `keyjar_users/{uid}`, and returns suspension status.
 */
export async function signInWithGoogle(): Promise<SignInResult> {
  const credentialResult = await signInWithPopup(auth, googleProvider);
  const oauthCredential = GoogleAuthProvider.credentialFromResult(credentialResult);

  if (oauthCredential?.accessToken) {
    setCachedDriveToken(oauthCredential.accessToken);
  }

  const userDoc = await upsertUserDoc(credentialResult.user);
  return {
    user: credentialResult.user,
    userDoc,
    suspended: userDoc.status === 'suspended',
  };
}

/**
 * Marks `vaultInitialized: true` on `keyjar_users/{uid}` after first vault creation.
 */
export async function markVaultInitialized(uid: string): Promise<void> {
  await updateDoc(doc(db, USERS_COLLECTION, uid), {
    vaultInitialized: true,
    appVersion: APP_VERSION,
  });
}

/**
 * Returns a valid Google Drive OAuth access token from memory,
 * or refreshes it via Google Identity Services (GIS) when expired/absent.
 */
export async function getDriveAccessToken(emailHint?: string): Promise<string> {
  if (cachedAccessToken && Date.now() < cachedTokenExpiresAt) {
    return cachedAccessToken;
  }

  if (!GOOGLE_OAUTH_CLIENT_ID) {
    throw new Error('Missing VITE_GOOGLE_OAUTH_CLIENT_ID configuration.');
  }

  await loadGisScript();
  const win = window as unknown as GisWindow;
  const oauth2 = win.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services OAuth2 client is unavailable.');
  }

  return new Promise<string>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: GOOGLE_OAUTH_CLIENT_ID,
      scope: GOOGLE_DRIVE_SCOPE,
      hint: emailHint,
      prompt: '',
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description || resp.error || 'Failed to acquire Google Drive access token.',
            ),
          );
          return;
        }
        setCachedDriveToken(resp.access_token, resp.expires_in);
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || 'Google Drive token request was cancelled.'));
      },
    });

    tokenClient.requestAccessToken({ prompt: '', hint: emailHint });
  });
}

export async function signOutKeyJar(): Promise<void> {
  clearCachedDriveToken();
  await signOut(auth);
}

export function subscribeAuthState(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}
