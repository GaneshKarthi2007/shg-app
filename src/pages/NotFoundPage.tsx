import { Link } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { Card } from '../components/ui/States';

export function NotFoundPage() {
  return (
    <Card className="flex flex-col items-center gap-4 py-10 text-center">
      <p className="text-3xl font-bold text-brand">404</p>
      <BilingualText
        i18nKey="notFound.title"
        primaryClassName="text-base font-semibold text-ink-primary"
      />
      <Link
        to="/"
        className="inline-flex min-h-touch items-center justify-center rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white active:bg-brand-dark"
      >
        <BilingualText
          i18nKey="notFound.goHome"
          secondaryClassName="text-white/90"
          compact
        />
      </Link>
    </Card>
  );
}

