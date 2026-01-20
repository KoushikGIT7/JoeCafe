import React, { useState, useMemo, useEffect } from 'react';
import { 
  LogOut, ShoppingBag, Plus, Minus, Search, Loader2, 
  Menu, X as CloseIcon, User, Clock, ShieldCheck, 
  ChevronRight, MapPin, Coffee, ShoppingCart, Zap, CheckCircle2, AlertCircle
} from 'lucide-react';
import { UserProfile, MenuItem, CartItem, Order } from '../../types';
import { CATEGORIES } from '../../constants';
import { listenToMenu, listenToUserOrders, saveCartDraft } from '../../services/firestore-db';
import { onSnapshot, collection, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import Logo from '../../components/Logo';

interface HomeViewProps {
  profile: UserProfile | null;
  onProceed: () => void;
  onLogout: () => void;
}

const HomeView: React.FC<HomeViewProps> = ({ profile, onProceed, onLogout }) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('Breakfast');
  const [cart, setCart] = useState<Record<string, CartItem>>({});
  const [search, setSearch] = useState('');
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [showRejectNotice, setShowRejectNotice] = useState(false);

  useEffect(() => {
    const unsubscribe = listenToMenu((items) => {
      setMenu(items);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (profile?.uid) {
      const unsubMain = listenToUserOrders(profile.uid, (orders) => {
        setMyOrders(orders);
      });

      // Listen for rejected/cancelled to show banner and ensure removal
      const rejectedQuery = query(
        collection(db, 'orders'),
        where('userId', '==', profile.uid),
        where('paymentStatus', '==', 'REJECTED')
      );
      const unsubRejected = onSnapshot(rejectedQuery, (snap: any) => {
        if (!snap.empty) {
          setShowRejectNotice(true);
          setTimeout(() => setShowRejectNotice(false), 3000);
        }
      });

      return () => {
        unsubMain();
        unsubRejected();
      };
    }
  }, [profile?.uid]);

  const activeOrder = useMemo(() => {
    return myOrders.find(o => o.orderStatus !== 'SERVED' && o.orderStatus !== 'CANCELLED' && o.paymentStatus !== 'REJECTED');
  }, [myOrders]);

  useEffect(() => {
    const savedCart = localStorage.getItem('joe_cart');
    if (savedCart) {
      try {
        const parsed = JSON.parse(savedCart) as CartItem[];
        const cartMap: Record<string, CartItem> = {};
        parsed.forEach(item => { cartMap[item.id] = item; });
        setCart(cartMap);
      } catch (e) {
        console.error("Cart restore error", e);
      }
    }
  }, []);

  const cartItemsCount = Object.keys(cart).reduce((acc: number, key: string) => {
    const item = cart[key];
    return acc + (item ? item.quantity : 0);
  }, 0);

  const cartTotal = Object.keys(cart).reduce((acc: number, key: string) => {
    const item = cart[key];
    return acc + (item ? (item.price * item.quantity) : 0);
  }, 0);

  const filteredMenu = useMemo(() => {
    return menu.filter(item => 
      item.category === selectedCategory && 
      item.name.toLowerCase().includes(search.toLowerCase())
    );
  }, [selectedCategory, search, menu]);

  const updateCart = (item: MenuItem, delta: number) => {
    setCart(prev => {
      const newCart = { ...prev };
      if (!newCart[item.id]) {
        if (delta > 0) newCart[item.id] = { ...item, quantity: 1 };
      } else {
        newCart[item.id].quantity += delta;
        if (newCart[item.id].quantity <= 0) delete newCart[item.id];
      }
      const cartArray = Object.values(newCart);
      localStorage.setItem('joe_cart', JSON.stringify(cartArray));
      // Sync draft cart to Firestore for reliability
      if (profile?.uid) {
        saveCartDraft(profile.uid, cartArray);
      }
      return newCart;
    });
  };

  const formatTime = (ts?: number) => {
    if (!ts) return '';
    return new Date(ts).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="min-h-screen bg-background pb-32 max-w-md mx-auto relative overflow-x-hidden">
      {/* Profile Drawer Overlay */}
      {isDrawerOpen && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] transition-opacity animate-in fade-in duration-300"
          onClick={() => setIsDrawerOpen(false)}
        />
      )}

      {/* Profile Drawer Slide-out */}
      <aside className={`
        fixed inset-y-0 left-0 w-4/5 bg-white z-[110] transition-transform duration-500 p-8 shadow-2xl flex flex-col
        ${isDrawerOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="flex justify-between items-center mb-12">
          <Logo size="sm" />
          <button onClick={() => setIsDrawerOpen(false)} className="p-3 bg-gray-50 rounded-2xl text-textSecondary active:scale-90 transition-all">
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col items-center mb-10 text-center">
          <div className="w-24 h-24 bg-primary text-white rounded-[2.5rem] flex items-center justify-center font-black text-4xl shadow-2xl shadow-primary/20 mb-4 border-4 border-white">
            {profile?.name?.[0] || 'U'}
          </div>
          <h3 className="text-2xl font-black text-textMain tracking-tight">{profile?.name || 'Explorer'}</h3>
          <p className="text-[10px] text-textSecondary font-black uppercase tracking-widest mt-2 px-4 py-1.5 bg-gray-50 rounded-full border border-black/5">
            {profile?.studentType || 'Day Scholar'}
          </p>
        </div>

        <div className="space-y-4 flex-1 overflow-y-auto hide-scrollbar">
          <div className="p-6 bg-primary/5 rounded-[2rem] border border-primary/10">
             <div className="flex items-center gap-3 mb-6 text-primary">
               <Clock className="w-5 h-5" />
               <span className="text-[10px] font-black uppercase tracking-widest">Recent Activity</span>
             </div>
             {myOrders.slice(0, 3).length > 0 ? (
               <div className="space-y-4">
                 {myOrders.slice(0, 3).map(order => (
                   <div key={order.id} className="flex justify-between items-center bg-white p-4 rounded-2xl shadow-sm border border-black/5">
                     <div className="min-w-0">
                        <p className="text-xs font-black text-textMain truncate">#{order.id.slice(-6).toUpperCase()}</p>
                        <p className="text-[9px] text-textSecondary font-bold mt-0.5">₹{order.totalAmount} • {new Date(order.createdAt).toLocaleDateString()}</p>
                     </div>
                     <span className={`text-[8px] font-black uppercase px-2 py-1 rounded-full ${order.orderStatus === 'SERVED' ? 'bg-success/10 text-success' : 'bg-cash/10 text-cash'}`}>
                       {order.orderStatus}
                     </span>
                   </div>
                 ))}
               </div>
             ) : (
               <div className="text-center py-4">
                 <p className="text-xs font-bold text-primary/40 italic">No orders logged yet.</p>
               </div>
             )}
          </div>

          <div className="space-y-2 pt-4">
            <button className="w-full flex items-center justify-between p-5 bg-white border border-black/5 rounded-2xl group active:scale-95 transition-all">
              <div className="flex items-center gap-4">
                <div className="p-2.5 bg-gray-50 text-textSecondary rounded-xl group-hover:bg-primary/10 group-hover:text-primary transition-colors"><User className="w-5 h-5" /></div>
                <span className="text-sm font-black text-textMain">Profile Settings</span>
              </div>
              <ChevronRight className="w-4 h-4 text-textSecondary group-hover:translate-x-1 transition-all" />
            </button>

            <button className="w-full flex items-center justify-between p-5 bg-white border border-black/5 rounded-2xl group active:scale-95 transition-all">
              <div className="flex items-center gap-4">
                <div className="p-2.5 bg-gray-50 text-textSecondary rounded-xl group-hover:bg-blue-50 group-hover:text-blue-500 transition-colors"><ShieldCheck className="w-5 h-5" /></div>
                <span className="text-sm font-black text-textMain">Campus Security</span>
              </div>
              <ChevronRight className="w-4 h-4 text-textSecondary group-hover:translate-x-1 transition-all" />
            </button>
          </div>
        </div>

        <button 
          onClick={onLogout}
          className="w-full py-5 bg-error/5 text-error rounded-[1.5rem] font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 active:scale-95 hover:bg-error hover:text-white transition-all mt-8"
        >
          <LogOut className="w-4 h-4" /> End Session
        </button>
      </aside>

      {/* Main Home Header */}
      <div className="sticky top-0 bg-white/80 backdrop-blur-xl z-40 p-4 shadow-sm border-b border-black/5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsDrawerOpen(true)}
              className="w-12 h-12 bg-white border border-black/5 rounded-2xl flex items-center justify-center text-textMain active:scale-90 transition-all shadow-sm hover:border-primary/20"
            >
              <Menu className="w-6 h-6" />
            </button>
            <div>
              <p className="text-[10px] font-black text-textSecondary uppercase tracking-widest">Logged in as,</p>
              <h2 className="text-lg font-black text-textMain tracking-tighter truncate max-w-[120px]">{profile?.name || 'Explorer'}</h2>
            </div>
          </div>
          <div className="flex items-center gap-2 px-4 py-2 bg-primary/5 text-primary rounded-full border border-primary/10">
             <MapPin className="w-3 h-3" />
             <span className="text-[9px] font-black uppercase tracking-tighter">Main Node</span>
          </div>
        </div>

        <div className="relative mb-4">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-textSecondary" />
          <input 
            type="text" 
            placeholder="Search meal engine..." 
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-gray-50 border-none rounded-[1.25rem] py-4 pl-12 pr-4 focus:ring-2 focus:ring-primary/20 text-sm font-bold outline-none shadow-inner"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-1">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-6 py-3 rounded-full text-[10px] font-black uppercase tracking-[0.15em] whitespace-nowrap transition-all active:scale-95 ${
                selectedCategory === cat 
                ? 'bg-primary text-white shadow-lg shadow-primary/20' 
                : 'bg-background text-textSecondary border border-transparent hover:border-black/10'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {showRejectNotice && (
        <div className="mx-4 my-3 bg-error/10 border border-error/20 text-error rounded-2xl p-4 flex items-center gap-3 animate-in fade-in duration-200">
          <AlertCircle className="w-5 h-5" />
          <div>
            <p className="text-sm font-black">Payment rejected by cashier</p>
            <p className="text-xs text-error/80">Please review and place a new order.</p>
          </div>
        </div>
      )}

      {/* Live Order Tracker Banner */}
      {activeOrder && (
        <div className="p-4 animate-in slide-in-from-top-4 duration-500">
           <div className={`p-5 rounded-[2rem] shadow-xl border-l-8 flex flex-col gap-4 relative overflow-hidden ${
             activeOrder.paymentStatus === 'PENDING' 
             ? 'bg-cash/5 border-cash' 
             : 'bg-primary/5 border-primary'
           }`}>
             <div className="absolute top-0 right-0 w-32 h-32 bg-current opacity-[0.03] -mr-8 -mt-8 rounded-full" />
             <div className="flex justify-between items-start">
               <div>
                 <div className="flex items-center gap-2 mb-1">
                   <Zap className={`w-3 h-3 ${activeOrder.paymentStatus === 'PENDING' ? 'text-cash' : 'text-primary'} animate-pulse`} />
                   <p className="text-[10px] font-black uppercase tracking-widest text-textSecondary">Active Order Status</p>
                 </div>
                 <h4 className="text-xl font-black text-textMain tracking-tighter">
                   {activeOrder.paymentStatus === 'PENDING' ? 'Awaiting Cash' : 'Preparing Meal'}
                 </h4>
               </div>
               <div className="bg-white/80 backdrop-blur px-4 py-2 rounded-2xl border border-black/5 shadow-sm text-center">
                  <p className="text-[8px] font-black text-textSecondary uppercase tracking-widest mb-0.5">Token</p>
                  <p className="text-xs font-black text-textMain">#{activeOrder.id.slice(-6).toUpperCase()}</p>
               </div>
             </div>
             
             <div className="flex items-center gap-4 mt-2">
                <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                   <div 
                    className={`h-full transition-all duration-1000 ${activeOrder.paymentStatus === 'PENDING' ? 'w-1/3 bg-cash' : 'w-2/3 bg-primary'}`} 
                   />
                </div>
                <p className="text-[10px] font-black text-textSecondary uppercase tracking-widest whitespace-nowrap">
                   {activeOrder.paymentStatus === 'PENDING' ? '1 of 3 Steps' : '2 of 3 Steps'}
                </p>
             </div>

             <div className="flex items-center gap-3">
               <div className={`p-2 rounded-xl ${activeOrder.paymentStatus === 'PENDING' ? 'bg-cash/10 text-cash' : 'bg-primary/10 text-primary'}`}>
                 <CheckCircle2 className="w-4 h-4" />
               </div>
               <p className="text-[10px] font-bold text-textSecondary leading-tight">
                 {activeOrder.paymentStatus === 'PENDING' 
                   ? 'Please visit the counter to confirm your order payment.' 
                   : 'Payment confirmed! Head to the serving counter to scan your token.'}
               </p>
             </div>
           </div>
        </div>
      )}

      {/* Dynamic Menu Container */}
      {loading ? (
        <div className="p-24 flex justify-center">
          <Loader2 className="w-10 h-10 text-primary animate-spin opacity-40" />
        </div>
      ) : filteredMenu.length === 0 ? (
        <div className="p-20 text-center space-y-6">
          <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto border border-black/5">
            <Search className="w-8 h-8 text-textSecondary/20" />
          </div>
          <div className="space-y-1">
            <p className="font-black text-textMain uppercase text-xs tracking-widest">Null Reference</p>
            <p className="text-[10px] text-textSecondary font-bold">No assets found in current category.</p>
          </div>
        </div>
      ) : (
        <div className="p-4 grid grid-cols-2 gap-4 animate-in fade-in duration-500">
          {filteredMenu.map(item => (
            <div key={item.id} className="bg-white rounded-[2.5rem] overflow-hidden shadow-sm border border-black/5 group hover:border-primary/20 transition-all flex flex-col active:scale-[0.98]">
              <div className="h-32 bg-gray-100 overflow-hidden relative">
                <img 
                  src={item.imageUrl || 'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&q=80&w=400'} 
                  alt={item.name} 
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.src = 'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&q=80&w=400';
                  }}
                />
                <div className="absolute top-4 right-4 bg-white/95 backdrop-blur px-3 py-1.5 rounded-xl text-xs font-black text-textMain shadow-lg border border-black/5">
                  ₹{item.price}
                </div>
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between">
                <h3 className="font-black text-textMain text-xs leading-relaxed mb-4">{item.name}</h3>
                <div className="flex items-center justify-between">
                  {cart[item.id] ? (
                    <div className="flex items-center gap-2 bg-gray-50 rounded-2xl p-1 w-full justify-between border border-black/5">
                      <button 
                        onClick={() => updateCart(item, -1)}
                        className="w-9 h-9 flex items-center justify-center bg-white text-textMain rounded-xl shadow-sm active:scale-75 transition-all border border-black/5"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-black text-xs text-textMain">{cart[item.id].quantity}</span>
                      <button 
                        onClick={() => updateCart(item, 1)}
                        className="w-9 h-9 flex items-center justify-center bg-primary text-white rounded-xl shadow-lg active:scale-75 transition-all"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button 
                      onClick={() => updateCart(item, 1)}
                      className="w-full py-3.5 flex items-center justify-center gap-2 bg-primary/5 text-primary text-[10px] font-black uppercase tracking-widest rounded-2xl border border-primary/20 hover:bg-primary hover:text-white transition-all active:scale-95"
                    >
                      <Plus className="w-3 h-3" /> Add Item
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Floating Cart Indicator */}
      {cartItemsCount > 0 && (
        <div className="fixed bottom-0 left-0 right-0 p-6 bg-white/80 backdrop-blur-2xl border-t border-black/5 z-40 animate-in slide-in-from-bottom-full duration-700">
          <div className="max-w-md mx-auto flex items-center justify-between gap-8">
            <div className="flex flex-col">
              <span className="text-[9px] font-black text-textSecondary uppercase tracking-widest">{cartItemsCount} Units Selected</span>
              <span className="text-2xl font-black text-textMain tracking-tight">₹{cartTotal}</span>
            </div>
            <button 
              onClick={onProceed}
              className="flex-1 bg-primary text-white font-black text-xs uppercase tracking-widest py-5 rounded-[1.75rem] flex items-center justify-center gap-3 shadow-2xl shadow-primary/30 active:scale-95 transition-all group"
            >
              Process Order
              <ShoppingBag className="w-5 h-5 group-hover:rotate-12 transition-transform" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default HomeView;