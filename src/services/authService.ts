import {
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { ref, remove } from 'firebase/database';
import { getFirebaseAuth, getFirebaseDb } from './firebase';

function requireAuth() {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase ayarları eksik. Lütfen .env dosyasını doldur.');
  }
  return auth;
}

export function subscribeAuthState(callback: (user: User | null) => void): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function signUpWithEmail(email: string, password: string): Promise<User> {
  const auth = requireAuth();
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const auth = requireAuth();
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function sendResetPassword(email: string): Promise<void> {
  const auth = requireAuth();
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser(): Promise<void> {
  const auth = requireAuth();
  await signOut(auth);
}

export async function deleteCurrentAccountAndData(): Promise<void> {
  const auth = requireAuth();
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Aktif oturum bulunamadı.');
  }

  const db = getFirebaseDb();
  if (db) {
    const uid = currentUser.uid;
    await Promise.all([
      remove(ref(db, `users/${uid}`)),
      remove(ref(db, `sensors/${uid}`)),
      remove(ref(db, `aiResults/${uid}`)),
    ]);
  }

  await deleteUser(currentUser);
}
