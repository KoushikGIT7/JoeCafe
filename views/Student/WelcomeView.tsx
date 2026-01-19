
import React from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import Logo from '../../components/Logo';

interface WelcomeViewProps {
  onStart: () => void;
  onStaffLogin: () => void;
  disabled?: boolean; // Disable button while auth is loading
}

const WelcomeView: React.FC<WelcomeViewProps> = ({ onStart, onStaffLogin, disabled = false }) => {
  return (
    <div className="h-screen w-full flex flex-col items-center justify-between p-8 bg-white max-w-md mx-auto relative overflow-hidden">
      {/* Background Decor */}
      <div className="absolute -top-24 -left-24 w-64 h-64 bg-primary/5 rounded-full blur-3xl" />
      <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-accent/10 rounded-full blur-3xl" />

      <div className="w-full flex justify-end">
        <button 
          onClick={onStaffLogin}
          className="flex items-center gap-2 text-xs sm:text-sm font-black text-textSecondary uppercase tracking-widest hover:text-primary transition-all py-3 px-5 bg-gray-50 rounded-full border border-black/5 min-h-[44px]"
        >
          <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
          <span className="hidden sm:inline">Admin Login</span>
          <span className="sm:hidden">Login</span>
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center text-center px-4">
        <Logo size="xl" className="mb-6 sm:mb-8" />
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-textMain leading-tight">
          Fast meals.<br />Zero chaos.
        </h1>
        <p className="mt-4 sm:mt-6 text-textSecondary text-base sm:text-lg md:text-xl px-4 sm:px-6">
          Order your favorite college meals in seconds. No queues, just food.
        </p>
      </div>

      <div className="w-full">
        <button
          onClick={onStart}
          disabled={disabled}
          className="w-full bg-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-5 rounded-2xl flex items-center justify-center transition-all active:scale-95 shadow-lg shadow-primary/20 min-h-[56px] text-lg"
        >
          Start Ordering
          <ArrowRight className="ml-2 w-6 h-6" />
        </button>
        <p className="text-center text-sm text-textSecondary mt-6">
          Designed for Day Scholars @ Campus
        </p>
      </div>
    </div>
  );
};

export default WelcomeView;
