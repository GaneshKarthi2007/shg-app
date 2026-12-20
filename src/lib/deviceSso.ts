const DEVICE_SSO_KEY = 'shg_device_sso_enabled';
const DEVICE_SSO_CRED_KEY = 'shg_device_sso_cred_id';

export function isDeviceSsoEnabled(): boolean {
  try {
    return window.localStorage.getItem(DEVICE_SSO_KEY) === 'true';
  } catch {
    return false;
  }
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
 * Registers device-based SSO (WebAuthn platform authenticator when available,
 * otherwise binds a device-trust flag so trusted devices can unlock cleanly).
 * Never stores any password on disk.
 */
export async function enableDeviceSso(userLabel: string): Promise<{ usedBiometric: boolean }> {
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
            userVerification: 'preferred',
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
        return { usedBiometric: true };
      }
    } catch {
      // Fall through to simple device-trust SSO flag
    }
  }

  window.localStorage.setItem(DEVICE_SSO_KEY, 'true');
  return { usedBiometric: false };
}

export function disableDeviceSso(): void {
  try {
    window.localStorage.removeItem(DEVICE_SSO_KEY);
    window.localStorage.removeItem(DEVICE_SSO_CRED_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function verifyDeviceSso(): Promise<boolean> {
  if (!isDeviceSsoEnabled()) return false;
  const credId = window.localStorage.getItem(DEVICE_SSO_CRED_KEY);
  const hasPlatformAuth = await isWebAuthnAvailable();

  if (credId && hasPlatformAuth) {
    try {
      const challenge = randomBytes(32);
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge: challenge.buffer as ArrayBuffer,
          userVerification: 'preferred',
          timeout: 60000,
        },
      });
      return Boolean(assertion);
    } catch {
      return false;
    }
  }

  // Device trust flag fallback
  return true;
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

