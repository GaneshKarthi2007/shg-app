import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Building2,
  CalendarCheck2,
  Edit3,
  Landmark,
  Pencil,
  Phone,
  Shield,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Card, EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import { RepaymentModal } from '../features/loans/RepaymentModal';
import type { EnrichedLoan, RepaymentInput } from '../features/loans/api';
import { useDeleteRepayment, useUpdateRepayment } from '../features/loans/hooks';
import { adjustMemberSuspense } from '../features/members/api';
import { useDeleteMember, useMemberPassbook } from '../features/members/hooks';
import { useDeleteSavingsEntry } from '../features/savings/hooks';
import { formatINR, formatShortDate, localizeMixedText } from '../lib/format';
import { openUpiPayment } from '../lib/upi';
import type { LoanRepayment } from '../types/database';

export function MemberDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { i18n, t } = useTranslation();
  const { group, isAdmin, isPrimaryAdmin, isDemoMode } = useAuth();

  const { data: passbook, isLoading, isError, refetch } = useMemberPassbook(id);
  const deleteMutation = useDeleteMember();
  const deleteSavingMutation = useDeleteSavingsEntry();
  const updateRepayMutation = useUpdateRepayment();
  const deleteRepayMutation = useDeleteRepayment();

  const [tab, setTab] = useState<'savings' | 'loans'>(() =>
    searchParams.get('tab') === 'loans' ? 'loans' : 'savings',
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteSavingId, setDeleteSavingId] = useState<string | null>(null);
  const [returnBusy, setReturnBusy] = useState(false);
  const [returnAmountStr, setReturnAmountStr] = useState('');
  const [showReturnBox, setShowReturnBox] = useState(false);
  const autoOpenedRepayRef = useRef(false);
  const [editingRepayment, setEditingRepayment] = useState<{
    loan: EnrichedLoan;
    repayment: LoanRepayment;
  } | null>(null);
  const [deleteRepayTarget, setDeleteRepayTarget] = useState<{
    loan: EnrichedLoan;
    repaymentId: string;
  } | null>(null);

  // Deep-link from Status & Notifications -> auto-open exact mistaken repayment modal
  useEffect(() => {
    const reqTab = searchParams.get('tab');
    if (reqTab === 'loans') {
      setTab('loans');
    }
    const targetRepId = searchParams.get('repaymentId');
    if (!passbook || !targetRepId || autoOpenedRepayRef.current) return;

    for (const loan of passbook.loans) {
      const found = loan.repayments.find((r) => r.id === targetRepId);
      if (found) {
        autoOpenedRepayRef.current = true;
        const enrichedLoan: EnrichedLoan = {
          ...loan,
          member: passbook.member,
          totalRepaid: loan.repaidPrincipal + loan.repaidInterest,
          progressPct:
            Number(loan.principal) > 0
              ? Math.min(
                  100,
                  Math.round((loan.repaidPrincipal / Number(loan.principal)) * 100),
                )
              : 100,
          isClosed: loan.remainingBalance <= 0.01,
        };
        setEditingRepayment({ loan: enrichedLoan, repayment: found });
        break;
      }
    }
  }, [passbook, searchParams]);

  const isTamil = i18n.language !== 'en';
  const lang = isTamil ? 'ta' : 'en';

  if (isLoading) return <LoadingState />;
  if (isError) return <ErrorState onRetry={() => void refetch()} />;
  if (!passbook) {
    return (
      <div className="space-y-4">
        <EmptyState
          messageKey="members.memberNotFound"
          action={
            <Link
              to="/members"
              className="inline-flex min-h-touch items-center justify-center rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
            >
              <BilingualText
                i18nKey="members.backToMembers"
                secondaryClassName="text-white/90"
                compact
              />
            </Link>
          }
        />
      </div>
    );
  }

  const { member, totalSavings, activeLoanBalance, attendedCount, totalMeetings, savings, loans } =
    passbook;
  const primaryName = isTamil ? member.name_ta : member.name_en;
  const secondaryName = isTamil ? member.name_en : null;

  const handleConfirmDelete = async () => {
    try {
      await deleteMutation.mutateAsync(member.id);
      setConfirmOpen(false);
      navigate('/members');
    } catch {
      setConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Profile Card */}
      <Card className="space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {member.member_no && (
                <span className="rounded-lg bg-brand-light px-2 py-0.5 text-xs font-bold tabular-nums text-brand-dark">
                  #{member.member_no}
                </span>
              )}
              <h1 className="text-xl font-bold leading-tight text-ink-primary">
                {primaryName}
              </h1>
            </div>
            {secondaryName && (
              <p className="mt-0.5 text-sm text-ink-muted">{secondaryName}</p>
            )}
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              member.status === 'active'
                ? 'bg-status-successBg text-status-success'
                : 'bg-surface-muted text-ink-secondary'
            }`}
          >
            {member.status === 'active'
              ? t('members.statusActive')
              : t('members.statusInactive')}
          </span>
        </div>

        <div className="flex flex-wrap gap-2 text-xs text-ink-secondary">
          {(member.index_page || member.ledger_page) && (
            <span className="inline-flex min-h-[40px] items-center rounded-xl bg-surface-muted px-3 py-1.5 font-semibold tabular-nums text-ink-primary">
              {member.index_page ? `${t('members.indexPage')}: ${member.index_page}` : ''}
              {member.index_page && member.ledger_page ? ' · ' : ''}
              {member.ledger_page ? `${t('members.ledgerPage')}: ${member.ledger_page}` : ''}
            </span>
          )}
          {member.phone && (
            <a
              href={`tel:${member.phone}`}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-light px-3 py-1.5 font-semibold text-brand-dark"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="tabular-nums">{member.phone}</span>
            </a>
          )}
          <span className="inline-flex min-h-[40px] items-center rounded-xl bg-surface-muted px-3 py-1.5 font-medium">
            {t('members.joinedOn')}: {formatShortDate(member.joined_on, lang)}
          </span>
          {member.family_code && (
            <span className="inline-flex min-h-[40px] items-center rounded-xl bg-brand-light px-3 py-1.5 font-bold tracking-wide text-brand-dark">
              {t('members.familyCode')}: {member.family_code}
            </span>
          )}
          {member.id_last4 && (
            <span className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-surface-muted px-3 py-1.5 font-medium tabular-nums">
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              {t('members.idMaskedPrefix')}
              {member.id_last4}
            </span>
          )}
        </div>

        {/* Suspense Balance + Member Bank/UPI Redirect */}
        {(Number(member.suspense_amount ?? 0) > 0 || member.upi_id || member.bank_account_no) && (
          <div className="space-y-2.5 rounded-2xl border border-brand-border bg-brand-light/60 p-3">
            {Number(member.suspense_amount ?? 0) > 0 && (
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-semibold text-brand-dark/80">
                    {t('suspense.balanceLabel')}
                  </p>
                  <p className="text-base font-bold tabular-nums text-brand-dark">
                    {formatINR(Number(member.suspense_amount ?? 0), true)}
                  </p>
                </div>
                {isPrimaryAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setReturnAmountStr(String(Number(member.suspense_amount ?? 0)));
                      setShowReturnBox((prev) => !prev);
                    }}
                    className="min-h-[38px] rounded-xl bg-brand px-3 text-xs font-bold text-white"
                  >
                    {t('suspense.returnBtn')}
                  </button>
                )}
              </div>
            )}

            {showReturnBox && isPrimaryAdmin && (
              <div className="flex items-center gap-2 border-t border-brand-border pt-2">
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={returnAmountStr}
                  onChange={(e) => setReturnAmountStr(e.target.value)}
                  className="min-h-[40px] flex-1 rounded-xl border border-surface-border bg-white px-3 text-sm font-bold tabular-nums text-ink-primary"
                />
                <button
                  type="button"
                  disabled={returnBusy}
                  onClick={async () => {
                    const amt = Math.min(
                      Math.max(0, Number(returnAmountStr) || 0),
                      Number(member.suspense_amount ?? 0),
                    );
                    if (amt <= 0) return;
                    setReturnBusy(true);
                    try {
                      await adjustMemberSuspense(member.id, -amt, group?.id ?? null, isDemoMode);
                      void queryClient.invalidateQueries({ queryKey: ['members'] });
                      void queryClient.invalidateQueries({ queryKey: ['member-passbook'] });
                      setShowReturnBox(false);
                      if (member.upi_id) {
                        openUpiPayment({
                          upiId: member.upi_id,
                          payeeName: member.name_en,
                          amount: amt,
                          note: `SHG Suspense Return - ${member.name_en}`,
                        });
                      }
                    } finally {
                      setReturnBusy(false);
                    }
                  }}
                  className="min-h-[40px] shrink-0 rounded-xl bg-[#1F9D55] px-3 text-xs font-bold text-white disabled:opacity-60"
                >
                  {member.upi_id ? t('suspense.returnAndPayUpi') : t('suspense.confirmReturn')}
                </button>
              </div>
            )}

            {(member.bank_name || member.bank_account_no || member.upi_id) && (
              <div className="flex items-center justify-between gap-2 border-t border-brand-border/60 pt-2 text-xs">
                <div className="flex min-w-0 items-center gap-2 text-ink-secondary">
                  <Building2 className="h-4 w-4 shrink-0 text-brand-dark" aria-hidden="true" />
                  <p className="truncate font-medium">
                    {[member.bank_name, member.bank_account_no, member.bank_ifsc, member.upi_id]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                {member.upi_id && (
                  <button
                    type="button"
                    onClick={() =>
                      openUpiPayment({
                        upiId: member.upi_id || '',
                        payeeName: member.name_en,
                        amount: 0,
                        note: `SHG Payment - ${member.name_en}`,
                      })
                    }
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full bg-[#1F9D55] px-2.5 text-[11px] font-bold text-white"
                  >
                    <span>{t('members.payUpiBtn')}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {isPrimaryAdmin && (
          <div className="space-y-2 border-t border-surface-border pt-3">
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                to={`/members/${member.id}/edit`}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-brand bg-white px-3 text-sm font-semibold text-brand active:bg-surface-muted"
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                <BilingualText
                  i18nKey="common.edit"
                  primaryClassName="text-brand"
                  compact
                />
              </Link>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-status-danger/30 bg-status-dangerBg px-3 text-sm font-semibold text-status-danger"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <BilingualText
                  i18nKey="common.delete"
                  primaryClassName="text-status-danger"
                  compact
                />
              </button>
            </div>
            <Link
              to={`/settings/bulk-savings?memberId=${member.id}`}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-brand-light px-3 text-xs font-bold text-brand-dark"
            >
              <Wallet className="h-4 w-4" aria-hidden="true" />
              <span>{t('bulkSavings.openForMember')}</span>
            </Link>
          </div>
        )}
      </Card>

      {/* Summary metrics */}
      <div className="grid grid-cols-3 gap-2">
        <Card className="p-3 text-center">
          <Wallet className="mx-auto h-4 w-4 text-brand" aria-hidden="true" />
          <p className="mt-1 text-[10px] font-semibold text-ink-secondary">
            {t('members.totalSaved')}
          </p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-brand">
            {formatINR(totalSavings)}
          </p>
        </Card>
        <Card className="p-3 text-center">
          <Landmark className="mx-auto h-4 w-4 text-status-warn" aria-hidden="true" />
          <p className="mt-1 text-[10px] font-semibold text-ink-secondary">
            {t('members.loanBalance')}
          </p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-ink-primary">
            {formatINR(activeLoanBalance)}
          </p>
        </Card>
        <Card className="p-3 text-center">
          <CalendarCheck2 className="mx-auto h-4 w-4 text-brand" aria-hidden="true" />
          <p className="mt-1 text-[10px] font-semibold text-ink-secondary">
            {t('members.attendance')}
          </p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-ink-primary">
            {attendedCount}/{totalMeetings}
          </p>
        </Card>
      </div>

      {/* Passbook Tabs */}
      <div className="space-y-3">
        <BilingualText
          as="h2"
          i18nKey="members.passbook"
          primaryClassName="text-base font-bold text-ink-primary"
        />

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-muted p-1">
          <button
            type="button"
            onClick={() => setTab('savings')}
            className={`min-h-[46px] rounded-lg px-2 py-1 text-xs font-semibold transition-colors ${
              tab === 'savings' ? 'bg-white text-brand shadow-sm' : 'text-ink-secondary'
            }`}
          >
            <BilingualText i18nKey="members.savingsHistory" compact />
          </button>
          <button
            type="button"
            onClick={() => setTab('loans')}
            className={`min-h-[46px] rounded-lg px-2 py-1 text-xs font-semibold transition-colors ${
              tab === 'loans' ? 'bg-white text-brand shadow-sm' : 'text-ink-secondary'
            }`}
          >
            <BilingualText i18nKey="members.loansHistory" compact />
          </button>
        </div>

        {tab === 'savings' ? (
          savings.length === 0 ? (
            <EmptyState messageKey="members.noSavings" />
          ) : (
            <Card className="divide-y divide-surface-border p-0">
              {savings.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink-primary">
                      {formatShortDate(entry.paid_on, lang)}
                    </p>
                    {entry.venue && (
                      <p className="truncate text-[11px] text-ink-muted">
                        {localizeMixedText(entry.venue, lang)}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-sm font-bold tabular-nums text-brand">
                      {formatINR(Number(entry.amount))}
                    </span>
                    {isPrimaryAdmin && (
                      <button
                        type="button"
                        aria-label={t('common.delete')}
                        onClick={() => setDeleteSavingId(entry.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-status-danger/30 bg-status-dangerBg text-status-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </Card>
          )
        ) : loans.length === 0 ? (
          <EmptyState messageKey="members.noLoans" />
        ) : (
          <div className="space-y-3">
            {loans.map((loan) => {
              const statusKey =
                loan.status === 'active'
                  ? 'members.loanStatusActive'
                  : loan.status === 'closed'
                    ? 'members.loanStatusClosed'
                    : 'members.loanStatusRequested';
              const statusStyle =
                loan.status === 'active'
                  ? 'bg-status-warnBg text-status-warn'
                  : loan.status === 'closed'
                    ? 'bg-status-successBg text-status-success'
                    : 'bg-surface-muted text-ink-secondary';

              return (
                <Card key={loan.id} className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold tabular-nums text-ink-primary">
                        {formatINR(Number(loan.principal))} · {loan.interest_pct}% ·{' '}
                        {loan.term_months} {t('members.termMonths')}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {formatShortDate(loan.issued_on, lang)}
                        {loan.purpose ? ` · ${localizeMixedText(loan.purpose, lang)}` : ''}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusStyle}`}>
                      {t(statusKey)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-surface-muted p-2.5 text-center text-[11px]">
                    <div>
                      <p className="text-ink-secondary">{t('members.principal')}</p>
                      <p className="font-bold tabular-nums">{formatINR(Number(loan.principal))}</p>
                    </div>
                    <div>
                      <p className="text-ink-secondary">{t('members.repaid')}</p>
                      <p className="font-bold tabular-nums text-brand">{formatINR(loan.repaidPrincipal)}</p>
                    </div>
                    <div>
                      <p className="text-ink-secondary">{t('members.remaining')}</p>
                      <p className="font-bold tabular-nums text-ink-primary">{formatINR(loan.remainingBalance)}</p>
                    </div>
                  </div>

                  {loan.disbursements && loan.disbursements.length > 0 && (
                    <div className="space-y-1 rounded-xl bg-brand-light/50 p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-brand-dark">
                        {t('loans.disbursementsTitle')}
                      </p>
                      {loan.disbursements.map((d) => (
                        <div
                          key={d.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="text-ink-secondary">
                            {formatShortDate(d.disbursed_on, lang)}
                            {d.note ? ` · ${d.note}` : ''}
                          </span>
                          <span className="font-bold tabular-nums text-brand-dark">
                            +{formatINR(Number(d.amount))}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {loan.repayments.length > 0 && (
                    <div className="divide-y divide-surface-border border-t border-surface-border pt-1">
                      {loan.repayments.map((r) => {
                        const isFlag = /balance:|check|2% of previous/i.test(r.note ?? '');
                        const enrichedLoan: EnrichedLoan = {
                          ...loan,
                          member,
                          totalRepaid: loan.repaidPrincipal + loan.repaidInterest,
                          progressPct:
                            Number(loan.principal) > 0
                              ? Math.min(
                                  100,
                                  Math.round((loan.repaidPrincipal / Number(loan.principal)) * 100),
                                )
                              : 100,
                          isClosed: loan.remainingBalance <= 0.01,
                        };
                        return (
                          <div key={r.id} className="space-y-1 py-2">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <span className="font-semibold text-ink-primary">
                                  {formatShortDate(r.paid_on, lang)}
                                </span>
                                <p className="text-[11px] tabular-nums text-ink-muted">
                                  {t('members.principal')}: {formatINR(Number(r.principal_part))} ·{' '}
                                  {t('members.interest')}: {formatINR(Number(r.interest_part))}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <span className="font-bold tabular-nums text-ink-primary">
                                  {formatINR(Number(r.amount))}
                                </span>
                                {isAdmin && (
                                  <>
                                    <button
                                      type="button"
                                      aria-label={t('loans.editRepayment')}
                                      onClick={() =>
                                        setEditingRepayment({ loan: enrichedLoan, repayment: r })
                                      }
                                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-surface-border bg-white text-ink-secondary"
                                    >
                                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={t('common.delete')}
                                      onClick={() =>
                                        setDeleteRepayTarget({
                                          loan: enrichedLoan,
                                          repaymentId: r.id,
                                        })
                                      }
                                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-status-danger/30 bg-status-dangerBg text-status-danger"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                            {r.note && (
                              <p
                                className={`rounded-lg px-2 py-1 text-[10px] font-medium ${
                                  isFlag
                                    ? 'bg-status-warnBg text-status-warn'
                                    : 'bg-surface-muted text-ink-secondary'
                                }`}
                              >
                                {r.note}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {editingRepayment && (
        <RepaymentModal
          key={editingRepayment.repayment.id}
          loan={editingRepayment.loan}
          editingRepayment={editingRepayment.repayment}
          isSubmitting={updateRepayMutation.isPending}
          onClose={() => setEditingRepayment(null)}
          onSubmit={async (input: RepaymentInput) => {
            await updateRepayMutation.mutateAsync({
              loan: editingRepayment.loan,
              repaymentId: editingRepayment.repayment.id,
              repayment: input,
            });
            setEditingRepayment(null);
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteRepayTarget)}
        titleKey="loans.deleteRepaymentTitle"
        messageKey="loans.deleteRepaymentMessage"
        isBusy={deleteRepayMutation.isPending}
        onCancel={() => setDeleteRepayTarget(null)}
        onConfirm={async () => {
          if (!deleteRepayTarget) return;
          await deleteRepayMutation.mutateAsync(deleteRepayTarget);
          setDeleteRepayTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteSavingId)}
        titleKey="members.deleteSavingTitle"
        messageKey="members.deleteSavingMessage"
        isBusy={deleteSavingMutation.isPending}
        onCancel={() => setDeleteSavingId(null)}
        onConfirm={async () => {
          if (!deleteSavingId) return;
          await deleteSavingMutation.mutateAsync(deleteSavingId);
          setDeleteSavingId(null);
        }}
      />

      <ConfirmDialog
        open={confirmOpen}
        titleKey="members.deleteTitle"
        messageKey="members.deleteMessage"
        isBusy={deleteMutation.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

