import { useMemo, useState } from 'react';
import { ChevronRight, Plus, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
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
  const { isPrimaryAdmin: isAdmin } = useAuth();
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
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <BilingualText
          as="h1"
          i18nKey="members.title"
          primaryClassName="text-xl font-bold text-ink-primary"
          secondaryClassName="text-xs"
        />

        {isAdmin && (
          <Link
            to="/members/new"
            className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full bg-brand px-3.5 text-xs font-bold text-white shadow-sm active:bg-brand-dark"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('members.addMember')}</span>
          </Link>
        )}
      </div>

      {/* Compact search input */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-secondary"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('members.searchPlaceholder')}
          className="min-h-[44px] w-full rounded-2xl border border-surface-border bg-surface-card pl-10 pr-10 text-sm text-ink-primary shadow-card placeholder:text-ink-muted"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={t('common.clearSearch')}
            className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-ink-secondary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Compact filter chips */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {chips.map((chip) => {
          const active = filter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                active
                  ? 'border-brand bg-brand text-white'
                  : 'border-surface-border bg-surface-card text-ink-primary'
              }`}
            >
              <span>{t(chip.labelKey)}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none ${
                  active ? 'bg-white/20 text-white' : 'bg-surface-muted text-ink-secondary'
                }`}
              >
                {chip.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact Member List */}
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
                className="inline-flex min-h-touch items-center gap-2 rounded-2xl bg-brand px-4 py-2 text-sm font-semibold text-white"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t('members.addMember')}</span>
              </Link>
            ) : undefined
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState messageKey="members.noMatches" />
      ) : (
        <div className="divide-y divide-surface-border overflow-hidden rounded-3xl border border-surface-border bg-surface-card shadow-card">
          {filtered.map((member) => {
            const primaryName = isTamil ? member.name_ta : member.name_en;
            const metaParts: string[] = [];
            if (member.index_page) metaParts.push(`${t('members.idxShort')} ${member.index_page}`);
            if (member.ledger_page) metaParts.push(`${t('members.ledShort')} ${member.ledger_page}`);
            if (member.family_code) metaParts.push(member.family_code);
            if (member.phone) metaParts.push(member.phone);

            return (
              <Link
                key={member.id}
                to={`/members/${member.id}`}
                className="flex min-h-[56px] items-center gap-2.5 px-3 py-2 transition-colors active:bg-surface-muted"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-light text-[11px] font-bold tabular-nums text-brand-dark">
                  {member.member_no ? `#${member.member_no}` : getInitials(member.name_en)}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold leading-tight text-ink-primary">
                    {primaryName}
                  </p>
                  {metaParts.length > 0 && (
                    <p className="mt-0.5 truncate text-[10px] font-medium text-ink-muted">
                      {metaParts.join(' · ')}
                    </p>
                  )}
                </div>

                <div className="shrink-0 text-right">
                  <p className="text-xs font-bold tabular-nums text-brand dark:text-brand-dark">
                    {formatINR(member.totalSavings)}
                  </p>
                  {member.hasLoanDue && (
                    <p className="text-[10px] font-semibold tabular-nums text-status-warn">
                      {formatINR(member.activeLoanBalance)}
                    </p>
                  )}
                </div>

                <ChevronRight
                  className="h-4 w-4 shrink-0 text-ink-muted"
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>
      )}

      {!isLoading && !isError && members.length > 0 && (
        <p className="text-center text-[11px] font-medium tabular-nums text-ink-muted">
          {filtered.length} / {members.length}
        </p>
      )}
    </div>
  );
}
