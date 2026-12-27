import { useState } from 'react';
import { BilingualText } from './BilingualText';

export type LoaderVariant = 'coin' | 'pulse' | 'dots' | 'ring' | 'bars' | 'random';

const RANDOM_VARIANTS: Array<Exclude<LoaderVariant, 'coin' | 'random'>> = [
  'pulse',
  'dots',
  'ring',
  'bars',
];

function pickRandomVariant(): Exclude<LoaderVariant, 'coin' | 'random'> {
  return RANDOM_VARIANTS[Math.floor(Math.random() * RANDOM_VARIANTS.length)];
}

/**
 * Multi-variant SHG loader integrated seamlessly into the app surface
 * (no extra border/card grid around the animation):
 * - `coin`: 3D spinning metallic GOLDEN ₹ Rupee Coin (for Billing & Loan Repayment)
 * - `pulse` / `dots` / `ring` / `bars`: general module loaders
 * - `random`: picks a random non-coin variant on mount
 */
export function ShgLoader({
  messageKey = 'common.loading',
  variant = 'random',
}: {
  messageKey?: string;
  variant?: LoaderVariant;
}) {
  const [chosen] = useState<Exclude<LoaderVariant, 'random'>>(() =>
    variant === 'random' ? pickRandomVariant() : variant,
  );

  return (
    <div
      className="flex flex-col items-center justify-center gap-3 py-10 text-center"
      role="status"
      aria-live="polite"
    >
      {chosen === 'coin' && (
        <div className="flex flex-col items-center" aria-hidden="true">
          <div className="shg-gold-coin flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#FDE68A] bg-gradient-to-br from-[#FEF08A] via-[#F59E0B] to-[#B45309] shadow-lg shadow-amber-500/35 ring-2 ring-[#92400E]/30">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#FEF3C7]/80 bg-gradient-to-tl from-[#D97706] to-[#FBBF24]">
              <span className="text-2xl font-black text-[#78350F] drop-shadow-[0_1px_0_rgba(255,255,255,0.75)]">
                ₹
              </span>
            </div>
          </div>
          <span className="shg-gold-shadow mt-2 h-2 w-12 rounded-full bg-amber-900/40 blur-[2px]" />
        </div>
      )}

      {chosen === 'pulse' && (
        <div className="relative flex h-16 w-16 items-center justify-center" aria-hidden="true">
          <span className="absolute inset-0 rounded-full border-2 border-brand/25 animate-ping" />
          <span className="absolute inset-1.5 rounded-full border-2 border-t-brand border-r-brand/40 border-b-brand/15 border-l-brand/40 animate-spin" />
          <span className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0F6B4F] to-[#0B523C] text-lg font-bold text-white shadow-md">
            ₹
          </span>
        </div>
      )}

      {chosen === 'dots' && (
        <div className="flex h-12 items-center justify-center gap-2" aria-hidden="true">
          <span className="h-3.5 w-3.5 rounded-full bg-brand animate-bounce [animation-delay:-0.3s]" />
          <span className="h-3.5 w-3.5 rounded-full bg-brand/80 animate-bounce [animation-delay:-0.15s]" />
          <span className="h-3.5 w-3.5 rounded-full bg-brand/60 animate-bounce" />
        </div>
      )}

      {chosen === 'ring' && (
        <div className="relative flex h-14 w-14 items-center justify-center" aria-hidden="true">
          <span className="absolute inset-0 rounded-full border-4 border-brand/15 border-t-brand animate-spin" />
          <span className="absolute inset-2.5 rounded-full border-4 border-brand/15 border-b-brand animate-spin [animation-direction:reverse] [animation-duration:0.8s]" />
        </div>
      )}

      {chosen === 'bars' && (
        <div className="flex h-12 items-end justify-center gap-1.5" aria-hidden="true">
          <span className="h-5 w-2 rounded-full bg-brand animate-pulse [animation-delay:-0.3s]" />
          <span className="h-9 w-2 rounded-full bg-brand/85 animate-pulse [animation-delay:-0.15s]" />
          <span className="h-11 w-2 rounded-full bg-brand animate-pulse" />
          <span className="h-7 w-2 rounded-full bg-brand/80 animate-pulse [animation-delay:0.15s]" />
          <span className="h-4 w-2 rounded-full bg-brand/60 animate-pulse [animation-delay:0.3s]" />
        </div>
      )}

      <BilingualText
        i18nKey={messageKey}
        primaryClassName="text-xs font-bold text-ink-primary"
        secondaryClassName="text-[10px]"
      />
    </div>
  );
}

/**
 * Seamless translucent overlay (NO extra floating card/border box) used during
 * Billing & Loan Repayment saves so the Golden ₹ Coin integrates directly inside the app.
 */
export function ShgLoaderOverlay({
  variant = 'random',
  messageKey = 'common.loading',
}: {
  variant?: LoaderVariant;
  messageKey?: string;
}) {
  return (
    <div className="fixed inset-0 z-[40] flex items-center justify-center bg-surface-bg/80 backdrop-blur-[2px]">
      <ShgLoader variant={variant} messageKey={messageKey} />
    </div>
  );
}
