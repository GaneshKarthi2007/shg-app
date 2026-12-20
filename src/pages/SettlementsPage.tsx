import { useMemo, useState } from 'react';
import {
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Card, EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import {
  useDeleteSettlement,
  useSettlements,
  useUpdateSettlementStatus,
} from '../features/billing/hooks';
import { useMembers } from '../features/members/hooks';
import { formatINR, formatShortDate } from '../lib/format';

type SettlementFilter = 'all' | 'cash' | 'non_cash' | 'pending';

export function SettlementsPage() {
  const { i18n, t } = useTranslation();
  const { isAdmin } = useAuth();
  const location = useLocation();
  const highlightId = (location.state as { highlightId?: string } | null)?.highlightId;

  const isTamil = i18n.language !== 'en';
  const lang = isTamil ? 'ta' : 'en';

  const { data: settlements = [], isLoading, isError, refetch } = useSettlements();
  const { data: members = [] } = useMembers();
  const statusMutation = useUpdateSettlementStatus();
  const deleteMutation = useDeleteSettlement();

  const [filter, setFilter] = useState<SettlementFilter>('all');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members],
  );

  const summary = useMemo(() => {
    let total = 0;
    let cash = 0;
    let nonCash = 0;
    let pendingCount = 0;
    const byBank = new Map<string, number>();

    for (const s of settlements) {
      total += Number(s.full_amount);
      if (s.payment_mode === 'cash') {
        cash += Number(s.full_amount);
      } else {
        nonCash += Number(s.full_amount);
        const label = s.bank_account_label || t('billing.nonCash');
        byBank.set(label, (byBank.get(label) ?? 0) + Number(s.full_amount));
      }
      if (s.status === 'pending') pendingCount += 1;
    }

    return {
      total,
      cash,
      nonCash,
      pendingCount,
      byBank: Array.from(byBank.entries()),
    };
  }, [settlements, t]);

  const filtered = useMemo(() => {
    return settlements.filter((s) => {
      if (filter === 'cash') return s.payment_mode === 'cash';
      if (filter === 'non_cash') return s.payment_mode === 'non_cash';
      if (filter === 'pending') return s.status === 'pending';
      return true;
    });
  }, [settlements, filter]);

  const chips: { id: SettlementFilter; labelKey: string }[] = [
    { id: 'all', labelKey: 'members.filterAll' },
    { id: 'cash', labelKey: 'billing.cash' },
    { id: 'non_cash', labelKey: 'billing.nonCash' },
    { id: 'pending', labelKey: 'settlements.pending' },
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

      {/* Newly billed success banner */}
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
          {formatINR(summary.total, true)}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-white/15 pt-3 text-xs">
          <div className="flex items-center gap-2">
            <Banknote className="h-4 w-4 text-white/80" aria-hidden="true" />
            <div>
              <p className="text-[10px] text-white/75">{t('billing.cash')}</p>
              <p className="font-bold tabular-nums">{formatINR(summary.cash)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-white/80" aria-hidden="true" />
            <div>
              <p className="text-[10px] text-white/75">{t('billing.nonCash')}</p>
              <p className="font-bold tabular-nums">{formatINR(summary.nonCash)}</p>
            </div>
          </div>
        </div>
      </section>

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
              {c.id === 'pending' && summary.pendingCount > 0 ? ` (${summary.pendingCount})` : ''}
            </button>
          );
        })}
      </div>

      {/* Receipts List */}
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
                    </p>
                  </div>
                  <p className="shrink-0 text-lg font-bold tabular-nums text-brand dark:text-brand-dark">
                    {formatINR(Number(s.full_amount), true)}
                  </p>
                </div>

                {/* Badges */}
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

                {/* Breakdown grid */}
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
                    <button
                      type="button"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        void statusMutation.mutateAsync({
                          id: s.id,
                          status: s.status === 'settled' ? 'pending' : 'settled',
                        })
                      }
                      className="min-h-[40px] flex-1 rounded-xl border border-surface-border bg-surface-card px-3 text-xs font-semibold text-ink-primary active:bg-surface-muted"
                    >
                      {s.status === 'settled'
                        ? t('settlements.markPending')
                        : t('settlements.markSettled')}
                    </button>
                    <button
                      type="button"
                      aria-label={t('common.delete')}
                      onClick={() => setDeleteId(s.id)}
                      className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-xl border border-status-danger/30 bg-status-dangerBg text-status-danger"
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

