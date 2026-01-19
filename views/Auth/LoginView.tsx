import React, { useState } from 'react';
import { ChevronLeft, Mail, Lock, Loader2, ArrowRight } from 'lucide-react';
import Logo from '../../components/Logo';
import { signIn, getUserProfile } from '../../services/auth';
import { UserProfile } from '../../types';

interface LoginViewProps {
  onSuccess: (profile: UserProfile) => void;
  onBack: () => void;
}

const LoginView: React.FC<LoginViewProps> = ({ onSuccess, onBack }) => {
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    
    // Add timeout to prevent infinite loading (10 seconds max)
    const timeoutId = setTimeout(() => {
      if (loading) {
        setError('Login is taking too long. Please check your connection and try again.');
        setLoading(false);
      }
    }, 10000);
    
    try {
      console.log('🔐 LoginView: Attempting sign in for', email);
      
      // Sign in with Firebase - now returns both user and profile
      const { user: firebaseUser, profile: userProfile } = await signIn(email, password);
      
      clearTimeout(timeoutId);
      
      // Profile is now guaranteed to exist from signIn
      if (!userProfile) {
        throw new Error('Failed to load user profile. Please try again.');
      }
      
      // Validate profile has required fields
      if (!userProfile.role) {
        console.error('❌ LoginView: Profile missing role:', userProfile);
        throw new Error('User profile is incomplete (missing role). Please contact administrator.');
      }
      
      // Check active status - deactivated users cannot login
      if (!userProfile.active) {
        throw new Error('Your account has been deactivated. Please contact administrator.');
      }
      
      // Log successful login for debugging
      console.log('✅ LoginView: Login successful:', {
        email: userProfile.email,
        role: userProfile.role,
        active: userProfile.active,
        uid: userProfile.uid
      });
      
      // All roles allowed through - routing will handle portal access
      // handleLoginSuccess will route immediately based on role
      onSuccess(userProfile);
      setLoading(false);
    } catch (err: any) {
      clearTimeout(timeoutId);
      console.error('❌ LoginView: Login error:', err);
      setError(err.message || 'Invalid credentials. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="h-screen w-full flex flex-col items-center justify-center p-8 bg-white max-w-md mx-auto relative overflow-hidden">
      <div className="absolute top-0 left-0 p-6">
        <button onClick={onBack} className="p-3 bg-gray-50 rounded-2xl text-textSecondary active:scale-90 transition-all">
          <ChevronLeft className="w-5 h-5" />
        </button>
      </div>

      <div className="w-full text-center mb-12">
        <Logo size="lg" className="mb-6 justify-center" />
        <h2 className="text-3xl font-black text-textMain tracking-tighter">System Access</h2>
        <p className="text-textSecondary text-sm font-bold mt-2">Enter node credentials to continue</p>
      </div>

      <form onSubmit={handleSubmit} className="w-full space-y-4">
        <div className="space-y-2">
          <label className="text-[10px] font-black uppercase tracking-widest text-textSecondary ml-1">Email Address</label>
          <div className="relative">
            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-textSecondary" />
            <input 
              type="email" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-gray-50 border-none rounded-2xl py-4 pl-12 pr-4 text-sm font-bold outline-none focus:ring-2 focus:ring-primary/20"
              placeholder="server@joe.com or admin@joe.com"
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-[10px] font-black uppercase tracking-widest text-textSecondary ml-1">Password</label>
          <div className="relative">
            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-textSecondary" />
            <input 
              type="password" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-gray-50 border-none rounded-2xl py-4 pl-12 pr-4 text-sm font-bold outline-none focus:ring-2 focus:ring-primary/20"
              placeholder="••••••••"
              required
            />
          </div>
        </div>

        {error && (
          <div className="bg-error/10 border border-error/20 text-error text-sm font-bold p-3 rounded-xl">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-primary text-white font-black py-5 rounded-2xl flex items-center justify-center transition-all active:scale-95 shadow-xl shadow-primary/20 disabled:opacity-50 mt-8"
        >
          {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : (
            <>
              Authorize Access
              <ArrowRight className="ml-2 w-5 h-5" />
            </>
          )}
        </button>
      </form>
    </div>
  );
};

export default LoginView;