import { useMemo, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BilingualText } from '../../components/ui/BilingualText';
import { formatINR } from '../../lib/format';
import {
  calculateMonthlyInterest,
  roundMoney,
  splitReducingBalanceRepayment,
} from '../../lib/interest';
import type { EnrichedLoan } from './api';

interface RepaymentModalProps {
  loan: EnrichedLoan | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (amount: number, paidOn: string) => Promise<void>;
}

export function RepaymentModal({
  loan,
  isSubmitting,
  onClose,
  onSubmit,
}: RepaymentModalProps) {
  const { i18n, t } = useTranslation();
  const isTamil = i18n.language !== 'en';
  const today = new Date().toISOString().slice(0, 10);

  const suggestedAmount = useMemo(() => {
    if (!loan) return 0;
    const monthlyInterest = calculateMonthlyInterest(
      loan.remainingBalance,
      loan.interest_pct,
    );
    const equalPrincipal =
      loan.term_months > 0 ? loan.principal / loan.term_months : loan.remainingBalance;
    const principalStep = Math.min(loan.remainingBalance, roundMoney(equalPrincipal));
    return roundMoney(principalStep + monthlyInterest);
  }, [loan]);

  const fullClosureAmount = useMemo(() => {
    if (!loan) return 0;
    const interest = calculateMonthlyInterest(loan.remainingBalance, loan.interest_pct);
    return roundMoney(loan.remainingBalance + interest);
  }, [loan]);

  const [amountStr, setAmountStr] = useState<string>(() =>
    suggestedAmount > 0 ? String(suggestedAmount) : '',
  );
  const [paidOn, setPaidOn] = useState<string>(today);
  const [error, setError] = useState<string | null>(null);

  if (!loan) return null;

  const numericAmount = Number(amountStr);
  const split = splitReducingBalanceRepayment(
    loan.remainingBalance,
    loan.interest_pct,
    Number.isFinite(numericAmount) ? numericAmount : 0,
  );

  const memberName = loan.member
    ? isTamil
      ? loan.member.name_ta
      : loan.member.name_en
    : '';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError(t('validation.positiveAmount'));
      return;
    }
    try {
      await onSubmit(numericAmount, paidOn);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[460px] rounded-t-3xl border border-surface-border bg-surface-card p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <BilingualText
              as="h2"
              i18nKey="loans.recordRepayment"
              primaryClassName="text-lg font-bold text-ink-primary"
            />
            {memberName && (
              <p className="mt-0.5 text-sm font-medium text-ink-secondary">
                {memberName} · {t('loans.balance')}: {formatINR(loan.remainingBalance)}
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
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAmountStr(String(suggestedAmount))}
              className="min-h-[42px] rounded-xl border border-brand-border bg-brand-light px-2.5 text-xs font-semibold text-brand-dark tabular-nums"
            >
              {t('loans.suggested')}: {formatINR(suggestedAmount)}
            </button>
            <button
              type="button"
              onClick={() => setAmountStr(String(fullClosureAmount))}
              className="min-h-[42px] rounded-xl border border-surface-border bg-surface-muted px-2.5 text-xs font-semibold text-ink-primary tabular-nums"
            >
              {t('loans.payFull')}: {formatINR(fullClosureAmount)}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <BilingualText
                i18nKey="loans.repaymentAmount"
                primaryClassName="text-xs font-semibold text-ink-primary"
              />
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-base font-bold tabular-nums text-ink-primary"
              />
            </label>

            <label className="block space-y-1">
              <BilingualText
                i18nKey="loans.paidOn"
                primaryClassName="text-xs font-semibold text-ink-primary"
              />
              <input
                type="date"
                value={paidOn}
                onChange={(e) => setPaidOn(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-2.5 text-sm text-ink-primary"
              />
            </label>
          </div>

          {/* Live reducing-balance split preview */}
          <div className="space-y-2 rounded-2xl border border-brand-border bg-brand-light/70 p-3.5">
            <BilingualText
              i18nKey="loans.splitPreview"
              primaryClassName="text-xs font-bold text-brand-dark"
              secondaryClassName="text-[10px] text-brand-dark/80"
            />
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[10px] font-medium text-ink-secondary">
                  {t('loans.interestPart')}
                </p>
                <p className="text-sm font-bold tabular-nums text-ink-primary">
                  {formatINR(split.interestPart, true)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-ink-secondary">
                  {t('loans.principalPart')}
                </p>
                <p className="text-sm font-bold tabular-nums text-brand">
                  {formatINR(split.principalPart, true)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-ink-secondary">
                  {t('loans.newBalance')}
                </p>
                <p className="text-sm font-bold tabular-nums text-ink-primary">
                  {formatINR(split.newBalance, true)}
                </p>
              </div>
            </div>
            {split.shouldClose && split.appliedAmount > 0 && (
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
    </div>
  );
}

