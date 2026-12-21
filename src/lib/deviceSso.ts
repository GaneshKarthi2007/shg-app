import { Capacitor, registerPlugin } from '@capacitor/core';

const DEVICE_SSO_KEY = 'shg_device_sso_enabled';
const DEVICE_SSO_CRED_KEY = 'shg_device_sso_cred_id';

interface DeviceLockNativePlugin {
  isAvailable(): Promise<{
    available: boolean;
    hasDeviceLock: boolean;
    hasBiometric: boolean;
  }>;
  authenticate(options?: {
    title?: string;
    subtitle?: string;
    description?: string;
  }): Promise<{
    success: boolean;
    reason?: 'cancelled' | 'no_device_lock' | 'no_activity' | 'unavailable' | 'error';
    message?: string;
  }>;
}

const DeviceLock = registerPlugin<DeviceLockNativePlugin>('DeviceLock');

// Transient in-memory flags (never persisted)
let lockSuppressUntil = 0;
let freshSignInUnlocked = false;

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

/**
 * Prevents the background-resume lock screen from firing immediately when the app
 * intentionally opens a system sheet (Share, WhatsApp, or APK download browser).
 */
export function suppressNextAppLock(durationMs = 30_000): void {
  lockSuppressUntil = Date.now() + durationMs;
}

export function isAppLockSuppressed(): boolean {
  return Date.now() < lockSuppressUntil;
}

/**
 * Marks the current session launch as already unlocked right after the user signs in
 * with email + password so they aren't double-prompted immediately after typing it.
 * Closing or backgrounding the app will lock and prompt immediately on next open.
 */
export function markFreshSignInUnlocked(): void {
  freshSignInUnlocked = true;
}

export function consumeFreshSignInUnlocked(): boolean {
  const val = freshSignInUnlocked;
  freshSignInUnlocked = false;
  return val;
}

/**
 * On native Android APK, App Lock defaults to ON (just like Google Pay / UPI)
 * unless the user explicitly toggles it OFF in Settings.
 * On web browsers, it is opt-in via Settings.
 */
export function isDeviceSsoEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(DEVICE_SSO_KEY);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return isNativeAndroid();
  } catch {
    return isNativeAndroid();
  }
}

export async function checkDeviceLockAvailability(): Promise<{
  available: boolean;
  hasDeviceLock: boolean;
  hasBiometric: boolean;
  native: boolean;
}> {
  if (isNativeAndroid()) {
    try {
      const res = await DeviceLock.isAvailable();
      return {
        available: Boolean(res.available),
        hasDeviceLock: Boolean(res.hasDeviceLock),
        hasBiometric: Boolean(res.hasBiometric),
        native: true,
      };
    } catch {
      return { available: false, hasDeviceLock: false, hasBiometric: false, native: true };
    }
  }

  const webAuthn = await isWebAuthnAvailable();
  return { available: webAuthn, hasDeviceLock: webAuthn, hasBiometric: webAuthn, native: false };
}

