import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, LogIn, ShieldCheck, UserCheck, UserPlus } from 'lucide-react';
import { useForm, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { Card } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import {
  createGroupSchema,
  loginSchema,
  type CreateGroupValues,
  type LoginFormValues,
} from '../lib/validation';

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    user,
    isDemoMode,
    needsGroupSetup,
    authEmail,
    signIn,
    signUp,
    signOut,
    createGroupAndAdminProfile,
    setDemoRole,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

  if (isDemoMode) {
    return (
      <div className="space-y-4">
        <BilingualText
          as="h1"
          i18nKey="login.title"
          primaryClassName="text-xl font-bold text-ink-primary"
          secondaryClassName="text-xs"
        />

        <Card className="space-y-4 border-brand-border bg-brand-light">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-white">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <BilingualText
                i18nKey="login.demoTitle"
                primaryClassName="text-sm font-bold text-brand-dark"
                secondaryClassName="text-brand-dark/85"
              />
              <BilingualText
                i18nKey="login.demoDesc"
                primaryClassName="text-xs text-ink-primary leading-relaxed"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setDemoRole('admin');
                navigate('/');
              }}
              className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white active:bg-brand-dark"
            >
              <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
              <BilingualText
                i18nKey="login.previewAdmin"
                secondaryClassName="text-white/90"
                compact
              />
            </button>

            <button
              type="button"
              onClick={() => {
                setDemoRole('member');
                navigate('/');
              }}
              className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl border border-brand bg-surface-card px-4 py-2.5 text-sm font-semibold text-brand active:bg-surface-muted"
            >
              <UserCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
              <BilingualText
                i18nKey="login.previewMember"
                primaryClassName="text-brand"
                compact
              />
            </button>
          </div>
        </Card>
      </div>
    );
  }

  if (needsGroupSetup) {
    return (
      <div className="space-y-4">
        <BilingualText
          as="h1"
          i18nKey="login.setupTitle"
          primaryClassName="text-xl font-bold text-ink-primary"
          secondaryClassName="text-xs"
        />
        <Card>
          <BilingualText
            i18nKey="login.setupDesc"
            primaryClassName="text-xs text-ink-secondary leading-relaxed"
          />
          <form onSubmit={groupForm.handleSubmit(onCreateGroup)} className="mt-4 space-y-3.5">
            <label className="block space-y-1">
              <BilingualText i18nKey="login.yourName" primaryClassName="text-sm font-semibold" />
              <input
                type="text"
                {...groupForm.register('full_name')}
                className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm text-ink-primary"
              />
              {groupForm.formState.errors.full_name?.message && (
                <BilingualText
                  i18nKey={groupForm.formState.errors.full_name.message}
                  primaryClassName="text-xs text-status-danger"
                />
              )}
            </label>

            <label className="block space-y-1">
              <BilingualText i18nKey="settings.groupName" primaryClassName="text-sm font-semibold" />
              <input
                type="text"
                {...groupForm.register('name')}
                className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm text-ink-primary"
              />
              {groupForm.formState.errors.name?.message && (
                <BilingualText
                  i18nKey={groupForm.formState.errors.name.message}
                  primaryClassName="text-xs text-status-danger"
                />
              )}
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <BilingualText i18nKey="settings.village" primaryClassName="text-xs font-semibold" />
                <input
                  type="text"
                  {...groupForm.register('village')}
                  className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm text-ink-primary"
                />
              </label>
              <label className="block space-y-1">
                <BilingualText i18nKey="settings.district" primaryClassName="text-xs font-semibold" />
                <input
                  type="text"
                  {...groupForm.register('district')}
                  className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm text-ink-primary"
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
                  className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm tabular-nums text-ink-primary"
                />
              </label>
              <label className="block space-y-1">
                <BilingualText i18nKey="settings.defaultInterest" primaryClassName="text-xs font-semibold" />
                <input
                  type="number"
                  step="0.5"
                  inputMode="decimal"
                  {...groupForm.register('default_interest_pct')}
                  className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm tabular-nums text-ink-primary"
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
              className="flex min-h-[52px] w-full items-center justify-center rounded-xl bg-brand px-4 text-sm font-semibold text-white active:bg-brand-dark disabled:opacity-60"
            >
              <BilingualText
                i18nKey={submitting ? 'common.saving' : 'login.createGroupBtn'}
                secondaryClassName="text-white/90"
                compact
              />
            </button>
          </form>
        </Card>
      </div>
    );
  }

  if (user) {
    return (
      <div className="space-y-4">
        <Card className="space-y-3 text-center">
          <BilingualText
            i18nKey="login.alreadySignedIn"
            primaryClassName="text-sm font-semibold text-ink-secondary"
          />
          <p className="text-sm font-bold text-ink-primary">{authEmail}</p>
          <div className="flex flex-col gap-2.5 pt-2">
            <Link
              to="/"
              className="flex min-h-[48px] items-center justify-center rounded-xl bg-brand px-4 text-sm font-semibold text-white"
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
              className="flex min-h-[48px] items-center justify-center rounded-xl border border-surface-border bg-white px-4 text-sm font-semibold text-status-danger"
            >
              <BilingualText
                i18nKey="settings.signOut"
                primaryClassName="text-status-danger"
                compact
              />
            </button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <BilingualText
          as="h1"
          i18nKey="login.title"
          primaryClassName="text-xl font-bold text-ink-primary"
          secondaryClassName="text-xs"
        />
        <BilingualText
          as="p"
          i18nKey="login.subtitle"
          className="mt-1"
          primaryClassName="text-sm text-ink-secondary"
        />
      </div>

      <Card className="space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-muted p-1">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setSubmitError(null);
              setStatusMessage(null);
            }}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'signin' ? 'bg-white text-brand shadow-sm' : 'text-ink-secondary'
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
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'signup' ? 'bg-white text-brand shadow-sm' : 'text-ink-secondary'
            }`}
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <BilingualText i18nKey="login.tabSignUp" compact />
          </button>
        </div>

        <form onSubmit={authForm.handleSubmit(onAuthSubmit)} className="space-y-3.5">
          <label className="block space-y-1">
            <BilingualText i18nKey="login.email" primaryClassName="text-sm font-semibold" />
            <input
              type="email"
              autoComplete="email"
              placeholder={t('login.emailPlaceholder')}
              {...authForm.register('email')}
              className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm text-ink-primary"
            />
            {authForm.formState.errors.email?.message && (
              <BilingualText
                i18nKey={authForm.formState.errors.email.message}
                primaryClassName="text-xs text-status-danger"
              />
            )}
          </label>

          <label className="block space-y-1">
            <BilingualText i18nKey="login.password" primaryClassName="text-sm font-semibold" />
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                placeholder={t('login.passwordPlaceholder')}
                {...authForm.register('password')}
                className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white pl-3.5 pr-12 text-sm text-ink-primary"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? t('login.hidePassword') : t('login.showPassword')}
                className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-lg text-ink-secondary"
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
            <p className="rounded-xl bg-status-dangerBg px-3 py-2 text-xs font-medium text-status-danger">
              {submitError}
            </p>
          )}

          {statusMessage && (
            <div className="rounded-xl bg-status-successBg px-3 py-2.5">
              <BilingualText
                i18nKey={statusMessage}
                primaryClassName="text-xs font-semibold text-status-success"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[52px] w-full items-center justify-center rounded-xl bg-brand px-4 text-sm font-semibold text-white active:bg-brand-dark disabled:opacity-60"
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
          </button>
        </form>
      </Card>
    </div>
  );
}
