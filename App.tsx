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
    // Guest mode - create temporary profile in sessionStorage
    const { signInAsGuest } = await import('./services/auth');
    try {
      console.log('🚀 Starting guest ordering...');
      const guestProfile = await signInAsGuest('Campus Student', 'dayScholar');
      console.log('✅ Guest profile created:', guestProfile);
      
      // Profile is now stored in sessionStorage
      // CRITICAL: Immediately route to HOME for smooth UX
      // The routing useEffect will verify this is correct when useAuth updates
      console.log('🔄 Immediately routing to HOME for guest user');
      setView('HOME');
      
      // The useAuth hook will detect the guest profile via polling
      // and the routing useEffect will verify we're on the correct view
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
    // Login success - validate profile and wait for useAuth to update
    // Routing will be handled by the routing useEffect based on useAuth state (single source of truth)
    console.log('🎯 handleLoginSuccess called with profile:', {
      email: userProfile.email,
      role: userProfile.role,
      active: userProfile.active,
      uid: userProfile.uid
    });
    
    // Validate role exists
    if (!userProfile || !userProfile.role) {
      console.error('❌ Invalid profile in handleLoginSuccess:', userProfile);
      console.error('   Profile data:', JSON.stringify(userProfile, null, 2));
      setView('WELCOME');
      return;
    }
    
    // Validate role is valid
    const validRoles = ['admin', 'cashier', 'server', 'student'];
    if (!validRoles.includes(userProfile.role)) {
      console.error('❌ Unknown role:', userProfile.role);
      console.error('   Valid roles:', validRoles);
      setView('WELCOME');
      return;
    }
    
    // CRITICAL: Map role to expected view for verification
    const expectedView = 
      userProfile.role === 'admin' ? 'ADMIN' :
      userProfile.role === 'cashier' ? 'CASHIER' :
      userProfile.role === 'server' ? 'SERVING_COUNTER' :
      userProfile.role === 'student' ? 'HOME' :
      'WELCOME';
    
    console.log('✅ handleLoginSuccess: Profile validated');
    console.log('   Role:', userProfile.role);
    console.log('   Expected view:', expectedView);
    console.log('   Waiting for useAuth to update and routing useEffect to route...');
    
    // Close login view - routing useEffect will handle navigation based on useAuth state
    // The useAuth hook will update when onAuthStateChange fires after signIn completes
    // This ensures single source of truth - routing always uses useAuth profile/role
    setView('WELCOME'); // Temporary - routing useEffect will immediately correct this
    
    // Wait a moment and verify routing happened correctly
    setTimeout(() => {
      console.log('🔍 handleLoginSuccess: Post-login verification');
      console.log('   Current view:', view);
      console.log('   Expected view:', expectedView);
      console.log('   useAuth role:', role);
      console.log('   useAuth profile role:', profile?.role);
      if (view !== expectedView && role === userProfile.role) {
        console.warn('⚠️ handleLoginSuccess: View not corrected by routing useEffect, forcing correction');
        setView(expectedView);
      }
    }, 1000);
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
      return <WelcomeView onStart={handleStartOrdering} onStaffLogin={navigateToLogin} />;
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