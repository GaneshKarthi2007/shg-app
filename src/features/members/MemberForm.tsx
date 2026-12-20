import { zodResolver } from '@hookform/resolvers/zod';
import { Save, ShieldAlert } from 'lucide-react';
import { useForm, type Resolver } from 'react-hook-form';
import { BilingualText } from '../../components/ui/BilingualText';
import { Card } from '../../components/ui/States';
import { memberFormSchema, type MemberFormValues } from './schema';

interface MemberFormProps {
  defaultValues: MemberFormValues;
  isSubmitting: boolean;
  errorMessage: string | null;
  onSubmit: (values: MemberFormValues) => Promise<void>;
  onCancel: () => void;
}

export function MemberForm({
  defaultValues,
  isSubmitting,
  errorMessage,
  onSubmit,
  onCancel,
}: MemberFormProps) {
  const form = useForm<MemberFormValues>({
    resolver: zodResolver(memberFormSchema) as Resolver<MemberFormValues>,
    defaultValues,
  });

  const statusValue = form.watch('status');

  return (
    <Card>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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

          <label className="block space-y-1">
            <BilingualText
              i18nKey="members.joinedOn"
              primaryClassName="text-xs font-semibold text-ink-primary"
            />
            <input
              type="date"
              {...form.register('joined_on')}
              className="min-h-[48px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm text-ink-primary"
            />
            {form.formState.errors.joined_on?.message && (
              <BilingualText
                i18nKey={form.formState.errors.joined_on.message}
                primaryClassName="text-xs text-status-danger"
              />
            )}
          </label>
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

