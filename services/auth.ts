/**
 * Firebase Authentication Service
 * Handles user authentication, role management, and auth state persistence
 */

import { 
  signInWithEmailAndPassword, 
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  updateProfile
} from "firebase/auth";
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase";
import { UserProfile, UserRole } from "../types";

/**
 * Get user profile from Firestore
 */
export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
  try {
    const userDoc = await getDoc(doc(db, "users", uid));
    if (userDoc.exists()) {
      const data = userDoc.data();
      return {
        uid: data.uid,
        name: data.name,
        email: data.email,
        role: data.role as UserRole,
        studentType: data.studentType,
        active: data.active ?? true,
        createdAt: data.createdAt?.toMillis() ?? Date.now(),
        lastActive: data.lastActive?.toMillis()
      } as UserProfile;
    }
    return null;
  } catch (error) {
    console.error("Error getting user profile:", error);
    return null;
  }
};

/**
 * Create or update user profile in Firestore
 */
export const createUserProfile = async (
  uid: string,
  email: string,
  name: string,
  role: UserRole = 'student',
  studentType?: 'dayScholar' | 'hosteller'
): Promise<void> => {
  try {
    const userRef = doc(db, "users", uid);
    const userSnap = await getDoc(userRef);
    
    if (!userSnap.exists()) {
      // Create new user profile
      await setDoc(userRef, {
        uid,
        email,
        name,
        role,
        studentType: studentType || null,
        active: true,
        createdAt: serverTimestamp(),
        lastActive: serverTimestamp()
      });
    } else {
      // Update existing profile
      await updateDoc(userRef, {
        name,
        email,
        lastActive: serverTimestamp()
      });
    }
  } catch (error) {
    console.error("Error creating user profile:", error);
    throw error;
  }
};

/**
 * Sign in with email and password
 */
export const signIn = async (email: string, password: string): Promise<FirebaseUser> => {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    // Update last active
    await updateDoc(doc(db, "users", userCredential.user.uid), {
      lastActive: serverTimestamp()
    });
    return userCredential.user;
  } catch (error) {
    console.error("Sign in error:", error);
    throw error;
  }
};

/**
 * Sign up new user
 */
export const signUp = async (
  email: string,
  password: string,
  name: string,
  role: UserRole = 'student',
  studentType?: 'dayScholar' | 'hosteller'
): Promise<FirebaseUser> => {
  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(userCredential.user, { displayName: name });
    await createUserProfile(userCredential.user.uid, email, name, role, studentType);
    return userCredential.user;
  } catch (error) {
    console.error("Sign up error:", error);
    throw error;
  }
};

/**
 * Sign out
 */
export const signOut = async (): Promise<void> => {
  try {
    await firebaseSignOut(auth);
  } catch (error) {
    console.error("Sign out error:", error);
    throw error;
  }
};

/**
 * Sign in as guest (student mode)
 */
export const signInAsGuest = async (name: string, studentType?: 'dayScholar' | 'hosteller'): Promise<UserProfile> => {
  // For guest mode, create a temporary profile
  // In production, you might want to use anonymous auth
  const guestId = `guest_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const guestProfile: UserProfile = {
    uid: guestId,
    name,
    email: `${guestId}@guest.joe.com`,
    role: 'student',
    studentType,
    active: true,
    createdAt: Date.now()
  };
  
  // Store in sessionStorage for guest sessions
  if (typeof window !== 'undefined') {
    sessionStorage.setItem('joe_guest_profile', JSON.stringify(guestProfile));
  }
  
  return guestProfile;
};

/**
 * Listen to authentication state changes
 * Returns user profile with role information
 */
export const onAuthStateChange = (
  callback: (user: FirebaseUser | null, profile: UserProfile | null) => void
): (() => void) => {
  return onAuthStateChanged(auth, async (firebaseUser) => {
    if (firebaseUser) {
      const profile = await getUserProfile(firebaseUser.uid);
      callback(firebaseUser, profile);
    } else {
      // Check for guest session
      if (typeof window !== 'undefined') {
        const guestData = sessionStorage.getItem('joe_guest_profile');
        if (guestData) {
          try {
            const guestProfile = JSON.parse(guestData) as UserProfile;
            callback(null, guestProfile);
            return;
          } catch (e) {
            // Invalid guest data
          }
        }
      }
      callback(null, null);
    }
  });
};

/**
 * Update user role (admin only)
 */
export const updateUserRole = async (uid: string, role: UserRole): Promise<void> => {
  try {
    await updateDoc(doc(db, "users", uid), {
      role,
      lastActive: serverTimestamp()
    });
  } catch (error) {
    console.error("Error updating user role:", error);
    throw error;
  }
};

/**
 * Toggle user active status
 */
export const toggleUserStatus = async (uid: string, active: boolean): Promise<void> => {
  try {
    await updateDoc(doc(db, "users", uid), {
      active,
      lastActive: serverTimestamp()
    });
  } catch (error) {
    console.error("Error toggling user status:", error);
    throw error;
  }
};
