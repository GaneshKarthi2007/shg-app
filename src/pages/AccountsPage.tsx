import { useState } from 'react';
import { ArrowUpRight, Building2, Lock, Pencil, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { Card, ErrorState, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import { useMembers } from '../features/members/hooks';
import { formatINR } from '../lib/format';
import { openUpiPayment } from '../lib/upi';
import { BankAccountsPage } from './BankAccountsPage';

export function AccountsPage() {
  const { i18n, t } = useTranslation();
  const { isPrimaryAdmin } = useAuth();
  const { data: members = [], isLoading, isError, refetch } = useMembers();
  const [tab, setTab] = useState<'members' | 'group'>('members');
  const isTamil = i18n.language !== 'en';

  if (!isPrimaryAdmin) {
    return (
      <div className="space-y-4">
        <BilingualText
          as="h1"
          i18nKey="accounts.title"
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

  return (
    <div className="space-y-3.5">
      <BilingualText
        as="h1"
        i18nKey="accounts.title"
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />

      {/* Tabs: Member Accounts / Group Bank Accounts */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-surface-muted p-1">
        <button
          type="button"
          onClick={() => setTab('members')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
            tab === 'members' ? 'bg-surface-card text-brand shadow-sm' : 'text-ink-secondary'
          }`}
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          <span>{t('accounts.tabMembers')}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('group')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
            tab === 'group' ? 'bg-surface-card text-brand shadow-sm' : 'text-ink-secondary'
          }`}
        >
          <Building2 className="h-4 w-4" aria-hidden="true" />
          <span>{t('accounts.tabGroupBanks')}</span>
        </button>
      </div>

      {tab === 'group' ? (
        <BankAccountsPage />
      ) : isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : (
        <div className="divide-y divide-surface-border overflow-hidden rounded-3xl border border-surface-border bg-surface-card shadow-card">
          {members.map((m) => {
            const name = isTamil ? m.name_ta : m.name_en;
            const bankSummary = [m.bank_name, m.bank_account_no, m.bank_ifsc, m.upi_id]
              .filter(Boolean)
              .join(' · ');
            const suspense = Number(m.suspense_amount ?? 0);

            return (
              <div key={m.id} className="flex items-center gap-2.5 px-3.5 py-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-light text-[11px] font-bold tabular-nums text-brand-dark">
                  {m.member_no ? `#${m.member_no}` : '—'}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-ink-primary">{name}</p>
                  <p className="truncate text-[10px] text-ink-muted">
                    {bankSummary || t('accounts.noBankAdded')}
                  </p>
                  {suspense > 0 && (
                    <span className="mt-0.5 inline-block rounded-full bg-brand-light px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-brand-dark">
                      {t('suspense.balanceLabel')}: {formatINR(suspense, true)}
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {m.upi_id && (
                    <button
                      type="button"
                      onClick={() =>
                        openUpiPayment({
                          upiId: m.upi_id || '',
                          payeeName: m.name_en,
                          amount: 0,
                          note: `SHG Transfer - ${m.name_en}`,
                        })
                      }
                      aria-label={t('members.payUpiBtn')}
                      className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#1F9D55] px-2.5 text-[10px] font-bold text-white"
                    >
                      <span>UPI</span>
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                  <Link
                    to={`/members/${m.id}/edit`}
                    aria-label={t('common.edit')}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-surface-border bg-surface-muted text-ink-primary"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

