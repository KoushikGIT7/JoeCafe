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
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase";
import { UserProfile, UserRole } from "../types";

/**
 * Safe timestamp converter - handles Firestore Timestamp, Date, number, or undefined
 */
const safeToMillis = (timestamp: any): number | undefined => {
  if (!timestamp) return undefined;
  if (typeof timestamp.toMillis === 'function') return timestamp.toMillis();
  if (timestamp instanceof Date) return timestamp.getTime();
  if (typeof timestamp === 'number') return timestamp;
  return undefined;
};

/**
 * Infer role from email address (fallback for incorrect Firestore data)
 */
const inferRoleFromEmail = (email: string): UserRole | null => {
  if (!email) return null;
  const emailLower = email.toLowerCase();
  if (emailLower.includes('admin@joe.com') || emailLower === 'admin@joe.com') return 'admin';
  if (emailLower.includes('cashier@joe.com') || emailLower === 'cashier@joe.com') return 'cashier';
  if (emailLower.includes('server@joe.com') || emailLower === 'server@joe.com') return 'server';
  return null; // Cannot infer from email
};

/**
 * Get user profile from Firestore
 */
export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
  try {
    const userDoc = await getDoc(doc(db, "users", uid));
    if (userDoc.exists()) {
      const data = userDoc.data();
      const email = data.email || '';
      
      // Validate role - ensure it's a valid UserRole
      // CRITICAL: Check email pattern if role doesn't match (data integrity fix)
      const validRoles: UserRole[] = ['student', 'cashier', 'server', 'admin'];
      let userRole: UserRole;
      
      if (data.role && validRoles.includes(data.role)) {
        userRole = data.role as UserRole;
        
        // CRITICAL FIX: If role in Firestore doesn't match email pattern, override it
        // This fixes cases where server@joe.com has role: "student" in Firestore
        const inferredRole = inferRoleFromEmail(email);
        if (inferredRole && inferredRole !== userRole) {
          console.error('🚨 getUserProfile: CRITICAL ROLE MISMATCH DETECTED!');
          console.error('   Email:', email);
          console.error('   Firestore role:', userRole);
          console.error('   Inferred role from email:', inferredRole);
          console.error('   OVERRIDING role to match email pattern');
          console.error('   This user should have role:', inferredRole, 'but has:', userRole);
          
          // Override with inferred role
          userRole = inferredRole;
          
          // Update Firestore to fix the data (async, don't wait)
          setDoc(doc(db, "users", uid), {
            role: inferredRole,
            lastActive: serverTimestamp()
          }, { merge: true })
          .then(() => {
            console.log('✅ Successfully updated role in Firestore to:', inferredRole);
          })
          .catch(err => {
            console.error('❌ Failed to update role in Firestore:', err);
            console.error('   Please run fixStaffRoles.js script to fix this manually');
          });
        }
      } else if (!data.role) {
        // Role is missing - try to infer from email
        const inferredRole = inferRoleFromEmail(email);
        if (inferredRole) {
          console.warn('⚠️ getUserProfile: Role missing, inferring from email:', inferredRole);
          userRole = inferredRole;
          
          // Update Firestore with inferred role (async, don't wait)
          setDoc(doc(db, "users", uid), {
            role: inferredRole,
            lastActive: serverTimestamp()
          }, { merge: true }).catch(err => {
            console.error('❌ Failed to update role in Firestore:', err);
          });
        } else {
          // Cannot infer - default to student
          console.warn('⚠️ getUserProfile: Role missing and cannot infer from email, defaulting to student');
          userRole = 'student';
        }
      } else {
        // Role exists but is invalid - try to infer from email
        const inferredRole = inferRoleFromEmail(email);
        if (inferredRole) {
          console.error('❌ getUserProfile: Invalid role in Firestore:', data.role);
          console.error('   Using inferred role from email:', inferredRole);
          userRole = inferredRole;
          
          // Update Firestore with inferred role (async, don't wait)
          setDoc(doc(db, "users", uid), {
            role: inferredRole,
            lastActive: serverTimestamp()
          }, { merge: true }).catch(err => {
            console.error('❌ Failed to update role in Firestore:', err);
          });
        } else {
          // Cannot infer - default to student
          console.error('❌ getUserProfile: Invalid role in Firestore:', data.role);
          console.error('   Valid roles:', validRoles);
          console.error('   Document data:', data);
          userRole = 'student';
        }
      }
      
      return {
        uid: data.uid || uid,
        name: data.name || 'Unknown User',
        email: data.email || '',
        role: userRole,
        studentType: data.studentType,
        active: data.active ?? true,
        createdAt: safeToMillis(data.createdAt) ?? Date.now(),
        lastActive: safeToMillis(data.lastActive)
      } as UserProfile;
    }
    return null;
  } catch (error) {
    console.error("Error getting user profile:", error);
    return null;
  }
};

/**
 * Create or update user profile in Firestore (UPSERT - idempotent)
 * Uses setDoc with merge: true - safe for first login and updates
 * NEVER throws "document not found" - creates if missing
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
    
    // UPSERT: merge: true creates if missing, updates if exists
    // This is safe for first login (creates) and subsequent logins (updates)
    await setDoc(userRef, {
      uid,
      email,
      name,
      role,
      studentType: studentType || null,
      active: true,
      createdAt: serverTimestamp(),
      lastActive: serverTimestamp()
    }, { merge: true });
  } catch (error: any) {
    console.error("Error creating/updating user profile:", error);
    throw error;
  }
};

/**
 * Sign in with email and password
 * Auto-creates user profile if missing (UPSERT pattern)
 * Returns both user and profile for immediate routing
 */
