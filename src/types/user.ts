import type { Timestamp } from 'firebase/firestore';

export type UserStatus = 'active' | 'suspended';
export type UserRole = 'user' | 'admin';

/**
 * Firestore document stored at `keyjar_users/{uid}`.
 * Used strictly for app administration — never stores vault secrets or keys.
 */
export interface KeyJarUserDoc {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  status: UserStatus;
  role: UserRole;
  vaultInitialized: boolean;
  appVersion: string;
  createdAt: Timestamp;
  lastLoginAt: Timestamp;
  termsVersion?: string;
  termsAcceptedAt?: Timestamp;
}
