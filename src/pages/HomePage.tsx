import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Landmark,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { Card, EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import { useGroupDataset } from '../features/reports/hooks';
import { formatINR, formatShortDate, localizeMixedText } from '../lib/format';

export function HomePage() {
  const { i18n, t } = useTranslation();
  const { group, isAdmin, isDemoMode } = useAuth();
  const isTamil = i18n.language !== 'en';
  const lang = isTamil ? 'ta' : 'en';

  const { data, isLoading, isError, refetch } = useGroupDataset();

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <BilingualText
            as="h1"
            i18nKey={isAdmin ? 'home.welcome' : 'home.welcomeMember'}
            primaryClassName="text-xl font-bold text-ink-primary"
            secondaryClassName="text-xs"
          />
          {group && (
            <p className="mt-0.5 truncate text-xs font-medium text-ink-secondary">
              {localizeMixedText(group.village, lang)}
              {group.district ? `, ${localizeMixedText(group.district, lang)}` : ''}
            </p>
          )}
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            isAdmin
              ? 'bg-brand-light text-brand-dark'
              : 'bg-status-warnBg text-status-warn'
          }`}
        >
          {isAdmin ? (
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{t(isAdmin ? 'home.adminBadge' : 'home.memberBadge')}</span>
        </span>
      </div>

      {isDemoMode && (
        <Card className="border-status-warn/30 bg-status-warnBg py-2.5">
          <BilingualText
            i18nKey="common.demoMode"
            primaryClassName="text-xs font-bold text-status-warn"
            secondaryClassName="text-[10px] text-status-warn/90"
          />
        </Card>
      )}

      {isLoading ? (
        <LoadingState />
      ) : isError || !data ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : (
        <>
          {/* Attractive Emerald Hero Corpus Card */}
          <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F6B4F] via-[#0C5E45] to-[#073D2D] p-5 text-white shadow-lg shadow-[#0F6B4F]/15">
            <div
              className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/10 blur-xl"
              aria-hidden="true"
            />
            <div className="relative flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-white/80">
                  {t('home.totalSavings')}
                </p>
                <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums">
                  {formatINR(data.totalSavings)}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>

            <div className="relative mt-4 grid grid-cols-3 gap-2 border-t border-white/15 pt-3.5 text-xs">
              <div>
                <p className="text-[10px] text-white/75">{t('home.loanBalance')}</p>
                <p className="mt-0.5 font-bold tabular-nums">
                  {formatINR(data.totalLoanBalance)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-white/75">{t('home.memberCount')}</p>
                <p className="mt-0.5 flex items-center gap-1 font-bold tabular-nums">
                  <Users className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                  {data.activeMemberCount}/{data.members.length}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-white/75">{t('home.nextMeeting')}</p>
                <p className="mt-0.5 flex items-center gap-1 font-bold leading-tight">
                  <CalendarDays className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                  <span className="truncate">
                    {data.nextMeetingDate
                      ? formatShortDate(data.nextMeetingDate, lang)
                      : t('home.noMeeting')}
                  </span>
                </p>
              </div>
            </div>
          </section>

          {/* Compact pending loan alert if any */}
          {data.requestedLoanCount > 0 && (
            <Link
              to="/loans"
              className="flex min-h-[50px] items-center justify-between rounded-2xl border border-status-warn/30 bg-status-warnBg px-4 py-2.5 text-status-warn shadow-card"
            >
              <div className="flex items-center gap-2.5">
                <Landmark className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold tabular-nums">
                  {data.requestedLoanCount} {t('loans.tabRequests')}
                </span>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          )}

          {/* Recent Activity (no Quick Actions — all primary links are in BottomNav & Sidebar) */}
          <section className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <BilingualText
                as="h2"
                i18nKey="home.recentActivity"
                primaryClassName="text-base font-bold text-ink-primary"
              />
              <Link
                to="/settlements"
                className="inline-flex min-h-[36px] items-center gap-0.5 text-xs font-semibold text-brand dark:text-brand-dark"
              >
                <span>{t('nav.settlements')}</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {data.recentActivity.length === 0 ? (
              <EmptyState messageKey="home.noActivity" />
            ) : (
              <Card className="divide-y divide-surface-border rounded-3xl p-0">
                {data.recentActivity.map((item) => {
                  const isOut = item.kind === 'loan_issued';
                  const memberName = isTamil ? item.memberNameTa : item.memberNameEn;
                  const kindKey =
                    item.kind === 'saving'
                      ? 'home.activitySaving'
                      : item.kind === 'repayment'
                        ? 'home.activityRepayment'
                        : item.kind === 'loan_issued'
                          ? 'home.activityLoanIssued'
                          : 'home.activityLoanRequested';

                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 px-4 py-3.5"
                    >
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                          isOut
                            ? 'bg-status-warnBg text-status-warn'
                            : 'bg-brand-light text-brand dark:text-brand-dark'
                        }`}
                      >
                        {isOut ? (
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-ink-primary">
                          {memberName}
                        </p>
                        <p className="truncate text-[11px] text-ink-muted">
                          {t(kindKey)} · {formatShortDate(item.date, lang)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-sm font-bold tabular-nums ${
                          isOut ? 'text-status-warn' : 'text-brand dark:text-brand-dark'
                        }`}
                      >
                        {isOut ? '-' : '+'}
                        {formatINR(item.amount)}
                      </span>
                    </div>
                  );
                })}
              </Card>
            )}
          </section>
        </>
      )}
    </div>
  );
}
