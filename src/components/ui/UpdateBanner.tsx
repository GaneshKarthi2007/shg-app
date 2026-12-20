import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { checkForAppUpdate, type UpdateCheckResult } from '../../lib/version';

export function UpdateBanner() {
  const { t } = useTranslation();
  const isOnline = useOnlineStatus();
  const [update, setUpdate] = useState<UpdateCheckResult | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    void checkForAppUpdate()
      .then((res) => {
        if (active && res.updateAvailable) {
          setUpdate(res);
        }
      })
      .catch(() => {
        // Silently ignore offline / unconfigured update endpoint
      });
    return () => {
      active = false;
    };
  }, [isOnline]);

  if (!update || dismissed) return null;

  const handleApplyUpdate = () => {
    if (update.apkUrl) {
      window.open(update.apkUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.reload();
    }
  };

  return (
    <div className="mx-auto mt-3 w-full max-w-[480px] px-4">
      <div className="flex items-start justify-between gap-2 rounded-2xl border border-brand-border bg-brand-light p-3 text-brand-dark shadow-card">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-bold">
            {t('version.updateAvailable')} (v{update.latestVersion})
          </p>
          {update.releaseNotes && (
            <p className="text-[11px] text-ink-secondary">{update.releaseNotes}</p>
          )}
          <button
            type="button"
            onClick={handleApplyUpdate}
            className="mt-1 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-semibold text-white active:bg-brand-dark"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {update.apkUrl ? t('version.downloadUpdate') : t('version.reloadUpdate')}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={t('common.cancel')}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-brand-dark/80 active:bg-white/50"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

