import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  FileBarChart2,
  Landmark,
  Plus,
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

  const quickActions = [
    {
      to: '/savings',
      labelKey: 'home.actionSavings',
      Icon: Wallet,
      highlight: true,
    },
    {
      to: isAdmin ? '/loans/new' : '/loans',
      labelKey: isAdmin ? 'home.actionNewLoan' : 'nav.loans',
      Icon: Landmark,
      highlight: false,
    },
    {
      to: isAdmin ? '/members/new' : '/members',
      labelKey: isAdmin ? 'home.actionAddMember' : 'nav.members',
      Icon: Plus,
      highlight: false,
    },
    {
      to: '/reports',
      labelKey: 'home.openReports',
      Icon: FileBarChart2,
      highlight: false,
    },
  ];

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
            <p className="mt-1 truncate text-xs font-medium text-ink-secondary">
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
        <Card className="border-status-warn/30 bg-status-warnBg py-3">
          <BilingualText
            i18nKey="common.demoMode"
            primaryClassName="text-xs font-bold text-status-warn"
            secondaryClassName="text-[10px] text-status-warn/90"
          />
          <BilingualText
            i18nKey="common.demoModeDesc"
            className="mt-0.5"
            primaryClassName="text-[11px] text-status-warn"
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
          {/* KPI Summary Grid */}
          <section className="grid grid-cols-2 gap-3">
            <Card className="flex flex-col gap-1.5 border-brand-border bg-brand-light p-3.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </div>
              <BilingualText
                i18nKey="home.totalSavings"
                primaryClassName="text-xs font-semibold text-brand-dark"
                secondaryClassName="text-[10px] text-brand-dark/80"
              />
              <p className="text-xl font-bold tabular-nums text-brand">
                {formatINR(data.totalSavings)}
              </p>
            </Card>

            <Card className="flex flex-col gap-1.5 p-3.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-status-warnBg text-status-warn">
                <Landmark className="h-5 w-5" aria-hidden="true" />
              </div>
              <BilingualText
                i18nKey="home.loanBalance"
                primaryClassName="text-xs font-semibold text-ink-secondary"
                secondaryClassName="text-[10px]"
              />
              <p className="text-xl font-bold tabular-nums text-ink-primary">
                {formatINR(data.totalLoanBalance)}
              </p>
              {data.requestedLoanCount > 0 && (
                <p className="text-[11px] font-semibold text-status-warn tabular-nums">
                  {data.requestedLoanCount} {t('loans.tabRequests')}
                </p>
              )}
            </Card>

            <Card className="flex flex-col gap-1.5 p-3.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-light text-brand">
                <Users className="h-5 w-5" aria-hidden="true" />
              </div>
              <BilingualText
                i18nKey="home.memberCount"
                primaryClassName="text-xs font-semibold text-ink-secondary"
                secondaryClassName="text-[10px]"
              />
              <p className="text-xl font-bold tabular-nums text-ink-primary">
                {data.activeMemberCount}
                <span className="ml-1 text-xs font-medium text-ink-muted">
                  / {data.members.length}
                </span>
              </p>
            </Card>

            <Card className="flex flex-col gap-1.5 p-3.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-light text-brand">
                <CalendarDays className="h-5 w-5" aria-hidden="true" />
              </div>
              <BilingualText
                i18nKey="home.nextMeeting"
                primaryClassName="text-xs font-semibold text-ink-secondary"
                secondaryClassName="text-[10px]"
              />
              <p className="text-sm font-bold text-ink-primary leading-snug">
                {data.nextMeetingDate
                  ? formatShortDate(data.nextMeetingDate, lang)
                  : t('home.noMeeting')}
              </p>
            </Card>
          </section>

          {/* Quick Actions */}
          <section className="space-y-2.5">
            <BilingualText
              as="h2"
              i18nKey="home.quickActions"
              primaryClassName="text-base font-bold text-ink-primary"
            />
            <div className="grid grid-cols-2 gap-2.5">
              {quickActions.map(({ to, labelKey, Icon, highlight }) => (
                <Link
                  key={to}
                  to={to}
                  className={`flex min-h-[60px] items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 shadow-card transition-colors ${
                    highlight
                      ? 'border-brand bg-brand text-white active:bg-brand-dark'
                      : 'border-surface-border bg-surface-card text-ink-primary active:bg-surface-muted'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      highlight ? 'bg-white/20 text-white' : 'bg-brand-light text-brand'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <BilingualText
                    i18nKey={labelKey}
                    primaryClassName={`text-xs font-bold ${highlight ? 'text-white' : 'text-ink-primary'}`}
                    secondaryClassName={`text-[10px] ${highlight ? 'text-white/90' : 'text-ink-muted'}`}
                    compact
                  />
                </Link>
              ))}
            </div>
          </section>

          {/* Recent Activity */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <BilingualText
                as="h2"
                i18nKey="home.recentActivity"
                primaryClassName="text-base font-bold text-ink-primary"
              />
              <Link
                to="/reports"
                className="inline-flex min-h-[36px] items-center gap-0.5 text-xs font-semibold text-brand"
              >
                <span>{t('home.viewAllReports')}</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {data.recentActivity.length === 0 ? (
              <EmptyState messageKey="home.noActivity" />
            ) : (
              <Card className="divide-y divide-surface-border p-0">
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
                      className="flex items-center gap-3 px-3.5 py-3"
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          isOut
                            ? 'bg-status-warnBg text-status-warn'
                            : 'bg-brand-light text-brand'
                        }`}
                      >
                        {isOut ? (
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink-primary">
                          {memberName}
                        </p>
                        <p className="truncate text-[11px] text-ink-muted">
                          {t(kindKey)} · {formatShortDate(item.date, lang)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-sm font-bold tabular-nums ${
                          isOut ? 'text-status-warn' : 'text-brand'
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
