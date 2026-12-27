import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Fingerprint, Lock, ShieldAlert, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { Card, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import { useMembers } from '../features/members/hooks';
import { saveBulkMemberSavings } from '../features/savings/api';
import { buildBulkSavingsSchedule } from '../features/savings/bulkLogic';
import { verifyDeviceLock } from '../lib/deviceSso';
import { formatINR, formatShortDate } from '../lib/format';

export function BulkSavingsPage() {
  const { i18n, t } = useTranslation();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { group, isPrimaryAdmin, isDemoMode } = useAuth();
  const { data: members = [], isLoading } = useMembers();

  const isTamil = i18n.language !== 'en';
  const lang = isTamil ? 'ta' : 'en';
  const defaultSaving = group?.default_saving ?? 500;
  const currentYearMonth = new Date().toISOString().slice(0, 7);

  const [selectedMemberId, setSelectedMemberId] = useState(
    () => searchParams.get('memberId') ?? '',
  );
  const [amountStr, setAmountStr] = useState('');
  const [uptoMonth, setUptoMonth] = useState(currentYearMonth);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const sortedMembers = useMemo(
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

  const effectiveMemberId = selectedMemberId || sortedMembers[0]?.id || '';
  const selectedMember = sortedMembers.find((m) => m.id === effectiveMemberId) ?? null;

  const numericAmount = Math.max(0, Number(amountStr) || 0);
  const schedule = buildBulkSavingsSchedule(numericAmount, defaultSaving, uptoMonth);

  if (!isPrimaryAdmin) {
    return (
      <div className="space-y-4">
        <BilingualText
          as="h1"
          i18nKey="bulkSavings.title"
          primaryClassName="text-xl font-bold text-ink-primary"
          secondaryClassName="text-xs"
        />
        <Card className="flex flex-col items-center gap-3 rounded-3xl py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-status-warnBg text-status-warn">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="max-w-[280px] text-sm font-semibold text-ink-primary">
            {t('bulkSavings.primaryAdminOnly')}
          </p>
        </Card>
      </div>
    );
  }

  if (isLoading) return <LoadingState />;

  const handleVerifyAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!effectiveMemberId || !selectedMember) {
      setFeedback({ kind: 'err', text: t('validation.required') });
      return;
    }
    if (schedule.rows.length === 0) {
      setFeedback({ kind: 'err', text: t('members.bulkInvalidHint') });
      return;
    }

    setBusy(true);
    try {
      // Mandatory fingerprint / device lockscreen verification (sensitive operation)
      const lockRes = await verifyDeviceLock({
        title: t('bulkSavings.authTitle'),
        subtitle: t('bulkSavings.authSubtitle'),
        description: `${isTamil ? selectedMember.name_ta : selectedMember.name_en} · ${formatINR(schedule.totalAmount)}`,
      });

      if (!lockRes.ok) {
        setFeedback({
          kind: 'err',
          text:
            lockRes.reason === 'no_device_lock'
              ? t('appLock.noDeviceLock')
              : t('bulkSavings.authCancelled'),
        });
        return;
      }

      const savedCount = await saveBulkMemberSavings(
        effectiveMemberId,
        schedule.rows,
        group?.id ?? null,
        isDemoMode,
      );

      void queryClient.invalidateQueries({ queryKey: ['savings-sheet'] });
      void queryClient.invalidateQueries({ queryKey: ['members'] });
      void queryClient.invalidateQueries({ queryKey: ['member-passbook'] });
      void queryClient.invalidateQueries({ queryKey: ['group-dataset'] });

      setFeedback({
        kind: 'ok',
        text: `${t('bulkSavings.savedSuccess')} (${savedCount} ${t('loans.months')} · ${formatINR(schedule.totalAmount)})`,
      });
      setAmountStr('');
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : t('common.error'),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <BilingualText
        as="h1"
        i18nKey="bulkSavings.title"
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />

      {/* Security Warning Banner */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-status-warn/30 bg-status-warnBg px-3.5 py-3 text-status-warn">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p className="text-xs font-semibold leading-relaxed">
          {t('bulkSavings.securityNotice')}
        </p>
      </div>

      <Card className="rounded-3xl p-4">
        <form onSubmit={(e) => void handleVerifyAndSave(e)} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-xs font-bold text-ink-primary">
              {t('loans.selectMember')}
            </span>
            <select
              value={effectiveMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-white px-3 text-sm font-medium text-ink-primary"
            >
              {sortedMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.member_no ? `#${m.member_no} ` : ''}
                  {isTamil ? `${m.name_ta} (${m.name_en})` : m.name_en}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-ink-primary">
                {t('members.bulkAmount')}
              </span>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="0"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-white px-3 text-base font-bold tabular-nums text-ink-primary"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-ink-primary">
                {t('members.bulkUptoMonth')}
              </span>
              <input
                type="month"
                value={uptoMonth}
                onChange={(e) => setUptoMonth(e.target.value)}
                className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-white px-2.5 text-sm font-semibold text-ink-primary"
              />
            </label>
          </div>

          {numericAmount > 0 && (
            <div className="space-y-1.5 rounded-2xl border border-brand-border bg-brand-light/70 p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-brand-dark">
                <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {schedule.monthCount} {t('loans.months')} × {formatINR(defaultSaving)}
                  {schedule.remainder > 0 ? ` (+ ${formatINR(schedule.remainder)})` : ''}
                </span>
              </div>
              {schedule.fromDate && schedule.toDate && (
                <p className="tabular-nums text-ink-secondary">
                  {formatShortDate(schedule.fromDate, lang)} → {formatShortDate(schedule.toDate, lang)} ·{' '}
                  <strong>{formatINR(schedule.totalAmount)}</strong>
                </p>
              )}
            </div>
          )}

          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-semibold ${
                feedback.kind === 'ok'
                  ? 'bg-status-successBg text-status-success'
                  : 'bg-status-dangerBg text-status-danger'
              }`}
            >
              {feedback.kind === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />}
              <span>{feedback.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || schedule.rows.length === 0}
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0F6B4F] to-[#0B523C] px-4 text-sm font-bold text-white shadow-lg active:opacity-90 disabled:opacity-60"
          >
            <Fingerprint className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{busy ? t('common.saving') : t('bulkSavings.verifyAndSave')}</span>
          </button>
        </form>
      </Card>
    </div>
  );
}

