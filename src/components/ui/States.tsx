import type { ReactNode } from 'react';
import { AlertCircle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import { BilingualText } from './BilingualText';

export function Card({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-surface-border bg-surface-card p-4 shadow-card ${className}`}
    >
      {children}
    </div>
  );
}

export function LoadingState({ messageKey = 'common.loading' }: { messageKey?: string }) {
  return (
    <Card className="flex flex-col items-center justify-center gap-3 py-10 text-center">
      <Loader2 className="h-7 w-7 animate-spin text-brand" aria-hidden="true" />
      <BilingualText
        i18nKey={messageKey}
        primaryClassName="text-sm font-medium text-ink-primary"
      />
    </Card>
  );
}

export function EmptyState({
  messageKey = 'common.empty',
  action,
}: {
  messageKey?: string;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center gap-3 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-muted text-ink-secondary">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </div>
      <BilingualText
        i18nKey={messageKey}
        primaryClassName="text-sm font-medium text-ink-primary"
      />
      {action}
    </Card>
  );
}

export function ErrorState({
  messageKey = 'common.error',
  onRetry,
}: {
  messageKey?: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="flex flex-col items-center justify-center gap-3 border-status-danger/30 bg-status-dangerBg/50 py-8 text-center">
      <AlertCircle className="h-7 w-7 text-status-danger" aria-hidden="true" />
      <BilingualText
        i18nKey={messageKey}
        primaryClassName="text-sm font-medium text-status-danger"
      />
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-touch items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <BilingualText
            i18nKey="common.retry"
            secondaryClassName="text-white/90"
            compact
          />
        </button>
      )}
    </Card>
  );
}

