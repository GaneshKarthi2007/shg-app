import {
  Bell,
  Building2,
  CalendarDays,
  CreditCard,
  FileBarChart2,
  Home,
  Landmark,
  LogOut,
  ReceiptText,
  Scale,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { localizeMixedText } from '../../lib/format';
import { APP_VERSION } from '../../lib/version';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

const SIDEBAR_LINKS = [
  { to: '/', labelKey: 'nav.home', Icon: Home, end: true },
  { to: '/billing', labelKey: 'nav.billing', Icon: ReceiptText, end: false },
  { to: '/settlements', labelKey: 'nav.settlements', Icon: Scale, end: false },
  { to: '/status', labelKey: 'status.title', Icon: Bell, end: false },
  { to: '/members', labelKey: 'nav.members', Icon: Users, end: false },
  { to: '/savings', labelKey: 'nav.savings', Icon: Wallet, end: false },
  { to: '/loans', labelKey: 'nav.loans', Icon: Landmark, end: false },
  { to: '/accounts', labelKey: 'accounts.title', Icon: CreditCard, end: false },
  { to: '/reports', labelKey: 'reports.title', Icon: FileBarChart2, end: false },
  { to: '/bank-accounts', labelKey: 'bank.title', Icon: Building2, end: false },
  { to: '/meetings', labelKey: 'nav.meetings', Icon: CalendarDays, end: false },
  { to: '/settings', labelKey: 'header.settings', Icon: Settings, end: false },
] as const;

export function Sidebar({ open, onClose }: SidebarProps) {
  const { i18n, t } = useTranslation();
  const { group, isAdmin, authEmail, signOut } = useAuth();
  const navigate = useNavigate();

  if (!open) return null;

  const isTamil = i18n.language !== 'en';
  const lang = isTamil ? 'ta' : 'en';
  const groupName = localizeMixedText(group?.name, lang, t('app.defaultGroup'));

  const handleSignOut = async () => {
    onClose();
    await signOut();
    navigate('/login');
  };

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      {/* Backdrop */}
      <button
        type="button"
        aria-label={t('common.cancel')}
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
      />

      {/* Drawer */}
      <aside className="relative z-10 flex h-full w-[290px] max-w-[82vw] flex-col bg-surface-card shadow-2xl">
        {/* Emerald Hero */}
        <div className="bg-gradient-to-br from-[#0F6B4F] via-[#0D5F46] to-[#083D2D] px-4 pb-4 pt-5 text-white safe-top">
          <div className="flex items-start justify-between gap-2">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-lg font-bold ring-1 ring-white/25">
              {isTamil ? 'சு' : 'S'}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.cancel')}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white active:bg-white/20"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-3 truncate text-base font-bold leading-tight">{groupName}</p>
          {authEmail && (
            <p className="mt-0.5 truncate text-xs text-white/80">{authEmail}</p>
          )}
          <div className="mt-2.5 flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
              {isAdmin ? (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{t(isAdmin ? 'home.adminBadge' : 'home.memberBadge')}</span>
            </span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium tabular-nums">
              v{APP_VERSION}
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3">
          <ul className="space-y-1">
            {SIDEBAR_LINKS.map(({ to, labelKey, Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex min-h-[46px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-brand-light text-brand-dark'
                        : 'text-ink-primary hover:bg-surface-muted'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t(labelKey)}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {/* Sign Out Footer */}
        <div className="border-t border-surface-border p-3 safe-bottom">
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-status-danger/30 bg-status-dangerBg px-4 text-sm font-semibold text-status-danger active:opacity-85"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{t('settings.signOut')}</span>
          </button>
        </div>
      </aside>
    </div>
  );
}

