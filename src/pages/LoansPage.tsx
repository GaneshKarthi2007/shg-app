import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Card, EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import { RepaymentModal } from '../features/loans/RepaymentModal';
import type { EnrichedLoan } from '../features/loans/api';
import {
  useApproveLoan,
  useDeleteLoan,
  useLoans,
  useRecordRepayment,
} from '../features/loans/hooks';
import { formatINR, formatShortDate, localizeMixedText } from '../lib/format';
import { calculateMonthlyInterest } from '../lib/interest';
import type { LoanStatus } from '../types/database';

export function LoansPage() {
  const { i18n, t } = useTranslation();
  const { isAdmin } = useAuth();
  const isTamil = i18n.language !== 'en';
  const lang = isTamil ? 'ta' : 'en';

  const { data: loans = [], isLoading, isError, refetch } = useLoans();
  const approveMutation = useApproveLoan();
  const deleteMutation = useDeleteLoan();
  const repayMutation = useRecordRepayment();

  const [tab, setTab] = useState<LoanStatus>('active');
  const [repayingLoan, setRepayingLoan] = useState<EnrichedLoan | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [toastKey, setToastKey] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const active = loans.filter((l) => l.status === 'active');
    const requested = loans.filter((l) => l.status === 'requested');
    const closed = loans.filter((l) => l.status === 'closed');
    const totalBalance = active.reduce((sum, l) => sum + l.remainingBalance, 0);
    return { active, requested, closed, totalBalance };
  }, [loans]);

  const currentList =
    tab === 'active'
      ? grouped.active
      : tab === 'requested'
        ? grouped.requested
        : grouped.closed;

  const showToast = (key: string) => {
    setToastKey(key);
    window.setTimeout(() => setToastKey(null), 3000);
  };

  const handleRecordRepayment = async (amount: number, paidOn: string) => {
    if (!repayingLoan) return;
    const split = await repayMutation.mutateAsync({
      loan: repayingLoan,
      amount,
      paidOn,
    });
    setRepayingLoan(null);
    showToast(split.shouldClose ? 'loans.loanClosedToast' : 'loans.repaymentSaved');
  };

  const handleApprove = async (loanId: string) => {
    await approveMutation.mutateAsync(loanId);
    setTab('active');
    showToast('loans.approvedToast');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    await deleteMutation.mutateAsync(deleteTargetId);
    setDeleteTargetId(null);
    showToast('loans.deletedToast');
  };

  const tabs: { id: LoanStatus; labelKey: string; count: number }[] = [
    { id: 'active', labelKey: 'loans.tabActive', count: grouped.active.length },
    { id: 'requested', labelKey: 'loans.tabRequests', count: grouped.requested.length },
    { id: 'closed', labelKey: 'loans.tabClosed', count: grouped.closed.length },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <BilingualText
          as="h1"
          i18nKey="loans.title"
          primaryClassName="text-xl font-bold text-ink-primary"
          secondaryClassName="text-xs"
        />

        {isAdmin && (
          <Link
            to="/loans/new"
            className="inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-white active:bg-brand-dark"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <BilingualText
              i18nKey="loans.newLoan"
              primaryClassName="text-xs font-semibold text-white"
              secondaryClassName="text-[10px] text-white/90"
              compact
            />
          </Link>
        )}
      </div>

      {/* Summary card */}
      <Card className="flex items-center justify-between border-brand-border bg-brand-light py-3.5">
        <div>
          <BilingualText
            i18nKey="loans.totalOutstanding"
            primaryClassName="text-xs font-semibold text-brand-dark"
            secondaryClassName="text-[10px] text-brand-dark/80"
          />
          <p className="mt-0.5 text-2xl font-bold tabular-nums text-brand">
            {formatINR(grouped.totalBalance)}
          </p>
        </div>
        <div className="text-right text-xs font-semibold text-brand-dark tabular-nums">
          <p>{grouped.active.length} {t('loans.tabActive')}</p>
          <p className="mt-0.5 text-[11px] font-medium text-ink-secondary">
            {grouped.requested.length} {t('loans.tabRequests')}
          </p>
        </div>
      </Card>

      {toastKey && (
        <div className="flex items-center gap-2 rounded-xl bg-status-successBg px-3.5 py-2.5 text-status-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <BilingualText
            i18nKey={toastKey}
            primaryClassName="text-xs font-bold text-status-success"
          />
        </div>
      )}

      {/* Tabs: Active / Requests / Closed */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-surface-muted p-1">
        {tabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl px-1.5 py-1 transition-colors ${
                active ? 'bg-white text-brand shadow-sm' : 'text-ink-secondary'
              }`}
            >
              <span className="flex items-center gap-1 text-[11px] font-bold">
                <span>{t(item.labelKey)}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums leading-none ${
                    active ? 'bg-brand-light text-brand-dark' : 'bg-surface-border/60 text-ink-secondary'
                  }`}
                >
                  {item.count}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Loan list */}
      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : currentList.length === 0 ? (
        <EmptyState messageKey="loans.emptyTab" />
      ) : (
        <div className="space-y-3">
          {currentList.map((loan) => {
            const memberName = loan.member
              ? isTamil
                ? loan.member.name_ta
                : loan.member.name_en
              : '—';
            const memberSub = loan.member
              ? isTamil
                ? loan.member.name_en
                : null
              : null;
            const monthlyInterest = calculateMonthlyInterest(
              loan.remainingBalance,
              loan.interest_pct,
            );
            const isExpanded = expandedId === loan.id;

            return (
              <Card key={loan.id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold text-ink-primary">
                      {memberName}
                    </p>
                    {memberSub && (
                      <p className="truncate text-[11px] text-ink-muted">{memberSub}</p>
                    )}
                    <p className="mt-1 text-xs text-ink-secondary">
                      {formatShortDate(loan.issued_on, lang)} · {loan.interest_pct}% ·{' '}
                      {loan.term_months} {t('loans.months')}
                      {loan.purpose ? ` · ${localizeMixedText(loan.purpose, lang)}` : ''}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      loan.status === 'active'
                        ? 'bg-status-warnBg text-status-warn'
                        : loan.status === 'closed'
                          ? 'bg-status-successBg text-status-success'
                          : 'bg-surface-muted text-ink-secondary'
                    }`}
                  >
                    {t(
                      loan.status === 'active'
                        ? 'loans.tabActive'
                        : loan.status === 'closed'
                          ? 'loans.tabClosed'
                          : 'loans.tabRequests',
                    )}
                  </span>
                </div>

                {/* Progress bar */}
                {loan.status !== 'requested' && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink-secondary">
                        {t('loans.progress')}: {loan.progressPct}%
                      </span>
                      <span className="font-bold tabular-nums text-ink-primary">
                        {formatINR(loan.repaidPrincipal)} / {formatINR(loan.principal)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
                      <div
                        className="h-full rounded-full bg-brand transition-all"
                        style={{ width: `${loan.progressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-surface-muted p-2.5 text-center text-[11px]">
                  <div>
                    <p className="text-ink-secondary">{t('loans.principal')}</p>
                    <p className="font-bold tabular-nums text-ink-primary">
                      {formatINR(loan.principal)}
                    </p>
                  </div>
                  <div>
                    <p className="text-ink-secondary">
                      {loan.status === 'active' ? t('loans.thisMonthInt') : t('loans.repaid')}
                    </p>
                    <p className="font-bold tabular-nums text-brand">
                      {loan.status === 'active'
                        ? formatINR(monthlyInterest)
                        : formatINR(loan.repaidPrincipal)}
                    </p>
                  </div>
                  <div>
                    <p className="text-ink-secondary">{t('loans.balance')}</p>
                    <p className="font-bold tabular-nums text-ink-primary">
                      {formatINR(loan.remainingBalance)}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap gap-2">
                  {isAdmin && loan.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => setRepayingLoan(loan)}
                      className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white active:bg-brand-dark"
                    >
                      <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <BilingualText
                        i18nKey="loans.recordRepayment"
                        secondaryClassName="text-white/90"
                        compact
                      />
                    </button>
                  )}

                  {isAdmin && loan.status === 'requested' && (
                    <>
                      <button
                        type="button"
                        disabled={approveMutation.isPending}
                        onClick={() => void handleApprove(loan.id)}
                        className="inline-flex min-h-[46px] flex-1 items-center justify-center rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white active:bg-brand-dark disabled:opacity-60"
                      >
                        <BilingualText
                          i18nKey="loans.approve"
                          secondaryClassName="text-white/90"
                          compact
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTargetId(loan.id)}
                        aria-label={t('common.delete')}
                        className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border border-status-danger/30 bg-status-dangerBg text-status-danger"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </>
                  )}

                  {loan.repayments.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : loan.id)}
                      className="inline-flex min-h-[46px] items-center justify-center gap-1 rounded-xl border border-surface-border bg-white px-3 text-xs font-semibold text-ink-secondary"
                    >
                      <span>{loan.repayments.length}</span>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>

                {isExpanded && loan.repayments.length > 0 && (
                  <div className="divide-y divide-surface-border border-t border-surface-border pt-1">
                    {loan.repayments.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-2 py-2 text-xs"
                      >
                        <span className="text-ink-secondary">
                          {formatShortDate(r.paid_on, lang)}
                        </span>
                        <span className="tabular-nums text-ink-muted">
                          {t('loans.principalPart')}: {formatINR(Number(r.principal_part))} ·{' '}
                          {t('loans.interestPart')}: {formatINR(Number(r.interest_part))}
                        </span>
                        <span className="font-bold tabular-nums text-brand">
                          {formatINR(Number(r.amount))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {repayingLoan && (
        <RepaymentModal
          key={repayingLoan.id}
          loan={repayingLoan}
          isSubmitting={repayMutation.isPending}
          onClose={() => setRepayingLoan(null)}
          onSubmit={handleRecordRepayment}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        titleKey="loans.deleteTitle"
        messageKey="loans.deleteMessage"
        isBusy={deleteMutation.isPending}
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
