
import React from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import Logo from '../../components/Logo';

interface WelcomeViewProps {
  onStart: () => void;
  onStaffLogin: () => void;
}

const WelcomeView: React.FC<WelcomeViewProps> = ({ onStart, onStaffLogin }) => {
  return (
    <div className="h-screen w-full flex flex-col items-center justify-between p-8 bg-white max-w-md mx-auto relative overflow-hidden">
      {/* Background Decor */}
      <div className="absolute -top-24 -left-24 w-64 h-64 bg-primary/5 rounded-full blur-3xl" />
      <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-accent/10 rounded-full blur-3xl" />

      <div className="w-full flex justify-end">
        <button 
          onClick={onStaffLogin}
          className="flex items-center gap-2 text-[10px] font-black text-textSecondary uppercase tracking-widest hover:text-primary transition-all py-2 px-4 bg-gray-50 rounded-full border border-black/5"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-primary" />
          Admin Login
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center text-center">
        <Logo size="xl" className="mb-4" />
        <h1 className="text-3xl font-bold text-textMain leading-tight">
          Fast meals.<br />Zero chaos.
        </h1>
        <p className="mt-4 text-textSecondary text-lg px-6">
          Order your favorite college meals in seconds. No queues, just food.
        </p>
      </div>

      <div className="w-full">
        <button
          onClick={onStart}
          className="w-full bg-primary hover:bg-primary/90 text-white font-bold py-5 rounded-2xl flex items-center justify-center transition-all active:scale-95 shadow-lg shadow-primary/20"
        >
          Start Ordering
          <ArrowRight className="ml-2 w-5 h-5" />
        </button>
        <p className="text-center text-sm text-textSecondary mt-6">
          Designed for Day Scholars @ Campus
        </p>
      </div>
    </div>
  );
};

export default WelcomeView;
