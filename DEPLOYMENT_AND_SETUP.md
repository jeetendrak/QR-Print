# QRPrint Deployment, Setup & Verification Guide

## 1. Local Development
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables in `.env` (refer to `.env.example`):
   - `VITE_GOOGLE_MAPS_API_KEY`: Google Maps JavaScript API key for **Find Nearby Shops**.
   - `APP_URL`: Public application URL (e.g. `http://localhost:3000` or `https://qrprint.in`).
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`: Required for live Razorpay subscription & order payments.
   - `RESEND_API_KEY`, `RESEND_FROM_EMAIL`: Optional for transactional email notifications.
   - `FILE_SIGNING_SECRET`: Random 32+ byte secret for HMAC-signed private file preview/download URLs.
3. Start the Express + Vite server on port 3000:
   ```bash
   npm run dev
   ```

## 2. Firebase Configuration & Security Rules
- Do **not** commit `firebase-applet-config.json` to GitHub (it is listed in `.gitignore`). Copy `firebase-applet-config.example.json` for local dev or configure the `VITE_FIREBASE_*` and `FIREBASE_PROJECT_ID` / `FIREBASE_DATABASE_ID` environment variables from `.env.example` in your hosting provider (Vercel, Cloud Run, VPS).
- Note on Firebase Web API keys: A Firebase Web API key identifies your project to browsers and is always visible in client bundles; real data protection comes from Firebase Auth + `firestore.rules` + **Google Cloud API Key restrictions**.
- To resolve a GitHub secret-scanning alert on an earlier commit:
  1. In **Google Cloud Console → APIs & Services → Credentials**, restrict the flagged API key to your allowed HTTP referrers (e.g. `https://your-domain.com/*`) and restrict API targets to only Firebase APIs (Identity Toolkit, Token Service, Firestore, Installations). If the key was unrestricted and used for billed APIs, rotate it and update `VITE_FIREBASE_API_KEY`.
  2. Remove the tracked file from git (`git rm --cached firebase-applet-config.json`) and push the commit. To purge it from past commits like `4463e2c7`, rewrite history with `git filter-repo --path firebase-applet-config.json --invert-paths` (or BFG Repo-Cleaner) and force-push.
  3. Close the alert in GitHub → Security → Secret scanning after confirming restrictions/rotation.
- Firestore Security Rules are defined in `firestore.rules` and validated with:
  ```bash
  npx eslint firestore.rules
  ```
- Composite indexes for production queries are defined in `firestore.indexes.json`.
- Initial Super Admin account: `JeetendraKulkarni1@gmail.com` (automatically synced to `admins/{uid}` on first verified Google Sign-In).

## 3. Production Build & Hosting
### Build Command
```bash
npm run build
npm start
```
(`npm start` runs `NODE_ENV=production tsx server.ts` on `PORT`.)

### GitHub & Vercel (Frontend + API) or Hostinger VPS / Node.js
- For Vercel deployments using the **QR-Print (`qr-print-007`)** Firebase project:
  1. In **Vercel → Project Settings → Environment Variables**, add:
     - `VITE_FIREBASE_API_KEY` *(from Firebase Console → QR-Print → Project Settings → Your apps → Web app)*
     - `VITE_FIREBASE_AUTH_DOMAIN` = `qr-print-007.firebaseapp.com`
     - `VITE_FIREBASE_PROJECT_ID` = `qr-print-007`
     - `VITE_FIREBASE_STORAGE_BUCKET` = `qr-print-007.firebasestorage.app`
     - `VITE_FIREBASE_MESSAGING_SENDER_ID` *(from Web app config)*
     - `VITE_FIREBASE_APP_ID` *(from Web app config)*
     - `VITE_FIREBASE_DATABASE_ID` = `ai-studio-eee27fc9-58d4-4a63-a771-ed90005c6db3`
     - `FIREBASE_PROJECT_ID` = `qr-print-007`
     - `FIREBASE_DATABASE_ID` = `ai-studio-eee27fc9-58d4-4a63-a771-ed90005c6db3`
  2. In **Firebase Console → QR-Print (`qr-print-007`) → Authentication → Settings → Authorized domains**, add your Vercel domain (e.g. `qr-print-ashy.vercel.app`) and custom domain.
  3. Enable **Google** sign-in provider under **Authentication → Sign-in method** in `qr-print-007`.
  4. Publish `firestore.rules` to database `ai-studio-eee27fc9-58d4-4a63-a771-ed90005c6db3` (via Firebase Console Rules tab or Firebase CLI).
  5. Trigger a **Redeploy** in Vercel so Vite bakes the `VITE_FIREBASE_*` variables into the client bundle.
- Ensure persistent disk volume or external object storage is mounted at `./storage/uploads/` when running `server.ts` on Hostinger VPS / Cloud Run / Render so private uploaded files and background expiry cleanup work across restarts.
- Configure HTTPS (`https://qrprint.in`), set `APP_URL=https://qrprint.in`, and whitelist your domain in Firebase Auth Authorized Domains and Google Cloud Console API key HTTP referrer restrictions.

## 4. End-to-End Verification Checklist
1. **Shop Onboarding**: Sign in with Google at `/register-shop`, register a shop, verify permanent `/shop/:slug` URL & download the A4 PDF QR Poster.
2. **Guest QR Upload**: Open `/shop/:slug` in an incognito window (no login), upload a multi-page PDF and image, set independent B&W/Color/Duplex settings per file, verify live ₹ estimate, submit guest order, and verify tracking link at `/track/:token`.
3. **Shop Owner Workflow**: Open `/dashboard`, verify the new order appears, preview the uploaded document via signed URL, confirm/adjust ₹ pricing, mark `PROCESSING` -> `READY_FOR_COLLECTION` -> `COMPLETED`, and confirm expired files purge on disk with an audit entry.
4. **Super Admin Portal**: Sign in as `JeetendraKulkarni1@gmail.com`, open `/admin`, seed default plans to Firestore, inspect shops/orders/storage audit, and verify `/api/integrations/status`.
