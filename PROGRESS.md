# KeyJar — Project Progress & Resume Guide

> **Last Updated:** 2026-12-25 17:18 IST  
> **Architecture Spec:** `srd.md`  
> **Repo:** `https://github.com/rajkumarpandit/key_jar.git` (`main`)

---

## Current Status Summary

| Phase | Status | Notes |
| :--- | :--- | :--- |
| **Phase 0 — Firebase, Firestore & Repo Setup** | **Done** | Project `keyjar-62654`, named Firestore DB `keyjar`, Google Auth, Drive API, OAuth Web client, `.env.local` all verified. |
| **Phase 1 — Scaffold & Core Crypto** | **Done** | React 19 + TS + Vite 6 + Tailwind v4 + `vite-plugin-pwa`, Zod vault schemas, `keyGenerator.ts`, `vaultCrypto.ts`, 9/9 unit tests passing, production build passing. |
| **Phase 2 — Auth, Firestore Admin & Drive Sync** | **Done** | `src/config/firebase.ts`, `src/types/user.ts`, `authService.ts`, `driveService.ts`, `localDb.ts`, `tamperDetection.ts`, `adminService.ts`, 17/17 unit tests passing, production build passing. |
| **Phase 3 — Onboarding, Biometric Gate & 3 Core Pages** | **Done** | `webauthn.ts`, `useVaultStore.ts`, `MaskedField`, `AuthGate`, `RecoveryKeyCard`, `TamperWarningModal`, `Layout`, and all 9 pages (`Login`, `Onboarding`, `Unlock`, `Dashboard`, `Templates`, `Passwords`, `Ids`, `Settings`, `Admin`) + `App.tsx` auto-lock lifecycle. |
| **Phase 4 — Hardening & Firebase Hosting Deploy** | **Next** | Live CSP verification, mobile browser testing, `firebase deploy`. |
| **Phase 5 — Native Android App (Capacitor)** | Later | `FLAG_SECURE`, Keystore, `BiometricPrompt`, `.aab`. |

---

## Key Environment & Configuration Facts (Important!)

1. **Firebase Project & Named Firestore Database:**
   - Project ID: `keyjar-62654` (Blaze / pay-as-you-go plan)
   - **Named Firestore Database:** **`keyjar`** (NOT `(default)`!)
   - Therefore, in `src/config/firebase.ts`, Firestore **must** be initialized as:
     `getFirestore(app, import.meta.env.VITE_FIREBASE_FIRESTORE_DB_ID || 'keyjar')`
   - `firebase.json` is already configured with `"firestore": [{ "database": "keyjar", ... }]`.
   - `.firebaserc` points `"default"` to `"keyjar-62654"`.
   - `.env.local` (gitignored) has all 9 required `VITE_*` variables populated and verified.
   - `firestore.rules` was published in Firebase Console and verified live (`HTTP 403 PERMISSION_DENIED` on unauthenticated read).

2. **Windows Local Environment Quirks:**
   - **PowerShell script policy:** `npm.ps1` / `npx.ps1` are blocked by execution policy — always run **`npm.cmd`** and **`npx.cmd`** in PowerShell.
   - **Windows Application Control:** Blocks unsigned native `.node` addons (e.g., `@rollup/rollup-win32-x64-msvc`).
     - Solved in `package.json`: `"rollup": "npm:@rollup/wasm-node@^4.34.0"` with `"overrides": { "rollup": "$rollup" }`.
     - Unit tests use Node 26's built-in **`node --test`** (`npm.cmd run test`) instead of Vitest so there is zero native `.node` dependency.
   - **Node version:** `v26.15.1` (`npm 11.21.3`).

3. **Security Hygiene Reminder:**
   - `client_secret.json` (if still in root) is gitignored by `.gitignore` (`client_secret*.json`). KeyJar is a browser-only PWA and does not use `client_secret` — safe to delete `client_secret.json` anytime since `VITE_GOOGLE_OAUTH_CLIENT_ID` is already in `.env.local`.

---

## Files Created So Far

### Root / Config
- `srd.md` — full finalized architecture & requirements
- `.gitignore` — ignores `node_modules/`, `dist/`, `*.tsbuildinfo`, `.env*` (keeps `.env.example`), `client_secret*.json`, `*service-account*.json`, `*.keyjar`, `keyjar-recovery*.txt`
- `.env.example` — environment template (9 keys including `VITE_FIREBASE_FIRESTORE_DB_ID=keyjar`)
- `.firebaserc` — default project `keyjar-62654`
- `firebase.json` — Firestore (`database: "keyjar"`), Hosting (`dist/`, SPA rewrite, CSP & security headers)
- `firestore.rules` — `keyjar_users` owner + active-admin rules
- `firestore.indexes.json` — empty default indexes
- `package.json` / `package-lock.json`
- `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`
- `vite.config.ts` — React + Tailwind CSS v4 + `vite-plugin-pwa`
- `index.html`, `public/icon.svg`

