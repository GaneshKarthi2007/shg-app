import { useMemo } from 'react';
import { ArrowLeft, Bell, Menu, RefreshCw, Settings, Wifi, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useSync } from '../../contexts/SyncContext';
import { useSettlements } from '../../features/billing/hooks';
import { useLoans } from '../../features/loans/hooks';
import { runLedgerAudit } from '../../features/status/auditLogic';
import { localizeMixedText } from '../../lib/format';

function shouldShowBack(pathname: string): boolean {
  return (
    pathname === '/reports' ||
    pathname === '/status' ||
    pathname === '/accounts' ||
    pathname === '/settings' ||
    pathname.startsWith('/settings/') ||
    pathname === '/bank-accounts' ||
    pathname.startsWith('/members/') ||
    pathname.startsWith('/loans/')
  );
}

interface HeaderProps {
  onOpenMenu: () => void;
}

export function Header({ onOpenMenu }: HeaderProps) {
  const { i18n, t } = useTranslation();
  const { group } = useAuth();
  const { isOnline, pendingCount, isSyncing, syncNow } = useSync();
  const location = useLocation();
  const navigate = useNavigate();
  const { data: loans = [] } = useLoans();
  const { data: settlements = [] } = useSettlements();

  const alertCount = useMemo(
    () => runLedgerAudit(loans, settlements).length,
    [loans, settlements],
  );

  const isTamil = i18n.language !== 'en';
  const lang = isTamil ? 'ta' : 'en';
  const showBack = shouldShowBack(location.pathname);
  const displayGroupName = localizeMixedText(group?.name, lang, t('app.defaultGroup'));

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-gradient-to-r from-[#0F6B4F] to-[#0B523C] text-white shadow-sm safe-top">
      <div className="mx-auto flex w-full max-w-[480px] items-center justify-between gap-2 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {showBack ? (
            <button
              type="button"
              onClick={handleBack}
              aria-label={t('header.back')}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/12 text-white active:bg-white/25"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenMenu}
              aria-label={t('header.openMenu')}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white active:bg-white/25"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight tracking-tight">
              {displayGroupName}
            </p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (isOnline && pendingCount > 0 && !isSyncing) {
                    void syncNow();
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium leading-none ${
                  !isOnline
                    ? 'bg-status-warnBg text-status-warn'
                    : isSyncing
                      ? 'bg-white/25 text-white'
                      : pendingCount > 0
                        ? 'bg-status-warnBg text-status-warn'
                        : 'bg-status-successBg text-status-success'
                }`}
              >
                {!isOnline ? (
                  <WifiOff className="h-3 w-3" aria-hidden="true" />
                ) : isSyncing ? (
                  <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : pendingCount > 0 ? (
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Wifi className="h-3 w-3" aria-hidden="true" />
                )}
                <span>
                  {!isOnline
                    ? pendingCount > 0
                      ? `${t('header.statusOffline')} (${pendingCount})`
                      : t('header.statusOffline')
                    : isSyncing
                      ? t('header.statusSyncing')
                      : pendingCount > 0
                        ? `${t('header.statusPending')} (${pendingCount})`
                        : t('header.statusSynced')}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            to="/status"
            aria-label={t('status.title')}
            className={`relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
              location.pathname === '/status'
                ? 'bg-white text-brand'
                : 'bg-white/15 text-white active:bg-white/25'
            }`}
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {alertCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-status-danger px-1 text-[10px] font-bold tabular-nums text-white ring-2 ring-[#0F6B4F]">
                {alertCount > 99 ? '99+' : alertCount}
              </span>
            )}
          </Link>

          <Link
            to="/settings"
            aria-label={t('header.settings')}
            className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
              location.pathname.startsWith('/settings')
                ? 'bg-white text-brand'
                : 'bg-white/15 text-white active:bg-white/25'
            }`}
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </header>
  );
}
