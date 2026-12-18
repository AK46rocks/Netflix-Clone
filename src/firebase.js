import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const firebaseApp = initializeApp(firebaseConfig);
// Uses the "(default)" database unless VITE_FIRESTORE_DATABASE names another one
const db = import.meta.env.VITE_FIRESTORE_DATABASE
  ? getFirestore(firebaseApp, import.meta.env.VITE_FIRESTORE_DATABASE)
  : getFirestore(firebaseApp);
const auth = getAuth(firebaseApp);

export { auth };
export default db;