### Application & Crypto (`src/`)
- `src/index.css`, `src/main.tsx`, `src/App.tsx` (minimal Phase 1 shell)
- `src/types/vault.ts` — Zod schemas & TS types (`TemplateEntry`, `PasswordEntry`, `IdEntry`, `KeyJarVault`, `VaultEnvelope`)
- `src/crypto/keyGenerator.ts` — `generateMasterKey()`, `isValidMasterKey()`, `extractKeyMaterial()` (`kjar_` + 45 unbiased Base58 chars = 50 chars, ~263.6 bits entropy)
- `src/crypto/vaultCrypto.ts` — `createEmptyVault()`, `encryptVault()`, `decryptVault()`, `buildCanonicalMacInput()`, `VaultCryptoError` (`HKDF-SHA256` + `AES-256-GCM` + `HMAC-SHA256`)
- `src/crypto/keyGenerator.test.ts` — 3 unit tests (all passing)
- `src/crypto/vaultCrypto.test.ts` — 6 unit tests (all passing)

---

## Latest Verification Run (2026-12-20)
- `npm.cmd run test` → **9/9 passing**
- `npm.cmd run build` (`tsc -b && vite build`) → **passing** (`dist/sw.js`, `dist/workbox-9c191d2f.js`, `dist/manifest.webmanifest` generated)

---

## Landing Page, Terms & Mobile Pass (2026-12-26)

- Added landing page, `/signin` and `/signup`, Terms popup with acceptance record, and owner bottom bar.
- Biometric and PIN can now both be enabled; unlock screens show all methods.
- Mobile: Back button handling, safe areas, 44px touch targets, 16px inputs, PNG/maskable icons.
- **Not yet deployed.** Deploy `firestore:rules` with hosting, otherwise Terms acceptance is not saved for existing accounts.
- **Before the Android app:** Google popup sign-in and WebAuthn PRF need native replacements in a Capacitor WebView; printing/downloading the recovery key needs native handling; Play Store requires account deletion.
- **Open:** offline app launch with a signed-in user falls back to the sign-in page; Device PIN has no attempt limit.
- Added Cards/Table view, dedicated add/edit screens and a Drive storage note to the three managers; added Delete Account (needs the current `firestore.rules`).
- **Open:** deleting and re-registering restarts the free period (accepted for now). Offering "restore old vault or start fresh" on sign-up is undecided; today an existing vault file is opened with its Master Key.

---

## Tomorrow's Starting Point — Phase 2

1. *(Optional)* Commit & push Phase 1 files to GitHub:
   ```powershell
   git add .
   git commit -m "feat: Phase 1 Vite PWA scaffold and core vault crypto"
   git push
   ```
2. Build Phase 2 modules per `srd.md` Sections 4.1, 4.8, 5.3, 6, 7, 8:
   - `src/config/firebase.ts` — Firebase App, Auth (`GoogleAuthProvider` with `https://www.googleapis.com/auth/drive.file`), Firestore (`getFirestore(app, 'keyjar')`).
   - `src/types/user.ts` — `KeyJarUserDoc` interface & status/role types.
   - `src/services/authService.ts` — Google Sign-In, GIS (`google.accounts.oauth2.initTokenClient`) token refresh, `keyjar_users/{uid}` upsert + suspension check.
   - `src/services/driveService.ts` — Google Drive REST API v3 (`KeyJar Vault/vault.keyjar` lookup, folder/file creation, multipart upload/update, media download, `headRevisionId` metadata).
   - `src/services/localDb.ts` — IndexedDB (`idb`) encrypted envelope cache, wrapped key handle, and tamper-detection snapshot (`lastKnownRevision`, `lastKnownHmac`, `lastKnownDriveHeadRevisionId`).
   - `src/services/adminService.ts` — `keyjar_users` listing & `status` toggle (`active` ↔ `suspended`) for admins.

> **Resume Prompt for Next Session:**  
> *"Read `PROGRESS.md` and `srd.md`. Let's commit Phase 1 if needed and start Phase 2 (Firebase config, Auth, Firestore admin, Drive sync, and IndexedDB local cache)."*
