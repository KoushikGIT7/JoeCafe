/**
 * useAuth Hook - Single source of truth for authentication state
 * Ensures role is resolved before allowing navigation
 */

import { useState, useEffect, useRef } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import { onAuthStateChange, getUserProfile } from '../services/auth';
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
  const profileRef = useRef<UserProfile | null>(null);

  // Keep profile ref in sync
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  // Check for guest profile in sessionStorage
  const checkGuestProfile = (): UserProfile | null => {
    if (typeof window === 'undefined') return null;
    try {
      const guestData = sessionStorage.getItem('joe_guest_profile');
      if (guestData) {
        return JSON.parse(guestData) as UserProfile;
      }
    } catch (error) {
      console.error('Error reading guest profile:', error);
    }
    return null;
  };

  useEffect(() => {
    isMountedRef.current = true;

    // Check for guest profile on initial mount
    const guestProfile = checkGuestProfile();
    if (guestProfile && isMountedRef.current) {
      console.log('✅ useAuth: Guest profile found on mount:', guestProfile);
      setUser(null);
      setProfile(guestProfile);
      setLoading(false);
      profileRef.current = guestProfile;
      return; // Early return for guest - no need to set up auth listener
    }

    // Set up auth state listener
    const unsubscribe = onAuthStateChange(async (firebaseUser, userProfile) => {
      if (!isMountedRef.current) return;

      if (firebaseUser) {
        // User is authenticated (Firebase user)
        setUser(firebaseUser);

        // CRITICAL: Profile MUST be loaded before setting loading = false
        // This ensures role is always resolved before routing
        if (userProfile) {
          // Validate profile has role before accepting it
          if (!userProfile.role) {
            console.error('❌ useAuth: Profile missing role, fetching fresh profile...');
            // Profile provided but missing role - fetch fresh
            userProfile = null; // Force fetch
          } else {
            // CRITICAL FIX: Check if role matches email pattern (data integrity)
            // This fixes cases where server@joe.com has role: "student" in Firestore
            const email = userProfile.email || '';
            const emailLower = email.toLowerCase();
            let correctedRole = userProfile.role;
            
            // Infer correct role from email if there's a mismatch
            if (emailLower.includes('admin@joe.com') && userProfile.role !== 'admin') {
              console.warn('⚠️ useAuth: Role mismatch detected!');
              console.warn('   Email:', email);
              console.warn('   Firestore role:', userProfile.role);
              console.warn('   Corrected role: admin');
              correctedRole = 'admin';
            } else if (emailLower.includes('cashier@joe.com') && userProfile.role !== 'cashier') {
              console.warn('⚠️ useAuth: Role mismatch detected!');
              console.warn('   Email:', email);
              console.warn('   Firestore role:', userProfile.role);
              console.warn('   Corrected role: cashier');
              correctedRole = 'cashier';
            } else if (emailLower.includes('server@joe.com') && userProfile.role !== 'server') {
              console.warn('⚠️ useAuth: Role mismatch detected!');
              console.warn('   Email:', email);
              console.warn('   Firestore role:', userProfile.role);
              console.warn('   Corrected role: server');
              correctedRole = 'server';
            }
            
            // Update profile with corrected role if needed
            if (correctedRole !== userProfile.role) {
              console.log('🔧 useAuth: Correcting role from', userProfile.role, 'to', correctedRole);
              userProfile = { ...userProfile, role: correctedRole };
            }
            
            console.log('✅ useAuth: Profile provided by onAuthStateChange:', {
              email: userProfile.email,
              role: userProfile.role,
              active: userProfile.active
            });
            setProfile(userProfile);
            setLoading(false); // Only set loading=false when role is confirmed
            profileRef.current = userProfile;
            return; // Early return - profile is valid
          }
        }
        
        // Profile not provided or invalid - fetch it with retry logic (max 5 retries)
        console.log('⚠️ useAuth: Fetching profile for', firebaseUser.uid);
        let fetchedProfile: UserProfile | null = null;
        let retries = 0;
        const maxRetries = 5;
        
        while (!fetchedProfile && retries < maxRetries) {
          fetchedProfile = await getUserProfile(firebaseUser.uid);
          
          // Validate fetched profile has role
          if (fetchedProfile && fetchedProfile.role) {
            break;
          }
          
          // Profile missing role - treat as not found
          if (fetchedProfile && !fetchedProfile.role) {
            console.error('❌ useAuth: Fetched profile missing role:', fetchedProfile);
            fetchedProfile = null;
          }
          
          retries++;
          if (retries < maxRetries) {
            console.log(`⚠️ useAuth: Profile not found or invalid, retry ${retries}/${maxRetries}...`);
            await new Promise(resolve => setTimeout(resolve, 500 * retries));
          }
        }
        
        if (isMountedRef.current) {
          if (fetchedProfile && fetchedProfile.role) {
            // CRITICAL: Double-check role matches email pattern (data integrity)
            const email = fetchedProfile.email || '';
            const emailLower = email.toLowerCase();
            let finalRole = fetchedProfile.role;
            
            // Check if role matches email pattern
            if (emailLower.includes('admin@joe.com') && fetchedProfile.role !== 'admin') {
              console.warn('⚠️ useAuth: Role mismatch - email suggests admin but role is', fetchedProfile.role);
              finalRole = 'admin';
            } else if (emailLower.includes('cashier@joe.com') && fetchedProfile.role !== 'cashier') {
              console.warn('⚠️ useAuth: Role mismatch - email suggests cashier but role is', fetchedProfile.role);
              finalRole = 'cashier';
            } else if (emailLower.includes('server@joe.com') && fetchedProfile.role !== 'server') {
              console.warn('⚠️ useAuth: Role mismatch - email suggests server but role is', fetchedProfile.role);
              finalRole = 'server';
            }
            
            // Update profile with corrected role if needed
            if (finalRole !== fetchedProfile.role) {
              console.log('🔧 useAuth: Correcting role from', fetchedProfile.role, 'to', finalRole);
              fetchedProfile = { ...fetchedProfile, role: finalRole };
            }
            
            console.log('✅ useAuth: Profile fetched and validated:', {
              email: fetchedProfile.email,
              role: fetchedProfile.role,
              active: fetchedProfile.active
            });
            setProfile(fetchedProfile);
            setLoading(false); // CRITICAL: Only set loading=false when role is confirmed
            profileRef.current = fetchedProfile;
          } else {
            console.error('❌ useAuth: Profile still not found or invalid after', maxRetries, 'retries');
            console.error('   This may indicate the user profile does not exist in Firestore or is missing role');
            setProfile(null);
            setLoading(false); // Set loading=false even on error to prevent infinite loading
            profileRef.current = null;
          }
        }
      } else {
        // User is not authenticated (no Firebase user)
        // Check for guest profile in sessionStorage
        const guestProfile = checkGuestProfile();
        if (guestProfile) {
          setUser(null);
          setProfile(guestProfile);
          setLoading(false);
          profileRef.current = guestProfile;
        } else {
          setUser(null);
          setProfile(null);
          setLoading(false);
          profileRef.current = null;
        }
      }
    });

    // Listen for guest profile creation events (instant detection)
    const handleGuestProfileCreated = (event: CustomEvent) => {
      if (!isMountedRef.current) return;
      const guestProfile = event.detail as UserProfile;
      console.log('✅ useAuth: Guest profile detected via event:', guestProfile);
      setUser(null);
      setProfile(guestProfile);
      setLoading(false);
      profileRef.current = guestProfile;
    };
    
    window.addEventListener('guestProfileCreated', handleGuestProfileCreated as EventListener);

    // Poll for guest profile changes (storage events only fire across tabs)
    // This handles guest sign-in AND logout in the same tab
    // Also checks immediately on mount
    const checkAndUpdateGuestProfile = () => {
      if (!isMountedRef.current) return;
      const guestProfile = checkGuestProfile();
      
      // Handle guest profile changes (sign-in or logout)
      if (guestProfile) {
        // Guest profile exists - set it if different
        if (profileRef.current?.uid !== guestProfile.uid) {
          console.log('✅ useAuth: Guest profile detected:', guestProfile);
          setUser(null);
          setProfile(guestProfile);
          setLoading(false);
          profileRef.current = guestProfile;
        }
      } else {
        // No guest profile - if we had one before, clear it (logout detected)
        // Only clear if we don't have a Firebase user (was a guest)
        // Check if current profile is a guest profile (starts with 'guest_')
        if (profileRef.current && profileRef.current.uid.startsWith('guest_')) {
          console.log('🔄 useAuth: Guest profile removed, clearing state');
          setUser(null);
          setProfile(null);
          setLoading(false);
          profileRef.current = null;
        }
      }
    };
    
    // Check immediately (for instant detection)
    checkAndUpdateGuestProfile();
    
    // Then poll periodically (for cross-tab sync)
    let pollCount = 0;
    const maxPolls = 50; // Poll for 5 seconds (50 * 100ms)
    const pollInterval = setInterval(() => {
      if (!isMountedRef.current) return;
      pollCount++;
      
      // Stop polling after max attempts
      if (pollCount > maxPolls) {
        clearInterval(pollInterval);
        return;
      }

      checkAndUpdateGuestProfile();
    }, 100); // Check every 100ms

    return () => {
      isMountedRef.current = false;
      unsubscribe();
      clearInterval(pollInterval);
      window.removeEventListener('guestProfileCreated', handleGuestProfileCreated as EventListener);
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
