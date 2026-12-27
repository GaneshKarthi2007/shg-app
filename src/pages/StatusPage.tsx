import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Scale,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { Card, ErrorState, LoadingState } from '../components/ui/States';
import { useSettlements } from '../features/billing/hooks';
import { useLoans } from '../features/loans/hooks';
import { runLedgerAudit, type AuditIssueKind } from '../features/status/auditLogic';
import { formatINR, formatShortDate } from '../lib/format';

function kindBadge(kind: AuditIssueKind): { labelKey: string; cls: string } {
  switch (kind) {
    case 'interest_mismatch':
      return { labelKey: 'status.kindInterest', cls: 'bg-status-dangerBg text-status-danger' };
    case 'split_mismatch':
      return { labelKey: 'status.kindSplit', cls: 'bg-status-dangerBg text-status-danger' };
    case 'status_mismatch':
      return { labelKey: 'status.kindStatus', cls: 'bg-status-warnBg text-status-warn' };
    case 'pending_settlement':
      return { labelKey: 'status.kindPending', cls: 'bg-brand-light text-brand-dark' };
    default:
      return { labelKey: 'status.kindReview', cls: 'bg-status-warnBg text-status-warn' };
  }
}

export function StatusPage() {
  const { i18n, t } = useTranslation();
  const isTamil = i18n.language !== 'en';
  const lang = isTamil ? 'ta' : 'en';

  const { data: loans = [], isLoading: loansLoading, isError: loansError, refetch } = useLoans();
  const { data: settlements = [], isLoading: setLoading } = useSettlements();

  const issues = useMemo(
    () => runLedgerAudit(loans, settlements),
    [loans, settlements],
  );

  const mistakeCount = issues.filter((i) => i.kind !== 'pending_settlement').length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <BilingualText
          as="h1"
          i18nKey="status.title"
          primaryClassName="text-xl font-bold text-ink-primary"
          secondaryClassName="text-xs"
        />
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
            mistakeCount > 0
              ? 'bg-status-dangerBg text-status-danger'
              : 'bg-status-successBg text-status-success'
          }`}
        >
          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{issues.length}</span>
        </span>
      </div>

      {/* Live Health Summary Card */}
      <Card
        className={`flex items-center gap-3 rounded-3xl ${
          mistakeCount > 0
            ? 'border-status-warn/40 bg-status-warnBg'
            : 'border-brand-border bg-brand-light'
        }`}
      >
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
            mistakeCount > 0
              ? 'bg-status-dangerBg text-status-danger'
              : 'bg-status-successBg text-status-success'
          }`}
        >
          {mistakeCount > 0 ? (
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink-primary">
            {mistakeCount > 0
              ? t('status.foundIssues', { count: mistakeCount })
              : t('status.allClear')}
          </p>
          <p className="text-[11px] text-ink-secondary">{t('status.autoClearHint')}</p>
        </div>
      </Card>

      {loansLoading || setLoading ? (
        <LoadingState />
      ) : loansError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : issues.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 rounded-3xl py-10 text-center">
          <CheckCircle2 className="h-10 w-10 text-status-success" aria-hidden="true" />
          <p className="text-sm font-bold text-ink-primary">{t('status.allClear')}</p>
          <p className="text-xs text-ink-muted">{t('status.allClearDesc')}</p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {issues.map((issue) => {
            const badge = kindBadge(issue.kind);
            const name = isTamil ? issue.memberNameTa : issue.memberNameEn;
            const isPending = issue.kind === 'pending_settlement';

            return (
              <Card key={issue.id} className="space-y-2 rounded-3xl p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                        {t(badge.labelKey)}
                      </span>
                      {issue.memberNo && (
                        <span className="rounded-md bg-surface-muted px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-ink-secondary">
                          #{issue.memberNo}
                        </span>
                      )}
                      {issue.ledgerPage && (
                        <span className="rounded-md bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-ink-muted">
                          {t('members.ledShort')} {issue.ledgerPage}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-sm font-bold text-ink-primary">{name}</p>
                    {issue.date && (
                      <p className="text-[11px] font-medium tabular-nums text-ink-muted">
                        {t('status.locationLabel')}: {formatShortDate(issue.date, lang)}
                      </p>
                    )}
                  </div>

                  <Link
                    to={issue.fixTo}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-full bg-brand px-3 text-[11px] font-bold text-white"
                  >
                    {isPending ? <Scale className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                    <span>{t(isPending ? 'nav.settlements' : 'status.fixBtn')}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {issue.note && (
                  <p className="rounded-xl bg-surface-muted px-3 py-2 text-[11px] font-medium text-ink-primary">
                    {issue.note}
                  </p>
                )}

                {!isPending &&
                  typeof issue.expected === 'number' &&
                  typeof issue.recorded === 'number' && (
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-status-danger">
                        {t('status.recordedLabel')}: <strong>{formatINR(issue.recorded, true)}</strong>
                      </span>
                      <span className="text-status-success">
                        {t('status.expectedLabel')}: <strong>{formatINR(issue.expected, true)}</strong>
                      </span>
                    </div>
                  )}

                {isPending && typeof issue.recorded === 'number' && (
                  <p className="text-xs font-bold tabular-nums text-brand dark:text-brand-dark">
                    {formatINR(issue.recorded, true)}
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

