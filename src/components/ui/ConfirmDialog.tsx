import { AlertTriangle } from 'lucide-react';
import { BilingualText } from './BilingualText';

interface ConfirmDialogProps {
  open: boolean;
  titleKey: string;
  messageKey: string;
  confirmKey?: string;
  cancelKey?: string;
  isBusy?: boolean;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  titleKey,
  messageKey,
  confirmKey = 'common.confirmDelete',
  cancelKey = 'common.cancel',
  isBusy = false,
  danger = true,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[380px] rounded-2xl border border-surface-border bg-surface-card p-5 shadow-xl">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              danger
                ? 'bg-status-dangerBg text-status-danger'
                : 'bg-brand-light text-brand'
            }`}
          >
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <BilingualText
              as="h2"
              i18nKey={titleKey}
              primaryClassName="text-base font-bold text-ink-primary"
            />
            <BilingualText
              as="p"
              i18nKey={messageKey}
              primaryClassName="text-sm text-ink-secondary leading-relaxed"
            />
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="flex min-h-[48px] items-center justify-center rounded-xl border border-surface-border bg-white px-3 text-sm font-semibold text-ink-primary active:bg-surface-muted disabled:opacity-60"
          >
            <BilingualText i18nKey={cancelKey} compact />
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onConfirm}
            className={`flex min-h-[48px] items-center justify-center rounded-xl px-3 text-sm font-semibold text-white disabled:opacity-60 ${
              danger ? 'bg-status-danger' : 'bg-brand active:bg-brand-dark'
            }`}
          >
            <BilingualText
              i18nKey={isBusy ? 'common.saving' : confirmKey}
              secondaryClassName="text-white/90"
              compact
            />
          </button>
        </div>
      </div>
    </div>
  );
}

