# PassPocket (KeyJar)

PassPocket is a mobile-first, installable password and identity vault built with React, TypeScript, and Vite. It stores an encrypted vault in the user's own Google Drive, with account management and access control handled through Firebase.

## URL

https://passpocket.web.app

## About

PassPocket is a secure, responsive web application for managing passwords and identity records. It combines Firebase authentication and user administration with client-side vault encryption, Google Drive synchronization, offline caching, biometric or PIN unlock, and tamper detection. The project is designed as a zero-knowledge personal vault where the application server does not receive the user's decrypted Master Key or vault contents.

## Key Features

- Google sign-in with Firebase Authentication
- Zero-knowledge vault encryption using HKDF-SHA256, AES-256-GCM, and HMAC-SHA256
- Password, identity, and reusable password-template management
- Card and table views with search and masked sensitive fields
- Google Drive storage and manual or automatic vault synchronization
- Offline vault access through an IndexedDB cache
- Device PIN and WebAuthn PRF biometric/passkey quick unlock
- Configurable idle auto-lock and page-entry authentication grace period
- Recovery-key workflow, tamper detection, and revision-based vault updates
- PWA installation support, responsive mobile navigation, and account administration
- Firestore owner/admin security rules and CSP/security headers

## Technology Stack

- React 19 and TypeScript
- Vite 6 and Tailwind CSS 4
- Firebase Authentication and Firestore
- Google Drive REST API v3
- Web Crypto API
- WebAuthn PRF and PBKDF2
- IndexedDB through `idb`
- Zustand, Zod, Lucide React, and QRCode React
- Vite PWA / Workbox

## Architecture

The application is organized around a client-side vault:

- `src/pages/` contains authentication, onboarding, dashboard, and vault-management screens.
- `src/components/` contains shared UI and security components.
- `src/crypto/` provides master-key generation, vault encryption, and quick-unlock wrapping.
- `src/services/` integrates Firebase, Google Drive, IndexedDB, tamper detection, and navigation.
- `src/store/` contains the Zustand application and vault state.
- `src/types/` defines validated vault and user data types.

The Master Key is used to derive separate encryption and integrity keys. Vault data is encrypted with AES-256-GCM and authenticated with HMAC-SHA256 before it is uploaded to Google Drive. The browser stores a local cache for offline access and quick unlocking.

## CV Summary

Developed PassPocket, a mobile-first PWA for securely managing passwords and identity records using React 19, TypeScript, Firebase, and Google Drive. Implemented zero-knowledge encryption with AES-256-GCM and HMAC-SHA256, offline IndexedDB caching, WebAuthn/biometric and PIN unlock, tamper detection, vault synchronization, responsive CRUD workflows, and account administration. Configured PWA installation, Firebase security rules, and deployment to Firebase Hosting.

## Prerequisites

- Node.js 20 or newer
- npm
- A Firebase project with Authentication and Firestore enabled
- A Google OAuth Web client with the Google Drive `drive.file` scope

## Local Setup

On Windows PowerShell, use `npm.cmd` and `npx.cmd`.

1. Install dependencies:

   ```powershell
   npm.cmd install
   ```

2. Copy the environment template:

   ```powershell
   Copy-Item .env.example .env.local
   ```

3. Add the Firebase and Google OAuth values to `.env.local`.

4. Start the development server:

   ```powershell
   npm.cmd run dev
   ```

The local application is available at `http://localhost:5173` by default.

## Environment Variables

| Variable | Purpose |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | Firebase API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Auth domain |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase messaging sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase application ID |
| `VITE_FIREBASE_FIRESTORE_DB_ID` | Named Firestore database ID |
| `VITE_GOOGLE_OAUTH_CLIENT_ID` | Google OAuth Web client ID |
| `VITE_APP_VERSION` | Application version |

## Testing and Build

Run unit tests:

```powershell
npm.cmd run test
```

Create a production build:

```powershell
npm.cmd run build
```

Preview the production build locally:

```powershell
npm.cmd run preview
```

## Deployment

Firebase Hosting and Firestore rules can be deployed with:

```powershell
npm.cmd run build
npx.cmd -y firebase-tools@latest deploy --only hosting,firestore:rules
```

The deployment configuration uses:

- Firebase project: `keyjar-62654`
- Firestore database: `keyjar`
- Hosting site: `passpocket`

## Project Notes

- `.env.local`, generated build output, dependencies, and local recovery files are excluded from Git.
- Google OAuth and WebAuthn behavior may vary by browser and device support.
- Security rules and hosting headers should be reviewed and deployed before production use.

## Source Repository

https://github.com/rajkumarpandit/key_jar
