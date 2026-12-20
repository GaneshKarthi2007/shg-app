import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Building2,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { IndianDateInput } from '../components/ui/IndianDateInput';
import { Card, ErrorState, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import { formatBankAccountLabel } from '../features/billing/api';
import { calculateBillingSuggestion } from '../features/billing/billingLogic';
import { useBankAccounts, useSubmitMemberBill } from '../features/billing/hooks';
import { useLoans } from '../features/loans/hooks';
import { useMembers } from '../features/members/hooks';
import { formatINR, getNextAuctionDate } from '../lib/format';
import { calculateMonthlyInterest, roundMoney } from '../lib/interest';
import type { PaymentMode } from '../types/database';

export function BillingPage() {
  const { i18n, t } = useTranslation();
  const navigate = useNavigate();
  const { group, isAdmin } = useAuth();
  const isTamil = i18n.language !== 'en';
  const defaultSaving = group?.default_saving ?? 500;

  const { data: members = [], isLoading: membersLoading, isError: membersError, refetch } = useMembers();
  const { data: loans = [] } = useLoans();
  const { data: bankAccounts = [] } = useBankAccounts();
  const submitMutation = useSubmitMemberBill();

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members],
  );

  const [memberId, setMemberId] = useState('');
  const [payAllFamily, setPayAllFamily] = useState(false);
  const [billedOn, setBilledOn] = useState(() => getNextAuctionDate());
  const [fullAmountStr, setFullAmountStr] = useState('');
  const [savingStr, setSavingStr] = useState('0');
  const [interestStr, setInterestStr] = useState('0');
  const [principalStr, setPrincipalStr] = useState('0');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [bankAccountId, setBankAccountId] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  const effectiveMemberId = memberId || activeMembers[0]?.id || '';
  const selectedMember = useMemo(
    () => activeMembers.find((m) => m.id === effectiveMemberId) ?? null,
    [activeMembers, effectiveMemberId],
  );

  const familyMembers = useMemo(() => {
    const code = (selectedMember?.family_code ?? '').trim().toUpperCase();
    if (!code) return selectedMember ? [selectedMember] : [];
    return activeMembers.filter((m) => (m.family_code ?? '').trim().toUpperCase() === code);
  }, [activeMembers, selectedMember]);

  const hasMultipleFamilyChits = familyMembers.length > 1;
  const isFamilyMode = hasMultipleFamilyChits && payAllFamily;

  const activeLoanByMember = useMemo(() => {
    const map = new Map<string, (typeof loans)[number]>();
    for (const l of loans) {
      if (l.status === 'active' && l.remainingBalance > 0.01 && !map.has(l.member_id)) {
        map.set(l.member_id, l);
      }
    }
    return map;
  }, [loans]);

  const activeLoan = activeLoanByMember.get(effectiveMemberId) ?? null;

  const targetMembers = isFamilyMode ? familyMembers : selectedMember ? [selectedMember] : [];

  const totalSavingDue = targetMembers.length * defaultSaving;
  const totalLoanBalance = targetMembers.reduce(
    (sum, m) => sum + (activeLoanByMember.get(m.id)?.remainingBalance ?? 0),
    0,
  );
  const totalInterestDue = targetMembers.reduce((sum, m) => {
    const l = activeLoanByMember.get(m.id);
    return sum + (l ? calculateMonthlyInterest(l.remainingBalance, l.interest_pct) : 0);
  }, 0);

  const effectiveBankId = bankAccountId || bankAccounts[0]?.id || '';
  const selectedBank = useMemo(
    () => bankAccounts.find((b) => b.id === effectiveBankId) ?? null,
    [bankAccounts, effectiveBankId],
  );

  const applyAutoSuggestion = (rawAmount: string) => {
    const amount = Number(rawAmount);
    const suggestion = calculateBillingSuggestion({
      fullAmount: Number.isFinite(amount) ? amount : 0,
      defaultSavingDue: totalSavingDue,
      loanOutstandingPrincipal: totalLoanBalance,
      loanAnnualInterestPct: 0,
    });
    // Allocate exact sum of member monthly interests first after savings
    let rem = Math.max(0, roundMoney(Number.isFinite(amount) ? amount : 0));
    const sav = Math.min(rem, totalSavingDue);
    rem = roundMoney(rem - sav);
    const intPart = Math.min(rem, roundMoney(totalInterestDue));
    rem = roundMoney(rem - intPart);
    const prinPart = Math.min(rem, roundMoney(totalLoanBalance));

    if (!isFamilyMode && activeLoan) {
      setSavingStr(String(sav));
      setInterestStr(String(intPart));
      setPrincipalStr(String(prinPart));
      return;
    }

    setSavingStr(String(isFamilyMode ? sav : suggestion.suggestedSaving));
    setInterestStr(String(intPart));
    setPrincipalStr(String(prinPart));
  };

  useEffect(() => {
    if (!hasMultipleFamilyChits && payAllFamily) {
      setPayAllFamily(false);
    }
  }, [hasMultipleFamilyChits, payAllFamily]);

  useEffect(() => {
    if (fullAmountStr.trim() !== '') {
      applyAutoSuggestion(fullAmountStr);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveMemberId, isFamilyMode, totalSavingDue, totalLoanBalance, totalInterestDue]);

  const fullAmount = Math.max(0, Number(fullAmountStr) || 0);
  const savingAmount = Math.max(0, Number(savingStr) || 0);
  const interestAmount = Math.max(0, Number(interestStr) || 0);
  const principalAmount = Math.max(0, Number(principalStr) || 0);
  const allocated = roundMoney(savingAmount + interestAmount + principalAmount);
  const surplus = Math.max(0, roundMoney(fullAmount - allocated));
  const willCloseLoan =
    !isFamilyMode &&
    Boolean(activeLoan) &&
    (activeLoan?.remainingBalance ?? 0) - principalAmount <= 0.01 &&
    principalAmount > 0;

  if (!isAdmin) {
    return (
      <Card className="flex flex-col items-center gap-3 rounded-3xl py-10 text-center">
        <Lock className="h-7 w-7 text-status-warn" aria-hidden="true" />
        <BilingualText
          i18nKey="billing.adminOnly"
          primaryClassName="text-sm font-semibold text-ink-primary"
        />
      </Card>
    );
  }

  if (membersLoading) return <LoadingState />;
  if (membersError) return <ErrorState onRetry={() => void refetch()} />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);

    if (!effectiveMemberId) {
      setErrorText(t('validation.required'));
      return;
    }
    if (fullAmount <= 0 || allocated <= 0) {
      setErrorText(t('validation.positiveAmount'));
      return;
    }
    if (paymentMode === 'non_cash' && !selectedBank) {
      setErrorText(t('billing.selectBankRequired'));
      return;
    }

    try {
      let lastId = '';

      if (!isFamilyMode) {
        const settlement = await submitMutation.mutateAsync({
          memberId: effectiveMemberId,
          activeLoan,
          billedOn,
          fullAmount,
          savingAmount,
          loanInterestAmount: interestAmount,
          loanPrincipalAmount: principalAmount,
          surplusAmount: surplus,
          paymentMode,
          bankAccount: paymentMode === 'non_cash' ? selectedBank : null,
          referenceNo,
          status: 'pending',
          notes,
        });
        lastId = settlement.id;
      } else {
        // Distribute total across every linked family chit
        let remSav = savingAmount;
        let remInt = interestAmount;
        let remPrin = principalAmount;
        let remSurplus = surplus;

        for (let i = 0; i < familyMembers.length; i += 1) {
          const fm = familyMembers[i];
          const fmLoan = activeLoanByMember.get(fm.id) ?? null;
          const fmIntDue = fmLoan
            ? calculateMonthlyInterest(fmLoan.remainingBalance, fmLoan.interest_pct)
            : 0;
          const fmPrinDue = fmLoan?.remainingBalance ?? 0;

          const savAlloc = Math.min(remSav, defaultSaving);
          remSav = roundMoney(remSav - savAlloc);

          const intAlloc = Math.min(remInt, fmIntDue);
          remInt = roundMoney(remInt - intAlloc);

          const prinAlloc = Math.min(remPrin, fmPrinDue);
          remPrin = roundMoney(remPrin - prinAlloc);

          const isLast = i === familyMembers.length - 1;
          const surAlloc = isLast ? remSurplus : 0;
          if (isLast) remSurplus = 0;

          const billTotal = roundMoney(savAlloc + intAlloc + prinAlloc + surAlloc);
          if (billTotal <= 0) continue;

          const s = await submitMutation.mutateAsync({
            memberId: fm.id,
            activeLoan: fmLoan,
            billedOn,
            fullAmount: billTotal,
            savingAmount: savAlloc,
            loanInterestAmount: intAlloc,
            loanPrincipalAmount: prinAlloc,
            surplusAmount: surAlloc,
            paymentMode,
            bankAccount: paymentMode === 'non_cash' ? selectedBank : null,
            referenceNo,
            status: 'pending',
            notes: notes || `${t('members.familyCode')}: ${fm.family_code ?? ''}`,
          });
          lastId = s.id;
        }
      }

      navigate('/settlements', { state: { highlightId: lastId } });
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : t('common.error'));
    }
  };

  return (
    <div className="space-y-4">
      <BilingualText
        as="h1"
        i18nKey="billing.title"
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Step 1: Member, Family Chits & Date */}
        <Card className="space-y-3 rounded-3xl">
          <label className="block space-y-1">
            <BilingualText
              i18nKey="billing.selectMember"
              primaryClassName="text-sm font-bold text-ink-primary"
            />
            <select
              value={effectiveMemberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm font-medium text-ink-primary"
            >
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {isTamil ? `${m.name_ta} (${m.name_en})` : m.name_en}
                  {m.family_code ? ` [${m.family_code}]` : ''}
                </option>
              ))}
            </select>
          </label>

          {/* Family Code Multi-Chit Toggle */}
          {hasMultipleFamilyChits && (
            <div className="space-y-2 rounded-2xl border border-brand-border bg-brand-light/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-brand-dark">
                  <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold">
                    {t('billing.familyCodeLabel')}: {selectedMember?.family_code} ({familyMembers.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPayAllFamily((prev) => !prev)}
                  className={`min-h-[34px] rounded-full px-3 text-[11px] font-bold transition-colors ${
                    isFamilyMode
                      ? 'bg-brand text-white'
                      : 'border border-brand bg-white text-brand'
                  }`}
                >
                  {isFamilyMode ? t('billing.familyAllOn') : t('billing.payAllFamily')}
                </button>
              </div>
              {isFamilyMode && (
                <div className="flex flex-wrap gap-1.5">
                  {familyMembers.map((fm) => (
                    <span
                      key={fm.id}
                      className="rounded-full bg-surface-card px-2.5 py-0.5 text-[11px] font-medium text-ink-primary"
                    >
                      {isTamil ? fm.name_ta : fm.name_en}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Dues Snapshot */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-brand-light p-3 text-center">
            <div>
              <p className="text-[10px] font-medium text-brand-dark/80">
                {t('billing.savingDue')}
              </p>
              <p className="text-sm font-bold tabular-nums text-brand-dark">
                {formatINR(totalSavingDue)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium text-brand-dark/80">
                {t('billing.interestDue')}
              </p>
              <p className="text-sm font-bold tabular-nums text-brand-dark">
                {formatINR(totalInterestDue)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium text-brand-dark/80">
                {t('billing.loanBalance')}
              </p>
              <p className="text-sm font-bold tabular-nums text-brand-dark">
                {formatINR(totalLoanBalance)}
              </p>
            </div>
          </div>

          <div className="block space-y-1">
            <BilingualText
              i18nKey="billing.billDate"
              primaryClassName="text-xs font-semibold text-ink-secondary"
            />
            <IndianDateInput
              value={billedOn}
              onChange={(next) => {
                if (next) setBilledOn(next);
              }}
            />
          </div>
        </Card>

        {/* Step 2: Full Amount + Auto-Split Suggestion */}
        <Card className="space-y-3.5 rounded-3xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-brand dark:text-brand-dark">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <BilingualText
                i18nKey="billing.fullAmount"
                primaryClassName="text-sm font-bold text-ink-primary"
              />
            </div>
            <button
              type="button"
              onClick={() => applyAutoSuggestion(fullAmountStr)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-brand-light px-2.5 text-[11px] font-bold text-brand-dark"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('billing.autoSuggest')}</span>
            </button>
          </div>

          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-brand dark:text-brand-dark">
              ₹
            </span>
            <input
              type="number"
              step="0.01"
              inputMode="decimal"
              placeholder="0"
              value={fullAmountStr}
              onChange={(e) => {
                setFullAmountStr(e.target.value);
                applyAutoSuggestion(e.target.value);
              }}
              className="min-h-[56px] w-full rounded-2xl border-2 border-brand-border bg-surface-bg/50 pl-10 pr-4 text-2xl font-bold tabular-nums text-ink-primary focus:border-brand focus:bg-surface-card"
            />
          </div>

          <div className="space-y-2.5 border-t border-surface-border pt-3">
            <p className="text-[11px] font-semibold text-ink-secondary">
              {t('billing.suggestedBreakdown')}
            </p>

            <div className="grid grid-cols-3 gap-2">
              <label className="block space-y-1">
                <span className="block truncate text-[11px] font-semibold text-ink-secondary">
                  {t('billing.savingPart')}
                </span>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={savingStr}
                  onChange={(e) => setSavingStr(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-surface-border bg-surface-card px-2.5 text-right text-sm font-bold tabular-nums text-ink-primary"
                />
              </label>

              <label className="block space-y-1">
                <span className="block truncate text-[11px] font-semibold text-ink-secondary">
                  {t('billing.interestPart')}
                </span>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  disabled={totalLoanBalance <= 0}
                  value={interestStr}
                  onChange={(e) => setInterestStr(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-surface-border bg-surface-card px-2.5 text-right text-sm font-bold tabular-nums text-ink-primary disabled:bg-surface-muted disabled:text-ink-muted"
                />
              </label>

              <label className="block space-y-1">
                <span className="block truncate text-[11px] font-semibold text-ink-secondary">
                  {t('billing.principalPart')}
                </span>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  disabled={totalLoanBalance <= 0}
                  value={principalStr}
                  onChange={(e) => setPrincipalStr(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-surface-border bg-surface-card px-2.5 text-right text-sm font-bold tabular-nums text-ink-primary disabled:bg-surface-muted disabled:text-ink-muted"
                />
              </label>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-surface-muted px-3 py-2 text-xs">
              <span className="font-medium text-ink-secondary">
                {t('billing.allocated')}: <strong className="tabular-nums text-ink-primary">{formatINR(allocated, true)}</strong>
              </span>
              {surplus > 0 && (
                <span className="font-bold tabular-nums text-status-warn">
                  {t('billing.surplus')}: {formatINR(surplus, true)}
                </span>
              )}
            </div>

            {willCloseLoan && (
              <div className="flex items-center gap-1.5 rounded-xl bg-status-successBg px-3 py-2 text-xs font-bold text-status-success">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t('loans.willAutoClose')}</span>
              </div>
            )}
          </div>
        </Card>

        {/* Step 3: Payment Mode — Cash vs Non-Cash */}
        <Card className="space-y-3 rounded-3xl">
          <BilingualText
            i18nKey="billing.paymentMode"
            primaryClassName="text-sm font-bold text-ink-primary"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setPaymentMode('cash')}
              aria-pressed={paymentMode === 'cash'}
              className={`flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border-2 px-3 text-sm font-bold transition-all ${
                paymentMode === 'cash'
                  ? 'border-brand bg-brand-light text-brand-dark'
                  : 'border-surface-border bg-surface-card text-ink-secondary'
              }`}
            >
              <Banknote className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{t('billing.cash')}</span>
            </button>

            <button
              type="button"
              onClick={() => setPaymentMode('non_cash')}
              aria-pressed={paymentMode === 'non_cash'}
              className={`flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border-2 px-3 text-sm font-bold transition-all ${
                paymentMode === 'non_cash'
                  ? 'border-brand bg-brand-light text-brand-dark'
                  : 'border-surface-border bg-surface-card text-ink-secondary'
              }`}
            >
              <Building2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{t('billing.nonCash')}</span>
            </button>
          </div>

          {paymentMode === 'non_cash' && (
            <div className="space-y-3 border-t border-surface-border pt-3">
              {bankAccounts.length === 0 ? (
                <div className="space-y-2 rounded-2xl border border-status-warn/30 bg-status-warnBg p-3.5 text-center">
                  <p className="text-xs font-semibold text-status-warn">
                    {t('billing.noBankAccounts')}
                  </p>
                  <Link
                    to="/bank-accounts"
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-brand px-3.5 text-xs font-bold text-white"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{t('bank.addAccount')}</span>
                  </Link>
                </div>
              ) : (
                <>
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-ink-primary">
                        {t('billing.selectBank')}
                      </span>
                      <Link
                        to="/bank-accounts"
                        className="text-[11px] font-bold text-brand dark:text-brand-dark"
                      >
                        + {t('bank.manage')}
                      </Link>
                    </div>
                    <select
                      value={effectiveBankId}
                      onChange={(e) => setBankAccountId(e.target.value)}
                      className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm font-medium text-ink-primary"
                    >
                      {bankAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {formatBankAccountLabel(acc)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-ink-secondary">
                      {t('billing.referenceNo')}
                    </span>
                    <input
                      type="text"
                      placeholder={t('billing.referencePlaceholder')}
                      value={referenceNo}
                      onChange={(e) => setReferenceNo(e.target.value)}
                      className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm text-ink-primary"
                    />
                  </label>
                </>
              )}
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-ink-secondary">
              {t('billing.notes')}
            </span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('billing.notesPlaceholder')}
              className="min-h-[44px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm text-ink-primary"
            />
          </label>
        </Card>

        {errorText && (
          <p className="rounded-2xl bg-status-dangerBg px-4 py-2.5 text-xs font-semibold text-status-danger">
            {errorText}
          </p>
        )}

        <button
          type="submit"
          disabled={submitMutation.isPending}
          className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0F6B4F] to-[#0B523C] px-4 text-sm font-bold text-white shadow-lg shadow-[#0F6B4F]/20 active:opacity-90 disabled:opacity-60"
        >
          <span>
            {submitMutation.isPending
              ? t('common.saving')
              : t('billing.submitAndSettle')}
          </span>
          {!submitMutation.isPending && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
        </button>
      </form>
    </div>
  );
}