export async function isWebAuthnAvailable(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Enables Device Lock (GPay / UPI style).
 * On Android APK, verifies immediately using the real OS BiometricPrompt / Lockscreen.
 * On web, registers a WebAuthn platform credential when available.
 */
export async function enableDeviceSso(
  userLabel: string,
): Promise<{ enabled: boolean; usedBiometric: boolean; reason?: string }> {
  if (isNativeAndroid()) {
    suppressNextAppLock(15_000);
    const res = await DeviceLock.authenticate({
      title: 'Enable App Lock',
      subtitle: 'Verify your fingerprint or phone lock',
      description: 'Required each time you open SHG App',
    });
    if (!res.success) {
      return {
        enabled: false,
        usedBiometric: false,
        reason: res.reason ?? 'error',
      };
    }
    window.localStorage.setItem(DEVICE_SSO_KEY, 'true');
    return { enabled: true, usedBiometric: true };
  }

  const hasPlatformAuth = await isWebAuthnAvailable();
  if (hasPlatformAuth) {
    try {
      const challenge = randomBytes(32);
      const userId = randomBytes(16);
      const credential = (await navigator.credentials.create({
        publicKey: {
          challenge: challenge.buffer as ArrayBuffer,
          rp: { name: 'SHG App' },
          user: {
            id: userId.buffer as ArrayBuffer,
            name: userLabel,
            displayName: userLabel,
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 },
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
          },
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (credential) {
        window.localStorage.setItem(DEVICE_SSO_KEY, 'true');
        window.localStorage.setItem(
          DEVICE_SSO_CRED_KEY,
          toBase64Url(new Uint8Array(credential.rawId)),
        );
        return { enabled: true, usedBiometric: true };
      }
    } catch {
      return { enabled: false, usedBiometric: false, reason: 'cancelled' };
    }
  }

  window.localStorage.setItem(DEVICE_SSO_KEY, 'true');
  return { enabled: true, usedBiometric: false };
}

export function disableDeviceSso(): void {
  try {
    window.localStorage.setItem(DEVICE_SSO_KEY, 'false');
    window.localStorage.removeItem(DEVICE_SSO_CRED_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface VerifyLockResult {
  ok: boolean;
  reason?: 'cancelled' | 'no_device_lock' | 'unavailable' | 'error';
  message?: string;
}

/**
 * Triggers real device authentication (Fingerprint / Face / PIN / Pattern / Password).
 * Never silently bypasses on native Android!
 */
export async function verifyDeviceLock(options?: {
  title?: string;
  subtitle?: string;
  description?: string;
}): Promise<VerifyLockResult> {
  if (isNativeAndroid()) {
    try {
      // Suppress background-resume re-lock while the OS BiometricPrompt overlay is visible
      suppressNextAppLock(15_000);
      const res = await DeviceLock.authenticate({
        title: options?.title ?? 'Unlock SHG App',
        subtitle: options?.subtitle ?? 'Enter phone lock or use fingerprint',
        description:
          options?.description ?? 'Required to protect group savings & loan records',
      });
      suppressNextAppLock(1_500);
      if (res.success) return { ok: true };
      return {
        ok: false,
        reason:
          res.reason === 'no_device_lock'
            ? 'no_device_lock'
            : res.reason === 'cancelled'
              ? 'cancelled'
              : res.reason === 'unavailable'
                ? 'unavailable'
                : 'error',
        message: res.message,
      };
    } catch (err) {
      return {
        ok: false,
        reason: 'error',
        message: err instanceof Error ? err.message : 'Authentication error',
      };
    }
  }

  const credId = window.localStorage.getItem(DEVICE_SSO_CRED_KEY);
  const hasPlatformAuth = await isWebAuthnAvailable();
  if (credId && hasPlatformAuth) {
    try {
      const challenge = randomBytes(32);
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge: challenge.buffer as ArrayBuffer,
          userVerification: 'required',
          timeout: 60000,
        },
      });
      return { ok: Boolean(assertion), reason: assertion ? undefined : 'cancelled' };
    } catch {
      return { ok: false, reason: 'cancelled' };
    }
  }

  return { ok: true };
}

export async function verifyDeviceSso(): Promise<boolean> {
  if (!isDeviceSsoEnabled()) return false;
  const res = await verifyDeviceLock();
  return res.ok;
}

/**
 * Generates a cryptographically strong 6-digit secret approval code
 * for WhatsApp password-change verification.
 */
export function generateApprovalOtp(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

export const ADMIN_WHATSAPP_NUMBER = '917092706484';

export function buildPasswordApprovalWhatsAppUrl(
  email: string,
  otpCode: string,
): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');

  const text = [
    'SHG App - Password Change Approval',
    `Account: ${email}`,
    `Time: ${dd}/${mm}/${yyyy} ${hh}:${min}`,
    `Secret Approval Code: ${otpCode}`,
    'Valid for 10 minutes. Do not share this code with unauthorized persons.',
  ].join('\n');

  return `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}
