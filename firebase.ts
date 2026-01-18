// Firebase Configuration
import { initializeApp, getApps, FirebaseApp } from "firebase/app";
import { getAuth, Auth } from "firebase/auth";
import { getFirestore, Firestore } from "firebase/firestore";
import { getAnalytics, Analytics } from "firebase/analytics";

// Firebase configuration - load from environment variables or use defaults
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyBRzOIMBTExHkfM92EMNfCodh63t54OKSw",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "joecafe-a7fff.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "joecafe-a7fff",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "joecafe-a7fff.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "1034738714307",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:1034738714307:web:95e1f52bfa57a101ae8476",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-BSF8C3H6S4"
};

// Initialize Firebase (prevent multiple initializations)
let app: FirebaseApp;
if (getApps().length === 0) {
  app = initializeApp(firebaseConfig);
} else {
  app = getApps()[0];
}

// Initialize Firebase services
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);

// Initialize Analytics (only in browser)
let analytics: Analytics | null = null;
if (typeof window !== 'undefined') {
  try {
    analytics = getAnalytics(app);
  } catch (e) {
    console.warn('Analytics initialization failed:', e);
  }
}

export { analytics };
export default app;