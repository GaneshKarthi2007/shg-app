import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  Database,
  Download,
  Fingerprint,
  KeyRound,
  Languages,
  Lock,
  LogOut,
  MessageCircle,
  Monitor,
  Moon,
  RefreshCw,
  Save,
  ShieldCheck,
  Sun,
  Tag,
  Type,
} from 'lucide-react';
import { useForm, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { BilingualText } from '../components/ui/BilingualText';
import { Card } from '../components/ui/States';
import { StyledSelect, type StyledSelectOption } from '../components/ui/StyledSelect';
import { useAuth } from '../contexts/AuthContext';
import {
  buildPasswordApprovalWhatsAppUrl,
  disableDeviceSso,
  enableDeviceSso,
  generateApprovalOtp,
  isDeviceSsoEnabled,
  suppressNextAppLock,
} from '../lib/deviceSso';
import { setAppLanguage, type SupportedLanguage } from '../lib/i18n';
import {
  FONT_SIZE_PX,
  getSavedFontSize,
  getSavedThemeMode,
  setFontSize,
  setThemeMode,
  type FontSizePreset,
  type ThemeMode,
} from '../lib/preferences';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { groupSettingsSchema, type GroupSettingsValues } from '../lib/validation';
import {
  APP_VERSION,
  checkForAppUpdate,
  type UpdateCheckResult,
} from '../lib/version';

export function SettingsPage() {
  const { i18n, t } = useTranslation();
  const {
    group,
    isAdmin,
    isDemoMode,
    authEmail,
    updateGroupSettings,
    signOut,
  } = useAuth();

  const [saveMessage, setSaveMessage] = useState<'saved' | 'error' | null>(null);
  const [saveErrorText, setSaveErrorText] = useState<string | null>(null);
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getSavedThemeMode());
  const [fontSize, setFontSizeState] = useState<FontSizePreset>(() => getSavedFontSize());
  const [ssoEnabled, setSsoEnabled] = useState<boolean>(() => isDeviceSsoEnabled());
  const [ssoMessage, setSsoMessage] = useState<string | null>(null);

  // WhatsApp-approved password change state
  const [otpCode, setOtpCode] = useState<string | null>(null);
  const [otpExpiresAt, setOtpExpiresAt] = useState<number>(0);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Update checker state
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [updateError, setUpdateError] = useState(false);

  const currentLang: SupportedLanguage = i18n.language === 'en' ? 'en' : 'ta';

  const form = useForm<GroupSettingsValues>({
    resolver: zodResolver(groupSettingsSchema) as Resolver<GroupSettingsValues>,
    defaultValues: {
      name: group?.name ?? '',
      village: group?.village ?? '',
      district: group?.district ?? '',
      default_saving: group?.default_saving ?? 500,
      default_interest_pct: group?.default_interest_pct ?? 12,
    },
  });

  useEffect(() => {
    if (group) {
      form.reset({
        name: group.name,
        village: group.village,
        district: group.district,
        default_saving: group.default_saving,
        default_interest_pct: group.default_interest_pct,
      });
    }
  }, [group, form]);

  const onSaveGroup = async (values: GroupSettingsValues) => {
    setSaveMessage(null);
    setSaveErrorText(null);
    const res = await updateGroupSettings(values);
    if (res.error) {
      setSaveMessage('error');
      setSaveErrorText(res.error);
      return;
    }
    setSaveMessage('saved');
    window.setTimeout(() => setSaveMessage(null), 3000);
  };

  const handleToggleSso = async () => {
    setSsoMessage(null);
    if (ssoEnabled) {
      disableDeviceSso();
      setSsoEnabled(false);
      setSsoMessage(t('settings.ssoDisabled'));
      return;
    }
    const res = await enableDeviceSso(authEmail || 'shg-admin');
    if (!res.enabled) {
      setSsoMessage(
        res.reason === 'no_device_lock'
          ? t('appLock.noDeviceLock')
          : t('appLock.cancelled'),
      );
      return;
    }
    setSsoEnabled(true);
    setSsoMessage(
      res.usedBiometric ? t('settings.ssoBiometricEnabled') : t('settings.ssoDeviceEnabled'),
    );
  };

  const handleRequestWhatsAppApproval = () => {
    setPwFeedback(null);
    const code = generateApprovalOtp();
    setOtpCode(code);
    setOtpExpiresAt(Date.now() + 10 * 60 * 1000); // 10 minutes
    const url = buildPasswordApprovalWhatsAppUrl(authEmail || 'admin', code);
    suppressNextAppLock(60_000);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);

    if (!otpCode || Date.now() > otpExpiresAt) {
      setPwFeedback({ kind: 'err', text: t('password.requestCodeFirst') });
      return;
    }
    if (enteredOtp.trim() !== otpCode) {
      setPwFeedback({ kind: 'err', text: t('password.invalidCode') });
      return;
    }
    if (newPassword.length < 6) {
      setPwFeedback({ kind: 'err', text: t('validation.passwordMin') });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwFeedback({ kind: 'err', text: t('password.mismatch') });
      return;
    }

    setPwBusy(true);
    try {
      if (isDemoMode || !supabase) {
        setPwFeedback({ kind: 'ok', text: t('password.changedDemo') });
      } else {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) {
          setPwFeedback({ kind: 'err', text: error.message });
          return;
        }
        setPwFeedback({ kind: 'ok', text: t('password.changedSuccess') });
      }
      setOtpCode(null);
      setEnteredOtp('');
      setNewPassword('');
      setConfirmPassword('');
    } finally {
      setPwBusy(false);
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateError(false);
    try {
      const res = await checkForAppUpdate();
      setUpdateResult(res);
    } catch {
      setUpdateError(true);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const languageOptions: StyledSelectOption<SupportedLanguage>[] = [
    {
      value: 'ta',
      label: t('settings.tamil'),
      description: 'தமிழ் (Default)',
      icon: <Languages className="h-4 w-4" aria-hidden="true" />,
    },
    {
      value: 'en',
      label: t('settings.english'),
      description: 'Pure English UI',
      icon: <Languages className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  const themeOptions: StyledSelectOption<ThemeMode>[] = [
    {
      value: 'light',
      label: t('settings.themeLight'),
      icon: <Sun className="h-4 w-4" aria-hidden="true" />,
    },
    {
      value: 'dark',
      label: t('settings.themeDark'),
      icon: <Moon className="h-4 w-4" aria-hidden="true" />,
    },
    {
      value: 'system',
      label: t('settings.themeSystem'),
      icon: <Monitor className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  const fontOptions: StyledSelectOption<FontSizePreset>[] = [
    {
      value: 'small',
      label: `${t('settings.fontSmall')} (${FONT_SIZE_PX.small}px)`,
      icon: <Type className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      value: 'normal',
      label: `${t('settings.fontNormal')} (${FONT_SIZE_PX.normal}px)`,
      icon: <Type className="h-4 w-4" aria-hidden="true" />,
    },
    {
      value: 'large',
      label: `${t('settings.fontLarge')} (${FONT_SIZE_PX.large}px)`,
      icon: <Type className="h-4 w-4" aria-hidden="true" />,
    },
    {
      value: 'xlarge',
      label: `${t('settings.fontXLarge')} (${FONT_SIZE_PX.xlarge}px)`,
      icon: <Type className="h-5 w-5" aria-hidden="true" />,
    },
  ];

  return (
    <div className="space-y-4">
      <BilingualText
        as="h1"
        i18nKey="settings.title"
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />

      {/* Appearance, Language & Font Size — Styled Custom Dropdowns */}
      <Card className="space-y-4 rounded-3xl">
        <div className="space-y-1.5">
          <BilingualText
            i18nKey="settings.languageSection"
            primaryClassName="text-xs font-bold text-ink-secondary"
            secondaryClassName="text-[10px]"
          />
          <StyledSelect
            value={currentLang}
            options={languageOptions}
            onChange={(next) => setAppLanguage(next)}
            ariaLabel={t('settings.languageSection')}
          />
        </div>

        <div className="space-y-1.5">
          <BilingualText
            i18nKey="settings.themeSection"
            primaryClassName="text-xs font-bold text-ink-secondary"
            secondaryClassName="text-[10px]"
          />
          <StyledSelect
            value={themeMode}
            options={themeOptions}
            onChange={(next) => {
              setThemeMode(next);
              setThemeModeState(next);
            }}
            ariaLabel={t('settings.themeSection')}
          />
        </div>

        <div className="space-y-1.5">
          <BilingualText
            i18nKey="settings.fontSizeSection"
            primaryClassName="text-xs font-bold text-ink-secondary"
            secondaryClassName="text-[10px]"
          />
          <StyledSelect
            value={fontSize}
            options={fontOptions}
            onChange={(next) => {
              setFontSize(next);
              setFontSizeState(next);
            }}
            ariaLabel={t('settings.fontSizeSection')}
          />
          <div className="rounded-xl bg-surface-muted px-3 py-2">
            <BilingualText
              i18nKey="settings.fontPreview"
              primaryClassName="text-sm font-medium text-ink-primary"
            />
          </div>
        </div>
      </Card>

      {/* Group Settings */}
      <Card className="space-y-3.5 rounded-3xl">
        <div className="flex items-start justify-between gap-2">
          <BilingualText
            as="h2"
            i18nKey="settings.groupSection"
            primaryClassName="text-sm font-bold text-ink-primary"
          />
          {!isAdmin && (
            <span className="inline-flex items-center gap-1 rounded-full bg-status-warnBg px-2.5 py-1 text-[11px] font-semibold text-status-warn">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>{t('home.memberBadge')}</span>
            </span>
          )}
        </div>

        <form onSubmit={form.handleSubmit(onSaveGroup)} className="space-y-3">
          <label className="block space-y-1">
            <BilingualText i18nKey="settings.groupName" primaryClassName="text-xs font-semibold text-ink-secondary" />
            <input
              type="text"
              disabled={!isAdmin}
              {...form.register('name')}
              className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-white px-3.5 text-sm text-ink-primary disabled:bg-surface-muted disabled:text-ink-secondary"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <BilingualText i18nKey="settings.village" primaryClassName="text-xs font-semibold text-ink-secondary" />
              <input
                type="text"
                disabled={!isAdmin}
                {...form.register('village')}
                className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-white px-3 text-sm text-ink-primary disabled:bg-surface-muted disabled:text-ink-secondary"
              />
            </label>
            <label className="block space-y-1">
              <BilingualText i18nKey="settings.district" primaryClassName="text-xs font-semibold text-ink-secondary" />
              <input
                type="text"
                disabled={!isAdmin}
                {...form.register('district')}
                className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-white px-3 text-sm text-ink-primary disabled:bg-surface-muted disabled:text-ink-secondary"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <BilingualText i18nKey="settings.defaultSaving" primaryClassName="text-xs font-semibold text-ink-secondary" />
              <input
                type="number"
                inputMode="decimal"
                disabled={!isAdmin}
                {...form.register('default_saving')}
                className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-white px-3 text-sm tabular-nums text-ink-primary disabled:bg-surface-muted disabled:text-ink-secondary"
              />
            </label>
            <label className="block space-y-1">
              <BilingualText i18nKey="settings.defaultInterest" primaryClassName="text-xs font-semibold text-ink-secondary" />
              <input
                type="number"
                step="0.5"
                inputMode="decimal"
                disabled={!isAdmin}
                {...form.register('default_interest_pct')}
                className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-white px-3 text-sm tabular-nums text-ink-primary disabled:bg-surface-muted disabled:text-ink-secondary"
              />
            </label>
          </div>

          {saveMessage === 'saved' && (
            <div className="flex items-center gap-2 rounded-xl bg-status-successBg px-3 py-2 text-status-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <BilingualText
                i18nKey="settings.groupSaved"
                primaryClassName="text-xs font-semibold text-status-success"
              />
            </div>
          )}

          {saveMessage === 'error' && (
            <p className="rounded-xl bg-status-dangerBg px-3 py-2 text-xs font-medium text-status-danger">
              {saveErrorText}
            </p>
          )}

          {isAdmin && (
            <button
              type="submit"
              disabled={form.formState.isSubmitting}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-brand px-4 py-2 text-sm font-bold text-white active:bg-brand-dark disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <BilingualText
                i18nKey={form.formState.isSubmitting ? 'common.saving' : 'settings.saveGroup'}
                secondaryClassName="text-white/90"
                compact
              />
            </button>
          )}
        </form>
      </Card>

      {/* Device-Based SSO */}
      <Card className="space-y-3 rounded-3xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Fingerprint className="h-5 w-5 text-brand dark:text-brand-dark" aria-hidden="true" />
            <BilingualText
              as="h2"
              i18nKey="settings.ssoSection"
              primaryClassName="text-sm font-bold text-ink-primary"
            />
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              ssoEnabled
                ? 'bg-status-successBg text-status-success'
                : 'bg-surface-muted text-ink-secondary'
            }`}
          >
            {ssoEnabled ? t('settings.on') : t('settings.off')}
          </span>
        </div>
        <p className="text-xs text-ink-secondary leading-relaxed">
          {t('settings.ssoDesc')}
        </p>
        <button
          type="button"
          onClick={() => void handleToggleSso()}
          className={`min-h-[46px] w-full rounded-2xl border text-sm font-bold transition-colors ${
            ssoEnabled
              ? 'border-status-danger/30 bg-status-dangerBg text-status-danger'
              : 'border-brand bg-brand-light text-brand-dark'
          }`}
        >
          {ssoEnabled ? t('settings.ssoDisableBtn') : t('settings.ssoEnableBtn')}
        </button>
        {ssoMessage && (
          <p className="rounded-xl bg-surface-muted px-3 py-2 text-xs font-medium text-ink-primary">
            {ssoMessage}
          </p>
        )}
      </Card>

      {/* Change Password with WhatsApp Secret Approval */}
      <Card className="space-y-3 rounded-3xl">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-brand dark:text-brand-dark" aria-hidden="true" />
          <BilingualText
            as="h2"
            i18nKey="password.title"
            primaryClassName="text-sm font-bold text-ink-primary"
          />
        </div>
        <p className="text-xs text-ink-secondary leading-relaxed">
          {t('password.whatsappHint')}
        </p>

        <button
          type="button"
          onClick={handleRequestWhatsAppApproval}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1F9D55] px-4 text-sm font-bold text-white shadow-sm active:opacity-90"
        >
          <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{t('password.sendWhatsAppBtn')}</span>
        </button>

        {otpCode && (
          <p className="rounded-xl bg-brand-light px-3 py-2 text-[11px] font-medium text-brand-dark">
            {t('password.codeGeneratedNote')}
          </p>
        )}

        <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-2.5 pt-1">
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={enteredOtp}
            onChange={(e) => setEnteredOtp(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder={t('password.otpPlaceholder')}
            className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-white px-3.5 text-sm font-bold tracking-widest tabular-nums text-ink-primary"
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder={t('password.newPassword')}
            className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-white px-3.5 text-sm text-ink-primary"
          />
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder={t('password.confirmPassword')}
            className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-white px-3.5 text-sm text-ink-primary"
          />

          {pwFeedback && (
            <p
              className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                pwFeedback.kind === 'ok'
                  ? 'bg-status-successBg text-status-success'
                  : 'bg-status-dangerBg text-status-danger'
              }`}
            >
              {pwFeedback.text}
            </p>
          )}

          <button
            type="submit"
            disabled={pwBusy}
            className="min-h-[48px] w-full rounded-2xl bg-brand px-4 text-sm font-bold text-white active:bg-brand-dark disabled:opacity-60"
          >
            {pwBusy ? t('common.saving') : t('password.updateBtn')}
          </button>
        </form>
      </Card>

      {/* Account & Sign Out ONLY (no Open Login button) */}
      <Card className="space-y-3 rounded-3xl">
        <BilingualText
          as="h2"
          i18nKey="settings.accountSection"
          primaryClassName="text-sm font-bold text-ink-primary"
        />
        <div className="rounded-2xl bg-surface-muted px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-brand dark:text-brand-dark" aria-hidden="true" />
            <BilingualText
              i18nKey={isAdmin ? 'roles.admin' : 'roles.member'}
              primaryClassName="text-sm font-bold text-ink-primary"
            />
          </div>
          {authEmail && (
            <p className="mt-1 text-xs text-ink-secondary">{authEmail}</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-status-danger/30 bg-status-dangerBg px-4 py-2 text-sm font-bold text-status-danger active:opacity-85"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <BilingualText
            i18nKey="settings.signOut"
            primaryClassName="text-status-danger"
            compact
          />
        </button>
      </Card>

      {/* Database Connection */}
      <Card className="space-y-2.5 rounded-3xl">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-brand dark:text-brand-dark" aria-hidden="true" />
          <BilingualText
            as="h2"
            i18nKey="settings.connectionSection"
            primaryClassName="text-sm font-bold text-ink-primary"
          />
        </div>
        <div
          className={`rounded-2xl px-3 py-2.5 ${
            isSupabaseConfigured
              ? 'bg-status-successBg text-status-success'
              : 'bg-status-warnBg text-status-warn'
          }`}
        >
          <BilingualText
            i18nKey={
              isSupabaseConfigured
                ? 'settings.connectedLabel'
                : 'settings.notConnectedLabel'
            }
            primaryClassName="text-xs font-semibold"
            secondaryClassName="opacity-90"
          />
        </div>
      </Card>

      {/* App Version & Updates */}
      <Card className="space-y-3 rounded-3xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-brand dark:text-brand-dark" aria-hidden="true" />
            <BilingualText
              as="h2"
              i18nKey="version.sectionTitle"
              primaryClassName="text-sm font-bold text-ink-primary"
            />
          </div>
          <span className="rounded-full bg-brand-light px-2.5 py-1 text-xs font-bold tabular-nums text-brand-dark">
            v{APP_VERSION}
          </span>
        </div>

        <button
          type="button"
          disabled={checkingUpdate}
          onClick={() => void handleCheckUpdate()}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-brand bg-white px-4 py-2 text-sm font-bold text-brand dark:text-brand-dark active:bg-brand-light disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${checkingUpdate ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <BilingualText
            i18nKey={checkingUpdate ? 'version.checking' : 'version.checkBtn'}
            primaryClassName="text-brand dark:text-brand-dark"
            compact
          />
        </button>

        {updateError && (
          <div className="rounded-xl bg-status-warnBg px-3 py-2">
            <BilingualText
              i18nKey="version.checkFailed"
              primaryClassName="text-xs font-medium text-status-warn"
            />
          </div>
        )}

        {updateResult && !updateResult.updateAvailable && !updateError && (
          <div className="flex items-center gap-2 rounded-xl bg-status-successBg px-3 py-2 text-status-success">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <BilingualText
              i18nKey="version.upToDate"
              primaryClassName="text-xs font-semibold text-status-success"
            />
          </div>
        )}

        {updateResult && updateResult.updateAvailable && !updateError && (
          <div className="space-y-2 rounded-2xl border border-brand-border bg-brand-light px-3 py-2.5">
            <p className="text-xs font-bold text-brand-dark">
              v{updateResult.latestVersion}
            </p>
            <BilingualText
              i18nKey="version.updateAvailable"
              primaryClassName="text-xs font-semibold text-brand-dark"
            />
            {updateResult.releaseNotes && (
              <p className="text-[11px] text-ink-secondary">{updateResult.releaseNotes}</p>
            )}
            <button
              type="button"
              onClick={() => {
                if (updateResult.apkUrl) {
                  suppressNextAppLock(60_000);
                  window.open(updateResult.apkUrl, '_blank', 'noopener,noreferrer');
                } else {
                  window.location.reload();
                }
              }}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-brand px-3 text-xs font-bold text-white active:bg-brand-dark"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <BilingualText
                i18nKey={updateResult.apkUrl ? 'version.downloadUpdate' : 'version.reloadUpdate'}
                secondaryClassName="text-white/90"
                compact
              />
            </button>
          </div>
        )}
      </Card>
    </div>
  );
}
