import { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BilingualText } from '../../components/ui/BilingualText';
import { IndianDateInput } from '../../components/ui/IndianDateInput';
import { ShgLoaderOverlay } from '../../components/ui/ShgLoader';
import { formatINR, formatShortDate } from '../../lib/format';
import {
  calculateBalanceBeforeDate,
  calculateMonthlyInterest,
  roundMoney,
  splitHistoricalRepayment,
} from '../../lib/interest';
import type { LoanRepayment } from '../../types/database';
import type { EnrichedLoan, RepaymentInput } from './api';

interface RepaymentModalProps {
  loan: EnrichedLoan | null;
  editingRepayment?: LoanRepayment | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (input: RepaymentInput) => Promise<void>;
}

export function RepaymentModal({
  loan,
  editingRepayment = null,
  isSubmitting,
  onClose,
  onSubmit,
}: RepaymentModalProps) {
  const { i18n, t } = useTranslation();
  const isTamil = i18n.language !== 'en';
  const lang = isTamil ? 'ta' : 'en';
  const today = new Date().toISOString().slice(0, 10);
  const isEdit = Boolean(editingRepayment);

  const [paidOn, setPaidOn] = useState<string>(editingRepayment?.paid_on ?? today);
  const [note, setNote] = useState<string>(editingRepayment?.note ?? '');
  const [error, setError] = useState<string | null>(null);

  const disbursements = useMemo(() => {
    if (!loan) return [];
    if (loan.disbursements.length > 0) return loan.disbursements;
    return [
      {
        id: loan.id,
        loan_id: loan.id,
        amount: loan.principal,
        disbursed_on: loan.issued_on,
      },
    ];
  }, [loan]);

  // Historical balance strictly BEFORE `paidOn` (or same-day initial disbursement).
  // When re-entering a deleted middle entry, this returns the previous-month balance
  // as of that entry date rather than the latest balance!
  const historicalBalance = useMemo(() => {
    if (!loan) return 0;
    return calculateBalanceBeforeDate(
      loan.principal,
      disbursements,
      loan.repayments,
      paidOn,
      editingRepayment?.id,
    );
  }, [loan, disbursements, paidOn, editingRepayment?.id]);

  const historicalInterestDue = useMemo(() => {
    if (!loan) return 0;
    return calculateMonthlyInterest(historicalBalance, loan.interest_pct);
  }, [loan, historicalBalance]);

  const baseOutstandingWithoutEditing = useMemo(() => {
    if (!loan) return 0;
    if (!editingRepayment) return loan.remainingBalance;
    return roundMoney(loan.remainingBalance + Number(editingRepayment.principal_part));
  }, [loan, editingRepayment]);

  const suggestedPrincipal = useMemo(() => {
    if (!loan) return 0;
    const step = loan.term_months > 0 ? loan.principal / loan.term_months : historicalBalance;
    return Math.min(baseOutstandingWithoutEditing, roundMoney(Math.max(0, step)));
  }, [loan, historicalBalance, baseOutstandingWithoutEditing]);

  const [principalStr, setPrincipalStr] = useState<string>(() => {
    if (editingRepayment) return String(Number(editingRepayment.principal_part));
    return String(suggestedPrincipal);
  });
  const [interestStr, setInterestStr] = useState<string>(() => {
    if (editingRepayment) return String(Number(editingRepayment.interest_part));
    return String(historicalInterestDue);
  });
  const [totalStr, setTotalStr] = useState<string>(() => {
    if (editingRepayment) return String(Number(editingRepayment.amount));
    return String(roundMoney(suggestedPrincipal + historicalInterestDue));
  });

  if (!loan) return null;

  const principalVal = Number.isFinite(Number(principalStr)) ? Math.max(0, Number(principalStr)) : 0;
  const interestVal = Number.isFinite(Number(interestStr)) ? Math.max(0, Number(interestStr)) : 0;
  const computedTotal = roundMoney(principalVal + interestVal);
  const newBalance = Math.max(0, roundMoney(baseOutstandingWithoutEditing - principalVal));
  const willClose = newBalance <= 0.01 && computedTotal > 0;

  const monthlyPct = roundMoney(loan.interest_pct / 12);

  const memberName = loan.member
    ? isTamil
      ? loan.member.name_ta
      : loan.member.name_en
    : '';

  const applySplitFromDate = (nextDate: string) => {
    setPaidOn(nextDate);
    if (!isEdit) {
      const nextHistBal = calculateBalanceBeforeDate(
        loan.principal,
        disbursements,
        loan.repayments,
        nextDate,
      );
      const nextInt = calculateMonthlyInterest(nextHistBal, loan.interest_pct);
      const nextTotalNum = Number(totalStr);
      if (Number.isFinite(nextTotalNum) && nextTotalNum > 0) {
        const split = splitHistoricalRepayment(
          nextHistBal,
          baseOutstandingWithoutEditing,
          loan.interest_pct,
          nextTotalNum,
        );
        setInterestStr(String(split.interestPart));
        setPrincipalStr(String(split.principalPart));
      } else {
        setInterestStr(String(nextInt));
        setTotalStr(String(roundMoney(principalVal + nextInt)));
      }
    }
  };

  const handleTotalChange = (nextStr: string) => {
    setTotalStr(nextStr);
    const num = Number(nextStr);
    if (!Number.isFinite(num) || num <= 0) {
      setInterestStr('0');
      setPrincipalStr('0');
      return;
    }
    const split = splitHistoricalRepayment(
      historicalBalance,
      baseOutstandingWithoutEditing,
      loan.interest_pct,
      num,
    );
    setInterestStr(String(split.interestPart));
    setPrincipalStr(String(split.principalPart));
  };

  const handlePrincipalChange = (nextStr: string) => {
    setPrincipalStr(nextStr);
    const p = Number(nextStr);
    const total = roundMoney((Number.isFinite(p) ? Math.max(0, p) : 0) + interestVal);
    setTotalStr(String(total));
  };

  const handleInterestChange = (nextStr: string) => {
    setInterestStr(nextStr);
    const i = Number(nextStr);
    const total = roundMoney(principalVal + (Number.isFinite(i) ? Math.max(0, i) : 0));
    setTotalStr(String(total));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (computedTotal <= 0) {
      setError(t('validation.positiveAmount'));
      return;
    }
    try {
      await onSubmit({
        principalPart: roundMoney(principalVal),
        interestPart: roundMoney(interestVal),
        paidOn,
        note: note.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  };

  const fillSuggested = () => {
    setInterestStr(String(historicalInterestDue));
    setPrincipalStr(String(suggestedPrincipal));
    setTotalStr(String(roundMoney(suggestedPrincipal + historicalInterestDue)));
  };

  const fillInterestOnly = () => {
    setInterestStr(String(historicalInterestDue));
    setPrincipalStr('0');
    setTotalStr(String(historicalInterestDue));
  };

  const fillFullBalance = () => {
    setInterestStr(String(historicalInterestDue));
    setPrincipalStr(String(baseOutstandingWithoutEditing));
    setTotalStr(String(roundMoney(baseOutstandingWithoutEditing + historicalInterestDue)));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-[460px] overflow-y-auto rounded-t-3xl border border-surface-border bg-surface-card p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <BilingualText
              as="h2"
              i18nKey={isEdit ? 'loans.editRepayment' : 'loans.recordRepayment'}
              primaryClassName="text-lg font-bold text-ink-primary"
            />
            {memberName && (
              <p className="mt-0.5 text-sm font-medium text-ink-secondary">
                {memberName} · {t('loans.balance')}: {formatINR(baseOutstandingWithoutEditing)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.cancel')}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-muted text-ink-secondary"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-3.5">
          {/* Date selector first so user immediately sees historical balance */}
          <div className="grid grid-cols-2 gap-3">
            <div className="block space-y-1">
              <BilingualText
                i18nKey="loans.paidOn"
                primaryClassName="text-xs font-semibold text-ink-primary"
              />
              <IndianDateInput
                value={paidOn}
                onChange={(next) => {
                  if (next) applySplitFromDate(next);
                }}
              />
            </div>

            <label className="block space-y-1">
              <BilingualText
                i18nKey="loans.repaymentAmount"
                primaryClassName="text-xs font-semibold text-ink-primary"
              />
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={totalStr}
                onChange={(e) => handleTotalChange(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-base font-bold tabular-nums text-ink-primary"
              />
            </label>
          </div>

          {/* Historical Previous-Month Balance Banner */}
          <div className="flex items-start gap-2 rounded-2xl border border-brand-border bg-brand-light/70 px-3 py-2.5">
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-brand-dark" aria-hidden="true" />
            <div className="min-w-0 text-[11px] text-brand-dark">
              <p className="font-bold tabular-nums">
                {t('loans.prevBalanceOn')} {formatShortDate(paidOn, lang)}: {formatINR(historicalBalance)}
              </p>
              <p className="mt-0.5 tabular-nums opacity-90">
                {t('loans.suggestedInterest')} ({monthlyPct}% / {t('loans.months')}):{' '}
                <strong>{formatINR(historicalInterestDue)}</strong>
              </p>
            </div>
          </div>

          {/* Quick-fill buttons */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={fillSuggested}
              className="min-h-[40px] rounded-xl border border-brand-border bg-brand-light px-1.5 text-[11px] font-semibold text-brand-dark tabular-nums"
            >
              {t('loans.suggested')}
            </button>
            <button
              type="button"
              onClick={fillInterestOnly}
              className="min-h-[40px] rounded-xl border border-surface-border bg-surface-muted px-1.5 text-[11px] font-semibold text-ink-primary tabular-nums"
            >
              {t('loans.interestOnly')} ({formatINR(historicalInterestDue)})
            </button>
            <button
              type="button"
              onClick={fillFullBalance}
              className="min-h-[40px] rounded-xl border border-surface-border bg-surface-muted px-1.5 text-[11px] font-semibold text-ink-primary tabular-nums"
            >
              {t('loans.payFull')}
            </button>
          </div>

          {/* Editable Principal & Interest fields */}
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <BilingualText
                i18nKey="loans.principalPart"
                primaryClassName="text-xs font-semibold text-ink-primary"
              />
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={principalStr}
                onChange={(e) => handlePrincipalChange(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm font-bold tabular-nums text-brand"
              />
            </label>
            <label className="block space-y-1">
              <BilingualText
                i18nKey="loans.interestPart"
                primaryClassName="text-xs font-semibold text-ink-primary"
              />
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={interestStr}
                onChange={(e) => handleInterestChange(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm font-bold tabular-nums text-ink-primary"
              />
            </label>
          </div>

          {/* Optional Note / Review Note */}
          <label className="block space-y-1">
            <BilingualText
              i18nKey="loans.repaymentNote"
              primaryClassName="text-xs font-semibold text-ink-primary"
            />
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('loans.repaymentNotePlaceholder')}
              className="min-h-[44px] w-full rounded-xl border border-surface-border bg-white px-3 text-xs text-ink-primary"
            />
          </label>

          {/* Live balance preview */}
          <div className="space-y-2 rounded-2xl border border-surface-border bg-surface-muted p-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[10px] font-medium text-ink-secondary">
                  {t('loans.interestPart')}
                </p>
                <p className="text-sm font-bold tabular-nums text-ink-primary">
                  {formatINR(interestVal, true)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-ink-secondary">
                  {t('loans.principalPart')}
                </p>
                <p className="text-sm font-bold tabular-nums text-brand">
                  {formatINR(principalVal, true)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-ink-secondary">
                  {t('loans.newBalance')}
                </p>
                <p className="text-sm font-bold tabular-nums text-ink-primary">
                  {formatINR(newBalance, true)}
                </p>
              </div>
            </div>
            {willClose && (
              <div className="flex items-center gap-1.5 rounded-lg bg-status-successBg px-2.5 py-1.5 text-status-success">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <BilingualText
                  i18nKey="loans.willAutoClose"
                  primaryClassName="text-[11px] font-bold text-status-success"
                  secondaryClassName="text-[10px] text-status-success/90"
                />
              </div>
            )}
          </div>

          {error && (
            <p className="rounded-xl bg-status-dangerBg px-3 py-2 text-xs font-medium text-status-danger">
              {error}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="flex min-h-[50px] items-center justify-center rounded-xl border border-surface-border bg-white text-sm font-semibold text-ink-primary"
            >
              <BilingualText i18nKey="common.cancel" compact />
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex min-h-[50px] items-center justify-center rounded-xl bg-brand text-sm font-semibold text-white active:bg-brand-dark disabled:opacity-60"
            >
              <BilingualText
                i18nKey={isSubmitting ? 'common.saving' : 'loans.saveRepayment'}
                secondaryClassName="text-white/90"
                compact
              />
            </button>
          </div>
        </form>
      </div>
      {isSubmitting && <ShgLoaderOverlay variant="coin" messageKey="common.saving" />}
    </div>
  );
}
