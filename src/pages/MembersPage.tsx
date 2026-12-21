import { useMemo, useState } from 'react';
import { ChevronRight, Phone, Plus, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { Card, EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import { useMembers } from '../features/members/hooks';
import { formatINR } from '../lib/format';

type FilterChip = 'all' | 'active' | 'loan_due';

function getInitials(nameEn: string): string {
  const parts = nameEn.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function MembersPage() {
  const { i18n, t } = useTranslation();
  const { isAdmin } = useAuth();
  const { data: members = [], isLoading, isError, refetch } = useMembers();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterChip>('all');

  const isTamil = i18n.language !== 'en';

  const counts = useMemo(() => {
    const active = members.filter((m) => m.status === 'active').length;
    const loanDue = members.filter((m) => m.hasLoanDue).length;
    return { all: members.length, active, loan_due: loanDue };
  }, [members]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (filter === 'active' && m.status !== 'active') return false;
      if (filter === 'loan_due' && !m.hasLoanDue) return false;
      if (!q) return true;
      return (
        m.name_ta.toLowerCase().includes(q) ||
        m.name_en.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        (m.family_code ?? '').toLowerCase().includes(q) ||
        (m.member_no ? String(m.member_no).includes(q) || `#${m.member_no}` === q : false) ||
        (m.index_page ? String(m.index_page) === q : false) ||
        (m.ledger_page ? String(m.ledger_page) === q : false)
      );
    });
  }, [members, query, filter]);

  const chips: { id: FilterChip; labelKey: string; count: number }[] = [
    { id: 'all', labelKey: 'members.filterAll', count: counts.all },
    { id: 'active', labelKey: 'members.filterActive', count: counts.active },
    { id: 'loan_due', labelKey: 'members.filterLoanDue', count: counts.loan_due },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <BilingualText
          as="h1"
          i18nKey="members.title"
          primaryClassName="text-xl font-bold text-ink-primary"
          secondaryClassName="text-xs"
        />

        {isAdmin && (
          <Link
            to="/members/new"
            className="inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-white active:bg-brand-dark"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <BilingualText
              i18nKey="members.addMember"
              primaryClassName="text-xs font-semibold text-white"
              secondaryClassName="text-[10px] text-white/90"
              compact
            />
          </Link>
        )}
      </div>

      {/* Search input */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-secondary"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('members.searchPlaceholder')}
          className="min-h-[48px] w-full rounded-2xl border border-surface-border bg-surface-card pl-11 pr-11 text-sm text-ink-primary shadow-card placeholder:text-ink-muted"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={t('common.clearSearch')}
            className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-ink-secondary active:bg-surface-muted"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Filter chips */}
      <div className="flex gap-2 overflow-x-auto pb-0.5">
        {chips.map((chip) => {
          const active = filter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? 'border-brand bg-brand text-white'
                  : 'border-surface-border bg-surface-card text-ink-primary active:bg-surface-muted'
              }`}
            >
              <BilingualText
                i18nKey={chip.labelKey}
                primaryClassName={`text-xs font-semibold ${active ? 'text-white' : 'text-ink-primary'}`}
                secondaryClassName={`text-[9px] ${active ? 'text-white/90' : 'text-ink-muted'}`}
                compact
              />
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums leading-none ${
                  active ? 'bg-white/20 text-white' : 'bg-surface-muted text-ink-secondary'
                }`}
              >
                {chip.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* List states */}
      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : members.length === 0 ? (
        <EmptyState
          messageKey="members.emptyList"
          action={
            isAdmin ? (
              <Link
                to="/members/new"
                className="inline-flex min-h-touch items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <BilingualText
                  i18nKey="members.addMember"
                  secondaryClassName="text-white/90"
                  compact
                />
              </Link>
            ) : undefined
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState messageKey="members.noMatches" />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((member) => {
            const primaryName = isTamil ? member.name_ta : member.name_en;
            const secondaryName = isTamil ? member.name_en : null;

            return (
              <Link
                key={member.id}
                to={`/members/${member.id}`}
                className="block rounded-2xl border border-surface-border bg-surface-card p-3.5 shadow-card transition-colors active:bg-surface-muted"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-full bg-brand-light text-sm font-bold text-brand-dark tabular-nums">
                    {member.member_no ? `#${member.member_no}` : getInitials(member.name_en)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink-primary">
                          {primaryName}
                        </p>
                        {secondaryName && (
                          <p className="truncate text-[11px] text-ink-muted">
                            {secondaryName}
                          </p>
                        )}
                      </div>
                      <ChevronRight
                        className="mt-1 h-5 w-5 shrink-0 text-ink-secondary"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {(member.index_page || member.ledger_page) && (
                        <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold tabular-nums text-ink-secondary">
                          {member.index_page ? `${t('members.idxShort')} ${member.index_page}` : ''}
                          {member.index_page && member.ledger_page ? ' · ' : ''}
                          {member.ledger_page ? `${t('members.ledShort')} ${member.ledger_page}` : ''}
                        </span>
                      )}

                      {member.phone && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-ink-secondary">
                          <Phone className="h-3 w-3" aria-hidden="true" />
                          {member.phone}
                        </span>
                      )}

                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          member.status === 'active'
                            ? 'bg-status-successBg text-status-success'
                            : 'bg-surface-muted text-ink-secondary'
                        }`}
                      >
                        {member.status === 'active'
                          ? t('members.statusActive')
                          : t('members.statusInactive')}
                      </span>

                      {member.family_code && (
                        <span className="rounded-full bg-brand-light px-2 py-0.5 text-[10px] font-bold tracking-wide text-brand-dark">
                          {member.family_code}
                        </span>
                      )}

                      {member.hasLoanDue && (
                        <span className="rounded-full bg-status-warnBg px-2 py-0.5 text-[10px] font-semibold text-status-warn tabular-nums">
                          {t('members.loanDueBadge')}: {formatINR(member.activeLoanBalance)}
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex items-center justify-between border-t border-surface-border/70 pt-2 text-xs">
                      <span className="text-ink-secondary">
                        {t('members.totalSaved')}
                      </span>
                      <span className="font-bold tabular-nums text-brand">
                        {formatINR(member.totalSavings)}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
      {!isLoading && !isError && members.length > 0 && (
        <Card className="bg-surface-muted/70 py-2.5 text-center text-xs font-medium text-ink-secondary tabular-nums">
          {filtered.length} / {members.length}
        </Card>
      )}
    </div>
  );
}
