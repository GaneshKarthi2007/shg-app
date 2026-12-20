import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Fingerprint,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { useForm, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { Card } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import { isDeviceSsoEnabled, verifyDeviceSso } from '../lib/deviceSso';
import {
  createGroupSchema,
  loginSchema,
  type CreateGroupValues,
  type LoginFormValues,
} from '../lib/validation';
import { APP_VERSION } from '../lib/version';

export function LoginPage() {
  const { i18n, t } = useTranslation();
  const navigate = useNavigate();
  const {
    user,
    isAuthenticated,
    isDemoMode,
    needsGroupSetup,
    versionUpdateRelogin,
    authEmail,
    signIn,
    signUp,
    signOut,
    createGroupAndAdminProfile,
    demoLogin,
  } = useAuth();

  const isTamil = i18n.language !== 'en';
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const deviceSsoReady = isDeviceSsoEnabled() && !versionUpdateRelogin;

  const handleDeviceSsoUnlock = async () => {
    setSubmitError(null);
    const ok = await verifyDeviceSso();
    if (!ok) {
      setSubmitError(t('login.ssoFailed'));
      return;
    }
    if (isDemoMode) {
      demoLogin('admin');
      navigate('/');
      return;
    }
    // Note: Supabase persists device session securely; if no session remains, ask for password
    if (user) {
      navigate('/');
    } else {
      setSubmitError(t('login.ssoNeedsPassword'));
    }
  };

  const authForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema) as Resolver<LoginFormValues>,
    defaultValues: { email: '', password: '' },
  });

  const groupForm = useForm<CreateGroupValues>({
    resolver: zodResolver(createGroupSchema) as Resolver<CreateGroupValues>,
    defaultValues: {
      full_name: '',
      name: '',
      village: '',
      district: '',
      default_saving: 500,
      default_interest_pct: 12,
    },
  });

  const onAuthSubmit = async (values: LoginFormValues) => {
    setSubmitError(null);
    setStatusMessage(null);
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const res = await signIn(values.email, values.password);
        if (res.error) {
          setSubmitError(res.error);
          return;
        }
        navigate('/');
      } else {
        const res = await signUp(values.email, values.password);
        if (res.error) {
          setSubmitError(res.error);
          return;
        }
        if (res.needsConfirmation) {
          setStatusMessage('login.confirmEmailMsg');
        } else {
          navigate('/');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const onCreateGroup = async (values: CreateGroupValues) => {
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await createGroupAndAdminProfile(values);
      if (res.error) {
        setSubmitError(res.error);
        return;
      }
      navigate('/');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-surface-bg">
      {/* Attractive Full-Bleed Emerald Hero */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#0F6B4F] via-[#0B5A42] to-[#063829] px-5 pb-16 pt-10 text-white safe-top">
        <div
          className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full bg-white/10 blur-2xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -left-10 bottom-0 h-32 w-32 rounded-full bg-emerald-300/10 blur-xl"
          aria-hidden="true"
        />

        <div className="relative mx-auto max-w-[440px]">
          <div className="flex items-center justify-between">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 text-2xl font-bold shadow-lg ring-1 ring-white/25 backdrop-blur-sm">
              {isTamil ? 'சு' : 'S'}
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tabular-nums ring-1 ring-white/20">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              v{APP_VERSION}
            </span>
          </div>

          <h1 className="mt-5 text-2xl font-bold tracking-tight">
            {t('app.name')}
          </h1>
          <p className="mt-1 text-sm text-white/85">
            {t('login.subtitle')}
          </p>
        </div>
      </div>

      {/* Floating Card Container */}
      <div className="relative z-10 mx-auto -mt-10 max-w-[440px] px-4 pb-10">
        {versionUpdateRelogin && !isAuthenticated && (
          <div className="mb-3 flex items-start gap-2.5 rounded-2xl border border-status-warn/30 bg-status-warnBg px-4 py-3 text-status-warn shadow-card">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold">
                {t('login.updatedTitle')} (v{APP_VERSION})
              </p>
              <p className="mt-0.5 text-[11px] opacity-90">
                {t('login.updatedDesc')}
              </p>
            </div>
          </div>
        )}

        {isDemoMode ? (
          <Card className="space-y-4 rounded-3xl p-5 shadow-xl">
            <div className="space-y-1 text-center">
              <BilingualText
                i18nKey="login.demoTitle"
                primaryClassName="text-base font-bold text-ink-primary"
              />
              <BilingualText
                i18nKey="login.demoDesc"
                primaryClassName="text-xs text-ink-secondary leading-relaxed"
              />
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  demoLogin('admin');
                  navigate('/');
                }}
                className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#0F6B4F] to-[#0B523C] px-4 text-sm font-bold text-white shadow-md active:opacity-90"
              >
                <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                <BilingualText
                  i18nKey="login.previewAdmin"
                  secondaryClassName="text-white/90"
                  compact
                />
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              {deviceSsoReady && (
                <button
                  type="button"
                  onClick={() => void handleDeviceSsoUnlock()}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-brand-border bg-brand-light px-4 text-sm font-bold text-brand-dark"
                >
                  <Fingerprint className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{t('login.deviceSsoBtn')}</span>
                </button>
              )}
            </div>
          </Card>
        ) : needsGroupSetup ? (
          <Card className="rounded-3xl p-5 shadow-xl">
            <BilingualText
              as="h2"
              i18nKey="login.setupTitle"
              primaryClassName="text-lg font-bold text-ink-primary"
            />
            <BilingualText
              i18nKey="login.setupDesc"
              className="mt-1"
              primaryClassName="text-xs text-ink-secondary leading-relaxed"
            />
            <form onSubmit={groupForm.handleSubmit(onCreateGroup)} className="mt-4 space-y-3.5">
              <label className="block space-y-1">
                <BilingualText i18nKey="login.yourName" primaryClassName="text-sm font-semibold" />
                <input
                  type="text"
                  {...groupForm.register('full_name')}
                  className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-surface-card px-3.5 text-sm text-ink-primary"
                />
              </label>

              <label className="block space-y-1">
                <BilingualText i18nKey="settings.groupName" primaryClassName="text-sm font-semibold" />
                <input
                  type="text"
                  {...groupForm.register('name')}
                  className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-surface-card px-3.5 text-sm text-ink-primary"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <BilingualText i18nKey="settings.village" primaryClassName="text-xs font-semibold" />
                  <input
                    type="text"
                    {...groupForm.register('village')}
                    className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm text-ink-primary"
                  />
                </label>
                <label className="block space-y-1">
                  <BilingualText i18nKey="settings.district" primaryClassName="text-xs font-semibold" />
                  <input
                    type="text"
                    {...groupForm.register('district')}
                    className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm text-ink-primary"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <BilingualText i18nKey="settings.defaultSaving" primaryClassName="text-xs font-semibold" />
                  <input
                    type="number"
                    inputMode="decimal"
                    {...groupForm.register('default_saving')}
                    className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm tabular-nums text-ink-primary"
                  />
                </label>
                <label className="block space-y-1">
                  <BilingualText i18nKey="settings.defaultInterest" primaryClassName="text-xs font-semibold" />
                  <input
                    type="number"
                    step="0.5"
                    inputMode="decimal"
                    {...groupForm.register('default_interest_pct')}
                    className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm tabular-nums text-ink-primary"
                  />
                </label>
              </div>

              {submitError && (
                <p className="rounded-xl bg-status-dangerBg px-3 py-2 text-xs font-medium text-status-danger">
                  {submitError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-[#0F6B4F] to-[#0B523C] px-4 text-sm font-bold text-white shadow-md disabled:opacity-60"
              >
                <BilingualText
                  i18nKey={submitting ? 'common.saving' : 'login.createGroupBtn'}
                  secondaryClassName="text-white/90"
                  compact
                />
              </button>
            </form>
          </Card>
        ) : user ? (
          <Card className="space-y-3 rounded-3xl p-6 text-center shadow-xl">
            <BilingualText
              i18nKey="login.alreadySignedIn"
              primaryClassName="text-sm font-semibold text-ink-secondary"
            />
            <p className="text-base font-bold text-ink-primary">{authEmail}</p>
            <div className="flex flex-col gap-2.5 pt-2">
              <Link
                to="/"
                className="flex min-h-[50px] items-center justify-center rounded-2xl bg-brand px-4 text-sm font-bold text-white"
              >
                <BilingualText
                  i18nKey="login.goHome"
                  secondaryClassName="text-white/90"
                  compact
                />
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                className="flex min-h-[50px] items-center justify-center rounded-2xl border border-surface-border bg-surface-card px-4 text-sm font-semibold text-status-danger"
              >
                <BilingualText
                  i18nKey="settings.signOut"
                  primaryClassName="text-status-danger"
                  compact
                />
              </button>
            </div>
          </Card>
        ) : (
          <Card className="space-y-5 rounded-3xl p-5 shadow-xl">
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-surface-muted p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setSubmitError(null);
                  setStatusMessage(null);
                }}
                className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold transition-all ${
                  mode === 'signin'
                    ? 'bg-surface-card text-brand dark:text-brand-dark shadow-sm'
                    : 'text-ink-secondary'
                }`}
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <BilingualText i18nKey="login.tabSignIn" compact />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setSubmitError(null);
                  setStatusMessage(null);
                }}
                className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold transition-all ${
                  mode === 'signup'
                    ? 'bg-surface-card text-brand dark:text-brand-dark shadow-sm'
                    : 'text-ink-secondary'
                }`}
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <BilingualText i18nKey="login.tabSignUp" compact />
              </button>
            </div>

            <form onSubmit={authForm.handleSubmit(onAuthSubmit)} className="space-y-4">
              <label className="block space-y-1.5">
                <BilingualText i18nKey="login.email" primaryClassName="text-sm font-semibold text-ink-primary" />
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder={t('login.emailPlaceholder')}
                    {...authForm.register('email')}
                    className="min-h-[50px] w-full rounded-2xl border border-surface-border bg-surface-bg/60 pl-10 pr-3.5 text-sm text-ink-primary transition-colors focus:border-brand focus:bg-surface-card"
                  />
                </div>
                {authForm.formState.errors.email?.message && (
                  <BilingualText
                    i18nKey={authForm.formState.errors.email.message}
                    primaryClassName="text-xs text-status-danger"
                  />
                )}
              </label>

              <label className="block space-y-1.5">
                <BilingualText i18nKey="login.password" primaryClassName="text-sm font-semibold text-ink-primary" />
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    placeholder={t('login.passwordPlaceholder')}
                    {...authForm.register('password')}
                    className="min-h-[50px] w-full rounded-2xl border border-surface-border bg-surface-bg/60 pl-10 pr-12 text-sm text-ink-primary transition-colors focus:border-brand focus:bg-surface-card"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? t('login.hidePassword') : t('login.showPassword')}
                    className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-ink-secondary hover:bg-surface-muted"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
                {authForm.formState.errors.password?.message && (
                  <BilingualText
                    i18nKey={authForm.formState.errors.password.message}
                    primaryClassName="text-xs text-status-danger"
                  />
                )}
              </label>

              {submitError && (
                <p className="rounded-2xl bg-status-dangerBg px-3.5 py-2.5 text-xs font-medium text-status-danger">
                  {submitError}
                </p>
              )}

              {statusMessage && (
                <div className="rounded-2xl bg-status-successBg px-3.5 py-2.5">
                  <BilingualText
                    i18nKey={statusMessage}
                    primaryClassName="text-xs font-semibold text-status-success"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0F6B4F] to-[#0B523C] px-4 text-sm font-bold text-white shadow-lg shadow-[#0F6B4F]/20 active:opacity-90 disabled:opacity-60"
              >
                <BilingualText
                  i18nKey={
                    submitting
                      ? 'login.signingIn'
                      : mode === 'signin'
                        ? 'login.signInBtn'
                        : 'login.signUpBtn'
                  }
                  secondaryClassName="text-white/90"
                  compact
                />
                {!submitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              </button>

              {deviceSsoReady && mode === 'signin' && (
                <button
                  type="button"
                  onClick={() => void handleDeviceSsoUnlock()}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-brand-border bg-brand-light px-4 text-sm font-bold text-brand-dark"
                >
                  <Fingerprint className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{t('login.deviceSsoBtn')}</span>
                </button>
              )}
            </form>
          </Card>
        )}

        <p className="mt-5 text-center text-[11px] font-medium text-ink-muted">
          {t('app.subtitle')} · {t('login.secureNote')}
        </p>
      </div>
    </div>
  );
}
