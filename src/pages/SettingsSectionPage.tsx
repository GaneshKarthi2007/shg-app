import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Fingerprint,
  KeyRound,
  Languages,
  Lock,
  MessageCircle,
  Monitor,
  Moon,
  RefreshCw,
  Save,
  Sun,
  Tag,
  Type,
} from 'lucide-react';
import { useForm, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { BilingualText } from '../components/ui/BilingualText';
import { Card, LoadingState } from '../components/ui/States';
import { StyledSelect, type StyledSelectOption } from '../components/ui/StyledSelect';
import { useAuth } from '../contexts/AuthContext';
import {
  exportMigrationWorkbook,
  fetchMigrationData,
  getMigrationCounts,
  type MigrationCounts,
} from '../features/settings/exportMigrationXlsx';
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
import { supabase } from '../lib/supabase';
import { groupSettingsSchema, type GroupSettingsValues } from '../lib/validation';
import {
  APP_VERSION,
  checkForAppUpdate,
  type UpdateCheckResult,
} from '../lib/version';

// -----------------------------------------------------------------------------
// 1. Appearance (Language, Theme, Font Size)
// -----------------------------------------------------------------------------
export function SettingsAppearancePage() {
  const { i18n, t } = useTranslation();
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getSavedThemeMode());
  const [fontSize, setFontSizeState] = useState<FontSizePreset>(() => getSavedFontSize());
  const currentLang: SupportedLanguage = i18n.language === 'en' ? 'en' : 'ta';

  const languageOptions: StyledSelectOption<SupportedLanguage>[] = [
    {
      value: 'ta',
      label: t('settings.tamil'),
      icon: <Languages className="h-4 w-4" aria-hidden="true" />,
    },
    {
      value: 'en',
      label: t('settings.english'),
      icon: <Languages className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  const themeOptions: StyledSelectOption<ThemeMode>[] = [
    { value: 'light', label: t('settings.themeLight'), icon: <Sun className="h-4 w-4" aria-hidden="true" /> },
    { value: 'dark', label: t('settings.themeDark'), icon: <Moon className="h-4 w-4" aria-hidden="true" /> },
    { value: 'system', label: t('settings.themeSystem'), icon: <Monitor className="h-4 w-4" aria-hidden="true" /> },
  ];

  const fontOptions: StyledSelectOption<FontSizePreset>[] = [
    { value: 'small', label: `${t('settings.fontSmall')} (${FONT_SIZE_PX.small}px)`, icon: <Type className="h-3.5 w-3.5" aria-hidden="true" /> },
    { value: 'normal', label: `${t('settings.fontNormal')} (${FONT_SIZE_PX.normal}px)`, icon: <Type className="h-4 w-4" aria-hidden="true" /> },
    { value: 'large', label: `${t('settings.fontLarge')} (${FONT_SIZE_PX.large}px)`, icon: <Type className="h-4 w-4" aria-hidden="true" /> },
    { value: 'xlarge', label: `${t('settings.fontXLarge')} (${FONT_SIZE_PX.xlarge}px)`, icon: <Type className="h-5 w-5" aria-hidden="true" /> },
  ];

  return (
    <div className="space-y-3.5">
      <BilingualText
        as="h1"
        i18nKey="settings.menuAppearance"
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />
      <Card className="space-y-4 rounded-3xl p-4">
        <div className="space-y-1.5">
          <BilingualText i18nKey="settings.languageSection" primaryClassName="text-xs font-bold text-ink-secondary" />
          <StyledSelect
            value={currentLang}
            options={languageOptions}
            onChange={(next) => setAppLanguage(next)}
            ariaLabel={t('settings.languageSection')}
          />
        </div>
        <div className="space-y-1.5">
          <BilingualText i18nKey="settings.themeSection" primaryClassName="text-xs font-bold text-ink-secondary" />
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
          <BilingualText i18nKey="settings.fontSizeSection" primaryClassName="text-xs font-bold text-ink-secondary" />
          <StyledSelect
            value={fontSize}
            options={fontOptions}
            onChange={(next) => {
              setFontSize(next);
              setFontSizeState(next);
            }}
            ariaLabel={t('settings.fontSizeSection')}
          />
          <div className="rounded-2xl bg-surface-muted px-3.5 py-2.5">
            <BilingualText i18nKey="settings.fontPreview" primaryClassName="text-sm font-medium text-ink-primary" />
          </div>
        </div>
      </Card>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 2. Group Details
// -----------------------------------------------------------------------------
export function SettingsGroupPage() {
  const { t } = useTranslation();
  const { group, isAdmin, updateGroupSettings } = useAuth();
  const [saveMessage, setSaveMessage] = useState<'saved' | 'error' | null>(null);
  const [saveErrorText, setSaveErrorText] = useState<string | null>(null);

  const form = useForm<GroupSettingsValues>({
    resolver: zodResolver(groupSettingsSchema) as Resolver<GroupSettingsValues>,
    defaultValues: {
      name: group?.name ?? '',
      village: group?.village ?? '',
      district: group?.district ?? '',
      default_saving: group?.default_saving ?? 500,
      default_interest_pct: group?.default_interest_pct ?? 24,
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

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <BilingualText
          as="h1"
          i18nKey="settings.menuGroup"
          primaryClassName="text-xl font-bold text-ink-primary"
          secondaryClassName="text-xs"
        />
        {!isAdmin && (
          <span className="inline-flex items-center gap-1 rounded-full bg-status-warnBg px-2.5 py-1 text-[11px] font-semibold text-status-warn">
            <Lock className="h-3 w-3" aria-hidden="true" />
            <span>{t('home.memberBadge')}</span>
          </span>
        )}
      </div>

      <Card className="rounded-3xl p-4">
        <form onSubmit={form.handleSubmit(onSaveGroup)} className="space-y-3.5">
          <label className="block space-y-1">
            <BilingualText i18nKey="settings.groupName" primaryClassName="text-xs font-semibold text-ink-secondary" />
            <input
              type="text"
              disabled={!isAdmin}
              {...form.register('name')}
              className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-white px-3.5 text-sm text-ink-primary disabled:bg-surface-muted"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <BilingualText i18nKey="settings.village" primaryClassName="text-xs font-semibold text-ink-secondary" />
              <input
                type="text"
                disabled={!isAdmin}
                {...form.register('village')}
                className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-white px-3 text-sm text-ink-primary disabled:bg-surface-muted"
              />
            </label>
            <label className="block space-y-1">
              <BilingualText i18nKey="settings.district" primaryClassName="text-xs font-semibold text-ink-secondary" />
              <input
                type="text"
                disabled={!isAdmin}
                {...form.register('district')}
                className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-white px-3 text-sm text-ink-primary disabled:bg-surface-muted"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <BilingualText i18nKey="settings.defaultSaving" primaryClassName="text-xs font-semibold text-ink-secondary" />
              <input
                type="number"
                inputMode="decimal"
                disabled={!isAdmin}
                {...form.register('default_saving')}
                className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-white px-3 text-sm tabular-nums text-ink-primary disabled:bg-surface-muted"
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
                className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-white px-3 text-sm tabular-nums text-ink-primary disabled:bg-surface-muted"
              />
            </label>
          </div>

          {saveMessage === 'saved' && (
            <div className="flex items-center gap-2 rounded-2xl bg-status-successBg px-3 py-2.5 text-status-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <BilingualText i18nKey="settings.groupSaved" primaryClassName="text-xs font-semibold text-status-success" />
            </div>
          )}
          {saveMessage === 'error' && (
            <p className="rounded-2xl bg-status-dangerBg px-3 py-2.5 text-xs font-medium text-status-danger">
              {saveErrorText}
            </p>
          )}
          {isAdmin && (
            <button
              type="submit"
              disabled={form.formState.isSubmitting}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-sm font-bold text-white active:bg-brand-dark disabled:opacity-60"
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
    </div>
  );
}

// -----------------------------------------------------------------------------
// 3. App Lock (Biometric / Phone Lock)
// -----------------------------------------------------------------------------
export function SettingsAppLockPage() {
  const { t } = useTranslation();
  const { authEmail } = useAuth();
  const [ssoEnabled, setSsoEnabled] = useState<boolean>(() => isDeviceSsoEnabled());
  const [ssoMessage, setSsoMessage] = useState<string | null>(null);

  const handleToggle = async () => {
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
        res.reason === 'no_device_lock' ? t('appLock.noDeviceLock') : t('appLock.cancelled'),
      );
      return;
    }
    setSsoEnabled(true);
    setSsoMessage(
      res.usedBiometric ? t('settings.ssoBiometricEnabled') : t('settings.ssoDeviceEnabled'),
    );
  };

  return (
    <div className="space-y-3.5">
      <BilingualText
        as="h1"
        i18nKey="settings.menuAppLock"
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />
      <Card className="space-y-4 rounded-3xl p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-light text-brand dark:text-brand-dark">
              <Fingerprint className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-ink-primary">{t('settings.ssoSection')}</p>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              ssoEnabled ? 'bg-status-successBg text-status-success' : 'bg-surface-muted text-ink-secondary'
            }`}
          >
            {ssoEnabled ? t('settings.on') : t('settings.off')}
          </span>
        </div>

        <p className="text-xs leading-relaxed text-ink-secondary">{t('settings.ssoDesc')}</p>

        <button
          type="button"
          onClick={() => void handleToggle()}
          className={`min-h-[48px] w-full rounded-2xl border text-sm font-bold transition-colors ${
            ssoEnabled
              ? 'border-status-danger/30 bg-status-dangerBg text-status-danger'
              : 'border-brand bg-brand-light text-brand-dark'
          }`}
        >
          {ssoEnabled ? t('settings.ssoDisableBtn') : t('settings.ssoEnableBtn')}
        </button>

        {ssoMessage && (
          <p className="rounded-2xl bg-surface-muted px-3.5 py-2.5 text-xs font-medium text-ink-primary">
            {ssoMessage}
          </p>
        )}
      </Card>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 4. Change Password (WhatsApp Approval)
// -----------------------------------------------------------------------------
export function SettingsPasswordPage() {
  const { t } = useTranslation();
  const { authEmail, isDemoMode } = useAuth();
  const [otpCode, setOtpCode] = useState<string | null>(null);
  const [otpExpiresAt, setOtpExpiresAt] = useState<number>(0);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const handleRequestWhatsApp = () => {
    setPwFeedback(null);
    const code = generateApprovalOtp();
    setOtpCode(code);
    setOtpExpiresAt(Date.now() + 10 * 60 * 1000);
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

  return (
    <div className="space-y-3.5">
      <BilingualText
        as="h1"
        i18nKey="settings.menuPassword"
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />
      <Card className="space-y-3.5 rounded-3xl p-4">
        <div className="flex items-center gap-2 text-brand dark:text-brand-dark">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
          <p className="text-xs leading-relaxed text-ink-secondary">{t('password.whatsappHint')}</p>
        </div>

        <button
          type="button"
          onClick={handleRequestWhatsApp}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1F9D55] px-4 text-sm font-bold text-white shadow-sm active:opacity-90"
        >
          <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{t('password.sendWhatsAppBtn')}</span>
        </button>

        {otpCode && (
          <p className="rounded-2xl bg-brand-light px-3.5 py-2.5 text-[11px] font-medium text-brand-dark">
            {t('password.codeGeneratedNote')}
          </p>
        )}

        <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-2.5">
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
              className={`rounded-2xl px-3 py-2.5 text-xs font-semibold ${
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
    </div>
  );
}

// -----------------------------------------------------------------------------
// 5. Migration Export (.xlsx with separate sheets)
// -----------------------------------------------------------------------------
export function SettingsMigrationPage() {
  const { t } = useTranslation();
  const { group, isDemoMode } = useAuth();
  const [counts, setCounts] = useState<MigrationCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [cachedData, setCachedData] = useState<Awaited<ReturnType<typeof fetchMigrationData>> | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchMigrationData(group?.id ?? null, isDemoMode)
      .then((data) => {
        if (!active) return;
        setCachedData(data);
        setCounts(getMigrationCounts(data));
      })
      .catch((err: unknown) => {
        if (!active) return;
        setFeedback({
          kind: 'err',
          text: err instanceof Error ? err.message : t('common.error'),
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [group?.id, isDemoMode, t]);

  const handleDownload = async () => {
    setExporting(true);
    setFeedback(null);
    try {
      const data = cachedData ?? (await fetchMigrationData(group?.id ?? null, isDemoMode));
      const res = await exportMigrationWorkbook(group, data);
      setFeedback({
        kind: 'ok',
        text: res.savedPath
          ? `${t('migration.exportedOk')} (${res.savedPath})`
          : `${t('migration.exportedOk')} (${res.filename})`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : t('common.error'),
      });
    } finally {
      setExporting(false);
    }
  };

  const sheetItems = counts
    ? [
        { label: 'Members', count: counts.members },
        { label: 'Savings', count: counts.savings },
        { label: 'Loans', count: counts.loans },
        { label: 'Loan_Disbursements', count: counts.disbursements },
        { label: 'Loan_Repayments', count: counts.repayments },
        { label: 'Meetings', count: counts.meetings },
        { label: 'Attendance', count: counts.attendance },
        { label: 'Bank_Accounts', count: counts.bankAccounts },
        { label: 'Billing_Settlements', count: counts.settlements },
      ]
    : [];

  return (
    <div className="space-y-3.5">
      <BilingualText
        as="h1"
        i18nKey="settings.menuMigration"
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />

      <Card className="space-y-3.5 rounded-3xl p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-light text-brand dark:text-brand-dark">
            <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink-primary">{t('migration.title')}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
              {t('migration.desc')}
            </p>
          </div>
        </div>

        {loading ? (
          <LoadingState />
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {sheetItems.map((sheet) => (
              <div
                key={sheet.label}
                className="flex items-center justify-between gap-2 rounded-2xl bg-surface-muted px-3 py-2.5 text-xs"
              >
                <span className="truncate font-medium text-ink-primary">
                  {sheet.label}
                </span>
                <span className="shrink-0 rounded-full bg-surface-card px-2 py-0.5 text-[10px] font-bold tabular-nums text-brand dark:text-brand-dark">
                  {sheet.count}
                </span>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          disabled={loading || exporting}
          onClick={() => void handleDownload()}
          className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-sm font-bold text-white shadow-sm active:bg-brand-dark disabled:opacity-60"
        >
          <Download className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{exporting ? t('reports.generating') : t('migration.downloadBtn')}</span>
        </button>

        {feedback && (
          <p
            className={`rounded-2xl px-3.5 py-2.5 text-xs font-semibold ${
              feedback.kind === 'ok'
                ? 'bg-status-successBg text-status-success'
                : 'bg-status-dangerBg text-status-danger'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </Card>
    </div>
  );
}

// -----------------------------------------------------------------------------
// 6. App Version & Updates
// -----------------------------------------------------------------------------
export function SettingsUpdatesPage() {
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [updateError, setUpdateError] = useState(false);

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

  return (
    <div className="space-y-3.5">
      <BilingualText
        as="h1"
        i18nKey="settings.menuUpdates"
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />
      <Card className="space-y-3.5 rounded-3xl p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-light text-brand dark:text-brand-dark">
              <Tag className="h-5 w-5" aria-hidden="true" />
            </div>
            <BilingualText i18nKey="version.sectionTitle" primaryClassName="text-sm font-bold text-ink-primary" />
          </div>
          <span className="rounded-full bg-brand-light px-2.5 py-1 text-xs font-bold tabular-nums text-brand-dark">
            v{APP_VERSION}
          </span>
        </div>

        <button
          type="button"
          disabled={checkingUpdate}
          onClick={() => void handleCheckUpdate()}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-brand bg-white px-4 text-sm font-bold text-brand dark:text-brand-dark active:bg-brand-light disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${checkingUpdate ? 'animate-spin' : ''}`} aria-hidden="true" />
          <BilingualText
            i18nKey={checkingUpdate ? 'version.checking' : 'version.checkBtn'}
            primaryClassName="text-brand dark:text-brand-dark"
            compact
          />
        </button>

        {updateError && (
          <div className="rounded-2xl bg-status-warnBg px-3.5 py-2.5">
            <BilingualText i18nKey="version.checkFailed" primaryClassName="text-xs font-medium text-status-warn" />
          </div>
        )}

        {updateResult && !updateResult.updateAvailable && !updateError && (
          <div className="flex items-center gap-2 rounded-2xl bg-status-successBg px-3.5 py-2.5 text-status-success">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <BilingualText i18nKey="version.upToDate" primaryClassName="text-xs font-semibold text-status-success" />
          </div>
        )}

        {updateResult && updateResult.updateAvailable && !updateError && (
          <div className="space-y-2 rounded-2xl border border-brand-border bg-brand-light px-3.5 py-3">
            <p className="text-xs font-bold text-brand-dark">v{updateResult.latestVersion}</p>
            <BilingualText i18nKey="version.updateAvailable" primaryClassName="text-xs font-semibold text-brand-dark" />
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
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-brand px-3 text-xs font-bold text-white active:bg-brand-dark"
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

