import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, type Auth } from 'firebase/auth';
import { initializeFirestore, getFirestore, connectFirestoreEmulator, type Firestore } from 'firebase/firestore';

// Public web config (not secret). Access is enforced by firestore.rules.
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || undefined,
};

// Local testing only: NEXT_PUBLIC_USE_EMULATORS=1 talks to `firebase emulators:start`.
const useEmulators = process.env.NEXT_PUBLIC_USE_EMULATORS === '1';

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let firestore: Firestore | undefined;

function getApp(): FirebaseApp {
  if (!app) {
    if (!config.apiKey || !config.projectId) {
      throw new Error('Firebase is not configured. Set NEXT_PUBLIC_FIREBASE_* environment variables.');
    }
    app = getApps()[0] ?? initializeApp(config);
  }
  return app;
}

export function firebaseAuth(): Auth {
  if (!auth) {
    auth = getAuth(getApp());
    if (useEmulators) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }
  return auth;
}

export function firestoreDb(): Firestore {
  if (!firestore) {
    try {
      // Tips carry optional fields (notes, name) that may be undefined.
      firestore = initializeFirestore(getApp(), { ignoreUndefinedProperties: true });
      if (useEmulators) connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
    } catch {
      firestore = getFirestore(getApp());
    }
  }
  return firestore;
}

export function currentUid(): string {
  const uid = firebaseAuth().currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  return uid;
}
