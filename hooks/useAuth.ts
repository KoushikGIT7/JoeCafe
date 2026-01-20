/**
 * useAuth Hook - Single source of truth for authentication state
 * Ensures role is resolved before allowing navigation
 */

import { useState, useEffect, useRef } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import { onAuthStateChange } from '../services/auth';
import { UserProfile } from '../types';

interface UseAuthReturn {
  user: FirebaseUser | null;
  profile: UserProfile | null;
  loading: boolean;
  role: UserProfile['role'] | null;
}

export const useAuth = (): UseAuthReturn => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;

    // Auth state listener
    const unsubscribe = onAuthStateChange(async (firebaseUser, userProfile) => {
      if (!isMountedRef.current) return;

      if (firebaseUser) {
        setUser(firebaseUser);
        // onAuthStateChange should always provide a profile for authenticated users
        // (either from Firestore or a fallback). Accept it even if null temporarily.
        setProfile(userProfile);
        // Only set loading to false once we have a profile
        // This ensures routing waits for profile to be ready
        if (userProfile) {
          setLoading(false);
        }
      } else {
        setUser(null);
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      isMountedRef.current = false;
      unsubscribe();
    };
  }, []); // Empty dependency array - run only once

  // Derive role from profile
  const role = profile?.role || null;

  return {
    user,
    profile,
    loading,
    role
  };
};
