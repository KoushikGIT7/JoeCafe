import React, { useState, useEffect, useRef } from 'react';
import { UserProfile } from './types';
import { useAuth } from './hooks/useAuth';
import { initializeMenu } from './services/firestore-db';
import SplashScreen from './components/SplashScreen';

// Views
import WelcomeView from './views/Student/WelcomeView';
import LoginView from './views/Auth/LoginView';
import HomeView from './views/Student/HomeView';
import StaffScannerView from './views/Staff/ScannerView';
import CashierView from './views/Staff/CashierView';
import AdminDashboard from './views/Admin/Dashboard';
import PaymentView from './views/Student/PaymentView';
import QRView from './views/Student/QRView';
import ServingCounterView from './views/Staff/ServingCounterView';

type ViewState = 'WELCOME' | 'LOGIN' | 'HOME' | 'PAYMENT' | 'QR' | 'STAFF' | 'CASHIER' | 'ADMIN' | 'SERVING_COUNTER';

const App: React.FC = () => {
  const { user, profile, loading: authLoading, role } = useAuth();
  const [showSplash, setShowSplash] = useState(true);
  const [view, setView] = useState<ViewState>('WELCOME');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  // Initialize menu (non-blocking)
  useEffect(() => {
    initializeMenu().catch((error) => {
      console.warn("Menu initialization failed (non-critical):", error);
    });
  }, []);

  // Track if we're in the middle of a logout flow to prevent routing conflicts
  const logoutInProgressRef = useRef(false);

  // Route based on auth state and role (SINGLE SOURCE OF TRUTH: useAuth hook)
  // This is the ONLY place routing decisions are made - ensures consistency
  useEffect(() => {
    // CRITICAL: Block ALL routing until auth state AND role are fully resolved
    if (authLoading) {
      console.log('⏸️ Routing useEffect: Auth still loading, blocking routing');
      return;
    }

    // Don't override LOGIN view - let user complete login process
    if (view === 'LOGIN') {
      console.log('⏸️ Routing useEffect: On LOGIN view, skipping routing');
      return;
    }

    // Don't override PAYMENT or QR views - these are flow views that users navigate to
    // Students should be able to go from HOME → PAYMENT → QR without being redirected
    if (view === 'PAYMENT' || view === 'QR') {
      console.log('⏸️ Routing useEffect: On flow view (PAYMENT/QR), skipping routing');
      return;
    }

    // Don't override WELCOME view during logout - prevent routing back to portals
    if (logoutInProgressRef.current) {
      console.log('⏸️ Routing useEffect: Logout in progress, skipping routing check');
      return;
    }

    // SPECIAL CASE: If user just clicked "Start Ordering" and we're on WELCOME,
    // but profile exists (guest user), allow routing to HOME immediately
    // This ensures smooth UX when starting as guest
    if (view === 'WELCOME' && profile && role === 'student') {
      console.log('🔄 Routing useEffect: Guest user on WELCOME, routing to HOME');
      setView('HOME');
      return;
    }
    
    // SPECIAL CASE: If we're on HOME view but no profile yet, check for guest profile in sessionStorage
    // This handles the case where handleStartOrdering routed immediately but useAuth hasn't detected it yet
    // CRITICAL: This must run BEFORE the else block to prevent redirecting HOME → WELCOME
    if (view === 'HOME' && !profile) {
      // Check sessionStorage directly for guest profile (even if authLoading)
      if (typeof window !== 'undefined') {
        try {
          const guestData = sessionStorage.getItem('joe_guest_profile');
          if (guestData) {
            const guestProfile = JSON.parse(guestData) as UserProfile;
            if (guestProfile && guestProfile.role === 'student') {
              console.log('🔄 Routing useEffect: Guest profile found in sessionStorage, keeping HOME view');
              console.log('   useAuth will detect profile via event listener soon');
              // Profile will be detected by useAuth soon via event listener, keep HOME view
              // Don't redirect to WELCOME even though profile is null
              return;
            }
          }
        } catch (e) {
          // Invalid guest data, continue with normal routing
        }
      }
    }

    // CRITICAL: User must have BOTH profile AND role before routing to portals
    // This ensures role is always resolved from Firestore (single source of truth)
    if (profile && role) {
      // Validate role is valid
      const validRoles = ['admin', 'cashier', 'server', 'student'];
      if (!validRoles.includes(role)) {
        console.error('❌ Routing useEffect: Invalid role:', role);
        console.error('   Profile:', profile);
        console.error('   Profile role from Firestore:', profile.role);
        setView('WELCOME');
        return;
      }

      // Map role to EXACT portal view - NO fallbacks, NO shared routes
      let targetView: ViewState = 'WELCOME';
      
      if (role === 'admin') {
        targetView = 'ADMIN';
      } else if (role === 'cashier') {
        targetView = 'CASHIER';
      } else if (role === 'server') {
        targetView = 'SERVING_COUNTER';
      } else if (role === 'student') {
        targetView = 'HOME';
      }
      
      // CRITICAL DEBUG: Log all routing information
      console.log('🔍 Routing useEffect: Auth state check');
      console.log('   Profile exists:', !!profile);
      console.log('   Role from useAuth:', role);
      console.log('   Profile role from Firestore:', profile?.role);
      console.log('   Profile email:', profile?.email);
      console.log('   Current view:', view);
      console.log('   Target view for role:', targetView);
      console.log('   View matches target:', view === targetView);
      
      // CRITICAL: Always route to correct portal if view doesn't match
      // This fixes cases where user might be on wrong portal (e.g., HOME instead of SERVING_COUNTER)
      // This also handles post-login routing when useAuth updates
      
      // SPECIAL CASE: If staff user (cashier/server/admin) is on HOME view, force immediate redirect
      // This prevents staff from seeing student order pages
      if (view === 'HOME' && role !== 'student') {
        console.error('🚨 CRITICAL: Staff user detected on HOME view!');
        console.error('   Role:', role);
        console.error('   Profile email:', profile.email);
        console.error('   Redirecting immediately to:', targetView);
        setView(targetView);
        return;
      }
      
      if (view !== targetView) {
        console.log('🔄 Routing useEffect: CORRECTING ROUTE');
        console.log('   FROM:', view);
        console.log('   TO:', targetView);
        console.log('   FOR ROLE:', role);
        console.log('   PROFILE EMAIL:', profile.email);
        setView(targetView);
      } else {
        // View already matches - verify we're on the correct portal
        console.log('✅ Routing useEffect: Already on correct portal', targetView, 'for role', role);
      }
    } else {
      // User is not authenticated OR role is not resolved
      // Redirect to WELCOME if on any portal view
      const validPortalViews: ViewState[] = ['ADMIN', 'CASHIER', 'SERVING_COUNTER', 'HOME', 'PAYMENT', 'QR'];
      if (validPortalViews.includes(view)) {
        console.log('🔄 Routing useEffect: User not authenticated or role missing, redirecting from', view, 'to WELCOME');
        console.log('   Profile exists:', !!profile);
        console.log('   Role exists:', !!role);
        console.log('   Profile data:', profile ? { email: profile.email, role: profile.role } : 'null');
        setView('WELCOME');
      }
    }
  }, [profile, role, authLoading, view]);

  // Handle splash screen completion
  const handleSplashFinish = () => {
    setShowSplash(false);
  };

  const handleStartOrdering = async () => {
    // CRITICAL: Block navigation if auth is still loading
    if (authLoading) {
      console.log('⏸️ handleStartOrdering: Auth still loading, blocking navigation');
      return;
    }

    // Guest mode - create temporary profile in sessionStorage
    const { signInAsGuest } = await import('./services/auth');
    try {
      console.log('🚀 Starting guest ordering...');
      const guestProfile = await signInAsGuest('Campus Student', 'dayScholar');
      console.log('✅ Guest profile created:', guestProfile);
      
      // Profile is now stored in sessionStorage
      // CRITICAL: Route IMMEDIATELY to HOME (don't wait for polling)
      // We know it's a student role, so routing is safe
      // The routing useEffect will verify this is correct when useAuth updates
      console.log('🔄 Routing immediately to HOME for guest user');
      setView('HOME');
      
      // Trigger a storage event to notify useAuth immediately (faster than polling)
      // This ensures useAuth detects the profile quickly
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new StorageEvent('storage', {
          key: 'joe_guest_profile',
          newValue: JSON.stringify(guestProfile),
          storageArea: sessionStorage
        }));
      }
      
      // Also trigger a custom event for same-tab detection (polling handles this, but this is faster)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('guestProfileCreated', { detail: guestProfile }));
      }
      
    } catch (error) {
      console.error('❌ Error creating guest profile:', error);
      alert('Failed to start ordering. Please try again.');
    }
  };

  const navigateToHome = () => setView('HOME');
  const navigateToLogin = () => {
    // Force navigation to login view - override any routing logic
    setView('LOGIN');
  };
  const navigateToPayment = () => setView('PAYMENT');
  const navigateToQR = (orderId: string) => {
    console.log('🎯 Navigating to QR view for order:', orderId);
    setSelectedOrderId(orderId);
    setView('QR');
  };

  const handleLoginSuccess = async (userProfile: UserProfile) => {
    // Login success - IMMEDIATELY route based on role (zero flicker)
    console.log('🎯 handleLoginSuccess: Profile received:', {
      email: userProfile.email,
      role: userProfile.role
    });
    
    // Validate role exists
    if (!userProfile || !userProfile.role) {
      console.error('❌ Invalid profile in handleLoginSuccess:', userProfile);
      setView('WELCOME');
      return;
    }
    
    // Validate role is valid
    const validRoles = ['admin', 'cashier', 'server', 'student'];
    if (!validRoles.includes(userProfile.role)) {
      console.error('❌ Unknown role:', userProfile.role);
      setView('WELCOME');
      return;
    }
    
    // IMMEDIATE routing based on role (zero flicker)
    const routeMap: Record<string, ViewState> = {
      'admin': 'ADMIN',
      'cashier': 'CASHIER',
      'server': 'SERVING_COUNTER',
      'student': 'HOME'
    };
    
    const targetView = routeMap[userProfile.role] || 'WELCOME';
    
    console.log('✅ handleLoginSuccess: Routing immediately to', targetView, 'for role', userProfile.role);
    
    // Route immediately - useAuth will catch up via onAuthStateChange
    // This ensures instant perceived performance
    setView(targetView);
  };

  const handleLogout = async () => {
    console.log('🚪 handleLogout: Starting logout process...');
    
    // Set flag to prevent routing useEffect from redirecting back to portals
    logoutInProgressRef.current = true;
    
    try {
      // Force immediate view update to WELCOME FIRST
      // This ensures UI updates immediately, before auth state clears
      console.log('🔄 handleLogout: Setting view to WELCOME');
      setView('WELCOME');
      
      // Clear guest session (for guest users)
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('joe_guest_profile');
        console.log('✅ handleLogout: Cleared guest session');
      }
      
      // Sign out Firebase Auth (only if Firebase user exists)
      // This won't throw if no Firebase user (guest mode)
      if (user) {
        try {
          const { signOut } = await import('./services/auth');
          await signOut();
          console.log('✅ handleLogout: Signed out from Firebase');
        } catch (firebaseError: any) {
          // If no Firebase user (guest mode), this is expected - ignore error
          if (firebaseError.code !== 'auth/no-current-user') {
            console.error('❌ handleLogout: Firebase sign out error:', firebaseError);
          } else {
            console.log('ℹ️ handleLogout: No Firebase user to sign out (guest mode)');
          }
        }
      } else {
        console.log('ℹ️ handleLogout: No Firebase user to sign out (guest mode)');
      }
      
      // Profile will be cleared by useAuth hook via onAuthStateChange
      // Keep the logout flag active for a bit to prevent routing conflicts
      setTimeout(() => {
        logoutInProgressRef.current = false;
        console.log('✅ handleLogout: Logout flag cleared, routing can resume');
      }, 2000); // Give auth state time to clear
      
    } catch (error) {
      console.error('❌ handleLogout: Logout error:', error);
      // Force logout even on error - clear session and go to welcome
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('joe_guest_profile');
      }
      setView('WELCOME');
      // Still clear the flag after delay
      setTimeout(() => {
        logoutInProgressRef.current = false;
      }, 2000);
    }
  };

  // Show splash screen during initial load or until minimum display time
  if (showSplash) {
    return <SplashScreen onFinish={handleSplashFinish} minDisplayTime={2500} />;
  }

  // Show loading screen if auth state is still resolving (blocks routing until role is available)
  if (authLoading) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-background">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  // Render views with role-based protection
  // Each portal view is protected - only accessible to users with matching role
  switch (view) {
    case 'WELCOME':
      return <WelcomeView onStart={handleStartOrdering} onStaffLogin={navigateToLogin} disabled={authLoading} />;
    case 'LOGIN':
      return <LoginView onSuccess={handleLoginSuccess} onBack={() => setView('WELCOME')} />;
    case 'HOME':
      // Student portal - ONLY accessible to students
      // CRITICAL: If staff user (cashier/server/admin) lands here, redirect immediately
      if (profile && role) {
        if (role === 'student') {
          return <HomeView profile={profile} onProceed={navigateToPayment} onLogout={handleLogout} />;
        } else {
          // Staff user on student portal - this is a routing error
          console.error('❌ ROUTING ERROR: Staff user on HOME view');
          console.error('   Role:', role);
          console.error('   Profile email:', profile.email);
          console.error('   Profile role:', profile.role);
          // Force immediate redirect to correct portal
          const correctView = 
            role === 'admin' ? 'ADMIN' :
            role === 'cashier' ? 'CASHIER' :
            role === 'server' ? 'SERVING_COUNTER' :
            'WELCOME';
          console.error('   Redirecting to:', correctView);
          setView(correctView);
          return <WelcomeView onStart={handleStartOrdering} onStaffLogin={navigateToLogin} />;
        }
      }
      // No profile or role - redirect to welcome
      return <WelcomeView onStart={handleStartOrdering} onStaffLogin={navigateToLogin} />;
    case 'PAYMENT':
      // Payment view - only accessible to students
      if (profile && role === 'student') {
        return <PaymentView profile={profile} onBack={navigateToHome} onSuccess={navigateToQR} />;
      }
      // Role mismatch - redirect to welcome
      return <WelcomeView onStart={handleStartOrdering} onStaffLogin={navigateToLogin} />;
    case 'QR':
      // QR view - accessible to all authenticated users (students view their orders)
      return <QRView orderId={selectedOrderId!} onBack={navigateToHome} />;
    case 'STAFF':
      // Legacy staff view - redirect to appropriate portal
      if (profile && role) {
        if (role === 'server') {
          return <ServingCounterView profile={profile} onLogout={handleLogout} />;
        } else if (role === 'cashier') {
          return <CashierView profile={profile} onLogout={handleLogout} />;
        }
      }
      return <WelcomeView onStart={handleStartOrdering} onStaffLogin={navigateToLogin} />;
    case 'CASHIER':
      // Cashier portal - ONLY accessible to cashiers
      if (profile && role === 'cashier') {
        return <CashierView profile={profile} onLogout={handleLogout} />;
      }
      // Role mismatch - redirect to welcome
      console.warn('⚠️ Unauthorized access attempt to CASHIER portal. Role:', role);
      return <WelcomeView onStart={handleStartOrdering} onStaffLogin={navigateToLogin} />;
    case 'ADMIN':
      // Admin portal - ONLY accessible to admins
      if (profile && role === 'admin') {
        return <AdminDashboard profile={profile} onLogout={handleLogout} />;
      }
      // Role mismatch - redirect to welcome
      console.warn('⚠️ Unauthorized access attempt to ADMIN portal. Role:', role);
      return <WelcomeView onStart={handleStartOrdering} onStaffLogin={navigateToLogin} />;
    case 'SERVING_COUNTER':
      // Server portal - ONLY accessible to servers
      if (profile && role === 'server') {
        return <ServingCounterView profile={profile} onLogout={handleLogout} />;
      }
      // Role mismatch - redirect to welcome
      console.warn('⚠️ Unauthorized access attempt to SERVING_COUNTER portal. Role:', role);
      return <WelcomeView onStart={handleStartOrdering} onStaffLogin={navigateToLogin} />;
    default:
      return <WelcomeView onStart={handleStartOrdering} onStaffLogin={navigateToLogin} />;
  }
};

export default App;