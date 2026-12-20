import { useMemo, useState } from 'react';
import {
  Banknote,
  Building2,
  CheckCheck,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Card, EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import { formatBankAccountLabel } from '../features/billing/api';
import {
  useBankAccounts,
  useDeleteSettlement,
  useSettleBills,
  useSettlements,
} from '../features/billing/hooks';
import { useMembers } from '../features/members/hooks';
import { formatINR, formatShortDate } from '../lib/format';
import type { PaymentMode } from '../types/database';

type SettlementFilter = 'all' | 'pending' | 'settled' | 'cash' | 'non_cash';

export function SettlementsPage() {
  const { i18n, t } = useTranslation();
  const { isAdmin } = useAuth();
  const location = useLocation();
  const highlightId = (location.state as { highlightId?: string } | null)?.highlightId;

  const isTamil = i18n.language !== 'en';
  const lang = isTamil ? 'ta' : 'en';

  const { data: settlements = [], isLoading, isError, refetch } = useSettlements();
  const { data: members = [] } = useMembers();
  const { data: bankAccounts = [] } = useBankAccounts();
  const settleMutation = useSettleBills();
  const deleteMutation = useDeleteSettlement();

  const [filter, setFilter] = useState<SettlementFilter>('all');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Settle Modal State (handles single bill OR Settle All Pending!)
  const [settleTargetIds, setSettleTargetIds] = useState<string[] | null>(null);
  const [settleMode, setSettleMode] = useState<PaymentMode>('cash');
  const [settleBankId, setSettleBankId] = useState('');
  const [settleRef, setSettleRef] = useState('');
  const [settleErr, setSettleErr] = useState<string | null>(null);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members],
  );

  const summary = useMemo(() => {
    let total = 0;
    let settledTotal = 0;
    let pendingTotal = 0;
    let cash = 0;
    let nonCash = 0;
    const pendingIds: string[] = [];
    const byBank = new Map<string, number>();

    for (const s of settlements) {
      const amt = Number(s.full_amount);
      total += amt;
      if (s.status === 'pending') {
        pendingTotal += amt;
        pendingIds.push(s.id);
      } else {
        settledTotal += amt;
      }
      if (s.payment_mode === 'cash') {
        cash += amt;
      } else {
        nonCash += amt;
        const label = s.bank_account_label || t('billing.nonCash');
        byBank.set(label, (byBank.get(label) ?? 0) + amt);
      }
    }

    return {
      total,
      settledTotal,
      pendingTotal,
      pendingIds,
      cash,
      nonCash,
      byBank: Array.from(byBank.entries()),
    };
  }, [settlements, t]);

  const filtered = useMemo(() => {
    return settlements.filter((s) => {
      if (filter === 'cash') return s.payment_mode === 'cash';
      if (filter === 'non_cash') return s.payment_mode === 'non_cash';
      if (filter === 'pending') return s.status === 'pending';
      if (filter === 'settled') return s.status === 'settled';
      return true;
    });
  }, [settlements, filter]);

  const openSettleModal = (ids: string[], defaultMode: PaymentMode = 'cash') => {
    setSettleErr(null);
    setSettleMode(defaultMode);
    setSettleBankId(bankAccounts[0]?.id ?? '');
    setSettleRef('');
    setSettleTargetIds(ids);
  };

  const confirmSettle = async () => {
    if (!settleTargetIds || settleTargetIds.length === 0) return;
    setSettleErr(null);

    const bank = bankAccounts.find((b) => b.id === settleBankId) ?? null;
    if (settleMode === 'non_cash' && !bank) {
      setSettleErr(t('billing.selectBankRequired'));
      return;
    }

    await settleMutation.mutateAsync({
      ids: settleTargetIds,
      paymentMode: settleMode,
      bankAccount: settleMode === 'non_cash' ? bank : null,
      referenceNo: settleRef,
    });
    setSettleTargetIds(null);
  };

  const settleTargetTotal = useMemo(() => {
    if (!settleTargetIds) return 0;
    const idSet = new Set(settleTargetIds);
    return settlements
      .filter((s) => idSet.has(s.id))
      .reduce((sum, s) => sum + Number(s.full_amount), 0);
  }, [settleTargetIds, settlements]);

  const chips: { id: SettlementFilter; labelKey: string }[] = [
    { id: 'all', labelKey: 'members.filterAll' },
    { id: 'pending', labelKey: 'settlements.pending' },
    { id: 'settled', labelKey: 'settlements.settled' },
    { id: 'cash', labelKey: 'billing.cash' },
    { id: 'non_cash', labelKey: 'billing.nonCash' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <BilingualText
          as="h1"
          i18nKey="settlements.title"
          primaryClassName="text-xl font-bold text-ink-primary"
          secondaryClassName="text-xs"
        />
        {isAdmin && (
          <Link
            to="/billing"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3.5 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t('nav.billing')}</span>
          </Link>
        )}
      </div>

      {highlightId && (
        <div className="flex items-center gap-2 rounded-2xl border border-brand-border bg-status-successBg px-4 py-3 text-status-success">
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="text-xs font-bold">{t('settlements.billedBanner')}</span>
        </div>
      )}

      {/* Settlement Summary Hero */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0F6B4F] to-[#083D2D] p-4 text-white shadow-lg">
        <p className="text-xs font-medium text-white/80">
          {t('settlements.totalSettled')}
        </p>
        <p className="mt-0.5 text-2xl font-bold tabular-nums">
          {formatINR(summary.settledTotal, true)}
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/15 pt-3 text-xs">
          <div>
            <p className="text-[10px] text-white/75">{t('settlements.pending')}</p>
            <p className="font-bold tabular-nums text-amber-300">
              {formatINR(summary.pendingTotal)}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-white/75">{t('billing.cash')}</p>
            <p className="font-bold tabular-nums">{formatINR(summary.cash)}</p>
          </div>
          <div>
            <p className="text-[10px] text-white/75">{t('billing.nonCash')}</p>
            <p className="font-bold tabular-nums">{formatINR(summary.nonCash)}</p>
          </div>
        </div>
      </section>

      {/* Settle All Pending Button */}
      {isAdmin && summary.pendingIds.length > 0 && (
        <button
          type="button"
          onClick={() => openSettleModal(summary.pendingIds, 'cash')}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0F6B4F] to-[#0B523C] px-4 text-sm font-bold text-white shadow-md active:opacity-90"
        >
          <CheckCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>
            {t('settlements.settleAllBtn')} ({summary.pendingIds.length}) ·{' '}
            {formatINR(summary.pendingTotal, true)}
          </span>
        </button>
      )}

      {/* Bank-wise Totals */}
      {summary.byBank.length > 0 && (
        <Card className="space-y-2 rounded-3xl">
          <p className="text-xs font-bold text-ink-secondary">
            {t('settlements.bankBreakdown')}
          </p>
          <div className="divide-y divide-surface-border">
            {summary.byBank.map(([label, amount]) => (
              <div key={label} className="flex items-center justify-between gap-2 py-2 text-xs">
                <span className="truncate font-medium text-ink-primary">{label}</span>
                <span className="shrink-0 font-bold tabular-nums text-brand dark:text-brand-dark">
                  {formatINR(amount, true)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Filter Chips */}
      <div className="flex gap-2 overflow-x-auto pb-0.5">
        {chips.map((c) => {
          const active = filter === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilter(c.id)}
              className={`min-h-[40px] shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? 'border-brand bg-brand text-white'
                  : 'border-surface-border bg-surface-card text-ink-primary'
              }`}
            >
              {t(c.labelKey)}
              {c.id === 'pending' && summary.pendingIds.length > 0
                ? ` (${summary.pendingIds.length})`
                : ''}
            </button>
          );
        })}
      </div>

      {/* Bills List */}
      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState messageKey="settlements.empty" />
      ) : (
        <div className="space-y-3">
          {filtered.map((s) => {
            const m = memberMap.get(s.member_id);
            const name = m ? (isTamil ? m.name_ta : m.name_en) : '—';
            const isHighlighted = s.id === highlightId;

            return (
              <Card
                key={s.id}
                className={`space-y-2.5 rounded-3xl ${
                  isHighlighted ? 'border-2 border-brand bg-brand-light/40' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold text-ink-primary">{name}</p>
                    <p className="text-[11px] text-ink-muted">
                      {formatShortDate(s.billed_on, lang)}
                      {m?.family_code ? ` · ${m.family_code}` : ''}
                    </p>
                  </div>
                  <p className="shrink-0 text-lg font-bold tabular-nums text-brand dark:text-brand-dark">
                    {formatINR(Number(s.full_amount), true)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-0.5 font-semibold text-ink-primary">
                    {s.payment_mode === 'cash' ? (
                      <Banknote className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Building2 className="h-3 w-3" aria-hidden="true" />
                    )}
                    {s.payment_mode === 'cash' ? t('billing.cash') : t('billing.nonCash')}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                      s.status === 'settled'
                        ? 'bg-status-successBg text-status-success'
                        : 'bg-status-warnBg text-status-warn'
                    }`}
                  >
                    {s.status === 'settled' ? (
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Clock className="h-3 w-3" aria-hidden="true" />
                    )}
                    {t(s.status === 'settled' ? 'settlements.settled' : 'settlements.pending')}
                  </span>

                  {s.bank_account_label && (
                    <span className="truncate rounded-full bg-brand-light px-2.5 py-0.5 font-medium text-brand-dark">
                      {s.bank_account_label}
                    </span>
                  )}

                  {s.reference_no && (
                    <span className="rounded-full bg-surface-muted px-2 py-0.5 font-medium text-ink-secondary">
                      Ref: {s.reference_no}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-surface-muted p-2.5 text-center text-[11px]">
                  <div>
                    <p className="text-ink-secondary">{t('billing.savingPart')}</p>
                    <p className="font-bold tabular-nums">{formatINR(Number(s.saving_amount))}</p>
                  </div>
                  <div>
                    <p className="text-ink-secondary">{t('billing.interestPart')}</p>
                    <p className="font-bold tabular-nums">{formatINR(Number(s.loan_interest_amount))}</p>
                  </div>
                  <div>
                    <p className="text-ink-secondary">{t('billing.principalPart')}</p>
                    <p className="font-bold tabular-nums">{formatINR(Number(s.loan_principal_amount))}</p>
                  </div>
                </div>

                {isAdmin && (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    {s.status === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => openSettleModal([s.id], s.payment_mode)}
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-3 text-xs font-bold text-white active:bg-brand-dark"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>{t('settlements.settleOneBtn')}</span>
                      </button>
                    ) : (
                      <div className="flex-1 text-xs font-semibold text-status-success">
                        {t('settlements.settled')}
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label={t('common.delete')}
                      onClick={() => setDeleteId(s.id)}
                      className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-status-danger/30 bg-status-dangerBg text-status-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Settle Modal (Cash vs Non-Cash + Bank Account) */}
      {settleTargetIds && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[440px] space-y-4 rounded-t-3xl border border-surface-border bg-surface-card p-5 shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-ink-primary">
                  {t('settlements.settleModalTitle')}
                </h2>
                <p className="text-xs text-ink-secondary tabular-nums">
                  {settleTargetIds.length} bill(s) · {formatINR(settleTargetTotal, true)}
                </p>
              </div>
              <button
                type="button"
                aria-label={t('common.cancel')}
                onClick={() => setSettleTargetIds(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-muted text-ink-secondary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSettleMode('cash')}
                className={`flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border-2 text-sm font-bold ${
                  settleMode === 'cash'
                    ? 'border-brand bg-brand-light text-brand-dark'
                    : 'border-surface-border bg-surface-card text-ink-secondary'
                }`}
              >
                <Banknote className="h-5 w-5" aria-hidden="true" />
                <span>{t('billing.cash')}</span>
              </button>
              <button
                type="button"
                onClick={() => setSettleMode('non_cash')}
                className={`flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border-2 text-sm font-bold ${
                  settleMode === 'non_cash'
                    ? 'border-brand bg-brand-light text-brand-dark'
                    : 'border-surface-border bg-surface-card text-ink-secondary'
                }`}
              >
                <Building2 className="h-5 w-5" aria-hidden="true" />
                <span>{t('billing.nonCash')}</span>
              </button>
            </div>

            {settleMode === 'non_cash' && (
              <div className="space-y-3">
                {bankAccounts.length === 0 ? (
                  <div className="space-y-2 rounded-2xl bg-status-warnBg p-3 text-center">
                    <p className="text-xs font-semibold text-status-warn">
                      {t('billing.noBankAccounts')}
                    </p>
                    <Link
                      to="/bank-accounts"
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-brand px-3 text-xs font-bold text-white"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>{t('bank.addAccount')}</span>
                    </Link>
                  </div>
                ) : (
                  <>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-ink-primary">
                        {t('billing.selectBank')}
                      </span>
                      <select
                        value={settleBankId}
                        onChange={(e) => setSettleBankId(e.target.value)}
                        className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm text-ink-primary"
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
                        value={settleRef}
                        onChange={(e) => setSettleRef(e.target.value)}
                        placeholder={t('billing.referencePlaceholder')}
                        className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm text-ink-primary"
                      />
                    </label>
                  </>
                )}
              </div>
            )}

            {settleErr && (
              <p className="rounded-xl bg-status-dangerBg px-3 py-2 text-xs font-medium text-status-danger">
                {settleErr}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSettleTargetIds(null)}
                className="min-h-[48px] rounded-xl border border-surface-border bg-surface-card text-sm font-semibold text-ink-primary"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={settleMutation.isPending}
                onClick={() => void confirmSettle()}
                className="min-h-[48px] rounded-xl bg-brand text-sm font-bold text-white disabled:opacity-60"
              >
                {settleMutation.isPending
                  ? t('common.saving')
                  : t('settlements.confirmSettle')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteId)}
        titleKey="settlements.deleteTitle"
        messageKey="settlements.deleteMessage"
        isBusy={deleteMutation.isPending}
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) {
            void deleteMutation.mutateAsync(deleteId).then(() => setDeleteId(null));
          }
        }}
      />
    </div>
  );
}
