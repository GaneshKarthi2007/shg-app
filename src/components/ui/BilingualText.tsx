import { useTranslation } from 'react-i18next';

interface BilingualTextProps {
  i18nKey: string;
  className?: string;
  primaryClassName?: string;
  secondaryClassName?: string;
  as?: 'span' | 'div' | 'h1' | 'h2' | 'p';
  compact?: boolean;
}

/**
 * In Tamil mode (default): shows Tamil primary with English companion below.
 * In English mode: shows English ONLY with zero Tamil text.
 */
export function BilingualText({
  i18nKey,
  className = '',
  primaryClassName = '',
  secondaryClassName = '',
  as: Component = 'span',
  compact = false,
}: BilingualTextProps) {
  const { i18n } = useTranslation();
  const isTamil = i18n.language !== 'en';

  if (!isTamil) {
    const englishText = i18n.getFixedT('en')(i18nKey);
    return (
      <Component className={`inline-flex flex-col leading-tight ${className}`}>
        <span className={primaryClassName}>{englishText}</span>
      </Component>
    );
  }

  const tamilText = i18n.getFixedT('ta')(i18nKey);
  const englishText = i18n.getFixedT('en')(i18nKey);

  return (
    <Component className={`flex flex-col leading-tight ${className}`}>
      <span className={primaryClassName}>{tamilText}</span>
      <span
        className={`${compact ? 'text-[10px] mt-0.5' : 'text-[11px] mt-0.5'} font-normal text-ink-muted leading-tight ${secondaryClassName}`}
      >
        {englishText}
      </span>
    </Component>
  );
}
