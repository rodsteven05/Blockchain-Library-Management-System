import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

type FirebaseConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
};

const firebaseConfig: FirebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyA7NdEBGZlWEt8v4mismieP2Ps19GUr8Gw',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'library-case-tracking-system.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'library-case-tracking-system',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'library-case-tracking-system.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '1089464653079',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:1089464653079:web:7133d3aa4649d2a98f5352',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-YPJL86DZJ3',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

export const firebaseProjectId = firebaseConfig.projectId;

export const analyticsPromise =
  typeof window !== 'undefined'
    ? isSupported().then((supported) => (supported ? getAnalytics(app) : null))
    : Promise.resolve(null);

export default app;