export const signIn = async (email: string, password: string): Promise<{ user: FirebaseUser; profile: UserProfile | null }> => {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    
    console.log('🔐 signIn: Firebase auth successful for', email);
    
    // Fetch profile with retry logic (max 5 retries, 500ms between each)
    let userProfile: UserProfile | null = null;
    let retries = 0;
    const maxRetries = 5;
    
    while (!userProfile && retries < maxRetries) {
      userProfile = await getUserProfile(user.uid);
      
      if (userProfile) {
        console.log('✅ signIn: Profile found:', {
          email: userProfile.email,
          role: userProfile.role,
          active: userProfile.active
        });
        break;
      }
      
      retries++;
      if (retries < maxRetries) {
        console.log(`⚠️ signIn: Profile not found, retry ${retries}/${maxRetries}...`);
        await new Promise(resolve => setTimeout(resolve, 500 * retries));
      }
    }
    
    // If profile still doesn't exist, create it (first login)
    // BUT: Only create if email doesn't match known staff emails (to preserve roles)
    if (!userProfile) {
      console.log('⚠️ signIn: Profile not found after retries, creating new profile...');
      
      // Check if this is a staff email - if so, don't auto-create (admin must set role)
      const isStaffEmail = email.includes('@joe.com') && 
                           (email.includes('cashier') || email.includes('server') || email.includes('admin'));
      
      if (isStaffEmail) {
        console.error('❌ signIn: Staff email but no profile found. Profile must be created by admin.');
        throw new Error('User profile not found. Please contact administrator to create your account.');
      }
      
      // For non-staff emails, create profile with default 'student' role
      await createUserProfile(
        user.uid,
        user.email || email,
        user.displayName || email.split('@')[0],
        'student' // Default role
      );
      
      // Wait for Firestore propagation
      await new Promise(resolve => setTimeout(resolve, 300));
      userProfile = await getUserProfile(user.uid);
      
      if (!userProfile) {
        throw new Error('Failed to create user profile. Please try again.');
      }
    } else {
      // Profile exists - update last active timestamp
      await setDoc(doc(db, "users", user.uid), {
        lastActive: serverTimestamp()
      }, { merge: true });
    }
    
    // Final validation - CRITICAL: Profile MUST exist and have valid role
    if (!userProfile) {
      throw new Error('User profile could not be loaded. Please contact administrator.');
    }
    
    // CRITICAL: Validate role exists and is valid
    if (!userProfile.role) {
      console.error('❌ signIn: Profile missing role:', userProfile);
      throw new Error('User profile is incomplete (missing role). Please contact administrator.');
    }
    
    // Validate role is one of the allowed roles
    const validRoles: UserRole[] = ['admin', 'cashier', 'server', 'student'];
    if (!validRoles.includes(userProfile.role)) {
      console.error('❌ signIn: Invalid role in profile:', userProfile.role);
      console.error('   Valid roles:', validRoles);
      throw new Error(`Invalid user role: ${userProfile.role}. Please contact administrator.`);
    }
    
    // Validate account is active
    if (!userProfile.active) {
      throw new Error('Your account has been deactivated. Please contact administrator.');
    }
    
    console.log('✅ signIn: Complete - returning user and profile with validated role:', userProfile.role);
    return { user, profile: userProfile };
  } catch (error: any) {
    console.error("❌ Sign in error:", error);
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
 * Handles Firestore read failures gracefully
 * Retries profile fetch if needed for server/cashier users
 */
export const onAuthStateChange = (
  callback: (user: FirebaseUser | null, profile: UserProfile | null) => void
): (() => void) => {
  return onAuthStateChanged(auth, async (firebaseUser) => {
    if (firebaseUser) {
      try {
        // Fetch profile with retry logic (max 5 retries, 500ms between each)
        let profile: UserProfile | null = null;
        let retries = 0;
        const maxRetries = 5;
        
        while (!profile && retries < maxRetries) {
          profile = await getUserProfile(firebaseUser.uid);
          
          if (profile) {
            break;
          }
          
          retries++;
          if (retries < maxRetries) {
            console.log(`⚠️ onAuthStateChange: Profile not found, retry ${retries}/${maxRetries}...`);
            await new Promise(resolve => setTimeout(resolve, 500 * retries));
          }
        }
        
        // Log profile details for debugging
        if (profile) {
          console.log('✅ onAuthStateChange: Profile loaded:', {
            email: profile.email,
            role: profile.role,
            active: profile.active
          });
        } else {
          console.warn(`⚠️ onAuthStateChange: Profile still not found after ${maxRetries} retries`);
        }
        
        callback(firebaseUser, profile);
      } catch (error) {
        // Firestore read failed - log but don't block auth
        console.error("❌ onAuthStateChange: Failed to fetch user profile:", error);
        // Callback with null profile but keep user authenticated
        // This allows app to continue functioning, profile will be fetched on next check
        callback(firebaseUser, null);
      }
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
    await setDoc(doc(db, "users", uid), {
      role,
      lastActive: serverTimestamp()
    }, { merge: true });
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
    await setDoc(doc(db, "users", uid), {
      active,
      lastActive: serverTimestamp()
    }, { merge: true });
  } catch (error) {
    console.error("Error toggling user status:", error);
    throw error;
  }
};
