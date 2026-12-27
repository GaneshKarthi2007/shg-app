import { suppressNextAppLock } from './deviceSso';
import { roundMoney } from './interest';

export interface UpiPayParams {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
}

/**
 * Builds a standard NPCI UPI deep link (`upi://pay?...`) which opens
 * Google Pay, PhonePe, Paytm, BHIM, or any installed UPI app on Android.
 */
export function buildUpiPayUrl({ upiId, payeeName, amount, note }: UpiPayParams): string {
  const params = new URLSearchParams();
  params.set('pa', upiId.trim());
  params.set('pn', payeeName.trim() || 'SHG Member');
  if (amount > 0) {
    params.set('am', roundMoney(amount).toFixed(2));
  }
  params.set('cu', 'INR');
  if (note && note.trim()) {
    params.set('tn', note.trim().slice(0, 50));
  }
  return `upi://pay?${params.toString()}`;
}

/**
 * Redirects to Google Pay or any installed UPI app on the device.
 * Suppresses App Lock briefly so returning after payment doesn't double-lock.
 */
export function openUpiPayment(params: UpiPayParams): boolean {
  if (!params.upiId.trim()) return false;
  suppressNextAppLock(60_000);
  const url = buildUpiPayUrl(params);
  window.location.href = url;
  return true;
}

