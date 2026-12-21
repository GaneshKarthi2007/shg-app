import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Fingerprint, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import {
  consumeFreshSignInUnlocked,
  disableDeviceSso,
  isAppLockSuppressed,
  isDeviceSsoEnabled,
  isNativeAndroid,
  verifyDeviceLock,
} from '../../lib/deviceSso';
import { APP_VERSION } from '../../lib/version';

/**
 * Google Pay / UPI-style app lock gate.
 * Locks the app behind native Android BiometricPrompt / Lockscreen Password
 * (Fingerprint, Face, PIN, Pattern, or Password) on every cold open and whenever
 * the user returns from background.
 */
export function AppLockGate({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { authEmail, signOut } = useAuth();
  const isTamil = i18n.language !== 'en';

  const shouldLockOnMount = () => {
    if (!isDeviceSsoEnabled()) return false;
    if (consumeFreshSignInUnlocked()) return false;
    return isNativeAndroid() || Boolean(window.localStorage.getItem('shg_device_sso_cred_id'));
  };

  const [isLocked, setIsLocked] = useState<boolean>(() => shouldLockOnMount());
  const [prompting, setPrompting] = useState<boolean>(false);
  const [lockMessage, setLockMessage] = useState<string | null>(null);
  const [noDeviceLock, setNoDeviceLock] = useState<boolean>(false);

  const promptingRef = useRef(false);
  const leftAppAtRef = useRef<number | null>(null);

  const triggerUnlock = useCallback(async () => {
    if (promptingRef.current) return;
    promptingRef.current = true;
    setPrompting(true);
    setLockMessage(null);
    setNoDeviceLock(false);

    try {
      const res = await verifyDeviceLock({
        title: t('appLock.promptTitle'),
        subtitle: t('appLock.promptSubtitle'),
        description: t('appLock.promptDesc'),
      });

      if (res.ok) {
        setIsLocked(false);
        return;
      }

      if (res.reason === 'no_device_lock') {
        setNoDeviceLock(true);
        setLockMessage(t('appLock.noDeviceLock'));
      } else if (res.reason === 'cancelled') {
        setLockMessage(t('appLock.cancelled'));
      } else {
        setLockMessage(res.message || t('login.ssoFailed'));
      }
    } finally {
      promptingRef.current = false;
      setPrompting(false);
    }
  }, [t]);

  // Auto-trigger OS lock prompt immediately on cold open
  useEffect(() => {
    if (isLocked) {
      const timer = window.setTimeout(() => {
        void triggerUnlock();
      }, 150);
      return () => window.clearTimeout(timer);
    }
    return undefined;
    // Run only when transitioning into locked state
  }, [isLocked, triggerUnlock]);

  // Re-lock every time app returns from background (home button, app switcher, screen off)
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        leftAppAtRef.current = Date.now();
        return;
      }

      if (document.visibilityState === 'visible') {
        if (!isDeviceSsoEnabled()) return;
        if (promptingRef.current || isAppLockSuppressed()) return;
        if (!isNativeAndroid() && !window.localStorage.getItem('shg_device_sso_cred_id')) {
          return;
        }
        const awayMs = leftAppAtRef.current ? Date.now() - leftAppAtRef.current : 0;
        leftAppAtRef.current = null;
        if (awayMs >= 300) {
          setIsLocked(true);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  if (!isLocked) {
    return <>{children}</>;
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-between bg-gradient-to-br from-[#0F6B4F] via-[#0B5A42] to-[#063829] px-6 py-12 text-white safe-top">
      <div className="flex flex-col items-center text-center pt-10">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white/15 shadow-xl ring-1 ring-white/25 backdrop-blur-sm">
          {noDeviceLock ? (
            <ShieldAlert className="h-10 w-10 text-amber-200" aria-hidden="true" />
          ) : (
            <Lock className="h-10 w-10 text-white" aria-hidden="true" />
          )}
        </div>
        <div className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold ring-1 ring-white/20">
          <span>{isTamil ? 'சு' : 'S'}</span>
          <span>·</span>
          <span>{t('app.name')}</span>
          <span className="opacity-75">v{APP_VERSION}</span>
        </div>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">
          {t('appLock.lockedTitle')}
        </h1>
        <p className="mt-1.5 max-w-[300px] text-sm text-white/85">
          {t('appLock.lockedDesc')}
        </p>
        {authEmail && (
          <p className="mt-2 rounded-full bg-black/20 px-3 py-1 text-xs font-medium text-white/90">
            {authEmail}
          </p>
        )}
      </div>

      <div className="w-full max-w-[360px] space-y-3 pb-4">
        {lockMessage && (
          <div className="rounded-2xl bg-black/25 px-4 py-3 text-center text-xs font-medium text-amber-100 ring-1 ring-white/15">
            {lockMessage}
          </div>
        )}

        <button
          type="button"
          disabled={prompting}
          onClick={() => void triggerUnlock()}
          className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-white px-5 text-sm font-bold text-[#0F6B4F] shadow-xl active:scale-[0.99] disabled:opacity-70"
        >
          <Fingerprint className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{prompting ? t('appLock.unlocking') : t('appLock.unlockBtn')}</span>
        </button>

        {noDeviceLock && (
          <button
            type="button"
            onClick={() => {
              disableDeviceSso();
              setIsLocked(false);
            }}
            className="flex min-h-[46px] w-full items-center justify-center rounded-2xl border border-white/30 bg-white/10 px-4 text-xs font-semibold text-white"
          >
            {t('appLock.continueWithoutLock')}
          </button>
        )}

        <button
          type="button"
          onClick={() => void signOut()}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-xs font-semibold text-white/85 active:bg-white/10"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>{t('settings.signOut')}</span>
        </button>
      </div>
    </div>
  );
}

