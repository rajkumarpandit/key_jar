PassPocket (Project: keyjar-62654 | Site: https://passpocket.web.app)
======================================================================
Note: On this Windows machine, always use `npm.cmd` and `npx.cmd` in PowerShell
(because PowerShell execution policy blocks `npm.ps1` / `npx.ps1`).


1. START LOCALLY (DEV SERVER)
-----------------------------
Open PowerShell in `c:\raj\my_project\key_jar`:

npx.cmd -y firebase-tools@latest deploy --only hosting

npm.cmd run dev

Local URL: http://localhost:5173
(Vite hot-reloads most edits automatically. If you edit `.env.local`,
`vite.config.ts`, or `index.html`, stop and restart the dev server.)


2. RESTART LOCAL DEV SERVER
---------------------------
In the PowerShell window running Vite:
  1. Press `Ctrl + C` (confirm `Y` if prompted) to stop the server.
  2. Start again:

     npm.cmd run dev


3. VERIFY & BUILD AFTER FILE UPDATES
------------------------------------
Run unit tests and build the production `dist/` bundle:

npm.cmd run test
npm.cmd run build

npx.cmd -y firebase-tools@latest deploy --only hosting

Optional — preview the production build locally before deploying:

npm.cmd run preview


4. DEPLOY TO FIREBASE HOSTING & FIRESTORE RULES
-----------------------------------------------
First-time login on a machine (skip if already logged in):

  npx.cmd -y firebase-tools@latest login

Build and deploy Hosting (`passpocket.web.app`) + Firestore rules (`keyjar` DB):

npm.cmd run build
npx.cmd -y firebase-tools@latest deploy --only hosting,firestore:rules

Deploy ONLY Firestore rules (if only `firestore.rules` changed):

npx.cmd -y firebase-tools@latest deploy --only firestore:rules

Deploy ONLY Hosting (if only frontend files changed):

npm.cmd run build
npx.cmd -y firebase-tools@latest deploy --only hosting


5. AFTER DEPLOY — REFRESHING THE LIVE PWA
-----------------------------------------
Firebase Hosting has no server process to restart; it serves static files
from `dist/`. After deploying:
  - Open https://passpocket.web.app
  - If the browser still shows a cached PWA version, do a hard refresh
    (`Ctrl + Shift + R` on desktop) or close & reopen the PWA tab.


6. GIT PUSH (OPTIONAL)
----------------------
  git status
  git add .
  git commit -m "chore: update PassPocket"
  git push
