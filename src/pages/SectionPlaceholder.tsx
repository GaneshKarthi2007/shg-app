import { Users, Wallet, Landmark, CalendarDays, FileBarChart2 } from 'lucide-react';
import { BilingualText } from '../components/ui/BilingualText';
import { Card } from '../components/ui/States';

interface SectionPlaceholderProps {
  titleKey: string;
  descKey: string;
  icon: 'members' | 'savings' | 'loans' | 'meetings' | 'reports';
}

const ICONS = {
  members: Users,
  savings: Wallet,
  loans: Landmark,
  meetings: CalendarDays,
  reports: FileBarChart2,
};

export function SectionPlaceholder({
  titleKey,
  descKey,
  icon,
}: SectionPlaceholderProps) {
  const Icon = ICONS[icon];

  return (
    <div className="space-y-4">
      <BilingualText
        as="h1"
        i18nKey={titleKey}
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />
      <Card className="flex flex-col items-center gap-3 py-10 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-light text-brand">
          <Icon className="h-7 w-7" aria-hidden="true" />
        </div>
        <BilingualText
          i18nKey="common.comingInPhase"
          primaryClassName="text-sm font-bold text-brand-dark"
        />
        <BilingualText
          i18nKey={descKey}
          className="max-w-[300px]"
          primaryClassName="text-sm text-ink-secondary leading-relaxed"
        />
      </Card>
    </div>
  );
}

