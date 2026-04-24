import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, getDoc, getDocs, query, where, onSnapshot, serverTimestamp, orderBy, limit, increment, updateDoc, writeBatch } from 'firebase/firestore';
import firebaseConfigData from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfigData);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfigData.firestoreDatabaseId);

const googleProvider = new GoogleAuthProvider();

export const loginWithGoogle = async () => {
    try {
        const result = await signInWithPopup(auth, googleProvider);
        return result.user;
    } catch (error) {
        console.error("Login failed", error);
        throw error;
    }
};

export const logout = () => signOut(auth);

export { 
    collection, doc, setDoc, getDoc, getDocs, query, where, onSnapshot, 
    serverTimestamp, orderBy, limit, increment, updateDoc, writeBatch 
};

export interface FirestoreErrorInfo {
  error: string;
  operationType: 'create' | 'update' | 'delete' | 'list' | 'get' | 'write';
  path: string | null;
  authInfo: {
    userId: string;
    email: string;
    emailVerified: boolean;
    isAnonymous: boolean;
    providerInfo: { providerId: string; displayName: string; email: string; }[];
  }
}

export const handleFirestoreError = (error: any, operationType: FirestoreErrorInfo['operationType'], path: string | null = null) => {
    const user = auth.currentUser;
    const errorInfo: FirestoreErrorInfo = {
        error: error.message || String(error),
        operationType,
        path,
        authInfo: {
            userId: user?.uid || 'anonymous',
            email: user?.email || 'N/A',
            emailVerified: user?.emailVerified || false,
            isAnonymous: user?.isAnonymous || true,
            providerInfo: user?.providerData.map(p => ({
                providerId: p.providerId,
                displayName: p.displayName || '',
                email: p.email || ''
            })) || []
        }
    };
    console.error("Firestore Error:", errorInfo);
    throw new Error(JSON.stringify(errorInfo));
};
