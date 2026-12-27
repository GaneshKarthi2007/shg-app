import { useState } from 'react';
import { Building2, Lock, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BilingualText } from '../components/ui/BilingualText';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Card, EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import {
  useBankAccounts,
  useCreateBankAccount,
  useDeleteBankAccount,
} from '../features/billing/hooks';

export function BankAccountsPage() {
  const { t } = useTranslation();
  const { isPrimaryAdmin: isAdmin } = useAuth();
  const { data: accounts = [], isLoading, isError, refetch } = useBankAccounts();
  const createMutation = useCreateBankAccount();
  const deleteMutation = useDeleteBankAccount();

  const [showForm, setShowForm] = useState(false);
  const [accountName, setAccountName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accNumber, setAccNumber] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [upiId, setUpiId] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    if (!accountName.trim() || !bankName.trim()) {
      setErrorText(t('validation.required'));
      return;
    }
    try {
      await createMutation.mutateAsync({
        account_name: accountName,
        bank_name: bankName,
        account_number_last4: accNumber,
        ifsc,
        upi_id: upiId,
      });
      setAccountName('');
      setBankName('');
      setAccNumber('');
      setIfsc('');
      setUpiId('');
      setShowForm(false);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : t('common.error'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <BilingualText
          as="h1"
          i18nKey="bank.title"
          primaryClassName="text-xl font-bold text-ink-primary"
          secondaryClassName="text-xs"
        />
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3.5 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t('bank.addAccount')}</span>
          </button>
        )}
      </div>

      {!isAdmin && (
        <div className="flex items-center gap-2 rounded-2xl bg-status-warnBg px-3.5 py-2.5 text-xs font-semibold text-status-warn">
          <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('settings.readOnlyHint')}</span>
        </div>
      )}

      {showForm && isAdmin && (
        <Card className="rounded-3xl">
          <form onSubmit={(e) => void handleAdd(e)} className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-ink-primary">{t('bank.bankName')}</span>
              <input
                type="text"
                placeholder={t('bank.bankNamePlaceholder')}
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm text-ink-primary"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-ink-primary">{t('bank.accountHolder')}</span>
              <input
                type="text"
                placeholder={t('bank.accountHolderPlaceholder')}
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm text-ink-primary"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-ink-secondary">{t('bank.accountNumber')}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="4321"
                  value={accNumber}
                  onChange={(e) => setAccNumber(e.target.value.replace(/[^0-9]/g, ''))}
                  className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm tabular-nums text-ink-primary"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-ink-secondary">{t('bank.ifsc')}</span>
                <input
                  type="text"
                  placeholder="SBIN0001234"
                  value={ifsc}
                  onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                  className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm text-ink-primary"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-ink-secondary">{t('bank.upiId')}</span>
              <input
                type="text"
                placeholder="shg@upi"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="min-h-[46px] w-full rounded-2xl border border-surface-border bg-surface-card px-3 text-sm text-ink-primary"
              />
            </label>

            {errorText && (
              <p className="rounded-xl bg-status-dangerBg px-3 py-2 text-xs font-medium text-status-danger">
                {errorText}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="min-h-[46px] rounded-xl border border-surface-border bg-surface-card text-sm font-semibold text-ink-primary"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="min-h-[46px] rounded-xl bg-brand text-sm font-bold text-white disabled:opacity-60"
              >
                {createMutation.isPending ? t('common.saving') : t('common.save')}
              </button>
            </div>
          </form>
        </Card>
      )}

      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : accounts.length === 0 ? (
        <EmptyState messageKey="bank.empty" />
      ) : (
        <div className="space-y-3">
          {accounts.map((acc) => (
            <Card key={acc.id} className="flex items-start justify-between gap-3 rounded-3xl">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-light text-brand dark:text-brand-dark">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate text-sm font-bold text-ink-primary">{acc.bank_name}</p>
                  <p className="truncate text-xs text-ink-secondary">{acc.account_name}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] text-ink-muted">
                    {acc.account_number_last4 && (
                      <span className="rounded-full bg-surface-muted px-2 py-0.5 tabular-nums">
                        ••{acc.account_number_last4.slice(-4)}
                      </span>
                    )}
                    {acc.ifsc && (
                      <span className="rounded-full bg-surface-muted px-2 py-0.5">{acc.ifsc}</span>
                    )}
                    {acc.upi_id && (
                      <span className="rounded-full bg-brand-light px-2 py-0.5 text-brand-dark">
                        {acc.upi_id}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  aria-label={t('common.delete')}
                  onClick={() => setDeleteId(acc.id)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-status-danger/30 bg-status-dangerBg text-status-danger"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteId)}
        titleKey="bank.deleteTitle"
        messageKey="bank.deleteMessage"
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

