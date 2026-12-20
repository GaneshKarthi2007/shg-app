import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Check,
  CheckCircle2,
  Database,
  Download,
  Lock,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  Save,
  ShieldCheck,
  Sun,
  Tag,
  Type,
  UserCheck,
} from 'lucide-react';
import { useForm, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { Card } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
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
import { isSupabaseConfigured } from '../lib/supabase';
import { groupSettingsSchema, type GroupSettingsValues } from '../lib/validation';
import {
  APP_VERSION,
  checkForAppUpdate,
  type UpdateCheckResult,
} from '../lib/version';

export function SettingsPage() {
  const { i18n } = useTranslation();
  const {
    group,
    role,
    isAdmin,
    isDemoMode,
    user,
    authEmail,
    setDemoRole,
    updateGroupSettings,
    signOut,
  } = useAuth();

  const [saveMessage, setSaveMessage] = useState<'saved' | 'error' | null>(null);
  const [saveErrorText, setSaveErrorText] = useState<string | null>(null);
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getSavedThemeMode());
  const [fontSize, setFontSizeState] = useState<FontSizePreset>(() => getSavedFontSize());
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

  const langOptions: { code: SupportedLanguage; labelKey: string }[] = [
    { code: 'ta', labelKey: 'settings.tamil' },
    { code: 'en', labelKey: 'settings.english' },
  ];

  return (
    <div className="space-y-4">
      <BilingualText
        as="h1"
        i18nKey="settings.title"
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />

      <Card className="space-y-3">
        <BilingualText
          as="h2"
          i18nKey="settings.languageSection"
          primaryClassName="text-sm font-bold text-ink-primary"
        />
        <div className="grid grid-cols-2 gap-2.5">
          {langOptions.map(({ code, labelKey }) => {
            const active = currentLang === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => setAppLanguage(code)}
                className={`flex min-h-[52px] items-center justify-between rounded-xl border px-3.5 py-2 text-left transition-colors ${
                  active
                    ? 'border-brand bg-brand-light text-brand-dark'
                    : 'border-surface-border bg-surface-card text-ink-primary hover:bg-surface-muted'
                }`}
              >
                <BilingualText
                  i18nKey={labelKey}
                  primaryClassName="text-sm font-semibold"
                />
                {active && <Check className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Dark / Light / System Theme */}
      <Card className="space-y-3">
        <BilingualText
          as="h2"
          i18nKey="settings.themeSection"
          primaryClassName="text-sm font-bold text-ink-primary"
        />
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { mode: 'light', labelKey: 'settings.themeLight', Icon: Sun },
              { mode: 'dark', labelKey: 'settings.themeDark', Icon: Moon },
              { mode: 'system', labelKey: 'settings.themeSystem', Icon: Monitor },
            ] as const
          ).map(({ mode, labelKey, Icon }) => {
            const active = themeMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setThemeMode(mode);
                  setThemeModeState(mode);
                }}
                aria-pressed={active}
                className={`flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center transition-colors ${
                  active
                    ? 'border-brand bg-brand-light text-brand-dark'
                    : 'border-surface-border bg-surface-card text-ink-primary hover:bg-surface-muted'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <BilingualText
                  i18nKey={labelKey}
                  primaryClassName="text-xs font-semibold"
                  secondaryClassName="text-[10px]"
                  compact
                />
              </button>
            );
          })}
        </div>
      </Card>

      {/* App-wide Font Size */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Type className="h-4 w-4 text-brand" aria-hidden="true" />
            <BilingualText
              as="h2"
              i18nKey="settings.fontSizeSection"
              primaryClassName="text-sm font-bold text-ink-primary"
            />
          </div>
          <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-ink-secondary">
            {FONT_SIZE_PX[fontSize]}px
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              { preset: 'small', short: 'A-', labelKey: 'settings.fontSmall' },
              { preset: 'normal', short: 'A', labelKey: 'settings.fontNormal' },
              { preset: 'large', short: 'A+', labelKey: 'settings.fontLarge' },
              { preset: 'xlarge', short: 'A++', labelKey: 'settings.fontXLarge' },
            ] as const
          ).map(({ preset, short, labelKey }) => {
            const active = fontSize === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setFontSize(preset);
                  setFontSizeState(preset);
                }}
                aria-pressed={active}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1.5 text-center transition-colors ${
                  active
                    ? 'border-brand bg-brand-light text-brand-dark'
                    : 'border-surface-border bg-surface-card text-ink-primary hover:bg-surface-muted'
                }`}
              >
                <span className="text-sm font-bold">{short}</span>
                <BilingualText
                  i18nKey={labelKey}
                  primaryClassName="text-[10px] font-semibold"
                  secondaryClassName="hidden"
                  compact
                />
              </button>
            );
          })}
        </div>

        <div className="rounded-xl bg-surface-muted px-3 py-2">
          <BilingualText
            i18nKey="settings.fontPreview"
            primaryClassName="text-sm font-medium text-ink-primary"
          />
        </div>
      </Card>

      <Card className="space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <BilingualText
            as="h2"
            i18nKey="settings.groupSection"
            primaryClassName="text-sm font-bold text-ink-primary"
          />
          {!isAdmin && (
            <span className="inline-flex items-center gap-1 rounded-full bg-status-warnBg px-2.5 py-1 text-[11px] font-semibold text-status-warn">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <BilingualText
                i18nKey="roles.member"
                primaryClassName="text-[10px] font-semibold text-status-warn"
                secondaryClassName="hidden"
              />
            </span>
          )}
        </div>

        {!isAdmin && (
          <div className="rounded-xl bg-status-warnBg px-3 py-2">
            <BilingualText
              i18nKey="settings.readOnlyHint"
              primaryClassName="text-xs font-medium text-status-warn"
              secondaryClassName="text-status-warn/90"
            />
          </div>
        )}

        <form onSubmit={form.handleSubmit(onSaveGroup)} className="space-y-3">
          <label className="block space-y-1">
            <BilingualText i18nKey="settings.groupName" primaryClassName="text-xs font-semibold text-ink-secondary" />
            <input
              type="text"
              disabled={!isAdmin}
              {...form.register('name')}
              className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm text-ink-primary disabled:bg-surface-muted disabled:text-ink-secondary"
            />
            {form.formState.errors.name?.message && (
              <BilingualText
                i18nKey={form.formState.errors.name.message}
                primaryClassName="text-xs text-status-danger"
              />
            )}
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <BilingualText i18nKey="settings.village" primaryClassName="text-xs font-semibold text-ink-secondary" />
              <input
                type="text"
                disabled={!isAdmin}
                {...form.register('village')}
                className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm text-ink-primary disabled:bg-surface-muted disabled:text-ink-secondary"
              />
            </label>
            <label className="block space-y-1">
              <BilingualText i18nKey="settings.district" primaryClassName="text-xs font-semibold text-ink-secondary" />
              <input
                type="text"
                disabled={!isAdmin}
                {...form.register('district')}
                className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm text-ink-primary disabled:bg-surface-muted disabled:text-ink-secondary"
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
                className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm tabular-nums text-ink-primary disabled:bg-surface-muted disabled:text-ink-secondary"
              />
              {form.formState.errors.default_saving?.message && (
                <BilingualText
                  i18nKey={form.formState.errors.default_saving.message}
                  primaryClassName="text-xs text-status-danger"
                />
              )}
            </label>
            <label className="block space-y-1">
              <BilingualText i18nKey="settings.defaultInterest" primaryClassName="text-xs font-semibold text-ink-secondary" />
              <input
                type="number"
                step="0.5"
                inputMode="decimal"
                disabled={!isAdmin}
                {...form.register('default_interest_pct')}
                className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm tabular-nums text-ink-primary disabled:bg-surface-muted disabled:text-ink-secondary"
              />
              {form.formState.errors.default_interest_pct?.message && (
                <BilingualText
                  i18nKey={form.formState.errors.default_interest_pct.message}
                  primaryClassName="text-xs text-status-danger"
                />
              )}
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
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white active:bg-brand-dark disabled:opacity-60"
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

      <Card className="space-y-3">
        <BilingualText
          as="h2"
          i18nKey="settings.accountSection"
          primaryClassName="text-sm font-bold text-ink-primary"
        />

        <div className="rounded-xl bg-surface-muted px-3 py-2.5">
          <BilingualText
            i18nKey="settings.currentRole"
            primaryClassName="text-[11px] font-medium text-ink-secondary"
            secondaryClassName="hidden"
          />
          <div className="mt-1 flex items-center gap-2">
            {isAdmin ? (
              <ShieldCheck className="h-4 w-4 text-brand" aria-hidden="true" />
            ) : (
              <UserCheck className="h-4 w-4 text-status-warn" aria-hidden="true" />
            )}
            <BilingualText
              i18nKey={isAdmin ? 'roles.admin' : 'roles.member'}
              primaryClassName="text-sm font-bold text-ink-primary"
            />
          </div>
          {authEmail && (
            <p className="mt-1 text-xs text-ink-secondary">{authEmail}</p>
          )}
        </div>

        {isDemoMode && (
          <div className="space-y-2 border-t border-surface-border pt-3">
            <BilingualText
              i18nKey="settings.demoRoleSwitch"
              primaryClassName="text-xs font-semibold text-ink-primary"
            />
            <BilingualText
              i18nKey="settings.demoRoleHint"
              primaryClassName="text-[11px] text-ink-secondary"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDemoRole('admin')}
                className={`min-h-[46px] rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  role === 'admin'
                    ? 'border-brand bg-brand-light text-brand-dark'
                    : 'border-surface-border bg-white text-ink-primary'
                }`}
              >
                <BilingualText i18nKey="roles.admin" compact />
              </button>
              <button
                type="button"
                onClick={() => setDemoRole('member')}
                className={`min-h-[46px] rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  role === 'member'
                    ? 'border-status-warn bg-status-warnBg text-status-warn'
                    : 'border-surface-border bg-white text-ink-primary'
                }`}
              >
                <BilingualText i18nKey="roles.member" compact />
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <Link
            to="/login"
            className="inline-flex min-h-touch w-full items-center justify-center gap-2 rounded-xl border border-brand bg-white px-4 py-2 text-sm font-semibold text-brand active:bg-surface-muted"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <BilingualText
              i18nKey="settings.openLogin"
              primaryClassName="text-brand"
              compact
            />
          </Link>

          {!isDemoMode && user && (
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex min-h-touch w-full items-center justify-center gap-2 rounded-xl border border-status-danger/30 bg-status-dangerBg px-4 py-2 text-sm font-semibold text-status-danger"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <BilingualText
                i18nKey="settings.signOut"
                primaryClassName="text-status-danger"
                compact
              />
            </button>
          )}
        </div>
      </Card>

      <Card className="space-y-2.5">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-brand" aria-hidden="true" />
          <BilingualText
            as="h2"
            i18nKey="settings.connectionSection"
            primaryClassName="text-sm font-bold text-ink-primary"
          />
        </div>
        <div
          className={`rounded-xl px-3 py-2.5 ${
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

      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-brand" aria-hidden="true" />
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
          className="inline-flex min-h-touch w-full items-center justify-center gap-2 rounded-xl border border-brand bg-white px-4 py-2 text-sm font-semibold text-brand active:bg-brand-light disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${checkingUpdate ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <BilingualText
            i18nKey={checkingUpdate ? 'version.checking' : 'version.checkBtn'}
            primaryClassName="text-brand"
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
          <div className="space-y-2 rounded-xl border border-brand-border bg-brand-light px-3 py-2.5">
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
                  window.open(updateResult.apkUrl, '_blank', 'noopener,noreferrer');
                } else {
                  window.location.reload();
                }
              }}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-brand px-3 text-xs font-semibold text-white active:bg-brand-dark"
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
