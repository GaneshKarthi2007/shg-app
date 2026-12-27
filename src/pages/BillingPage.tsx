import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  Lock,
  Plus,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { IndianDateInput } from '../components/ui/IndianDateInput';
import { ShgLoaderOverlay } from '../components/ui/ShgLoader';
import { Card, EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { StyledSelect, type StyledSelectOption } from '../components/ui/StyledSelect';
import { useAuth } from '../contexts/AuthContext';
import { formatBankAccountLabel } from '../features/billing/api';
import { useBankAccounts, useSubmitMemberBill } from '../features/billing/hooks';
import { useLoans } from '../features/loans/hooks';
import { adjustMemberSuspense } from '../features/members/api';
import { useMembers } from '../features/members/hooks';
import { formatINR, getNextAuctionDate } from '../lib/format';
import { calculateMonthlyInterest, roundMoney } from '../lib/interest';
import type { PaymentMode } from '../types/database';

type BillingStep = 'search' | 'results' | 'detail' | 'payment';

const DENOMINATIONS = [500, 200, 100, 50, 20, 10, 0] as const;

interface DenomRow {
  qty: string;
  deduction: string;
}

function makeEmptyDenoms(): Record<number, DenomRow> {
  const map: Record<number, DenomRow> = {};
  for (const d of DENOMINATIONS) {
    map[d] = { qty: '', deduction: '' };
  }
  return map;
}

export function BillingPage() {
  const { i18n, t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { group, isAdmin, isDemoMode } = useAuth();
  const isTamil = i18n.language !== 'en';
  const defaultSaving = group?.default_saving ?? 500;

  const { data: members = [], isLoading: membersLoading, isError: membersError, refetch } = useMembers();
  const { data: loans = [] } = useLoans();
  const { data: bankAccounts = [] } = useBankAccounts();
  const submitMutation = useSubmitMemberBill();

  const activeMembers = useMemo(
    () =>
      [...members]
        .filter((m) => m.status === 'active')
        .sort((a, b) => {
          const aNo = a.member_no ?? Number.MAX_SAFE_INTEGER;
          const bNo = b.member_no ?? Number.MAX_SAFE_INTEGER;
          if (aNo !== bNo) return aNo - bNo;
          return a.name_en.localeCompare(b.name_en);
        }),
    [members],
  );

  const [step, setStep] = useState<BillingStep>('search');

  // Step 1: Search fields
  const [searchName, setSearchName] = useState('');
  const [searchId, setSearchId] = useState('');
  const [searchPhone, setSearchPhone] = useState('');
  const [searchFamily, setSearchFamily] = useState('');

  // Step 3: Common collection detail (default: selected member ONLY)
  const [memberId, setMemberId] = useState('');
  const [showAllFamily, setShowAllFamily] = useState(false);
  const [billedOn, setBilledOn] = useState(() => getNextAuctionDate());
  const [collectionStr, setCollectionStr] = useState('');
  const [memberPrincipals, setMemberPrincipals] = useState<Record<string, string>>({});
  const [useSuspenseStr, setUseSuspenseStr] = useState('');

  // Step 4: Payment & cash denomination counter
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [denoms, setDenoms] = useState<Record<number, DenomRow>>(() => makeEmptyDenoms());
  const [bankAccountId, setBankAccountId] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [smallPopupMsg, setSmallPopupMsg] = useState<string | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmBackTarget, setConfirmBackTarget] = useState<BillingStep | null>(null);

  const filteredMembers = useMemo(() => {
    const qName = searchName.trim().toLowerCase();
    const qId = searchId.trim().replace(/^#/, '');
    const qPhone = searchPhone.trim().toLowerCase();
    const qFam = searchFamily.trim().toUpperCase();

    return activeMembers.filter((m) => {
      if (
        qName &&
        !m.name_en.toLowerCase().includes(qName) &&
        !m.name_ta.toLowerCase().includes(qName)
      ) {
        return false;
      }
      if (qId && String(m.member_no ?? '') !== qId) return false;
      if (qPhone && !m.phone.toLowerCase().includes(qPhone)) return false;
      if (qFam && !(m.family_code ?? '').toUpperCase().includes(qFam)) return false;
      return true;
    });
  }, [activeMembers, searchName, searchId, searchPhone, searchFamily]);

  const activeFilters = useMemo(() => {
    const chips: Array<{ key: 'name' | 'id' | 'phone' | 'family'; label: string }> = [];
    if (searchName.trim()) chips.push({ key: 'name', label: `${t('billing.filterName')}: ${searchName.trim()}` });
    if (searchId.trim()) chips.push({ key: 'id', label: `${t('members.memberNo')}: ${searchId.trim()}` });
    if (searchPhone.trim()) chips.push({ key: 'phone', label: `${t('members.phone')}: ${searchPhone.trim()}` });
    if (searchFamily.trim()) chips.push({ key: 'family', label: `${t('members.familyCode')}: ${searchFamily.trim().toUpperCase()}` });
    return chips;
  }, [searchName, searchId, searchPhone, searchFamily, t]);

  const clearFilter = (key: 'name' | 'id' | 'phone' | 'family') => {
    if (key === 'name') setSearchName('');
    if (key === 'id') setSearchId('');
    if (key === 'phone') setSearchPhone('');
    if (key === 'family') setSearchFamily('');
  };

  const selectedMember = useMemo(
    () => activeMembers.find((m) => m.id === memberId) ?? null,
    [activeMembers, memberId],
  );

  const familyMembers = useMemo(() => {
    if (!selectedMember) return [];
    const code = (selectedMember.family_code ?? '').trim().toUpperCase();
    if (!code) return [selectedMember];
    return activeMembers.filter((m) => (m.family_code ?? '').trim().toUpperCase() === code);
  }, [activeMembers, selectedMember]);

  const hasMultipleFamily = familyMembers.length > 1;
  const targetMembers = useMemo(
    () =>
      showAllFamily && hasMultipleFamily
        ? familyMembers
        : selectedMember
          ? [selectedMember]
          : [],
    [showAllFamily, hasMultipleFamily, familyMembers, selectedMember],
  );

  const activeLoanByMember = useMemo(() => {
    const map = new Map<string, (typeof loans)[number]>();
    for (const l of loans) {
      if (l.status === 'active' && l.remainingBalance > 0.01 && !map.has(l.member_id)) {
        map.set(l.member_id, l);
      }
    }
    return map;
  }, [loans]);

  // Combined family suspense available (can be used for anyone in the family!)
  const familySuspenseAvailable = useMemo(
    () =>
      roundMoney(
        familyMembers.reduce((sum, m) => sum + Math.max(0, Number(m.suspense_amount ?? 0)), 0),
      ),
    [familyMembers],
  );

  // Automatic Savings + Interest + Loan Balance across billed member(s)
  const dues = useMemo(() => {
    const savingDue = roundMoney(targetMembers.length * defaultSaving);
    let interestDue = 0;
    let loanBalance = 0;
    let totalSaved = 0;

    for (const m of targetMembers) {
      totalSaved += m.totalSavings || 0;
      const loan = activeLoanByMember.get(m.id);
      if (loan) {
        loanBalance += loan.remainingBalance;
        interestDue += calculateMonthlyInterest(loan.remainingBalance, loan.interest_pct);
      }
    }

    return {
      savingDue,
      interestDue: roundMoney(interestDue),
      savingPlusInterest: roundMoney(savingDue + interestDue),
      loanBalance: roundMoney(loanBalance),
      totalSaved: roundMoney(totalSaved),
    };
  }, [targetMembers, defaultSaving, activeLoanByMember]);

  const collectionAmount = Math.max(0, Number(collectionStr) || 0);
  // Sum of manual per-member principal entries (each capped to that member's loan balance)
  const principalByMember = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of targetMembers) {
      const loan = activeLoanByMember.get(m.id);
      if (!loan) {
        map.set(m.id, 0);
        continue;
      }
      const raw = Math.max(0, Number(memberPrincipals[m.id]) || 0);
      map.set(m.id, Math.min(roundMoney(raw), loan.remainingBalance));
    }
    return map;
  }, [targetMembers, activeLoanByMember, memberPrincipals]);

  const principalAmount = useMemo(() => {
    let sum = 0;
    for (const val of principalByMember.values()) sum += val;
    return roundMoney(sum);
  }, [principalByMember]);

  const useSuspenseAmount = Math.min(
    Math.max(0, Number(useSuspenseStr) || 0),
    familySuspenseAvailable,
  );

  const effectivePool = roundMoney(collectionAmount + useSuspenseAmount);
  const totalAllocated = roundMoney(dues.savingDue + dues.interestDue + principalAmount);
  const balanceToSuspense = Math.max(0, roundMoney(effectivePool - totalAllocated));
  const shortfall = Math.max(0, roundMoney(totalAllocated - effectivePool));

  const effectiveBankId = bankAccountId || bankAccounts[0]?.id || '';
  const selectedBank = useMemo(
    () => bankAccounts.find((b) => b.id === effectiveBankId) ?? null,
    [bankAccounts, effectiveBankId],
  );

  const denomSummary = useMemo(() => {
    let received = 0;
    let refunded = 0;
    for (const d of DENOMINATIONS) {
      const row = denoms[d] ?? { qty: '', deduction: '' };
      const q = Math.max(0, Number(row.qty) || 0);
      const ded = Math.max(0, Number(row.deduction) || 0);
      const mult = d === 0 ? 1 : d;
      received += q * mult;
      refunded += ded * mult;
    }
    const net = roundMoney(received - refunded);
    const balance = roundMoney(net - collectionAmount);
    return {
      received: roundMoney(received),
      refunded: roundMoney(refunded),
      net,
      balance,
    };
  }, [denoms, collectionAmount]);

  const isCashDenomMatched =
    paymentMode !== 'cash' || Math.abs(denomSummary.net - collectionAmount) <= 0.01;

  const selectMemberForBilling = (id: string) => {
    setMemberId(id);
    setShowAllFamily(false);
    setCollectionStr('');
    setMemberPrincipals({});
    setUseSuspenseStr('');
    setDenoms(makeEmptyDenoms());
    setErrorText(null);
    setStep('detail');
  };

  const requestGoBack = (target: BillingStep) => {
    if (collectionAmount > 0 || principalAmount > 0 || useSuspenseAmount > 0) {
      setConfirmBackTarget(target);
      return;
    }
    setStep(target);
  };

  const handleGoToPayment = () => {
    setErrorText(null);
    if (effectivePool <= 0) {
      setSmallPopupMsg(t('billing.amountRequiredPopup'));
      return;
    }
    if (shortfall > 0.01) {
      setSmallPopupMsg(
        t('billing.shortfallPopup', {
          allocated: formatINR(totalAllocated, true),
          available: formatINR(effectivePool, true),
        }),
      );
      return;
    }
    if (collectionAmount <= 0 && useSuspenseAmount > 0) {
      // Paid fully via family suspense credit — confirm save directly!
      setConfirmSaveOpen(true);
      return;
    }
    setStep('payment');
  };

  const requestSaveCollection = () => {
    setErrorText(null);
    if (effectivePool <= 0) {
      setSmallPopupMsg(t('billing.amountRequiredPopup'));
      return;
    }
    if (collectionAmount > 0 && paymentMode === 'cash' && Math.abs(denomSummary.net - collectionAmount) > 0.01) {
      setSmallPopupMsg(
        t('billing.denomMismatchPopup', {
          denom: formatINR(denomSummary.net, true),
          collection: formatINR(collectionAmount, true),
        }),
      );
      return;
    }
    if (collectionAmount > 0 && paymentMode === 'non_cash' && !selectedBank) {
      setErrorText(t('billing.selectBankRequired'));
      return;
    }
    setConfirmSaveOpen(true);
  };

  const handleSaveCollection = async () => {
    setConfirmSaveOpen(false);
    setErrorText(null);
    if (!selectedMember || effectivePool <= 0) return;

    try {
      let lastId = '';

      // 1. Submit saving + interest (+ that member's manual principal) for each billed member
      for (let i = 0; i < targetMembers.length; i += 1) {
        const m = targetMembers[i];
        const loan = activeLoanByMember.get(m.id) ?? null;
        const intDue = loan ? calculateMonthlyInterest(loan.remainingBalance, loan.interest_pct) : 0;
        const prinAlloc = principalByMember.get(m.id) ?? 0;

        const isPrimaryRow = m.id === selectedMember.id || (i === 0 && !targetMembers.some((x) => x.id === selectedMember.id));
        const suspenseCreditHere = isPrimaryRow ? balanceToSuspense : 0;
        const billTotal = roundMoney(defaultSaving + intDue + prinAlloc + suspenseCreditHere);
        if (billTotal <= 0) continue;

        const noteParts: string[] = [];
        if (notes.trim()) noteParts.push(notes.trim());
        if (showAllFamily && m.family_code) noteParts.push(`${t('members.familyCode')}: ${m.family_code}`);
        if (suspenseCreditHere > 0) noteParts.push(`Suspense +${formatINR(suspenseCreditHere, true)}`);
        if (isPrimaryRow && useSuspenseAmount > 0) noteParts.push(`Used Suspense ${formatINR(useSuspenseAmount, true)}`);

        const settlement = await submitMutation.mutateAsync({
          memberId: m.id,
          activeLoan: loan,
          billedOn,
          fullAmount: billTotal,
          savingAmount: defaultSaving,
          loanInterestAmount: intDue,
          loanPrincipalAmount: prinAlloc,
          surplusAmount: suspenseCreditHere,
          paymentMode,
          bankAccount: paymentMode === 'non_cash' ? selectedBank : null,
          referenceNo,
          status: 'pending',
          notes: noteParts.join(' · '),
        });
        lastId = settlement.id;
      }

      // 2. Deduct used family suspense from family member(s)
      if (useSuspenseAmount > 0) {
        let toDeduct = useSuspenseAmount;
        for (const fm of familyMembers) {
          if (toDeduct <= 0.01) break;
          const avail = Math.max(0, Number(fm.suspense_amount ?? 0));
          if (avail <= 0) continue;
          const take = Math.min(avail, toDeduct);
          await adjustMemberSuspense(fm.id, -take, group?.id ?? null, isDemoMode);
          toDeduct = roundMoney(toDeduct - take);
        }
      }

      // 3. Add leftover balance to selected member's suspense account
      if (balanceToSuspense > 0.01) {
        await adjustMemberSuspense(
          selectedMember.id,
          balanceToSuspense,
          group?.id ?? null,
          isDemoMode,
        );
      }

      void queryClient.invalidateQueries({ queryKey: ['members'] });
      void queryClient.invalidateQueries({ queryKey: ['member-passbook'] });
      navigate('/settlements', { state: { highlightId: lastId } });
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : t('common.error'));
    }
  };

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

  const smallPopup = smallPopupMsg ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-6"
      role="alertdialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[300px] space-y-3 rounded-3xl border border-surface-border bg-surface-card p-5 text-center shadow-2xl">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-status-warnBg text-status-warn">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-sm font-bold text-ink-primary">{smallPopupMsg}</p>
        <button
          type="button"
          onClick={() => setSmallPopupMsg(null)}
          className="min-h-[42px] w-full rounded-2xl bg-brand text-sm font-bold text-white"
        >
          OK
        </button>
      </div>
    </div>
  ) : null;

  // ---------------------------------------------------------------------------
  // STEP 1: Search Members
  // ---------------------------------------------------------------------------
  if (step === 'search') {
    return (
      <div className="relative min-h-[72vh] space-y-4 pb-20">
        <div className="flex items-center justify-between gap-2">
          <BilingualText
            as="h1"
            i18nKey="billing.searchMembersTitle"
            primaryClassName="text-xl font-bold text-ink-primary"
            secondaryClassName="text-xs"
          />
          <span className="rounded-full bg-brand-light px-2.5 py-1 text-[11px] font-bold tabular-nums text-brand-dark">
            {filteredMembers.length}
          </span>
        </div>

        <Card className="divide-y divide-surface-border overflow-hidden rounded-3xl p-0">
          <input
            type="text"
            value={searchName}
            onChange={(e) => setSearchName(e.target.value)}
            placeholder={t('billing.filterName')}
            className="min-h-[56px] w-full bg-transparent px-4 text-sm font-medium text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <input
            type="text"
            inputMode="numeric"
            value={searchId}
            onChange={(e) => setSearchId(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder={t('members.memberNo')}
            className="min-h-[56px] w-full bg-transparent px-4 text-sm font-medium tabular-nums text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <input
            type="tel"
            inputMode="tel"
            value={searchPhone}
            onChange={(e) => setSearchPhone(e.target.value)}
            placeholder={t('members.phone')}
            className="min-h-[56px] w-full bg-transparent px-4 text-sm font-medium tabular-nums text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <input
            type="text"
            value={searchFamily}
            onChange={(e) => setSearchFamily(e.target.value)}
            placeholder={t('members.familyCode')}
            className="min-h-[56px] w-full bg-transparent px-4 text-sm font-medium uppercase tracking-wide text-ink-primary placeholder:normal-case placeholder:tracking-normal placeholder:text-ink-muted focus:outline-none"
          />
        </Card>

        <button
          type="button"
          onClick={() => setStep('results')}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-sm font-bold text-white shadow-md active:bg-brand-dark"
        >
          <span>{t('billing.viewResultsBtn')} ({filteredMembers.length})</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setStep('results')}
          aria-label={t('billing.viewResultsBtn')}
          className="fixed bottom-20 right-5 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-[#1F9D55] text-white shadow-xl active:scale-95"
        >
          <Check className="h-7 w-7" strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // STEP 2: Search Detail
  // ---------------------------------------------------------------------------
  if (step === 'results') {
    return (
      <div className="space-y-3 pb-6">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setStep('search')}
            aria-label={t('header.back')}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-surface-border bg-surface-card text-ink-primary shadow-card"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <h1 className="text-lg font-bold text-ink-primary">{t('billing.searchDetailTitle')}</h1>
        </div>

        {activeFilters.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-ink-secondary">{t('billing.filterBy')}:</p>
            <div className="flex flex-wrap gap-1.5">
              {activeFilters.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => clearFilter(chip.key)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-brand px-3 text-xs font-semibold text-white shadow-sm"
                >
                  <span>{chip.label}</span>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        )}

        {filteredMembers.length === 0 ? (
          <EmptyState messageKey="members.noMatches" />
        ) : (
          <div className="divide-y divide-surface-border overflow-hidden rounded-3xl border border-surface-border bg-surface-card shadow-card">
            {filteredMembers.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => selectMemberForBilling(m.id)}
                className="flex min-h-[58px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors active:bg-surface-muted"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-muted text-ink-secondary">
                  <User className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink-primary">
                    {isTamil ? m.name_ta : m.name_en}
                  </p>
                  <p className="truncate text-[11px] text-ink-muted">
                    {[m.phone, m.family_code].filter(Boolean).join(' · ') || '—'}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold tabular-nums text-[#1F9D55]">
                  {m.member_no ?? '—'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // STEP 3: Common Collection Detail (single member default; toggle all family)
  // ---------------------------------------------------------------------------
  if (step === 'detail' && selectedMember) {
    const memberName = isTamil ? selectedMember.name_ta : selectedMember.name_en;

    return (
      <div className="space-y-3.5 pb-32">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => requestGoBack('results')}
            aria-label={t('header.back')}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-surface-border bg-surface-card text-ink-primary shadow-card"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <h1 className="truncate text-lg font-bold text-ink-primary">
            {t('billing.collectionDetailTitle')}
          </h1>
        </div>

        {/* Hero Member Card */}
        <section className="rounded-3xl bg-gradient-to-br from-[#0F6B4F] via-[#0C5E45] to-[#073D2D] p-4 text-center text-white shadow-lg">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25">
            {showAllFamily && hasMultipleFamily ? (
              <Users className="h-6 w-6" aria-hidden="true" />
            ) : (
              <User className="h-6 w-6" aria-hidden="true" />
            )}
          </div>
          <p className="mt-2 text-base font-bold tracking-wide">
            {showAllFamily && hasMultipleFamily
              ? `${selectedMember.family_code} (${familyMembers.length})`
              : memberName}
          </p>
          <div className="mt-3 grid grid-cols-3 divide-x divide-white/20 border-t border-white/15 pt-2.5 text-xs">
            <div>
              <p className="text-[10px] text-white/75">{t('members.memberNo')}</p>
              <p className="mt-0.5 font-bold tabular-nums">{selectedMember.member_no ?? '—'}</p>
            </div>
            <div>
              <p className="text-[10px] text-white/75">{t('members.familyCode')}</p>
              <p className="mt-0.5 font-bold">{selectedMember.family_code || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] text-white/75">{t('members.phone')}</p>
              <p className="mt-0.5 truncate font-bold tabular-nums">{selectedMember.phone || '—'}</p>
            </div>
          </div>
        </section>

        {/* Bill Month & Year + "Show All Family Members" toggle button */}
        <div className="flex items-end gap-2">
          <div className="flex-1 space-y-1">
            <span className="text-[11px] font-semibold text-ink-secondary">
              {t('billing.billDate')}
            </span>
            <IndianDateInput
              value={billedOn}
              onChange={(next) => {
                if (next) setBilledOn(next);
              }}
            />
          </div>
          {hasMultipleFamily && (
            <button
              type="button"
              onClick={() => setShowAllFamily((prev) => !prev)}
              className={`inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-bold transition-colors ${
                showAllFamily
                  ? 'bg-brand text-white'
                  : 'border border-brand bg-brand-light text-brand-dark'
              }`}
            >
              <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {showAllFamily
                  ? t('billing.hideFamilyBtn')
                  : `${t('billing.showFamilyBtn')} (${familyMembers.length})`}
              </span>
            </button>
          )}
        </div>

        {/* Family Members List with Per-Member Manual Principal (only when Show All Family Members is clicked) */}
        {showAllFamily && hasMultipleFamily && (
          <Card className="divide-y divide-surface-border overflow-hidden rounded-3xl p-0">
            {familyMembers.map((fm) => {
              const l = activeLoanByMember.get(fm.id);
              const intDue = l ? calculateMonthlyInterest(l.remainingBalance, l.interest_pct) : 0;
              const loanBal = l?.remainingBalance ?? 0;
              return (
                <div key={fm.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-light text-[10px] font-bold tabular-nums text-brand-dark">
                      {fm.member_no ? `#${fm.member_no}` : '—'}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-bold text-ink-primary">
                        {isTamil ? fm.name_ta : fm.name_en}
                      </p>
                      <p className="text-[10px] tabular-nums text-ink-muted">
                        {t('billing.savingPart')}: {formatINR(defaultSaving)} · {t('billing.interestPart')}: {formatINR(intDue)}
                        {loanBal > 0 ? ` · ${t('billing.loanBalance')}: ${formatINR(loanBal)}` : ''}
                      </p>
                    </div>
                  </div>
                  {loanBal > 0 ? (
                    <div className="relative w-[106px] shrink-0">
                      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-ink-muted">
                        ₹
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        placeholder={t('billing.principalPart')}
                        value={memberPrincipals[fm.id] ?? ''}
                        onChange={(e) =>
                          setMemberPrincipals((prev) => ({
                            ...prev,
                            [fm.id]: e.target.value,
                          }))
                        }
                        className="min-h-[38px] w-full rounded-xl border border-brand-border bg-white pl-5 pr-2 text-right text-xs font-bold tabular-nums text-ink-primary"
                      />
                    </div>
                  ) : (
                    <span className="shrink-0 font-bold tabular-nums text-brand dark:text-brand-dark">
                      {formatINR(defaultSaving + intDue)}
                    </span>
                  )}
                </div>
              );
            })}
          </Card>
        )}

        {/* Common Collection Card */}
        <section className="space-y-3 rounded-3xl border border-amber-200/80 bg-amber-50/90 p-4 shadow-card dark:border-amber-700/40 dark:bg-amber-950/30">
          {/* Auto-calculated Savings + Interest summary */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <p className="text-[10px] text-ink-secondary">{t('billing.savingDue')}</p>
              <p className="font-bold tabular-nums text-ink-primary">{formatINR(dues.savingDue)}</p>
            </div>
            <div>
              <p className="text-[10px] text-ink-secondary">{t('billing.interestDue')}</p>
              <p className="font-bold tabular-nums text-ink-primary">{formatINR(dues.interestDue)}</p>
            </div>
            <div>
              <p className="text-[10px] text-ink-secondary">{t('billing.loanBalance')}</p>
              <p className="font-bold tabular-nums text-brand dark:text-brand-dark">{formatINR(dues.loanBalance)}</p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-surface-card px-3.5 py-2 text-xs">
            <span className="font-semibold text-ink-secondary">
              {t('billing.savingPlusInterest')}
            </span>
            <span className="font-bold tabular-nums text-brand dark:text-brand-dark">
              {formatINR(dues.savingDue)} + {formatINR(dues.interestDue)} = {formatINR(dues.savingPlusInterest)}
            </span>
          </div>

          {/* Available Family Suspense Credit */}
          {familySuspenseAvailable > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-brand-border bg-brand-light px-3 py-2 text-xs">
              <div className="flex items-center gap-1.5 text-brand-dark">
                <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="font-bold">
                  {t('suspense.available')}: {formatINR(familySuspenseAvailable, true)}
                </span>
              </div>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder={t('suspense.useShort')}
                value={useSuspenseStr}
                onChange={(e) => setUseSuspenseStr(e.target.value)}
                className="min-h-[36px] w-[104px] rounded-xl border border-brand-border bg-white px-2.5 text-right text-xs font-bold tabular-nums text-ink-primary"
              />
            </div>
          )}

          {/* ONE Common Collection Amount (+ single-member manual Principal when not expanded) */}
          <div
            className={`grid gap-2.5 border-t border-amber-200/70 pt-3 dark:border-amber-700/30 ${
              showAllFamily && hasMultipleFamily ? 'grid-cols-1' : 'grid-cols-2'
            }`}
          >
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-ink-primary">
                {t('billing.enterCollectionAmt')}
              </span>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-brand">₹</span>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  placeholder=""
                  value={collectionStr}
                  onChange={(e) => setCollectionStr(e.target.value)}
                  className="min-h-[48px] w-full rounded-2xl border-2 border-brand-border bg-white pl-7 pr-3 text-base font-bold tabular-nums text-ink-primary focus:border-brand"
                />
              </div>
            </label>

            {!(showAllFamily && hasMultipleFamily) && (
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-ink-primary">
                  {t('billing.principalManual')}
                </span>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-ink-muted">₹</span>
                  <input
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    disabled={dues.loanBalance <= 0}
                    placeholder=""
                    value={memberPrincipals[selectedMember.id] ?? ''}
                    onChange={(e) =>
                      setMemberPrincipals((prev) => ({
                        ...prev,
                        [selectedMember.id]: e.target.value,
                      }))
                    }
                    className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-white pl-7 pr-3 text-base font-bold tabular-nums text-ink-primary disabled:opacity-50"
                  />
                </div>
              </label>
            )}
          </div>

          {/* Live Calculation Breakdown -> Balance to Suspense */}
          <div className="space-y-1.5 rounded-2xl bg-surface-card p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-ink-secondary">{t('billing.allocated')}</span>
              <span className="font-bold tabular-nums text-ink-primary">
                {formatINR(dues.savingPlusInterest)} + {formatINR(principalAmount)} = {formatINR(totalAllocated, true)}
              </span>
            </div>
            {balanceToSuspense > 0 && (
              <div className="flex items-center justify-between rounded-xl bg-status-successBg px-2.5 py-1.5 text-status-success">
                <span className="font-bold">{t('suspense.balanceAdded')}</span>
                <span className="font-bold tabular-nums">+{formatINR(balanceToSuspense, true)}</span>
              </div>
            )}
            {shortfall > 0.01 && effectivePool > 0 && (
              <div className="flex items-center justify-between rounded-xl bg-status-dangerBg px-2.5 py-1.5 text-status-danger">
                <span className="font-bold">{t('billing.shortfallLabel')}</span>
                <span className="font-bold tabular-nums">-{formatINR(shortfall, true)}</span>
              </div>
            )}
          </div>
        </section>

        {errorText && (
          <p className="rounded-2xl bg-status-dangerBg px-3.5 py-2.5 text-xs font-semibold text-status-danger">
            {errorText}
          </p>
        )}

        {/* Sticky Bottom Total + Go to Payment */}
        <div className="fixed bottom-[62px] left-0 right-0 z-20 border-t border-surface-border bg-surface-card/95 backdrop-blur-sm">
          <div className="mx-auto w-full max-w-[480px] space-y-2 px-4 py-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-secondary">{t('billing.allocated')}</span>
              <span className="font-bold tabular-nums text-status-success">{formatINR(totalAllocated, true)}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-secondary">{t('billing.collectionAmount')}</span>
              <span className="font-bold tabular-nums text-status-warn">{formatINR(collectionAmount, true)}</span>
            </div>
            <button
              type="button"
              onClick={handleGoToPayment}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1F9D55] px-4 text-sm font-bold text-white shadow-md active:opacity-90"
            >
              <span>
                {collectionAmount <= 0 && useSuspenseAmount > 0
                  ? t('billing.saveCollection')
                  : t('billing.goToPayment')}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {smallPopup}

        <ConfirmDialog
          open={confirmSaveOpen}
          titleKey="billing.confirmSaveTitle"
          messageKey="billing.confirmSaveMessage"
          confirmKey="billing.confirmSaveBtn"
          danger={false}
          isBusy={submitMutation.isPending}
          onCancel={() => setConfirmSaveOpen(false)}
          onConfirm={() => void handleSaveCollection()}
        />

        <ConfirmDialog
          open={Boolean(confirmBackTarget)}
          titleKey="billing.confirmBackTitle"
          messageKey="billing.confirmBackMessage"
          confirmKey="billing.confirmBackBtn"
          onCancel={() => setConfirmBackTarget(null)}
          onConfirm={() => {
            const target = confirmBackTarget ?? 'results';
            setConfirmBackTarget(null);
            setStep(target);
          }}
        />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // STEP 4: Payment & Cash Denomination Counter
  // ---------------------------------------------------------------------------
  const headerLabel =
    showAllFamily && hasMultipleFamily && selectedMember?.family_code
      ? `${selectedMember.family_code} (${familyMembers.length})`
      : selectedMember
        ? `${isTamil ? selectedMember.name_ta : selectedMember.name_en}${selectedMember.member_no ? ` (${selectedMember.member_no})` : ''}`
        : '';

  const modeOptions: StyledSelectOption<PaymentMode>[] = [
    { value: 'cash', label: t('billing.cash'), icon: <Banknote className="h-4 w-4" aria-hidden="true" /> },
    { value: 'non_cash', label: t('billing.nonCash'), icon: <Building2 className="h-4 w-4" aria-hidden="true" /> },
  ];

  return (
    <div className="space-y-3.5 pb-6">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => requestGoBack('detail')}
          aria-label={t('header.back')}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-surface-border bg-surface-card text-ink-primary shadow-card"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <h1 className="truncate text-base font-bold text-ink-primary">{headerLabel}</h1>
      </div>

      <div className="rounded-3xl bg-gradient-to-r from-[#0F6B4F] to-[#0B523C] p-4 text-white shadow-md">
        <p className="text-[11px] text-white/80">{t('billing.collectionAmount')}</p>
        <p className="mt-1 text-2xl font-bold tabular-nums">{formatINR(collectionAmount, true)}</p>
        {balanceToSuspense > 0 && (
          <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t('suspense.balanceAdded')}: +{formatINR(balanceToSuspense, true)}
          </p>
        )}
      </div>

      <StyledSelect
        value={paymentMode}
        options={modeOptions}
        onChange={setPaymentMode}
        ariaLabel={t('billing.paymentMode')}
      />

      {paymentMode === 'cash' ? (
        <Card className="overflow-hidden rounded-3xl p-0">
          <div className="grid grid-cols-4 border-b border-surface-border bg-surface-muted/70 px-3 py-2 text-[11px] font-bold text-ink-secondary">
            <span>{t('billing.denomPrice')}</span>
            <span className="text-center">{t('billing.denomQty')}</span>
            <span className="text-center">{t('billing.denomDeduction')}</span>
            <span className="text-right">{t('billing.denomTotal')}</span>
          </div>

          <div className="divide-y divide-surface-border">
            {DENOMINATIONS.map((d) => {
              const row = denoms[d] ?? { qty: '', deduction: '' };
              const q = Math.max(0, Number(row.qty) || 0);
              const ded = Math.max(0, Number(row.deduction) || 0);
              const rowTotal = (q - ded) * (d === 0 ? 1 : d);

              return (
                <div key={d} className="grid grid-cols-4 items-center gap-1.5 px-3 py-2 text-xs">
                  <span className="font-semibold tabular-nums text-ink-secondary">
                    {d === 0 ? t('billing.denomOther') : `₹ ${d} (x)`}
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={row.qty}
                    onChange={(e) =>
                      setDenoms((prev) => ({
                        ...prev,
                        [d]: { ...(prev[d] ?? { qty: '', deduction: '' }), qty: e.target.value },
                      }))
                    }
                    className="min-h-[36px] w-full rounded-xl border border-surface-border bg-surface-bg/50 px-1.5 text-center text-xs font-bold tabular-nums text-status-success"
                  />
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={row.deduction}
                    onChange={(e) =>
                      setDenoms((prev) => ({
                        ...prev,
                        [d]: { ...(prev[d] ?? { qty: '', deduction: '' }), deduction: e.target.value },
                      }))
                    }
                    className="min-h-[36px] w-full rounded-xl border border-surface-border bg-surface-bg/50 px-1.5 text-center text-xs font-bold tabular-nums text-status-danger"
                  />
                  <span className="text-right font-bold tabular-nums text-ink-primary">
                    {formatINR(rowTotal, true)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-surface-border bg-surface-muted/60 px-4 py-3 text-sm font-bold">
            <span className="flex items-center gap-2">
              <span className={isCashDenomMatched ? 'text-status-success' : 'text-status-danger'}>
                {t('billing.denomTotal')}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  isCashDenomMatched
                    ? 'bg-status-successBg text-status-success'
                    : 'bg-status-dangerBg text-status-danger'
                }`}
              >
                {isCashDenomMatched ? t('billing.denomMatched') : t('billing.denomMismatchBadge')}
              </span>
            </span>
            <span className={`tabular-nums ${isCashDenomMatched ? 'text-status-success' : 'text-status-danger'}`}>
              {formatINR(denomSummary.net, true)}
            </span>
          </div>
        </Card>
      ) : (
        <Card className="space-y-3 rounded-3xl p-4">
          {bankAccounts.length === 0 ? (
            <div className="space-y-2 rounded-2xl border border-status-warn/30 bg-status-warnBg p-3.5 text-center">
              <p className="text-xs font-semibold text-status-warn">{t('billing.noBankAccounts')}</p>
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
                  <span className="text-xs font-semibold text-ink-primary">{t('billing.selectBank')}</span>
                  <Link to="/bank-accounts" className="text-[11px] font-bold text-brand dark:text-brand-dark">
                    + {t('bank.manage')}
                  </Link>
                </div>
                <select
                  value={effectiveBankId}
                  onChange={(e) => setBankAccountId(e.target.value)}
                  className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-white px-3 text-sm font-medium text-ink-primary"
                >
                  {bankAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {formatBankAccountLabel(acc)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-ink-secondary">{t('billing.referenceNo')}</span>
                <input
                  type="text"
                  placeholder={t('billing.referencePlaceholder')}
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-white px-3 text-sm text-ink-primary"
                />
              </label>
            </>
          )}
        </Card>
      )}

      <input
        type="text"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder={t('billing.notesPlaceholder')}
        className="min-h-[44px] w-full rounded-2xl border border-surface-border bg-surface-card px-3.5 text-sm text-ink-primary"
      />

      {errorText && (
        <p className="rounded-2xl bg-status-dangerBg px-3.5 py-2.5 text-xs font-semibold text-status-danger">
          {errorText}
        </p>
      )}

      <button
        type="button"
        disabled={submitMutation.isPending}
        onClick={requestSaveCollection}
        className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1F9D55] px-4 text-sm font-bold text-white shadow-lg active:opacity-90 disabled:opacity-60"
      >
        <span>{submitMutation.isPending ? t('common.saving') : t('billing.saveCollection')}</span>
      </button>

      {paymentMode === 'cash' && (
        <Card className="grid grid-cols-2 divide-x divide-surface-border rounded-3xl p-3 text-xs">
          <div className="space-y-2 pr-3">
            <div>
              <p className="text-[10px] text-ink-secondary">{t('billing.receivedAmt')}</p>
              <p className="font-bold tabular-nums text-status-success">{formatINR(denomSummary.received, true)}</p>
            </div>
            <div>
              <p className="text-[10px] text-ink-secondary">{t('billing.balanceAmt')}</p>
              <p className="font-bold tabular-nums text-status-warn">{formatINR(denomSummary.balance, true)}</p>
            </div>
          </div>
          <div className="space-y-2 pl-3">
            <div>
              <p className="text-[10px] text-ink-secondary">{t('billing.refundedAmt')}</p>
              <p className="font-bold tabular-nums text-status-danger">{formatINR(denomSummary.refunded, true)}</p>
            </div>
            <div>
              <p className="text-[10px] text-ink-secondary">{t('billing.receiptAmt')}</p>
              <p className="font-bold tabular-nums text-brand dark:text-brand-dark">{formatINR(collectionAmount, true)}</p>
            </div>
          </div>
        </Card>
      )}

      {smallPopup}

      {submitMutation.isPending && (
        <ShgLoaderOverlay variant="coin" messageKey="common.saving" />
      )}

      <ConfirmDialog
        open={confirmSaveOpen}
        titleKey="billing.confirmSaveTitle"
        messageKey="billing.confirmSaveMessage"
        confirmKey="billing.confirmSaveBtn"
        danger={false}
        isBusy={submitMutation.isPending}
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={() => void handleSaveCollection()}
      />

      <ConfirmDialog
        open={Boolean(confirmBackTarget)}
        titleKey="billing.confirmBackTitle"
        messageKey="billing.confirmBackMessage"
        confirmKey="billing.confirmBackBtn"
        onCancel={() => setConfirmBackTarget(null)}
        onConfirm={() => {
          const target = confirmBackTarget ?? 'detail';
          setConfirmBackTarget(null);
          setStep(target);
        }}
      />
    </div>
  );
}
