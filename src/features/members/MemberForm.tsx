import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save, ShieldAlert, Wallet } from 'lucide-react';
import { useForm, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { BilingualText } from '../../components/ui/BilingualText';
import { IndianDateInput } from '../../components/ui/IndianDateInput';
import { Card } from '../../components/ui/States';
import { useAuth } from '../../contexts/AuthContext';
import { formatINR, formatShortDate } from '../../lib/format';
import { buildBulkSavingsSchedule } from '../savings/bulkLogic';
import { memberFormSchema, type MemberFormValues } from './schema';

interface MemberFormProps {
  defaultValues: MemberFormValues;
  isEdit?: boolean;
  isSubmitting: boolean;
  errorMessage: string | null;
  onSubmit: (values: MemberFormValues) => Promise<void>;
  onCancel: () => void;
}

export function MemberForm({
  defaultValues,
  isEdit = false,
  isSubmitting,
  errorMessage,
  onSubmit,
  onCancel,
}: MemberFormProps) {
  const { i18n, t } = useTranslation();
  const { group } = useAuth();
  const lang = i18n.language === 'en' ? 'en' : 'ta';
  const defaultSaving = group?.default_saving ?? 500;

  const form = useForm<MemberFormValues>({
    resolver: zodResolver(memberFormSchema) as Resolver<MemberFormValues>,
    defaultValues,
  });

  const statusValue = form.watch('status');
  const joinedOnValue = form.watch('joined_on');
  const bulkAmount = Number(form.watch('bulk_amount')) || 0;
  const bulkUptoMonth = form.watch('bulk_upto_month') ?? '';
  const bulkPreview = buildBulkSavingsSchedule(bulkAmount, defaultSaving, bulkUptoMonth);

  // Automatically set Joined Date to the 10th of the earliest bulk savings month
  useEffect(() => {
    if (!isEdit && bulkPreview.fromDate && joinedOnValue !== bulkPreview.fromDate) {
      form.setValue('joined_on', bulkPreview.fromDate, { shouldValidate: true, shouldDirty: true });
    }
  }, [isEdit, bulkPreview.fromDate, joinedOnValue, form]);

  // Automatically set Joined Date to the earliest split month when entering bulk savings
  useEffect(() => {
    if (!isEdit && bulkPreview.fromDate) {
      form.setValue('joined_on', bulkPreview.fromDate, { shouldDirty: true });
    }
  }, [isEdit, bulkPreview.fromDate, form]);

  return (
    <Card>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {/* Notebook Member ID & Pages */}
        <div className="grid grid-cols-3 gap-2.5">
          <label className="block space-y-1">
            <BilingualText
              i18nKey="members.memberNo"
              primaryClassName="text-xs font-semibold text-ink-primary"
              secondaryClassName="text-[10px]"
            />
            <input
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="1"
              {...form.register('member_no')}
              className="min-h-[46px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm font-bold tabular-nums text-ink-primary"
            />
          </label>
          <label className="block space-y-1">
            <BilingualText
              i18nKey="members.indexPage"
              primaryClassName="text-xs font-semibold text-ink-primary"
              secondaryClassName="text-[10px]"
            />
            <input
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="2"
              {...form.register('index_page')}
              className="min-h-[46px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm tabular-nums text-ink-primary"
            />
          </label>
          <label className="block space-y-1">
            <BilingualText
              i18nKey="members.ledgerPage"
              primaryClassName="text-xs font-semibold text-ink-primary"
              secondaryClassName="text-[10px]"
            />
            <input
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="150"
              {...form.register('ledger_page')}
              className="min-h-[46px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm tabular-nums text-ink-primary"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <BilingualText
            i18nKey="members.nameTa"
            primaryClassName="text-sm font-semibold text-ink-primary"
          />
          <input
            type="text"
            {...form.register('name_ta')}
            className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm text-ink-primary"
          />
          {form.formState.errors.name_ta?.message && (
            <BilingualText
              i18nKey={form.formState.errors.name_ta.message}
              primaryClassName="text-xs text-status-danger"
            />
          )}
        </label>

        <label className="block space-y-1">
          <BilingualText
            i18nKey="members.nameEn"
            primaryClassName="text-sm font-semibold text-ink-primary"
          />
          <input
            type="text"
            {...form.register('name_en')}
            className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm text-ink-primary"
          />
          {form.formState.errors.name_en?.message && (
            <BilingualText
              i18nKey={form.formState.errors.name_en.message}
              primaryClassName="text-xs text-status-danger"
            />
          )}
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <BilingualText
              i18nKey="members.phone"
              primaryClassName="text-xs font-semibold text-ink-primary"
            />
            <input
              type="tel"
              inputMode="tel"
              {...form.register('phone')}
              className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm tabular-nums text-ink-primary"
            />
            {form.formState.errors.phone?.message && (
              <BilingualText
                i18nKey={form.formState.errors.phone.message}
                primaryClassName="text-xs text-status-danger"
              />
            )}
          </label>

          <div className="block space-y-1">
            <BilingualText
              i18nKey="members.joinedOn"
              primaryClassName="text-xs font-semibold text-ink-primary"
            />
            <IndianDateInput
              value={joinedOnValue}
              snapToTenth
              onChange={(next) =>
                form.setValue('joined_on', next, { shouldValidate: true, shouldDirty: true })
              }
            />
            {form.formState.errors.joined_on?.message && (
              <BilingualText
                i18nKey={form.formState.errors.joined_on.message}
                primaryClassName="text-xs text-status-danger"
              />
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <BilingualText
            i18nKey="members.status"
            primaryClassName="text-sm font-semibold text-ink-primary"
          />
          <div className="grid grid-cols-2 gap-2.5">
            {(['active', 'inactive'] as const).map((option) => {
              const selected = statusValue === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => form.setValue('status', option, { shouldDirty: true })}
                  className={`min-h-[48px] rounded-xl border px-3 py-1.5 text-sm font-semibold transition-colors ${
                    selected
                      ? 'border-brand bg-brand-light text-brand-dark'
                      : 'border-surface-border bg-white text-ink-secondary'
                  }`}
                >
                  <BilingualText
                    i18nKey={option === 'active' ? 'members.statusActive' : 'members.statusInactive'}
                    compact
                  />
                </button>
              );
            })}
          </div>
        </div>

        <label className="block space-y-1">
          <BilingualText
            i18nKey="members.familyCode"
            primaryClassName="text-sm font-semibold text-ink-primary"
          />
          <input
            type="text"
            maxLength={20}
            placeholder={defaultValues.family_code || 'FAM01'}
            {...form.register('family_code')}
            className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm uppercase tracking-wider text-ink-primary"
          />
          <BilingualText
            i18nKey="members.familyCodeHint"
            primaryClassName="text-[11px] text-ink-muted"
            secondaryClassName="text-[10px]"
          />
        </label>

        {/* Member Bank & UPI Account Details (for direct GPay/UPI redirects) */}
        <div className="space-y-3 rounded-2xl border border-surface-border bg-surface-muted/60 p-3.5">
          <BilingualText
            i18nKey="members.bankSectionTitle"
            primaryClassName="text-sm font-bold text-ink-primary"
            secondaryClassName="text-[10px]"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-ink-secondary">{t('bank.bankName')}</span>
              <input
                type="text"
                placeholder="SBI / Indian Bank"
                {...form.register('bank_name')}
                className="min-h-[44px] w-full rounded-xl border border-surface-border bg-white px-3 text-xs text-ink-primary"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-ink-secondary">{t('bank.ifsc')}</span>
              <input
                type="text"
                placeholder="SBIN0001234"
                {...form.register('bank_ifsc')}
                className="min-h-[44px] w-full rounded-xl border border-surface-border bg-white px-3 text-xs uppercase text-ink-primary"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-ink-secondary">{t('bank.accountNumber')}</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Account No."
                {...form.register('bank_account_no')}
                className="min-h-[44px] w-full rounded-xl border border-surface-border bg-white px-3 text-xs tabular-nums text-ink-primary"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-ink-secondary">{t('bank.upiId')}</span>
              <input
                type="text"
                placeholder="name@okaxis"
                {...form.register('upi_id')}
                className="min-h-[44px] w-full rounded-xl border border-surface-border bg-white px-3 text-xs text-ink-primary"
              />
            </label>
          </div>
        </div>

        <label className="block space-y-1">
          <BilingualText
            i18nKey="members.idLast4"
            primaryClassName="text-sm font-semibold text-ink-primary"
          />
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            placeholder="4128"
            {...form.register('id_last4')}
            className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3.5 text-sm tracking-widest tabular-nums text-ink-primary"
          />
          <div className="flex items-start gap-1.5 rounded-lg bg-surface-muted px-2.5 py-2">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
            <BilingualText
              i18nKey="members.idLast4Privacy"
              primaryClassName="text-[11px] font-medium text-ink-secondary"
              secondaryClassName="text-[10px]"
            />
          </div>
          {form.formState.errors.id_last4?.message && (
            <BilingualText
              i18nKey={form.formState.errors.id_last4.message}
              primaryClassName="text-xs text-status-danger"
            />
          )}
        </label>

        {!isEdit && (
          <div className="space-y-3 rounded-2xl border border-brand-border bg-brand-light/50 p-3.5">
            <div className="flex items-center gap-2 text-brand dark:text-brand-dark">
              <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
              <BilingualText
                i18nKey="members.bulkTitle"
                primaryClassName="text-sm font-bold text-ink-primary"
                secondaryClassName="text-[10px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <BilingualText
                  i18nKey="members.bulkAmount"
                  primaryClassName="text-xs font-semibold text-ink-primary"
                  secondaryClassName="text-[10px]"
                />
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0"
                  {...form.register('bulk_amount')}
                  className="min-h-[46px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm font-bold tabular-nums text-ink-primary"
                />
              </label>

              <label className="block space-y-1">
                <BilingualText
                  i18nKey="members.bulkUptoMonth"
                  primaryClassName="text-xs font-semibold text-ink-primary"
                  secondaryClassName="text-[10px]"
                />
                <input
                  type="month"
                  {...form.register('bulk_upto_month')}
                  className="min-h-[46px] w-full rounded-xl border border-surface-border bg-white px-2.5 text-sm text-ink-primary"
                />
              </label>
            </div>

            {bulkAmount > 0 && (
              <div className="rounded-xl bg-surface-card px-3 py-2 text-xs text-ink-primary">
                {bulkPreview.rows.length > 0 ? (
                  <div className="space-y-1">
                    <p className="font-bold text-brand dark:text-brand-dark tabular-nums">
                      {bulkPreview.monthCount} {t('loans.months')} × {formatINR(defaultSaving)}
                      {bulkPreview.remainder > 0
                        ? ` (+ ${formatINR(bulkPreview.remainder)})`
                        : ''}
                    </p>
                    <p className="text-[11px] text-ink-secondary tabular-nums">
                      {bulkPreview.fromDate ? formatShortDate(bulkPreview.fromDate, lang) : ''} →{' '}
                      {bulkPreview.toDate ? formatShortDate(bulkPreview.toDate, lang) : ''} ·{' '}
                      <strong>{formatINR(bulkPreview.totalAmount)}</strong>
                    </p>
                    {bulkPreview.fromDate && (
                      <p className="text-[11px] font-semibold text-status-success tabular-nums">
                        {t('members.bulkJoinedAutoSet')}: {formatShortDate(bulkPreview.fromDate, lang)}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] font-medium text-status-warn">
                    {bulkPreview.monthCount > 120
                      ? t('members.bulkTooManyMonths')
                      : t('members.bulkInvalidHint')}
                  </p>
                )}
              </div>
            )}

            <BilingualText
              i18nKey="members.bulkHelper"
              primaryClassName="text-[11px] text-ink-muted"
              secondaryClassName="text-[10px]"
            />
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
            disabled={isSubmitting}
            onClick={onCancel}
            className="flex min-h-[50px] items-center justify-center rounded-xl border border-surface-border bg-white px-4 text-sm font-semibold text-ink-primary active:bg-surface-muted disabled:opacity-60"
          >
            <BilingualText i18nKey="common.cancel" compact />
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white active:bg-brand-dark disabled:opacity-60"
          >
            <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
            <BilingualText
              i18nKey={isSubmitting ? 'common.saving' : 'common.save'}
              secondaryClassName="text-white/90"
              compact
            />
          </button>
        </div>
      </form>
    </Card>
  );
}

