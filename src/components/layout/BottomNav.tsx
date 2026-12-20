import { Home, Landmark, ReceiptText, Users, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/', labelKey: 'nav.home', Icon: Home, end: true },
  { to: '/members', labelKey: 'nav.members', Icon: Users, end: false },
  { to: '/billing', labelKey: 'nav.billing', Icon: ReceiptText, end: false },
  { to: '/savings', labelKey: 'nav.savings', Icon: Wallet, end: false },
  { to: '/loans', labelKey: 'nav.loans', Icon: Landmark, end: false },
] as const;

export function BottomNav() {
  const { i18n } = useTranslation();
  const isTamil = i18n.language !== 'en';
  const taT = i18n.getFixedT('ta');
  const enT = i18n.getFixedT('en');

  return (
    <nav
      aria-label={i18n.t('app.subtitle')}
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-surface-border bg-surface-card/95 backdrop-blur-md shadow-nav safe-bottom"
    >
      <div className="mx-auto grid w-full max-w-[480px] grid-cols-5">
        {NAV_ITEMS.map(({ to, labelKey, Icon, end }) => {
          const primaryText = isTamil ? taT(labelKey) : enT(labelKey);
          const secondaryText = isTamil ? enT(labelKey) : null;

          return (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-[62px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-center transition-colors ${
                  isActive
                    ? 'text-brand dark:text-brand-dark'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-8 w-12 items-center justify-center rounded-2xl transition-all ${
                      isActive ? 'bg-brand-light scale-105' : ''
                    }`}
                  >
                    <Icon
                      className="h-5 w-5"
                      strokeWidth={isActive ? 2.4 : 1.9}
                      aria-hidden="true"
                    />
                  </span>
                  <span
                    className={`w-full truncate text-[11px] leading-tight ${
                      isActive ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {primaryText}
                  </span>
                  {secondaryText && (
                    <span className="w-full truncate text-[10px] leading-none text-ink-muted">
                      {secondaryText}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
