# KeyJar — Software Requirements Document (SRD)

> **Status:** Pre-development / Architecture Finalized  
> **App Name:** **KeyJar** *(formerly working folder name `my_ekeys` — folder is being renamed to `KeyJar`)*  
> **Last Updated:** 2026-12-20  
> **Next Immediate Step (Next Session):** Complete **Firebase + Google Cloud setup** (Section 9) before writing application code.

---

## 1. Product Vision & Core Principles

**KeyJar** is a zero-knowledge, user-controlled mobile-first password and ID manager delivered first as a **Progressive Web App (PWA)** hosted on **Firebase Hosting**, and designed to be wrapped into a **native Android app (via Capacitor)** later with minimal rework.

### Core Principles
1. **Zero-knowledge storage:** Passwords, password templates, IDs, and Master Encryption Keys **never** touch any developer-controlled server or database (including Firestore).
2. **Complete user ownership:** All encrypted user secrets live in a single visible file inside the **user's own Google Drive** (`KeyJar Vault/vault.keyjar`). The user can inspect, back up, or delete that file at any time.
3. **Strong client-side encryption:** All encryption, decryption, key derivation, and tamper verification happen strictly inside the user's browser/device using audited standard primitives (`Web Crypto API`).
4. **Anti-shoulder-surfing UX:** Sensitive fields stay masked by default, reveal for **3 seconds** on tap, then auto-mask again. Copying is discouraged/blocked in the UI so users type manually.
5. **Minimal app administration:** Firebase Auth + Firestore are used **only** for Google Sign-In and app-level user administration (active/suspended status, role, login tracking)—never for vault data.
6. **Zero backend hosting cost:** Static hosting on Firebase Hosting + direct browser-to-Google Drive API calls (`drive.file` non-sensitive scope).

### Unique Differentiators
- **User-owned visible Drive vault** (WhatsApp-style encrypted backup, except visible and deletable by the user, with no subscription).
- **Password Template / Obfuscation layer** (reusable pseudo-names and rotation hints such as `monyy_key` for monthly/quarterly password rotations).
- **Dedicated ID Manager** (PAN, Aadhaar, Passport, Driving License, Bank Account, etc.).
- **Strict 3-second auto-masking + anti-copy display discipline.**

---

## 2. Decisions Log (Research & Trade-offs Already Settled)

This section prevents re-litigating decisions already made during the research phase.

