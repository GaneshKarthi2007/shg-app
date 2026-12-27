import { useMemo, useState } from 'react';
import { CalendarDays, Info, Receipt } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { Card, EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { useMembers } from '../features/members/hooks';
import { useSavingsSheet } from '../features/savings/hooks';
import { formatINR, getNextAuctionDate } from '../lib/format';

function formatFullAuctionDate(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function SavingsPage() {
  const { i18n, t } = useTranslation();
  const isTamil = i18n.language !== 'en';

  // Month & Year only selector — always mapped to the 10th of the selected month
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getNextAuctionDate().slice(0, 7),
  );
  const selectedDate = `${selectedMonth}-10`;
  const fullDateDisplay = formatFullAuctionDate(selectedDate);

  const { data: sheet, isLoading: sheetLoading, isError: sheetError, refetch } =
    useSavingsSheet(selectedDate);
  const { data: membersSummary = [], isLoading: membersLoading } = useMembers();

  const isLoading = sheetLoading || membersLoading;

  const {
    monthEntryMap,
    monthTotal,
    paidCount,
    entireGroupTotal,
    sortedMembers,
  } = useMemo(() => {
    const entryMap = new Map<string, number>();
    let mTotal = 0;
    let pCount = 0;

    for (const entry of sheet?.entries ?? []) {
      const amt = Number(entry.amount) || 0;
      entryMap.set(entry.member_id, (entryMap.get(entry.member_id) ?? 0) + amt);
      if (amt > 0) {
        mTotal += amt;
        pCount += 1;
      }
    }

    const active = membersSummary.filter((m) => m.status === 'active');
    const grandTotal = membersSummary.reduce((sum, m) => sum + (m.totalSavings || 0), 0);

    const sorted = [...(active.length > 0 ? active : membersSummary)].sort((a, b) => {
      const aNo = a.member_no ?? Number.MAX_SAFE_INTEGER;
      const bNo = b.member_no ?? Number.MAX_SAFE_INTEGER;
      if (aNo !== bNo) return aNo - bNo;
      return a.name_en.localeCompare(b.name_en);
    });

    return {
      monthEntryMap: entryMap,
      monthTotal: Math.round(mTotal * 100) / 100,
      paidCount: pCount,
      entireGroupTotal: Math.round(grandTotal * 100) / 100,
      sortedMembers: sorted,
    };
  }, [sheet, membersSummary]);

  return (
    <div className="space-y-3.5 pb-6">
      <div className="flex items-center justify-between gap-2">
        <BilingualText
          as="h1"
          i18nKey="savings.title"
          primaryClassName="text-xl font-bold text-ink-primary"
          secondaryClassName="text-xs"
        />
        <Link
          to="/billing"
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-brand px-3.5 text-xs font-bold text-white shadow-sm active:bg-brand-dark"
        >
          <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('nav.billing')}</span>
        </Link>
      </div>

      {/* Month & Year Picker with Full Date Badge in Right Corner */}
      <Card className="space-y-2.5 rounded-3xl p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-brand dark:text-brand-dark">
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="text-xs font-bold text-ink-primary">
              {t('savings.meetingMonth')}
            </span>
          </div>
          <span className="rounded-full bg-brand-light px-3 py-1 text-xs font-bold tabular-nums text-brand-dark">
            {fullDateDisplay}
          </span>
        </div>

        <input
          type="month"
          value={selectedMonth}
          onChange={(e) => {
            if (e.target.value) setSelectedMonth(e.target.value);
          }}
          aria-label={t('savings.meetingMonth')}
          className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-white px-3.5 text-sm font-semibold text-ink-primary"
        />

        <div className="flex items-center gap-2 rounded-2xl bg-brand-light/70 px-3 py-2 text-brand-dark">
          <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="text-[11px] font-medium">{t('savings.readOnlyBillingHint')}</p>
        </div>
      </Card>

      {/* Group Total & Month Summary */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0F6B4F] via-[#0C5E45] to-[#073D2D] p-4 text-white shadow-md">
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-white/80">
              {t('savings.entireGroupTotal')}
            </p>
            <p className="mt-0.5 text-2xl font-bold tracking-tight tabular-nums">
              {formatINR(entireGroupTotal)}
            </p>
          </div>
          <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold tabular-nums">
            {paidCount}/{sortedMembers.length} {t('savings.paid')}
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-2.5 text-xs">
          <span className="text-white/80">
            {fullDateDisplay}
          </span>
          <span className="font-bold tabular-nums">
            {formatINR(monthTotal)}
          </span>
        </div>
      </section>

      {/* Read-Only Compact Member Savings List */}
      {isLoading ? (
        <LoadingState />
      ) : sheetError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : sortedMembers.length === 0 ? (
        <EmptyState messageKey="savings.emptyMembers" />
      ) : (
        <div className="overflow-hidden rounded-3xl border border-surface-border bg-surface-card shadow-card">
          <div className="flex items-center justify-between border-b border-surface-border bg-surface-muted/70 px-3.5 py-2 text-[10px] font-bold uppercase tracking-wide text-ink-secondary">
            <span>{t('nav.members')}</span>
            <div className="flex items-center gap-4 text-right">
              <span className="w-[68px]">{t('savings.thisMonthCol')}</span>
              <span className="w-[78px]">{t('savings.totalCol')}</span>
            </div>
          </div>

          <div className="divide-y divide-surface-border">
            {sortedMembers.map((member) => {
              const primaryName = isTamil ? member.name_ta : member.name_en;
              const thisMonthAmt = monthEntryMap.get(member.id) ?? 0;
              const isPaid = thisMonthAmt > 0;

              return (
                <Link
                  key={member.id}
                  to={`/members/${member.id}`}
                  className="flex min-h-[52px] items-center justify-between gap-2 px-3.5 py-2 transition-colors active:bg-surface-muted"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-light text-[11px] font-bold tabular-nums text-brand-dark">
                      {member.member_no ? `#${member.member_no}` : '—'}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-ink-primary">
                        {primaryName}
                      </p>
                      {member.family_code && (
                        <p className="truncate text-[10px] font-medium text-ink-muted">
                          {member.family_code}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-4 text-right">
                    <span
                      className={`w-[68px] rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold tabular-nums ${
                        isPaid
                          ? 'bg-status-successBg text-status-success'
                          : 'bg-surface-muted text-ink-muted'
                      }`}
                    >
                      {isPaid ? formatINR(thisMonthAmt) : '—'}
                    </span>
                    <span className="w-[78px] text-xs font-bold tabular-nums text-brand dark:text-brand-dark">
                      {formatINR(member.totalSavings)}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
