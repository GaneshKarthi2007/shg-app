import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, CheckCircle2, Info, Lock, Save } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BilingualText } from '../components/ui/BilingualText';
import { IndianDateInput } from '../components/ui/IndianDateInput';
import { Card, EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useSaveMeetingSavings, useSavingsSheet } from '../features/savings/hooks';
import {
  formatINR,
  formatShortDate,
  getNextAuctionDate,
  getRecentAuctionDates,
} from '../lib/format';
import { enqueueSavingsWrite } from '../lib/offlineQueue';

interface RowDraft {
  paid: boolean;
  amount: string;
}

export function SavingsPage() {
  const { i18n, t } = useTranslation();
  const { group, isAdmin, isDemoMode } = useAuth();
  const { isOnline, refreshPendingCount } = useSync();
  const defaultSaving = group?.default_saving ?? 500;
  const isTamil = i18n.language !== 'en';
  const lang = isTamil ? 'ta' : 'en';

  const [selectedDate, setSelectedDate] = useState<string>(() => getNextAuctionDate());
  const auctionDates = useMemo(() => getRecentAuctionDates(4), []);
  const [venue, setVenue] = useState<string>('');
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [feedback, setFeedback] = useState<'saved' | 'queued' | 'error' | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const { data: sheet, isLoading, isError, refetch } = useSavingsSheet(selectedDate);
  const saveMutation = useSaveMeetingSavings();

  // Initialize editable rows whenever the meeting date or fetched entries change
  useEffect(() => {
    if (!sheet) return;
    const entryMap = new Map(sheet.entries.map((entry) => [entry.member_id, entry]));
    const nextDrafts: Record<string, RowDraft> = {};

    for (const member of sheet.members) {
      const existing = entryMap.get(member.id);
      if (existing) {
        nextDrafts[member.id] = {
          paid: Number(existing.amount) > 0,
          amount: String(existing.amount),
        };
      } else {
        nextDrafts[member.id] = {
          paid: false,
          amount: String(defaultSaving),
        };
      }
    }

    setDrafts(nextDrafts);
    setVenue(sheet.meeting?.venue ?? '');
    setFeedback(null);
    setFeedbackError(null);
  }, [sheet, defaultSaving]);

  const { paidCount, runningTotal } = useMemo(() => {
    if (!sheet) return { paidCount: 0, runningTotal: 0 };
    let count = 0;
    let total = 0;
    for (const member of sheet.members) {
      const row = drafts[member.id];
      const amount = Number(row?.amount ?? 0);
      if (row?.paid && Number.isFinite(amount) && amount > 0) {
        count += 1;
        total += amount;
      }
    }
    return { paidCount: count, runningTotal: Math.round(total * 100) / 100 };
  }, [sheet, drafts]);

  const toggleMember = (memberId: string) => {
    if (!isAdmin) return;
    setFeedback(null);
    setDrafts((prev) => {
      const current = prev[memberId] ?? { paid: false, amount: String(defaultSaving) };
      const nextPaid = !current.paid;
      const numericAmount = Number(current.amount);
      return {
        ...prev,
        [memberId]: {
          paid: nextPaid,
          amount:
            nextPaid && (!Number.isFinite(numericAmount) || numericAmount <= 0)
              ? String(defaultSaving)
              : current.amount,
        },
      };
    });
  };

  const changeAmount = (memberId: string, rawValue: string) => {
    if (!isAdmin) return;
    setFeedback(null);
    const cleaned = rawValue.replace(/[^0-9.]/g, '');
    setDrafts((prev) => {
      const current = prev[memberId] ?? { paid: false, amount: '' };
      const num = Number(cleaned);
      return {
        ...prev,
        [memberId]: {
          paid: Number.isFinite(num) && num > 0 ? true : current.paid,
          amount: cleaned,
        },
      };
    });
  };

  const setAllPaid = (paid: boolean) => {
    if (!isAdmin || !sheet) return;
    setFeedback(null);
    const next: Record<string, RowDraft> = {};
    for (const member of sheet.members) {
      const existingAmount = Number(drafts[member.id]?.amount ?? defaultSaving);
      next[member.id] = {
        paid,
        amount:
          Number.isFinite(existingAmount) && existingAmount > 0
            ? String(existingAmount)
            : String(defaultSaving),
      };
    }
    setDrafts(next);
  };

  const handleSave = async () => {
    if (!isAdmin || !sheet) return;
    setFeedback(null);
    setFeedbackError(null);
    const rows = sheet.members.map((member) => {
      const draft = drafts[member.id] ?? { paid: false, amount: '0' };
      const amount = Number(draft.amount);
      return {
        memberId: member.id,
        paid: Boolean(draft.paid && Number.isFinite(amount) && amount > 0),
        amount: Number.isFinite(amount) && amount > 0 ? amount : 0,
      };
    });

    if (!isOnline && !isDemoMode) {
      await enqueueSavingsWrite({
        meetingDate: selectedDate,
        venue,
        rows,
        groupId: group?.id ?? null,
      });
      await refreshPendingCount();
      setFeedback('queued');
      return;
    }

    try {
      await saveMutation.mutateAsync({
        meetingDate: selectedDate,
        venue,
        rows,
      });
      setFeedback('saved');
    } catch (err) {
      if (!navigator.onLine) {
        await enqueueSavingsWrite({
          meetingDate: selectedDate,
          venue,
          rows,
          groupId: group?.id ?? null,
        });
        await refreshPendingCount();
        setFeedback('queued');
        return;
      }
      setFeedback('error');
      setFeedbackError(err instanceof Error ? err.message : t('common.error'));
    }
  };

  return (
    <div className="space-y-4 pb-24">
      <BilingualText
        as="h1"
        i18nKey="savings.title"
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />

      {/* Meeting date picker & recent dates */}
      <Card className="space-y-3">
        <div className="block space-y-1.5">
          <div className="flex items-center gap-1.5 text-brand">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            <BilingualText
              i18nKey="savings.meetingDate"
              primaryClassName="text-sm font-bold text-ink-primary"
            />
          </div>
          <IndianDateInput
            value={selectedDate}
            snapToTenth
            onChange={(next) => {
              if (next) setSelectedDate(next);
            }}
          />
        </div>

        {sheet && (
          <div className="space-y-1.5">
            <BilingualText
              i18nKey="savings.recentMeetings"
              primaryClassName="text-xs font-semibold text-ink-secondary"
              secondaryClassName="text-[10px]"
            />
            <div className="flex gap-2 overflow-x-auto pb-0.5">
              {Array.from(
                new Set([
                  ...auctionDates,
                  ...sheet.meetings.slice(0, 4).map((m) => m.meeting_date),
                ]),
              )
                .sort((a, b) => b.localeCompare(a))
                .slice(0, 6)
                .map((dateStr) => {
                  const active = dateStr === selectedDate;
                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => setSelectedDate(dateStr)}
                      className={`min-h-[40px] shrink-0 rounded-full border px-3 text-xs font-semibold tabular-nums transition-colors ${
                        active
                          ? 'border-brand bg-brand text-white'
                          : 'border-surface-border bg-surface-muted text-ink-primary'
                      }`}
                    >
                      {formatShortDate(dateStr, lang)}
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {sheet && !sheet.meeting && isAdmin && (
          <label className="block space-y-1">
            <BilingualText
              i18nKey="savings.venue"
              primaryClassName="text-xs font-semibold text-ink-secondary"
            />
            <input
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder={t('savings.venuePlaceholder')}
              className="min-h-[44px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm text-ink-primary"
            />
          </label>
        )}

        <div className="flex items-start gap-2 rounded-xl bg-brand-light px-3 py-2 text-brand-dark">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <BilingualText
            i18nKey="savings.upsertHint"
            primaryClassName="text-[11px] font-medium text-brand-dark"
            secondaryClassName="text-[10px] text-brand-dark/85"
          />
        </div>
      </Card>

      {!isAdmin && (
        <div className="flex items-center gap-2 rounded-xl bg-status-warnBg px-3.5 py-2.5 text-status-warn">
          <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <BilingualText
            i18nKey="savings.readOnlyHint"
            primaryClassName="text-xs font-semibold text-status-warn"
            secondaryClassName="text-[10px] text-status-warn/90"
          />
        </div>
      )}

      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : !sheet || sheet.members.length === 0 ? (
        <EmptyState messageKey="savings.emptyMembers" />
      ) : (
        <>
          {isAdmin && (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setAllPaid(true)}
                className="min-h-[44px] rounded-xl border border-brand-border bg-brand-light px-3 py-1.5 text-xs font-semibold text-brand-dark active:opacity-80"
              >
                <BilingualText
                  i18nKey="savings.markAllPaid"
                  primaryClassName="text-xs font-semibold text-brand-dark"
                  secondaryClassName="text-[10px] text-brand-dark/85"
                  compact
                />
              </button>
              <button
                type="button"
                onClick={() => setAllPaid(false)}
                className="min-h-[44px] rounded-xl border border-surface-border bg-surface-card px-3 py-1.5 text-xs font-semibold text-ink-secondary active:bg-surface-muted"
              >
                <BilingualText i18nKey="savings.clearAll" compact />
              </button>
            </div>
          )}

          <div className="space-y-2.5">
            {sheet.members.map((member) => {
              const row = drafts[member.id] ?? { paid: false, amount: String(defaultSaving) };
              const primaryName = isTamil ? member.name_ta : member.name_en;
              const secondaryName = isTamil ? member.name_en : null;

              return (
                <Card
                  key={member.id}
                  className={`flex items-center gap-3 p-3 transition-colors ${
                    row.paid ? 'border-brand-border bg-brand-light/40' : ''
                  }`}
                >
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => toggleMember(member.id)}
                    aria-pressed={row.paid}
                    aria-label={`${primaryName} — ${row.paid ? t('savings.paid') : t('savings.unpaid')}`}
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 transition-colors ${
                      row.paid
                        ? 'border-brand bg-brand text-white'
                        : 'border-surface-border bg-white text-transparent'
                    } disabled:opacity-75`}
                  >
                    <Check className="h-6 w-6" strokeWidth={3} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => toggleMember(member.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-sm font-bold text-ink-primary">
                      {primaryName}
                    </p>
                    {secondaryName && (
                      <p className="truncate text-[11px] text-ink-muted">
                        {secondaryName}
                      </p>
                    )}
                  </button>

                  <div className="w-[104px] shrink-0">
                    <div className="relative">
                      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-ink-secondary">
                        ₹
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        disabled={!isAdmin}
                        value={row.amount}
                        onChange={(e) => changeAmount(member.id, e.target.value)}
                        aria-label={`${primaryName} ${t('savings.amountLabel')}`}
                        className={`min-h-[46px] w-full rounded-xl border pl-6 pr-2.5 text-right text-sm font-bold tabular-nums ${
                          row.paid
                            ? 'border-brand bg-white text-ink-primary'
                            : 'border-surface-border bg-surface-muted text-ink-muted'
                        } disabled:opacity-80`}
                      />
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {feedback === 'saved' && (
            <div className="flex items-center gap-2 rounded-xl bg-status-successBg px-3.5 py-2.5 text-status-success">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <BilingualText
                i18nKey="savings.savedSuccess"
                primaryClassName="text-xs font-bold text-status-success"
              />
            </div>
          )}

          {feedback === 'queued' && (
            <div className="flex items-center gap-2 rounded-xl bg-status-warnBg px-3.5 py-2.5 text-status-warn">
              <Info className="h-5 w-5 shrink-0" aria-hidden="true" />
              <BilingualText
                i18nKey="savings.queuedOffline"
                primaryClassName="text-xs font-bold text-status-warn"
              />
            </div>
          )}

          {feedback === 'error' && (
            <p className="rounded-xl bg-status-dangerBg px-3.5 py-2.5 text-xs font-medium text-status-danger">
              {feedbackError}
            </p>
          )}

          {/* Sticky Running Total + Save Bar */}
          <div className="fixed bottom-[62px] left-0 right-0 z-20 border-t border-surface-border bg-surface-card/95 backdrop-blur-sm">
            <div className="mx-auto flex w-full max-w-[480px] items-center justify-between gap-3 px-4 py-2.5">
              <div>
                <p className="text-[11px] font-semibold text-ink-secondary">
                  {t('savings.paidCount')}: <span className="tabular-nums">{paidCount}/{sheet.members.length}</span>
                </p>
                <p className="text-lg font-bold leading-tight tabular-nums text-brand">
                  {formatINR(runningTotal)}
                </p>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={() => void handleSave()}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white shadow-sm active:bg-brand-dark disabled:opacity-60"
                >
                  <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <BilingualText
                    i18nKey={saveMutation.isPending ? 'common.saving' : 'savings.saveBtn'}
                    secondaryClassName="text-white/90"
                    compact
                  />
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
