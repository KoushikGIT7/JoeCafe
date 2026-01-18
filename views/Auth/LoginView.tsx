import React, { useState } from 'react';
import { ChevronLeft, Mail, Lock, Loader2, ArrowRight } from 'lucide-react';
import Logo from '../../components/Logo';

interface LoginViewProps {
  onSuccess: (role: 'admin' | 'server' | 'cashier') => void;
  onBack: () => void;
}

const LoginView: React.FC<LoginViewProps> = ({ onSuccess, onBack }) => {
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    // Simulated auth - check credentials and determine role
    setTimeout(() => {
      setLoading(false);
      
      // Server/Kitchen credentials
      if (email === 'server@joe.com' && password === 'server123') {
        onSuccess('server');
        return;
      }
      
      // Cashier credentials
      if (email === 'cashier@joe.com' && password === 'cashier123') {
        onSuccess('cashier');
        return;
      }
      
      // Admin credentials (default)
      if ((email === 'admin@joe.com' && password === 'admin123') || !email) {
        onSuccess('admin');
        return;
      }
      
      // Invalid credentials
      alert('Invalid credentials. Try:\nServer: server@joe.com / server123\nCashier: cashier@joe.com / cashier123\nAdmin: admin@joe.com / admin123');
    }, 1000);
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