| Topic | Decision | Rationale |
| :--- | :--- | :--- |
| **App Name** | **KeyJar** | Memorable, trustworthy, brandable for web & Play Store. |
| **Reuse Bitwarden Repo?** | **No — build from scratch** | Official repos (`bitwarden/clients` Angular/Electron, `bitwarden/server` C#/.NET/SQL, `bitwarden/android` & `ios` native Kotlin/Swift, `bitwarden/sdk-internal` Rust; `bitwarden/mobile` archived May 2025) are heavily coupled to Bitwarden's sync API/backend and use GPLv3/AGPLv3 copyleft licenses. Only borrow security *concepts*, not code. |
| **Storage Backend** | **Single encrypted JSON vault file on Google Drive** (`vault.keyjar`) | Better than Google Sheets (no 50,000-char cell limit, no formula injection/`RAW` quirks, no accidental single-cell edits by user, hides entry count & individual field lengths, cleaner HMAC integrity). Better than SQLite WASM (tiny <250 KB JSON vault avoids megabytes of WASM overhead and migration complexity). |
| **Google OAuth Scope** | **`https://www.googleapis.com/auth/drive.file` only** | Classified as **non-sensitive** by Google. Allows full read/write to files created by KeyJar without triggering sensitive/restricted OAuth audit hurdles (`spreadsheets` is sensitive; `drive` is restricted). |
| **Local Arbitrary File Path?** | **No (use Google Drive + IndexedDB)** | Android Chrome supports File System Access API (but re-prompts permission after reloads). **iOS Safari does not support native file pickers at all**—only sandboxed storage (`IndexedDB` / OPFS). |
| **Key Model** | **One Master Encryption Key (`kjar_...`)** | Symmetric `AES-256-GCM` uses one key for encrypt & decrypt (with a fresh random 12-byte IV per save). Creating a new key per password would be unusable and prone to data loss. |
| **Master Key Format** | **OpenAI-style prefixed token (`kjar_` + Base58)** | ~256+ bits of true entropy via `crypto.getRandomValues()` (~50 chars total). Avoids look-alike chars (`0/O`, `1/l/I`). Preferred over UUID v4 (only 122 bits entropy). |
| **Authentication Gate** | **WebAuthn (Face ID / Fingerprint / Mobile PIN)** | Built-in, free, offline-capable, zero-server. Better than SMS OTP. |
| **Mobile SMS OTP?** | **Rejected for MVP** | Requires backend/gateway (Firebase Phone Auth requires **Blaze billing plan**, only **10 free SMS/day**, then ~\$0.01–\$0.07/SMS in India; custom Indian SMS gateways also require **TRAI DLT registration**), vulnerable to SIM swap, and cannot decrypt a zero-knowledge vault without a server holding keys. |
| **Backend Server (Flask / Node.js)** | **None needed for vault** | No custom API server. All encryption & Drive API calls happen client-side. |
| **Firebase Products Used** | **Hosting + Auth (Google) + Firestore (admin only)** | Hosting serves static PWA over HTTPS with strict CSP. Auth handles Google Sign-In. Firestore stores only `keyjar_users` admin metadata. No Cloud Storage or Cloud Functions needed for MVP. |
| **Frontend vs Flutter Web / Next.js** | **React 19 + TypeScript + Vite PWA** | Lighter, faster mobile browser bundle and cleaner browser API access than Flutter Web; Next.js SSR provides zero benefit for a client-only static app. |
| **Future Android App Path** | **Capacitor wrapper** | Wraps the exact same `dist/` web build into an Android `.apk`/`.aab`, unlocking native `FLAG_SECURE` (screenshot blocking), native Android Keystore, and native `BiometricPrompt`. |

---

## 3. Tech Stack

| Layer | Technology | Notes |
| :--- | :--- | :--- |
| **Language** | **TypeScript** | Strict typing for crypto helpers, vault schemas, and Firestore models. |
| **Frontend Framework** | **React 19 + Vite** | Fast mobile-first SPA/PWA build. |
| **Styling & UI** | **Tailwind CSS + Radix UI / shadcn/ui** | Clean, accessible mobile-first UI, drawers, confirmation dialogs, masked field controls. |
| **PWA** | **`vite-plugin-pwa` (Workbox)** | Installable "Add to Home Screen", offline app shell caching. |
| **State Management** | **Zustand** | Holds decrypted vault **only in memory**; wiped immediately on lock/idle/tab background. |
| **Schema Validation** | **Zod** | Validates decrypted vault JSON, form inputs, and Drive envelope before encrypt/after decrypt. |
| **Cryptography** | **Native Web Crypto API** (`crypto.subtle`) | `AES-256-GCM`, `HKDF-SHA256`, `HMAC-SHA256`, `crypto.getRandomValues()`. Zero heavy crypto bundle bloat. *(Add `hash-wasm` later only if user-typed weaker passphrases with Argon2id are ever allowed.)* |
| **Biometric / PIN Gate** | **WebAuthn API** (with PRF extension) | Unlocks locally wrapped Master Key using Face ID / Fingerprint / Device PIN (supported in Android Chrome via Google Password Manager and iOS 18+ Safari via iCloud Keychain). |
| **Local Device Storage** | **IndexedDB** (via `idb`) | Stores encrypted offline cache, wrapped key handle (if PRF used), Drive `fileId`, and last-known `revision` / `hmac` / `headRevisionId` for tamper detection. |
| **QR Code** | Lightweight QR generator (e.g., `qrcode.react`) + optional QR scanner for import | Allows printing/saving Master Key as a scannable Recovery Card. |
| **Cloud Auth** | **Firebase Auth (`GoogleAuthProvider`)** | Requests `https://www.googleapis.com/auth/drive.file` scope. |
| **Cloud Storage (Vault)** | **Google Drive REST API v3** | Direct client-side calls (`multipart` upload / `media` download) to `KeyJar Vault/vault.keyjar`. |
| **Admin Database** | **Cloud Firestore** | Collection: `keyjar_users` (app administration **only** — zero secrets). |
| **Hosting** | **Firebase Hosting** | HTTPS mandatory for Web Crypto & WebAuthn; strict CSP headers in `firebase.json`. |
| **Phase 2 (Android)** | **Capacitor** | Wraps built `dist/` into native Android app with `FLAG_SECURE`, Keystore, `BiometricPrompt`. |

---

## 4. Functional Requirements

### 4.0 Public Pages, Terms & Navigation
- `/` is the landing page with **Sign up** and **Sign in**; `/signup` and `/signin` share the Google sign-in screen. Signed-in users skip straight to unlock.
- **Sign up** enables *Continue with Google* only after the user opens the Terms popup and taps **I Agree**. **Sign in** shows no Terms link, but a first-time account is still shown the Terms before its profile is created.
- Acceptance is stored as `termsVersion` / `termsAcceptedAt` on `keyjar_users/{uid}`. Terms text lives in `src/content/terms.ts`.
- The Back button (Android / browser) closes the open form, dialog or section before leaving the app (`src/services/navigation.ts`).

### 4.1 Authentication & Onboarding
- **Login method:** Google Sign-In **only** (no email/password, no phone OTP).
- On sign-in:
  1. Firebase Auth authenticates user and requests Google Drive `drive.file` scope.
  2. App creates or updates `keyjar_users/{uid}` in Firestore (`lastLoginAt`, `appVersion`; default `status: "active"`, `role: "user"` on first sign-in).
  3. **Suspension check:** If `status === "suspended"`, immediately block app access with a clear message (*"Your access to KeyJar has been suspended by the administrator. Your encrypted vault file remains safe in your Google Drive."*).
  4. **Existing vault check:** Search user's Drive (within `drive.file` scope) for `KeyJar Vault/vault.keyjar`:
     - **If new user / no vault found:** Launch **First-Time Vault Setup** (generate Master Key `kjar_...`, save/backup flow, confirmation gate, create empty encrypted `vault.keyjar` in Drive, optionally enroll WebAuthn biometric lock).
     - **If existing vault found:** If local device already has the wrapped key, prompt WebAuthn biometric/PIN unlock. If new device / cleared browser storage, prompt user to **paste or scan/upload their Master Key (`kjar_...`)** to decrypt the existing vault.
     - **If vault previously existed (known in Firestore `vaultInitialized: true` or local IndexedDB) but file is missing from Drive:** Inform the user clearly (mention Google Drive Trash keeps deleted files for 30 days) and offer options to re-check Drive, restore from Trash, or intentionally create a brand-new vault with a new key.

### 4.2 Master Key Setup & Backup UX
- Generate **one Master Encryption Key** automatically using `crypto.getRandomValues()` with Base58 alphabet (no `0`, `O`, `1`, `l`, `I`), prefixed with `kjar_`, total ~50 characters (for example, `kjar_<generated-master-key>`, ~256+ bits entropy). Never commit a real generated value.
- Provide **backup options** on setup screen (shown clearly only during setup):
  1. **One-click Copy** (explicitly allowed during onboarding only).
  2. **Download Recovery File** (`keyjar-recovery.txt` containing the key, creation timestamp, and short warning).
  3. **Printable Recovery Card / QR Code** (so users can scan instead of typing 50 chars on a new device).
- **Mandatory Security Warning (displayed clearly):**
  > *"Do NOT save your Master Key inside Google Keep, Google Drive, or Gmail if they use the same Google account as your KeyJar vault. If that Google account is compromised, an attacker would get both your locked vault and your key. Store it offline (printed paper / separate secure place)."*
- **Mandatory Confirmation Gate:** Before advancing to the Dashboard, user must:
  1. Tick *"I understand that KeyJar cannot recover my Master Key if I lose it, and I have saved it safely."*
  2. Enter the **last 6 characters** of the generated key to verify they actually saved it.
- **Optional Local Biometric Wrap:** Offer to lock the Master Key locally using **WebAuthn (Face ID / Fingerprint / Mobile PIN)** so daily use doesn't require re-pasting the key. *(Always retain fallback: paste/scan `kjar_...` key.)*

### 4.3 Dashboard (Landing Page)
- Clean mobile-first landing screen showing:
  - Vault status indicator (Synced / Offline Cache / Sync Error / Last synced timestamp).
  - **3 primary navigation cards/menu items**, in this order:
    1. **Password Manager**
    2. **ID Manager**
    3. **Password Templates**
  - Each of the three has a Cards (default) / Table view, a dedicated add/edit screen, and a note that records live in the user's Google Drive, not the app database.
  - **Delete Account** (bottom of Dashboard): removes the `keyjar_users` document, the Firebase Auth user and this device's cache. The Drive vault file is left untouched and can be reopened with the Master Key after signing up again. Suspended users cannot delete their record.
  - Quick actions: Manual Sync button, Lock Vault button, Settings (Biometric setup, Re-export Recovery Key prompt, Drive Vault info), and **Admin Panel** menu item (visible **only** when `role === "admin"`).
- **Page-Entry Auth Gate:**
  - Opening any of the 3 pages requires **Face ID / Fingerprint / Mobile PIN** authentication (via WebAuthn).
  - Include a configurable short **grace window** (default: e.g., **30 seconds** or strict **every entry** toggle in Settings) to avoid frustration when rapidly switching pages while still protecting access.
  - Leaving the browser tab / minimizing / locking the phone (`visibilitychange`, `pagehide`) immediately clears decrypted state from memory and forces re-authentication.

### 4.4 Page 1 — Password Template / Password Obfuscation
Purpose: Define reusable pseudo-names or mnemonic rotation patterns (e.g., `my_generic` → `123`, or `monyy_key` with blank password so the user mentally appends month + year + `key` for services requiring monthly/quarterly rotation).

| Field | Key | Type | Required | Sensitive / Masked | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ID | `id` | UUID string | Auto | No | Immutable identifier |
| Pseudo Name | `pseudoName` | string | Yes | No | Unique friendly label (e.g., `my_generic`, `monyy_key`) |
| Password / Hint Value | `password` | string | **No** (optional) | **Yes** | Blank allowed for pure pattern hints |
| Updated At | `updatedAt` | ISO string | Auto | No | Last edit timestamp |

- *UX note:* Show a gentle inline tip reminding users that using pure pattern hints (like `monyy_key`) is stronger than reusing one static literal password across many sites.

### 4.5 Page 2 — Password Manager
Purpose: Store service credentials, referencing either a raw password or a pseudo-name from Page 1.

| Field | Key | Type | Required | Sensitive / Masked | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ID | `id` | UUID string | Auto | No | Immutable identifier |
| Service / App | `serviceApp` | string | Yes | No | Searchable label |
| Key / Username | `keyUsername` | string | Yes | **Yes** | Masked; 3s unmask button |
| Password | `password` | string | Yes | **Yes** | Raw password or pseudo-name; 3s unmask button |
| Linked Email | `linkedEmail` | string | No | No | |
| Date Created | `dateCreated` | date (`YYYY-MM-DD`) | No | No | |
| Expiry Date | `expiryDate` | date (`YYYY-MM-DD`) | No | No | Useful for highlighting expiring passwords |
| Linked Phone | `linkedPhone` | string | No | No | |
| Linked URL | `linkedUrl` | URL string | No | No | |
| Remarks | `remarks` | text | No | No | |
| Updated At | `updatedAt` | ISO string | Auto | No | Last edit timestamp |

- Optional visual enhancement: If `password` matches a `pseudoName` in Page 1, show a subtle badge (e.g., *"Template match"*) without exposing the template value automatically.

### 4.6 Page 3 — ID Manager
Purpose: Store important identity and financial numbers in encrypted format (PAN, Aadhaar, Passport, Driving License, Bank Account, etc.).

| Field | Key | Type | Required | Sensitive / Masked | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ID | `id` | UUID string | Auto | No | Immutable identifier |
| Service Name | `serviceName` | string | Yes | No | e.g., PAN, Aadhaar, Passport, HDFC Account |
| ID Number | `idNumber` | string | Yes | **Yes** | Masked; 3s unmask button |
| Issue Date | `issueDate` | date (`YYYY-MM-DD`) | No | No | |
| Expiry Date | `expiryDate` | date (`YYYY-MM-DD`) | No | No | Highlight upcoming expiry |
| Updated At | `updatedAt` | ISO string | Auto | No | Last edit timestamp |

### 4.7 Sensitive Display, 3-Second Masking & Anti-Copy Rules
- **Which fields are masked:** **Only** `keyUsername`, `password` (Page 1 & Page 2), and `idNumber` (Page 3).
- **Default state:** Always masked (e.g., `••••••••••`).
- **Unmask toggle:** Small eye button beside each sensitive field only.
  - Clicking reveals the plaintext value for **exactly 3 seconds**, displays a subtle countdown bar/indicator, then **automatically re-masks**.
  - Only one field unmasked at a time (opening another field immediately re-masks the previous one).
  - Switching tabs / minimizing app / locking screen cancels the timer and masks immediately.
- **No copying allowed (in vault views):**
  - Apply CSS `user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;` on sensitive fields.
  - Block `copy`, `cut`, `contextmenu`, and drag events on sensitive elements.
  - Users read the unmasked value for 3 seconds and type manually.
  - *(Documented browser limitation: web browsers cannot fully prevent OS screenshots, cameras, or DevTools inspection. Full screenshot/screen-recording blocking will be added in Phase 2 via Android `FLAG_SECURE` inside Capacitor.)*
- **Search / CRUD:** All 3 pages support Add, Edit, Delete (with confirmation), and Search by non-sensitive label (`pseudoName`, `serviceApp`, `serviceName`).

### 4.8 Admin Module (App-Level User Control)
- Accessible only to users whose Firestore doc has `role === "admin"`.
- Features:
  - View list of registered users (`email`, `displayName`, `status`, `role`, `createdAt`, `lastLoginAt`, `appVersion`, `vaultInitialized`).
  - Suspend / Reactivate a user (`status: "suspended"` ↔ `"active"`).
  - Admin **never** has access to any user's Drive file, vault metadata, passwords, or keys.
  - Honest note: Suspending blocks *app access* only; the user still retains full ownership of their `vault.keyjar` file in Drive.

---

## 5. Cryptography & Security Design

### 5.1 Key Derivation (`HKDF-SHA256`)
Because the Master Key (`kjar_...`) is generated with **~256+ bits of true cryptographic randomness**:
1. Strip `kjar_` prefix and decode Base58/UTF-8 bytes as Initial Key Material (`IKM`).
2. Generate a random 32-byte `salt` stored in the vault envelope header.
3. Derive two **domain-separated** 256-bit keys using `HKDF-SHA256`:
   - `encKey` (`info = "keyjar-v1-enc"`) → used strictly for `AES-256-GCM`.
   - `macKey` (`info = "keyjar-v1-mac"`) → used strictly for `HMAC-SHA256`.

*(If a future version ever lets users invent weaker human-chosen passphrases, switch KDF to `Argon2id` via `hash-wasm`.)*

### 5.2 Encrypted Vault File Format (`KeyJar Vault/vault.keyjar`)

**Outer JSON Envelope (visible in Google Drive — unreadable ciphertext):**
```json
{
  "app": "keyjar",
  "formatVersion": 1,
  "revision": 12,
  "updatedAt": "2026-12-20T12:30:00.000Z",
  "kdf": {
    "type": "HKDF-SHA256",
    "salt": "<base64 32-byte random salt>"
  },
  "iv": "<base64 12-byte random IV>",
  "ciphertext": "<base64 AES-256-GCM ciphertext + 16-byte auth tag>",
  "hmac": "<base64 HMAC-SHA256 over canonical header + ciphertext>"
}
```
- **Canonical HMAC input string:**  
  `keyjar|${formatVersion}|${revision}|${updatedAt}|${kdf.type}|${kdf.salt}|${iv}|${ciphertext}`
- **On every save:**
  - Generate a **fresh random 12-byte `iv`** (never reuse an IV with the same key!).
  - Generate/keep random `salt` (fresh `salt` on every save is even cleaner since HKDF is instant).
  - Increment `revision` by 1.
  - Recompute `hmac` over the canonical string.
  - Upload to Drive and update local `IndexedDB` snapshot (`lastKnownRevision`, `lastKnownHmac`, `lastKnownDriveHeadRevisionId`).

**Decrypted Inner JSON Payload (in memory only):**
```ts
interface KeyJarVault {
  schemaVersion: 1;
  templates: Array<{
    id: string;
    pseudoName: string;
    password: string; // may be ""
    updatedAt: string;
  }>;
  passwords: Array<{
    id: string;
    serviceApp: string;
    keyUsername: string;
    password: string; // raw password or pseudoName
    linkedEmail?: string;
    dateCreated?: string;
    expiryDate?: string;
    linkedPhone?: string;
    linkedUrl?: string;
    remarks?: string;
    updatedAt: string;
  }>;
  ids: Array<{
    id: string;
    serviceName: string;
    idNumber: string;
    issueDate?: string;
    expiryDate?: string;
    updatedAt: string;
  }>;
}
```

### 5.3 Tamper Detection ("Modified Outside KeyJar" Warning)
Every time the app loads `vault.keyjar` from Google Drive, run **3 checks**:
1. **Envelope HMAC Check:** Recompute `HMAC-SHA256` with `macKey` and compare (constant-time) with `envelope.hmac`. If mismatch → file was altered externally (or wrong Master Key).
2. **AES-GCM Authentication Tag Check:** Decryption itself fails if *even one bit* of `ciphertext` or `iv` changed.
3. **Rollback / External Replace Check:** Compare `envelope.revision`, `envelope.hmac`, and Google Drive's `headRevisionId` / `modifiedTime` against the values last saved locally in `IndexedDB`.
   - If the vault decrypts cleanly **but** metadata/revision indicates an unexpected external replacement (e.g., an older revision was restored or another device wrote to it):
     - Display confirmation modal:  
       *"This vault file appears to have been modified outside this device/app. Do you want to load this version?"*
   - If HMAC or GCM fails completely → refuse automatic load, explain the file may be corrupted or the wrong Master Key was entered, and suggest restoring an earlier copy from **Google Drive Version History**.

### 5.4 Local Key Protection & In-Memory Hygiene
- **Primary mode (biometric supported):** Use **WebAuthn PRF extension** (Android Chrome / iOS 18+ Safari) to derive a local Key Encryption Key (KEK) from the user's Face ID / Fingerprint / PIN, wrap the Master Key with `AES-256-GCM`, and store **only the wrapped blob** in `IndexedDB`.
- **Fallback mode (devices without PRF support):** Do **not** store the raw Master Key in `localStorage`. Either prompt for the `kjar_...` key on session unlock, or let the user optionally set a local Device PIN (PBKDF2-wrapped in `IndexedDB` with high iteration count).
- **Multiple methods:** Biometric and Device PIN can both be enabled. Unlock and page-entry screens offer every enabled method, plus the Master Key.
- **Decrypted vault state:** Kept strictly in **Zustand memory** — never persisted to `localStorage`, `sessionStorage`, URL params, or console logs.
- **Auto-lock:** Clear decrypted Zustand state & reset unmask timers on: manual Lock button, idle timeout (default 2–5 min), `visibilitychange` (tab hidden), and `pagehide`.

### 5.5 Hosting Security Headers (`firebase.json`)
Configure strict HTTP headers on Firebase Hosting:
- Strong `Content-Security-Policy` (restrict `script-src`, `connect-src` strictly to Firebase Auth/Firestore, `https://www.googleapis.com`, and Google OAuth endpoints).
- `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`.

### 5.6 Key Recovery Warning (Future / Known Trade-off)
- Because KeyJar is genuinely zero-knowledge, **if the user loses all copies of their `kjar_...` Master Key, the vault is mathematically unrecoverable.**
- Recovery options beyond QR/file backup can be explored in v2 (e.g., passphrase-wrapped backup copy or Shamir split shares), keeping the zero-knowledge guarantee intact.

---

## 6. Google Drive Sync & OAuth Notes

- **Scope:** `https://www.googleapis.com/auth/drive.file` only.
- **Folder & File:** On first setup, create folder `KeyJar Vault` (`mimeType: application/vnd.google-apps.folder`) and file `vault.keyjar` (`mimeType: application/json`) inside it.
- **Important OAuth Token Expiration Detail:**
  - Firebase Auth's Google OAuth provider returns a Google access token that expires after **~1 hour** and is **not** silently refreshed by Firebase Web SDK.
  - Mitigation: Cache the access token + expiry timestamp in memory. When Drive sync is triggered after expiry, call Google Identity Services (`google.accounts.oauth2.initTokenClient`) with the same `drive.file` scope and `hint: user.email` to refresh the token smoothly with minimal friction.
- **Drive API v3 Endpoints Used:**
  - Find folder/file: `GET https://www.googleapis.com/drive/v3/files?q=...&fields=files(id,name,modifiedTime,headRevisionId,trashed)`
  - Create folder / upload file: `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`
  - Update existing vault file: `PATCH https://www.googleapis.com/upload/drive/v3/files/{fileId}?uploadType=multipart`
  - Download vault file: `GET https://www.googleapis.com/drive/v3/files/{fileId}?alt=media`
- **Offline cache:** Save the **encrypted** `vault.keyjar` envelope in `IndexedDB` so users can unlock and *read* their vault offline even with no internet. Queue/warn on edits when offline.

---

## 7. Firebase & Firestore Schema & Rules

### 7.1 Firestore Collection: `keyjar_users/{uid}`
*(App administration ONLY — strictly zero secrets, zero passwords, zero keys.)*

```ts
interface KeyJarUserDoc {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  status: "active" | "suspended";
  role: "user" | "admin";
  vaultInitialized: boolean;
  appVersion: string;
  createdAt: Timestamp;
  lastLoginAt: Timestamp;
}
```

### 7.2 Draft Firestore Security Rules (`firestore.rules`)
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isSignedIn() {
      return request.auth != null;
    }

    function isOwner(userId) {
      return isSignedIn() && request.auth.uid == userId;
    }

    function isAdmin() {
      return isSignedIn() &&
        get(/databases/$(database)/documents/keyjar_users/$(request.auth.uid)).data.role == "admin" &&
        get(/databases/$(database)/documents/keyjar_users/$(request.auth.uid)).data.status == "active";
    }

    match /keyjar_users/{userId} {
      // Users can read their own profile; admins can read all users
      allow read: if isOwner(userId) || isAdmin();

      // Users can create ONLY their own doc with locked defaults (cannot self-assign admin)
      allow create: if isOwner(userId)
        && request.resource.data.uid == userId
        && request.resource.data.role == "user"
        && request.resource.data.status == "active";

      // Users can only update harmless profile/activity fields; cannot touch role or status
      allow update: if (
        isOwner(userId)
        && request.resource.data.diff(resource.data).affectedKeys()
           .hasOnly(["displayName", "photoURL", "lastLoginAt", "appVersion", "vaultInitialized"])
      ) || isAdmin();

      // Prevent accidental client-side deletion (admin only if desired)
      allow delete: if isAdmin();
    }

    // Deny everything else by default
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```
*(Bootstrap the very first admin manually in the Firebase Console by changing your own `keyjar_users/{yourUid}` document's `role` field from `"user"` to `"admin"`.)*

### 7.3 Environment Variables (`.env.example`)
```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_GOOGLE_OAUTH_CLIENT_ID=
VITE_APP_VERSION=0.1.0
```
*(Note: Firebase web config values identify the app publicly—actual security is enforced by Firestore Security Rules, OAuth authorized origins, and client-side encryption.)*

---

## 8. Proposed Project Folder Structure

```text
KeyJar/
├── srd.md                        # This document
├── firebase.json                 # Hosting config, SPA rewrites, strict CSP headers
├── firestore.rules               # Admin/user isolation rules
├── .env.example                  # Firebase & Google OAuth client config template
├── index.html
├── package.json
├── vite.config.ts                # Includes vite-plugin-pwa
├── src/
│   ├── main.tsx
│   ├── App.tsx                   # Routing + Auth/Suspension/Lock guards
│   ├── config/
│   │   └── firebase.ts           # Firebase App, Auth, Firestore initialization
│   ├── types/
│   │   ├── vault.ts              # Zod schemas & TS types (templates, passwords, ids, envelope)
│   │   └── user.ts               # keyjar_users Firestore model
│   ├── crypto/
│   │   ├── keyGenerator.ts       # kjar_ Base58 256-bit generator + validation
│   │   ├── vaultCrypto.ts        # HKDF-SHA256, AES-256-GCM, HMAC-SHA256 encrypt/decrypt/verify
│   │   └── webauthn.ts           # WebAuthn registration/unlock + PRF key wrapping
│   ├── services/
│   │   ├── authService.ts        # Google Sign-In, GIS token refresh, Firestore user upsert
│   │   ├── driveService.ts       # Google Drive REST API v3 (folder, load, save, metadata)
│   │   ├── localDb.ts            # IndexedDB (idb) encrypted cache, wrapped key, revision tracker
│   │   └── adminService.ts       # Firestore keyjar_users listing & suspend/activate
│   ├── store/
│   │   └── useVaultStore.ts      # Zustand in-memory vault state (auto-wiped on lock/hide)
│   ├── components/
│   │   ├── MaskedField.tsx       # 3-second auto-mask + anti-copy + eye toggle
│   │   ├── AuthGate.tsx          # Face ID / Fingerprint / PIN gate per page
│   │   ├── TamperWarningModal.tsx
│   │   ├── RecoveryKeyCard.tsx   # Copy, Download .txt, QR code + Keep warning
│   │   └── Layout.tsx            # Mobile-first shell, sync indicator, lock button
│   └── pages/
│       ├── LoginPage.tsx
│       ├── OnboardingPage.tsx    # Generate Master Key, backup, last-6-char confirm
│       ├── UnlockPage.tsx        # WebAuthn unlock or paste/scan Master Key
│       ├── DashboardPage.tsx     # 3 main menu cards + status
│       ├── TemplatesPage.tsx     # Page 1: Password Templates / Obfuscation
│       ├── PasswordsPage.tsx     # Page 2: Password Manager
│       ├── IdsPage.tsx           # Page 3: ID Manager
│       ├── SettingsPage.tsx      # Biometric, grace window, vault info, manual sync
│       └── AdminPage.tsx         # keyjar_users admin panel (role === 'admin' only)
└── android/                      # Added later in Phase 2 via Capacitor
```

---

## 9. Step-by-Step Setup & Build Roadmap

### Phase 0 — Firebase & Google Cloud Setup *(DO THIS FIRST in Next Session)*
1. Create a new Firebase project named **KeyJar** (Spark free plan is completely sufficient).
2. Enable **Authentication → Sign-in method → Google**.
3. Enable **Cloud Firestore** (Production mode, region nearest to users e.g. `asia-south1` for India).
4. Enable **Firebase Hosting**.
5. Register a **Web App** in Firebase Project Settings and copy the config values into `.env.local`.
6. In **Google Cloud Console** (same project):
   - Enable **Google Drive API**.
   - Configure **OAuth Consent Screen** (External, add scope `https://www.googleapis.com/auth/drive.file`, add your test email(s) while in Testing mode).
   - Create / verify **OAuth 2.0 Client ID (Web application)** with Authorized JavaScript Origins: `http://localhost:5173`, `https://<project-id>.web.app`, and `https://<project-id>.firebaseapp.com`.
7. Deploy initial `firestore.rules` (Section 7.2).

### Phase 1 — Scaffold & Core Crypto
1. Initialize React 19 + TypeScript + Vite + Tailwind + `vite-plugin-pwa` + `idb` + `zustand` + `zod` + `firebase` + `lucide-react` + `qrcode.react`.
2. Build & unit-test `src/crypto/` (`keyGenerator.ts`, `vaultCrypto.ts`) — round-trip encrypt/decrypt, wrong-key failure, tampered-ciphertext HMAC failure, unique IV per save.

### Phase 2 — Auth, Firestore Admin & Drive Sync
1. Wire Google Sign-In (`authService.ts`), `keyjar_users` upsert + suspension check.
2. Wire Google Drive REST API v3 (`driveService.ts`) with `drive.file`, folder/file creation, upload/download, and GIS token refresh.
3. Wire `localDb.ts` (IndexedDB offline encrypted cache + tamper-detection metadata).

### Phase 3 — Onboarding, Biometric Gate & 3 Core Pages
1. Build Onboarding (`kjar_...` generation, Google Keep warning, copy/download/QR, last-6-char confirmation).
2. Build WebAuthn unlock gate + fallback paste/scan key unlock.
3. Build `MaskedField` (3-second auto-mask, countdown, anti-copy CSS & event blocks, instant mask on blur/visibility change).
4. Build Dashboard + Pages 1, 2, and 3 (full CRUD + search + template-match badge + expiry highlights).
5. Build Tamper Warning modal & Admin panel.

### Phase 4 — Hardening & Firebase Hosting Deploy
1. Configure `firebase.json` with strict CSP & security headers.
2. Test on real mobile Chrome (Android) & Safari (iOS) including "Add to Home Screen", offline read, Google Drive Trash/restore test, and external file modification test.
3. Deploy to Firebase Hosting (`firebase deploy`).

### Phase 5 — Native Android App (Later)
1. Add **Capacitor** (`@capacitor/core`, `@capacitor/android`).
2. Wrap the exact `dist/` build.
3. Add native **`FLAG_SECURE`** (block screenshots & screen recording), native Keystore, and native `BiometricPrompt`.
4. Build signed `.aab` and publish to Google Play Store.

---

## 10. Quick Resume Note for Next Chat Session

When you reopen the renamed **`KeyJar`** folder in your IDE, you can tell the assistant:

> *"Read `srd.md` in the root folder — it contains our full finalized architecture, decisions, schemas, and Firebase rules for KeyJar. Let's start with Phase 0 (Firebase & Firestore setup) before writing application code."*
