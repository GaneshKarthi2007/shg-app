import { BilingualText } from './BilingualText';

/**
 * Unique SHG-themed animated loader:
 * Concentric pulsing unity rings around an emerald rupee emblem.
 */
export function ShgLoader({ messageKey = 'common.loading' }: { messageKey?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-10 text-center">
      <div className="relative flex h-20 w-20 items-center justify-center" aria-hidden="true">
        <span className="absolute inset-0 rounded-full border-2 border-brand/25 animate-ping" />
        <span className="absolute inset-2 rounded-full border-2 border-t-brand border-r-brand/40 border-b-brand/15 border-l-brand/40 animate-spin" />
        <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0F6B4F] to-[#0B523C] text-xl font-bold text-white shadow-lg shadow-[#0F6B4F]/25 animate-pulse">
          ₹
        </span>
      </div>

      <div className="space-y-2">
        <BilingualText
          i18nKey={messageKey}
          primaryClassName="text-sm font-bold text-ink-primary"
        />
        <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
          <span className="h-1.5 w-1.5 rounded-full bg-brand animate-bounce [animation-delay:-0.2s]" />
          <span className="h-1.5 w-1.5 rounded-full bg-brand animate-bounce [animation-delay:-0.1s]" />
          <span className="h-1.5 w-1.5 rounded-full bg-brand animate-bounce" />
        </div>
      </div>
    </div>
  );
}

