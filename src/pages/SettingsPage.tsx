import { useState } from 'react';
import {
  ChevronRight,
  FileSpreadsheet,
  Fingerprint,
  KeyRound,
  LogOut,
  Palette,
  RefreshCw,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useAuth } from '../contexts/AuthContext';
import { isDeviceSsoEnabled } from '../lib/deviceSso';
import { localizeMixedText } from '../lib/format';
import { APP_VERSION } from '../lib/version';

export function SettingsPage() {
  const { i18n, t } = useTranslation();
  const { group, isAdmin, isPrimaryAdmin, authEmail, signOut } = useAuth();
  const [confirmLogout, setConfirmLogout] = useState(false);

  const isTamil = i18n.language !== 'en';
  const lang = isTamil ? 'ta' : 'en';
  const appLockOn = isDeviceSsoEnabled();

  const items = [
    {
      to: '/settings/appearance',
      icon: Palette,
      titleKey: 'settings.menuAppearance',
      descKey: 'settings.menuAppearanceDesc',
      badge: undefined as string | undefined,
      badgeTone: '' as string,
    },
    {
      to: '/settings/group',
      icon: Users,
      titleKey: 'settings.menuGroup',
      desc: localizeMixedText(group?.name, lang, t('app.defaultGroup')),
      badge: undefined,
      badgeTone: '',
    },
    {
      to: '/settings/app-lock',
      icon: Fingerprint,
      titleKey: 'settings.menuAppLock',
      descKey: 'settings.menuAppLockDesc',
      badge: appLockOn ? t('settings.on') : t('settings.off'),
      badgeTone: appLockOn
        ? 'bg-status-successBg text-status-success'
        : 'bg-surface-muted text-ink-secondary',
    },
    {
      to: '/settings/password',
      icon: KeyRound,
      titleKey: 'settings.menuPassword',
      descKey: 'settings.menuPasswordDesc',
      badge: undefined,
      badgeTone: '',
    },
    {
      to: '/settings/migration',
      icon: FileSpreadsheet,
      titleKey: 'settings.menuMigration',
      descKey: 'settings.menuMigrationDesc',
      badge: 'XLSX',
      badgeTone: 'bg-brand-light text-brand-dark',
    },
    ...(isPrimaryAdmin
      ? [
          {
            to: '/settings/bulk-savings',
            icon: Wallet,
            titleKey: 'bulkSavings.title',
            descKey: 'bulkSavings.menuDesc',
            badge: 'LOCK',
            badgeTone: 'bg-status-warnBg text-status-warn',
          },
        ]
      : []),
    {
      to: '/settings/updates',
      icon: RefreshCw,
      titleKey: 'settings.menuUpdates',
      descKey: 'settings.menuUpdatesDesc',
      badge: `v${APP_VERSION}`,
      badgeTone: 'bg-brand-light text-brand-dark',
    },
  ];

  return (
    <div className="space-y-3.5">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <BilingualText
          as="h1"
          i18nKey="settings.title"
          primaryClassName="text-xl font-bold text-ink-primary"
          secondaryClassName="text-xs"
        />
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-light px-2.5 py-1 text-[11px] font-bold text-brand-dark">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t(isAdmin ? 'home.adminBadge' : 'home.memberBadge')}</span>
        </span>
      </div>

      {/* Compact Rounded Settings Menu */}
      <div className="divide-y divide-surface-border overflow-hidden rounded-3xl border border-surface-border bg-surface-card shadow-card">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex min-h-[64px] items-center gap-3 px-4 py-3 transition-colors active:bg-surface-muted"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-light text-brand dark:text-brand-dark">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-ink-primary">
                  {t(item.titleKey)}
                </p>
                <p className="truncate text-[11px] text-ink-muted">
                  {item.desc ?? (item.descKey ? t(item.descKey) : '')}
                </p>
              </div>

              {item.badge && (
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${item.badgeTone}`}
                >
                  {item.badge}
                </span>
              )}

              <ChevronRight
                className="h-4 w-4 shrink-0 text-ink-muted"
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </div>

      {/* Account Pill + Logout */}
      <button
        type="button"
        onClick={() => setConfirmLogout(true)}
        className="flex min-h-[60px] w-full items-center gap-3 rounded-3xl border border-status-danger/25 bg-status-dangerBg px-4 py-3 text-left text-status-danger shadow-card transition-opacity active:opacity-85"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/70 text-status-danger dark:bg-black/20">
          <LogOut className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-status-danger">
            {t('settings.menuLogout')}
          </p>
          {authEmail && (
            <p className="truncate text-[11px] text-status-danger/80">{authEmail}</p>
          )}
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 opacity-75" aria-hidden="true" />
      </button>

      <ConfirmDialog
        open={confirmLogout}
        titleKey="settings.logoutConfirmTitle"
        messageKey="settings.logoutConfirmMessage"
        confirmKey="settings.menuLogout"
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          void signOut();
        }}
      />
    </div>
  );
}
