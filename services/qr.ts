
import { Order } from '../types';

const QR_SECRET_KEY = 'JOE_QR_SECRET_2024_SECURE_TOKEN_KEY';

/**
 * Generate secure hash for QR code (STATIC - based on order data only)
 */
export const generateSecureHash = (orderId: string, userId: string, cafeteriaId: string, createdAt: number): string => {
  // Use order creation time instead of current time to make hash static
  const payload = `${orderId}|${userId}|${cafeteriaId}|${createdAt}|${QR_SECRET_KEY}`;
  let hash = 0;
  for (let i = 0; i < payload.length; i++) {
    const char = payload.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  const hashStr = Math.abs(hash).toString(36).toUpperCase();
  // Use order creation timestamp (static) instead of current time
  const orderTimestamp = createdAt.toString(36).toUpperCase();
  return `${hashStr}_${orderTimestamp}`;
};

/**
 * Verify QR code signature
 */
export const verifySecureHash = (orderId: string, userId: string, cafeteriaId: string, createdAt: number, providedHash: string): boolean => {
  const expectedHash = generateSecureHash(orderId, userId, cafeteriaId, createdAt);
  const hashPart = providedHash.split('_')[0];
  const expectedHashPart = expectedHash.split('_')[0];
  return hashPart === expectedHashPart;
};

/**
 * Generate QR payload for encoding (STATIC - same QR for same order)
 */
export const generateQRPayload = (order: Order): string => {
  if (order.paymentStatus !== 'SUCCESS') {
    throw new Error('QR can only be generated after payment success');
  }
  
  if (order.qrStatus !== 'ACTIVE') {
    throw new Error('QR is not active');
  }

  // Use order creation time to make hash static
  const secureHash = generateSecureHash(order.id, order.userId, order.cafeteriaId, order.createdAt);
  
  const qrData = {
    orderId: order.id,
    userId: order.userId,
    cafeteriaId: order.cafeteriaId,
    secureHash: secureHash
  };

  return JSON.stringify(qrData);
};

/**
 * Parse and validate QR payload
 */
export const parseQRPayload = (qrString: string): { orderId: string; userId: string; cafeteriaId: string; secureHash: string } | null => {
  try {
    const parsed = JSON.parse(qrString);
    if (!parsed.orderId || !parsed.userId || !parsed.cafeteriaId || !parsed.secureHash) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};
