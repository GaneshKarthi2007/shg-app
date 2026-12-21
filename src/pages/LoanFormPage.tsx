import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Save } from 'lucide-react';
import { useForm, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { IndianDateInput } from '../components/ui/IndianDateInput';
import { Card, ErrorState, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import { useCreateLoan, useLoans, useUpdateLoan } from '../features/loans/hooks';
import { loanFormSchema, type LoanFormValues } from '../features/loans/schema';
import { useMembers } from '../features/members/hooks';
import { formatINR } from '../lib/format';
import { generateReducingBalanceSchedule } from '../lib/interest';

export function LoanFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const { i18n, t } = useTranslation();
  const navigate = useNavigate();
  const { group, isAdmin } = useAuth();
  const { data: members = [], isLoading: membersLoading } = useMembers();
  const { data: loans = [], isLoading: loansLoading } = useLoans();
  const createMutation = useCreateLoan();
  const updateMutation = useUpdateLoan();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isTamil = i18n.language !== 'en';
  const today = new Date().toISOString().slice(0, 10);
  const editingLoan = isEdit ? loans.find((l) => l.id === id) ?? null : null;

  const form = useForm<LoanFormValues>({
    resolver: zodResolver(loanFormSchema) as Resolver<LoanFormValues>,
    defaultValues: {
      member_id: '',
      principal: 10000,
      interest_pct: group?.default_interest_pct ?? 24,
      term_months: 10,
      issued_on: today,
      status: 'active',
      purpose: '',
    },
  });

  useEffect(() => {
    if (editingLoan) {
      form.reset({
        member_id: editingLoan.member_id,
        principal: Number(editingLoan.principal),
        interest_pct: Number(editingLoan.interest_pct),
        term_months: Number(editingLoan.term_months),
        issued_on: editingLoan.issued_on,
        status: editingLoan.status === 'closed' ? 'active' : editingLoan.status,
        purpose: editingLoan.purpose ?? '',
      });
    }
  }, [editingLoan, form]);

  const principal = Number(form.watch('principal')) || 0;
  const interestPct = Number(form.watch('interest_pct')) || 0;
  const termMonths = Number(form.watch('term_months')) || 0;
  const statusValue = form.watch('status');

  const schedule = generateReducingBalanceSchedule(principal, interestPct, termMonths);
  const firstMonth = schedule[0];
  const totalInterest = schedule.reduce((sum, r) => sum + r.interestPart, 0);

  if (!isAdmin) {
    return (
      <Card className="flex flex-col items-center gap-3 py-10 text-center">
        <Lock className="h-7 w-7 text-status-warn" aria-hidden="true" />
        <BilingualText
          i18nKey="loans.adminOnly"
          primaryClassName="text-sm font-semibold text-ink-primary"
        />
        <Link
          to="/loans"
          className="inline-flex min-h-touch items-center rounded-xl bg-brand px-4 text-sm font-semibold text-white"
        >
          <BilingualText i18nKey="loans.title" secondaryClassName="text-white/90" compact />
        </Link>
      </Card>
    );
  }

  if (membersLoading || (isEdit && loansLoading)) return <LoadingState />;
  if (isEdit && !editingLoan) {
    return <ErrorState messageKey="loans.emptyTab" onRetry={() => navigate('/loans')} />;
  }

  const onSubmit = async (values: LoanFormValues) => {
    setErrorMessage(null);
    try {
      if (isEdit && id) {
        const finalValues: LoanFormValues =
          editingLoan?.status === 'closed'
            ? { ...values, status: editingLoan.status === 'closed' ? 'active' : values.status }
            : values;
        await updateMutation.mutateAsync({ loanId: id, values: finalValues });
      } else {
        await createMutation.mutateAsync(values);
      }
      navigate('/loans');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t('common.error'));
    }
  };

  return (
    <div className="space-y-4">
      <BilingualText
        as="h1"
        i18nKey={isEdit ? 'loans.editLoan' : 'loans.newLoan'}
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />

      <Card>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <label className="block space-y-1">
            <BilingualText
              i18nKey="loans.selectMember"
              primaryClassName="text-sm font-semibold text-ink-primary"
            />
            <select
              {...form.register('member_id')}
              className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm text-ink-primary"
            >
              <option value="">{t('loans.chooseMemberPlaceholder')}</option>
              {members
                .filter((m) => m.status === 'active' || m.id === editingLoan?.member_id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.member_no ? `#${m.member_no} ` : ''}
                    {isTamil ? `${m.name_ta} (${m.name_en})` : m.name_en}
                  </option>
                ))}
            </select>
            {form.formState.errors.member_id?.message && (
              <BilingualText
                i18nKey={form.formState.errors.member_id.message}
                primaryClassName="text-xs text-status-danger"
              />
            )}
          </label>

          <label className="block space-y-1">
            <BilingualText
              i18nKey="loans.principalAmount"
              primaryClassName="text-sm font-semibold text-ink-primary"
            />
            <input
              type="number"
              inputMode="decimal"
              {...form.register('principal')}
              className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-base font-bold tabular-nums text-ink-primary"
            />
            {form.formState.errors.principal?.message && (
              <BilingualText
                i18nKey={form.formState.errors.principal.message}
                primaryClassName="text-xs text-status-danger"
              />
            )}
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <BilingualText
                i18nKey="loans.interestRate"
                primaryClassName="text-xs font-semibold text-ink-primary"
              />
              <input
                type="number"
                step="0.5"
                inputMode="decimal"
                {...form.register('interest_pct')}
                className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm font-semibold tabular-nums text-ink-primary"
              />
            </label>
            <label className="block space-y-1">
              <BilingualText
                i18nKey="loans.termMonths"
                primaryClassName="text-xs font-semibold text-ink-primary"
              />
              <input
                type="number"
                inputMode="numeric"
                {...form.register('term_months')}
                className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm font-semibold tabular-nums text-ink-primary"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="block space-y-1">
              <BilingualText
                i18nKey="loans.issuedOn"
                primaryClassName="text-xs font-semibold text-ink-primary"
              />
              <IndianDateInput
                value={form.watch('issued_on')}
                onChange={(next) => {
                  if (next) form.setValue('issued_on', next, { shouldValidate: true });
                }}
              />
            </div>
            <div className="space-y-1">
              <BilingualText
                i18nKey="loans.status"
                primaryClassName="text-xs font-semibold text-ink-primary"
              />
              <div className="grid grid-cols-2 gap-1.5">
                {(['active', 'requested'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => form.setValue('status', opt)}
                    className={`min-h-[48px] rounded-xl border px-1 text-[11px] font-semibold ${
                      statusValue === opt
                        ? 'border-brand bg-brand-light text-brand-dark'
                        : 'border-surface-border bg-white text-ink-secondary'
                    }`}
                  >
                    {t(opt === 'active' ? 'loans.tabActive' : 'loans.tabRequests')}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="block space-y-1">
            <BilingualText
              i18nKey="loans.purpose"
              primaryClassName="text-sm font-semibold text-ink-primary"
            />
            <input
              type="text"
              placeholder={t('loans.purposePlaceholder')}
              {...form.register('purpose')}
              className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm text-ink-primary"
            />
          </label>

          {/* Reducing balance preview */}
          {firstMonth && (
            <div className="space-y-1.5 rounded-2xl border border-brand-border bg-brand-light p-3.5">
              <BilingualText
                i18nKey="loans.previewTitle"
                primaryClassName="text-xs font-bold text-brand-dark"
                secondaryClassName="text-[10px] text-brand-dark/80"
              />
              <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                <div>
                  <p className="text-ink-secondary">{t('loans.month1Pay')}</p>
                  <p className="font-bold tabular-nums text-brand">
                    {formatINR(firstMonth.totalPayment)}
                  </p>
                </div>
                <div>
                  <p className="text-ink-secondary">{t('loans.month1Int')}</p>
                  <p className="font-bold tabular-nums text-ink-primary">
                    {formatINR(firstMonth.interestPart)}
                  </p>
                </div>
                <div>
                  <p className="text-ink-secondary">{t('loans.totalInt')}</p>
                  <p className="font-bold tabular-nums text-ink-primary">
                    {formatINR(totalInterest)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {errorMessage && (
            <p className="rounded-xl bg-status-dangerBg px-3 py-2 text-xs font-medium text-status-danger">
              {errorMessage}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => navigate('/loans')}
              className="flex min-h-[50px] items-center justify-center rounded-xl border border-surface-border bg-white text-sm font-semibold text-ink-primary"
            >
              <BilingualText i18nKey="common.cancel" compact />
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending || updateMutation.isPending}
              className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-brand text-sm font-semibold text-white active:bg-brand-dark disabled:opacity-60"
            >
              <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
              <BilingualText
                i18nKey={
                  createMutation.isPending || updateMutation.isPending
                    ? 'common.saving'
                    : 'common.save'
                }
                secondaryClassName="text-white/90"
                compact
              />
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
