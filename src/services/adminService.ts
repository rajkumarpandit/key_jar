import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../config/firebase.ts';
import type { KeyJarUserDoc, UserStatus } from '../types/user.ts';

const USERS_COLLECTION = 'keyjar_users';

/**
 * Lists all registered KeyJar users (admin-only per Firestore security rules).
 */
export async function listAllUsers(): Promise<KeyJarUserDoc[]> {
  const q = query(collection(db, USERS_COLLECTION), orderBy('createdAt', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => d.data() as KeyJarUserDoc);
}

/**
 * Updates a user's app access status (`active` or `suspended`).
 */
export async function setUserStatus(uid: string, status: UserStatus): Promise<void> {
  await updateDoc(doc(db, USERS_COLLECTION, uid), { status });
}
