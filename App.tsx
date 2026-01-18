import React, { useState, useEffect } from 'react';
import { UserProfile } from './types';
import { onAuthStateChange } from './services/auth';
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
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSplash, setShowSplash] = useState(true);
  const [view, setView] = useState<ViewState>('WELCOME');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  // Initialize Firebase auth state listener
  useEffect(() => {
    // Initialize menu on first load
    initializeMenu();

    const unsubscribe = onAuthStateChange((firebaseUser, userProfile) => {
      if (userProfile) {
        setProfile(userProfile);
        
        // Route based on role
        if (userProfile.role === 'admin') {
          setView('ADMIN');
        } else if (userProfile.role === 'cashier') {
          setView('CASHIER');
        } else if (userProfile.role === 'server') {
          setView('SERVING_COUNTER');
        } else if (userProfile.role === 'student') {
          setView('HOME');
        } else {
          setView('WELCOME');
        }
      } else {
        setProfile(null);
        setView('WELCOME');
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Handle splash screen completion
  const handleSplashFinish = () => {
    setShowSplash(false);
  };

  const handleStartOrdering = async () => {
    // Guest mode - create temporary profile
    const { signInAsGuest } = await import('./services/auth');
    try {
      const guestProfile = await signInAsGuest('Campus Student', 'dayScholar');
      setProfile(guestProfile);
      setView('HOME');
    } catch (error) {
      console.error('Error creating guest profile:', error);
      alert('Failed to start ordering. Please try again.');
    }
  };

  const navigateToHome = () => setView('HOME');
  const navigateToLogin = () => setView('LOGIN');
  const navigateToPayment = () => setView('PAYMENT');
  const navigateToQR = (orderId: string) => {
    console.log('🎯 Navigating to QR view for order:', orderId);
    setSelectedOrderId(orderId);
    setView('QR');
  };

  const handleLoginSuccess = async (userProfile: UserProfile) => {
    setProfile(userProfile);
    // Immediately route based on role
    if (userProfile.role === 'admin') {
      setView('ADMIN');
    } else if (userProfile.role === 'cashier') {
      setView('CASHIER');
    } else if (userProfile.role === 'server') {
      setView('SERVING_COUNTER');
    } else if (userProfile.role === 'student') {
      setView('HOME');
    } else {
      setView('WELCOME');
    }
  };

  const handleLogout = async () => {
    const { signOut } = await import('./services/auth');
    try {
      await signOut();
      // Clear guest session if exists
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('joe_guest_profile');
      }
      setProfile(null);
      setView('WELCOME');
    } catch (error) {
      console.error('Logout error:', error);
      // Force logout even if error
      setProfile(null);
      setView('WELCOME');
    }
  };

  // Show splash screen during initial load or until minimum display time
  if (showSplash) {
    return <SplashScreen onFinish={handleSplashFinish} minDisplayTime={2500} />;
  }

  // Show loading screen if still initializing (should be rare after splash)
  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-background">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  switch (view) {
    case 'WELCOME':
      return <WelcomeView onStart={handleStartOrdering} onStaffLogin={navigateToLogin} />;
    case 'LOGIN':
      return <LoginView onSuccess={handleLoginSuccess} onBack={() => setView('WELCOME')} />;
    case 'HOME':
      return <HomeView profile={profile} onProceed={navigateToPayment} onLogout={handleLogout} />;
    case 'PAYMENT':
      return <PaymentView profile={profile!} onBack={navigateToHome} onSuccess={navigateToQR} />;
    case 'QR':
      return <QRView orderId={selectedOrderId!} onBack={navigateToHome} />;
    case 'STAFF':
      return <StaffScannerView profile={profile!} onLogout={handleLogout} />;
    case 'CASHIER':
      return <CashierView profile={profile!} onLogout={handleLogout} />;
    case 'ADMIN':
      return <AdminDashboard profile={profile!} onLogout={handleLogout} />;
    case 'SERVING_COUNTER':
      return <ServingCounterView profile={profile!} />;
    default:
      return <AdminDashboard profile={profile!} onLogout={handleLogout} />;
  }
};

export default App;