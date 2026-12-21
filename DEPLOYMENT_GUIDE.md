# SHAHZAD Salon Pro — Deployment & Android APK Guide

## 1. Firebase Setup
1. Provision Firestore & Authentication (already configured via `firebase-applet-config.json`).
2. Deploy security rules:
   - `firebase deploy --only firestore:rules`
   - `firebase deploy --only storage`
3. Optional: Enable **Email/Password** in Firebase Console → Authentication → Sign-in method to allow password logins alongside Google Sign-In.

## 2. First Super Admin Provisioning
- No Super Admin password is ever hardcoded.
- Verified owner email `ahmad4223455@gmail.com` is bootstrapped via `firestore.rules`.
- To add additional Super Admins, create a document in `/superAdmins/{uid}` with `{ uid, email, name, createdAt }` from the Firebase Console or an existing Super Admin account.

## 3. Initial Salon: A.K Beauty Salon
1. Sign in as Super Admin.
2. Click **Create A.K Beauty Salon** (or **Add / Create Salon Account**).
3. Enter the real owner name, verified login email, phone, address, and choose a subscription plan (`1 Month`, `3 Months`, `6 Months`, `1 Year`, or `Lifetime`).

## 4. Cloud Functions Deployment (Blaze Plan Required)
```bash
cd functions
npm install firebase-admin firebase-functions
cd ..
firebase deploy --only functions
```

## 5. Android APK Build Instructions (Capacitor)
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "SHAHZAD Salon Pro" com.shahzad.salonpro --web-dir dist
npm run build
npx cap add android
npx cap sync
npx cap open android
```
Inside Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
