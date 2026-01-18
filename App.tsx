import React, { useState, useEffect } from 'react';
import { UserProfile } from './types';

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

const LoadingScreen = () => (
  <div className="h-screen w-full flex items-center justify-center bg-background">
    <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
  </div>
);

type ViewState = 'WELCOME' | 'LOGIN' | 'HOME' | 'PAYMENT' | 'QR' | 'STAFF' | 'CASHIER' | 'ADMIN' | 'SERVING_COUNTER';

const App: React.FC = () => {
  // Load profile from localStorage on mount (for guest mode persistence)
  const loadProfileFromStorage = (): UserProfile | null => {
    try {
      const stored = localStorage.getItem('joe_student_profile');
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.error('Error loading profile from storage:', e);
    }
    return null;
  };

  const [profile, setProfile] = useState<UserProfile | null>(loadProfileFromStorage());
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<ViewState>(profile ? 'HOME' : 'WELCOME');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  // Save profile to localStorage whenever it changes
  useEffect(() => {
    if (profile) {
      localStorage.setItem('joe_student_profile', JSON.stringify(profile));
    } else {
      localStorage.removeItem('joe_student_profile');
    }
  }, [profile]);

  useEffect(() => {
    setLoading(false);
  }, []);

  const handleStartOrdering = () => {
    const studentUser: UserProfile = {
      uid: 'student_' + Math.random().toString(36).substr(2, 9),
      name: 'Campus Student',
      email: 'student@campus.edu',
      role: 'student',
      active: true,
      createdAt: Date.now(),
      studentType: 'dayScholar'
    };
    setProfile(studentUser);
    setView('HOME');
  };

  const navigateToHome = () => setView('HOME');
  const navigateToLogin = () => setView('LOGIN');
  const navigateToPayment = () => setView('PAYMENT');
  const navigateToQR = (orderId: string) => {
    console.log('🎯 Navigating to QR view for order:', orderId);
    setSelectedOrderId(orderId);
    setView('QR');
  };

  const handleLoginSuccess = (role: 'admin' | 'server' | 'cashier') => {
    let userProfile: UserProfile;
    
    if (role === 'server') {
      userProfile = {
        uid: 'server_01',
        name: 'Kitchen Server',
        email: 'server@joe.com',
        role: 'server',
        active: true,
        createdAt: Date.now()
      };
      setProfile(userProfile);
      setView('SERVING_COUNTER');
    } else if (role === 'cashier') {
      userProfile = {
        uid: 'cash_01',
        name: 'Cashier Node',
        email: 'cashier@joe.com',
        role: 'cashier',
        active: true,
        createdAt: Date.now()
      };
      setProfile(userProfile);
      setView('CASHIER');
    } else {
      userProfile = {
        uid: 'admin_root',
        name: 'Root Administrator',
        email: 'admin@joe.com',
        role: 'admin',
        active: true,
        createdAt: Date.now()
      };
      setProfile(userProfile);
      setView('ADMIN');
    }
  };

  const handleLogout = () => {
    setProfile(null);
    localStorage.removeItem('joe_student_profile');
    setView('WELCOME');
  };

  if (loading) return <LoadingScreen />;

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