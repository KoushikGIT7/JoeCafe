
import React, { useState, useEffect, useRef } from 'react';
import { CheckCircle, AlertCircle, Scan, Search } from 'lucide-react';
import { UserProfile, Order } from '../../types';
import { listenToActiveOrders, listenToPendingItems, serveItem, validateQRForServing, PendingItem } from '../../services/firestore-db';
import { initializeScanner, getScanner } from '../../services/scanner';

interface ServingCounterViewProps {
  profile: UserProfile;
}

interface ReadyItem {
  orderId: string;
  orderNumber: string;
  itemId: string;
  itemName: string;
  imageUrl: string;
  remainingQty: number;
  orderedQty: number;
  servedQty: number;
}

const ServingCounterView: React.FC<ServingCounterViewProps> = ({ profile }) => {
  const [readyItems, setReadyItems] = useState<ReadyItem[]>([]);
  const [pendingItems, setPendingItems] = useState<PendingItem[]>([]);
  const [error, setError] = useState<{ type: string; message: string } | null>(null);
  const [servingKey, setServingKey] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isOnline, setIsOnline] = useState(true);
  const [orderSearch, setOrderSearch] = useState('');
  const [searchResults, setSearchResults] = useState<PendingItem[]>([]);

  // Initialize hardware scanner
  useEffect(() => {
    const scanner = initializeScanner({
      suffixKey: "Enter",
      autoFocus: true,
      disableBeep: false,
    });

    scanner.onScan((data) => {
      handleQRScanFromScanner(data);
    });

    return () => {
      scanner.destroy();
    };
  }, []);

  // Offline detection
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    setIsOnline(navigator.onLine);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Listen to active orders and extract ready items (ONLY from scanned orders)
  useEffect(() => {
    const unsubscribe = listenToActiveOrders((orders) => {
      const ready: ReadyItem[] = [];
      
      // Only process orders that have been scanned (qrStatus = USED, scannedAt exists)
      orders
        .filter(order => order.qrStatus === 'USED' && order.scannedAt !== undefined)
        .forEach(order => {
          order.items.forEach(item => {
            const remainingQty = item.remainingQty !== undefined ? item.remainingQty : item.quantity;
            if (remainingQty > 0) {
              ready.push({
                orderId: order.id,
                orderNumber: order.id.slice(-8).toUpperCase(),
                itemId: item.id,
                itemName: item.name,
                imageUrl: item.imageUrl,
                remainingQty,
                orderedQty: item.quantity,
                servedQty: item.servedQty || 0
              });
            }
          });
        });
      
      setReadyItems(ready);
    });
    return unsubscribe;
  }, []);

  // Listen to pending items
  useEffect(() => {
    const unsubscribe = listenToPendingItems((items) => {
      setPendingItems(items);
    });
    return unsubscribe;
  }, []);

  // Search pending items by order number
  useEffect(() => {
    if (orderSearch.trim()) {
      const search = orderSearch.trim().toUpperCase();
      const results = pendingItems.filter(item => 
        item.orderNumber.includes(search)
      );
      setSearchResults(results);
    } else {
      setSearchResults([]);
    }
  }, [orderSearch, pendingItems]);

  const handleQRScanFromScanner = async (qrData: string) => {
    if (!qrData || !qrData.trim()) return;
    await processQRScan(qrData);
  };

  const handleQRScan = async () => {
    // Fallback for manual input (testing only)
    const qrData = prompt("SCAN QR CODE\nPaste QR token data:");
    if (!qrData) return;
    await processQRScan(qrData);
  };

  const processQRScan = async (qrData: string) => {
    if (!isOnline) {
      setError({ type: 'ERROR', message: 'Network Offline' });
      setTimeout(() => setError(null), 5000);
      return;
    }

    setError(null);
    
    try {
      // Handle QR data - can be JSON string or already parsed
      let qrPayload = qrData;
      if (typeof qrData === 'string' && qrData.trim().startsWith('{')) {
        try {
          qrPayload = JSON.parse(qrData);
        } catch {
          qrPayload = qrData;
        }
      }
      
      // Scan only loads order to queue - non-blocking
      await validateQRForServing(qrPayload as string);
      
      // Refocus scanner immediately for next scan
      const scanner = getScanner();
      if (scanner) {
        setTimeout(() => scanner.focus(), 100);
      }
    } catch (err: any) {
      console.error('QR Scan Error:', err);
      
      if (err.message.includes('TOKEN_ALREADY_USED') || err.message.includes('Already Used')) {
        setError({ type: 'USED', message: 'QR Already Used' });
      } else if (err.message.includes('PAYMENT_NOT_VERIFIED')) {
        setError({ type: 'PAYMENT', message: 'Payment Not Valid' });
      } else if (err.message.includes('Invalid Token')) {
        setError({ type: 'INVALID', message: err.message || 'Invalid QR Code' });
      } else if (err.message.includes('Order not found')) {
        setError({ type: 'ERROR', message: err.message || 'Order not found. Please ensure order exists and payment is confirmed.' });
      } else if (err.message.includes('Already Completed')) {
        setError({ type: 'COMPLETED', message: 'Order Already Completed' });
      } else {
        setError({ type: 'ERROR', message: err.message || 'Scan Failed' });
      }
      setTimeout(() => setError(null), 5000);
      
      // Refocus scanner after error
      const scanner = getScanner();
      if (scanner) {
        setTimeout(() => scanner.focus(), 100);
      }
    }
  };

  const handleServeReadyItem = async (item: ReadyItem) => {
    if (servingKey || !isOnline) return;

    const key = `${item.orderId}_${item.itemId}`;
    setServingKey(key);
    
    try {
      await serveItem(item.orderId, item.itemId, profile.uid);
      
      // Refocus scanner for next action
      const scanner = getScanner();
      if (scanner) {
        setTimeout(() => scanner.focus(), 100);
      }
    } catch (err: any) {
      setError({ type: 'ERROR', message: err.message || 'Failed to serve item' });
      setTimeout(() => setError(null), 3000);
    } finally {
      setServingKey(null);
    }
  };

  const handleServePending = async (pendingItem: PendingItem) => {
    if (servingKey || !isOnline) return;

    const key = `${pendingItem.orderId}_${pendingItem.itemId}`;
    setServingKey(key);
    
    try {
      await serveItem(pendingItem.orderId, pendingItem.itemId, profile.uid);
      
      // Clear search if item was from search results
      if (searchResults.some(r => r.orderId === pendingItem.orderId && r.itemId === pendingItem.itemId)) {
        setOrderSearch('');
      }
      
      // Refocus scanner
      const scanner = getScanner();
      if (scanner) {
        setTimeout(() => scanner.focus(), 100);
      }
    } catch (err: any) {
      setError({ type: 'ERROR', message: err.message || 'Failed to serve item' });
      setTimeout(() => setError(null), 3000);
    } finally {
      setServingKey(null);
    }
  };

  // Items are displayed individually, not grouped

  if (error) {
    return (
      <div className="h-screen w-screen bg-red-600 flex flex-col items-center justify-center text-white p-8">
        <AlertCircle className="w-40 h-40 mb-8 animate-pulse" />
        <h1 className="text-7xl font-black mb-6 uppercase tracking-wider text-center">
          {error.type === 'USED' ? 'ALREADY USED' : error.type === 'PAYMENT' ? 'PAYMENT INVALID' : error.type === 'INVALID' ? 'INVALID QR' : error.type === 'COMPLETED' ? 'ORDER COMPLETED' : 'ERROR'}
        </h1>
        <p className="text-4xl font-bold text-center mb-8">{error.message}</p>
        <button
          onClick={() => {
            setError(null);
            const scanner = getScanner();
            if (scanner) scanner.focus();
          }}
          className="mt-8 bg-white text-red-600 px-16 py-8 rounded-3xl text-3xl font-black uppercase tracking-wider active:scale-95 transition-all shadow-2xl"
        >
          CONTINUE
        </button>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-gray-50 flex flex-col overflow-hidden">
      {/* Top Bar */}
      <div className="bg-white border-b-4 border-gray-300 p-4 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-6">
          <h1 className="text-3xl font-black text-gray-900">JOE CAFETERIA</h1>
          <div className="flex items-center gap-3">
            <div className={`w-4 h-4 rounded-full ${isOnline ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
            <span className="text-xl font-black text-gray-800">{isOnline ? 'ONLINE' : 'OFFLINE'}</span>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <button
            onClick={handleQRScan}
            className="bg-primary hover:bg-primary/90 text-white px-8 py-4 rounded-xl text-xl font-black uppercase tracking-wider shadow-lg active:scale-95 transition-all flex items-center justify-center gap-3"
          >
            <Scan className="w-6 h-6" />
            SCAN QR
          </button>
          <div className="text-3xl font-black text-gray-800">
            {currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }).toUpperCase()}
          </div>
        </div>
      </div>

      {/* Main Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* LEFT SIDE - READY TO SERVE QUEUE */}
        <div className="w-2/3 border-r-4 border-gray-300 flex flex-col bg-white overflow-y-auto">
          <div className="bg-green-500 text-white p-4 border-b-4 border-green-600 sticky top-0 z-10">
            <div className="flex items-center justify-between">
              <h2 className="text-3xl font-black uppercase tracking-wider">READY TO SERVE</h2>
              <button
                onClick={handleQRScan}
                className="bg-white text-green-600 px-6 py-3 rounded-xl text-lg font-black uppercase tracking-wider shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 hover:bg-gray-100"
              >
                <Scan className="w-5 h-5" />
                SCAN
              </button>
            </div>
          </div>

          <div className="flex-1 p-6 space-y-6">
            {readyItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <div className="w-64 h-64 border-8 border-green-300 rounded-2xl flex items-center justify-center bg-gray-50 mb-8">
                  <Scan className="w-32 h-32 text-green-300" />
                </div>
                <p className="text-4xl font-black text-gray-400">SCAN QR TO START</p>
                <p className="text-2xl text-gray-500 mt-4">Items will appear here after QR scan</p>
              </div>
            ) : (
              (() => {
                // Group items by order number
                const groupedByOrder = readyItems.reduce((acc, item) => {
                  if (!acc[item.orderNumber]) {
                    acc[item.orderNumber] = [];
                  }
                  acc[item.orderNumber].push(item);
                  return acc;
                }, {} as Record<string, ReadyItem[]>);

                return Object.entries(groupedByOrder).map(([orderNumber, items]) => (
                  <div key={orderNumber} className="bg-gray-50 rounded-2xl p-6 border-4 border-green-400 shadow-lg">
                    <div className="bg-black text-white px-6 py-3 rounded-xl mb-4 text-center">
                      <p className="text-xs font-black uppercase tracking-widest text-gray-300 mb-1">ORDER NO</p>
                      <p className="text-3xl font-black">#{orderNumber}</p>
                    </div>
                    
                    <div className="space-y-3">
                      {items.map((item) => {
                        const key = `${item.orderId}_${item.itemId}`;
                        const isServing = servingKey === key;

                        return (
                          <div
                            key={key}
                            className="flex items-center gap-4 bg-white rounded-xl p-4 border-2 border-green-300"
                          >
                            <img
                              src={item.imageUrl || 'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&q=80&w=400'}
                              alt={item.itemName}
                              className="w-24 h-24 object-cover rounded-lg shadow-md flex-shrink-0"
                              onError={(e) => {
                                const target = e.target as HTMLImageElement;
                                target.src = 'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&q=80&w=400';
                              }}
                            />
                            <div className="flex-1 min-w-0">
                              <h3 className="text-2xl font-black text-gray-800 mb-1 break-words">{item.itemName}</h3>
                              <p className="text-lg text-gray-600">
                                Ordered: {item.orderedQty} | Served: {item.servedQty} | <span className="text-orange-600 font-black">Left: {item.remainingQty}</span>
                              </p>
                            </div>
                            <button
                              onClick={() => handleServeReadyItem(item)}
                              disabled={isServing || !isOnline}
                              className="bg-green-500 hover:bg-green-600 text-white px-8 py-5 rounded-xl text-xl font-black uppercase tracking-wider shadow-lg active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-2 min-w-[140px]"
                            >
                              <CheckCircle className="w-6 h-6" />
                              {!isOnline ? 'OFFLINE' : 'SERVE'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ));
              })()
            )}
          </div>
        </div>

        {/* RIGHT SIDE - PENDING ITEMS & SEARCH */}
        <div className="w-1/3 flex flex-col bg-amber-50 overflow-y-auto">
          <div className="bg-amber-500 text-white p-4 text-center border-b-4 border-amber-600 sticky top-0 z-10">
            <h2 className="text-3xl font-black uppercase tracking-wider">PENDING ITEMS</h2>
          </div>

          {/* Order Number Search */}
          <div className="p-4 bg-white border-b-4 border-amber-300">
            <div className="flex items-center gap-3 bg-gray-100 rounded-xl p-3">
              <Search className="w-6 h-6 text-gray-500" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search Order #"
                className="flex-1 bg-transparent text-xl font-black text-gray-800 outline-none placeholder-gray-400"
              />
            </div>
          </div>

          <div className="flex-1 p-4 space-y-3 overflow-y-auto">
            {/* Search Results */}
            {searchResults.length > 0 && (
              <div className="mb-4">
                <p className="text-lg font-black text-amber-700 mb-2">SEARCH RESULTS</p>
                {searchResults.map((pendingItem) => {
                  const key = `${pendingItem.orderId}_${pendingItem.itemId}`;
                  const isServing = servingKey === key;

                  return (
                    <div
                      key={key}
                      className="flex items-center gap-3 bg-white rounded-xl p-4 border-4 border-amber-400 shadow-lg mb-3"
                    >
                      <img
                        src={pendingItem.imageUrl || 'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&q=80&w=400'}
                        alt={pendingItem.itemName}
                        className="w-20 h-20 object-cover rounded-lg shadow-sm flex-shrink-0"
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          target.src = 'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&q=80&w=400';
                        }}
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = 'https://via.placeholder.com/150x150/f97316/ffffff?text=' + encodeURIComponent(pendingItem.itemName.substring(0, 8));
                        }}
                      />
                      <div className="flex-1 min-w-0">
                        <h3 className="text-xl font-black text-gray-800 mb-1 break-words">{pendingItem.itemName}</h3>
                        <p className="text-lg font-black text-gray-600">Order #{pendingItem.orderNumber}</p>
                        <p className="text-xl font-black text-amber-600">Left: {pendingItem.remainingQty}</p>
                      </div>
                      <button
                        onClick={() => handleServePending(pendingItem)}
                        disabled={isServing || !isOnline}
                        className="bg-amber-500 hover:bg-amber-600 text-white px-6 py-4 rounded-xl text-lg font-black uppercase tracking-wider shadow-lg active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-2 min-w-[120px]"
                      >
                        <CheckCircle className="w-5 h-5" />
                        {!isOnline ? 'OFFLINE' : 'SERVE'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* All Pending Items */}
            {pendingItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <div className="w-48 h-48 border-4 border-amber-300 rounded-2xl flex items-center justify-center bg-white mb-6">
                  <CheckCircle className="w-24 h-24 text-amber-300" />
                </div>
                <p className="text-3xl font-black text-amber-400">NO PENDING ITEMS</p>
              </div>
            ) : (
              pendingItems.map((pendingItem) => {
                const key = `${pendingItem.orderId}_${pendingItem.itemId}`;
                const isServing = servingKey === key;
                const isInSearch = searchResults.some(r => r.orderId === pendingItem.orderId && r.itemId === pendingItem.itemId);

                if (isInSearch) return null; // Already shown in search results

                return (
                  <div
                    key={key}
                    className="flex items-center gap-3 bg-white rounded-xl p-4 border-4 border-amber-400 shadow-md"
                  >
                    <img
                      src={pendingItem.imageUrl || 'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&q=80&w=400'}
                      alt={pendingItem.itemName}
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        target.src = 'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&q=80&w=400';
                      }}
                      className="w-20 h-20 object-cover rounded-lg shadow-sm flex-shrink-0"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://via.placeholder.com/150x150/f97316/ffffff?text=' + encodeURIComponent(pendingItem.itemName.substring(0, 8));
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <h3 className="text-xl font-black text-gray-800 mb-1 break-words">{pendingItem.itemName}</h3>
                      <p className="text-lg font-black text-gray-600">Order #{pendingItem.orderNumber}</p>
                      <p className="text-xl font-black text-amber-600">Left: {pendingItem.remainingQty}</p>
                    </div>
                    <button
                      onClick={() => handleServePending(pendingItem)}
                      disabled={isServing || !isOnline}
                      className="bg-amber-500 hover:bg-amber-600 text-white px-6 py-4 rounded-xl text-lg font-black uppercase tracking-wider shadow-lg active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-2 min-w-[120px]"
                    >
                      <CheckCircle className="w-5 h-5" />
                      {!isOnline ? 'OFFLINE' : 'SERVE'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Floating Scan Button (Always Visible for Crowd Management) */}
      <div className="fixed bottom-8 right-8 z-50">
        <button
          onClick={handleQRScan}
          className="bg-primary hover:bg-primary/90 text-white w-24 h-24 rounded-full shadow-2xl active:scale-95 transition-all flex items-center justify-center border-4 border-white animate-pulse"
          title="Scan QR Code - Always Available"
        >
          <Scan className="w-12 h-12" />
        </button>
      </div>

      {/* Scanner Always Active (Hidden Input) */}
      <div className="absolute -left-[9999px] opacity-0 pointer-events-none">
        <input
          id="scanner-input"
          type="text"
          autoFocus
          readOnly
        />
      </div>
    </div>
  );
};

export default ServingCounterView;
