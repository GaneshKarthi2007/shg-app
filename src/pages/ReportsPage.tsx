import { useState } from 'react';
import {
  BookOpen,
  Building2,
  CalendarRange,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Landmark,
  ReceiptText,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BilingualText } from '../components/ui/BilingualText';
import { Card, ErrorState, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import {
  exportBankLinkageExcel,
  exportBankLinkagePDF,
  exportLoanRegisterExcel,
  exportLoanRegisterPDF,
  exportMemberPassbookExcel,
  exportMemberPassbookPDF,
  exportMonthlyStatementExcel,
  exportMonthlyStatementPDF,
  type ReportFilter,
} from '../features/reports/exporters';
import { useGroupDataset } from '../features/reports/hooks';

type Preset = 'month' | 'quarter' | 'year' | 'all';

function getPresetRange(preset: Preset): { fromDate: string; toDate: string } {
  const now = new Date();
  const toDate = now.toISOString().slice(0, 10);
  if (preset === 'all') return { fromDate: '', toDate: '' };
  const from = new Date(now);
  if (preset === 'month') {
    from.setDate(1);
  } else if (preset === 'quarter') {
    from.setMonth(from.getMonth() - 3);
  } else {
    from.setFullYear(from.getFullYear() - 1);
  }
  return { fromDate: from.toISOString().slice(0, 10), toDate };
}

export function ReportsPage() {
  const { i18n, t } = useTranslation();
  const { group } = useAuth();
  const isTamil = i18n.language !== 'en';
  const { data: dataset, isLoading, isError, refetch } = useGroupDataset();

  const [preset, setPreset] = useState<Preset>('quarter');
  const [fromDate, setFromDate] = useState<string>(() => getPresetRange('quarter').fromDate);
  const [toDate, setToDate] = useState<string>(() => getPresetRange('quarter').toDate);
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const applyPreset = (next: Preset) => {
    setPreset(next);
    const range = getPresetRange(next);
    setFromDate(range.fromDate);
    setToDate(range.toDate);
  };

  const effectiveMemberId = selectedMemberId || dataset?.members[0]?.id || '';

  const runExport = async (
    key: string,
    fn: (filter: ReportFilter) => Promise<void>,
  ) => {
    setFeedback(null);
    setBusyKey(key);
    try {
      await fn({ fromDate, toDate, memberId: effectiveMemberId });
      setFeedback({ kind: 'ok', text: t('reports.exportSuccess') });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : t('common.error'),
      });
    } finally {
      setBusyKey(null);
    }
  };

  if (isLoading) return <LoadingState />;
  if (isError || !dataset) return <ErrorState onRetry={() => void refetch()} />;

  const presets: { id: Preset; labelKey: string }[] = [
    { id: 'month', labelKey: 'reports.presetMonth' },
    { id: 'quarter', labelKey: 'reports.presetQuarter' },
    { id: 'year', labelKey: 'reports.presetYear' },
    { id: 'all', labelKey: 'reports.presetAll' },
  ];

  const reportCards = [
    {
      id: 'passbook',
      titleKey: 'reports.passbookTitle',
      descKey: 'reports.passbookDesc',
      Icon: BookOpen,
      needsMember: true,
      onPdf: () => exportMemberPassbookPDF(dataset, group, { fromDate, toDate, memberId: effectiveMemberId }),
      onExcel: () => exportMemberPassbookExcel(dataset, group, { fromDate, toDate, memberId: effectiveMemberId }),
    },
    {
      id: 'statement',
      titleKey: 'reports.statementTitle',
      descKey: 'reports.statementDesc',
      Icon: ReceiptText,
      needsMember: false,
      onPdf: () => exportMonthlyStatementPDF(dataset, group, { fromDate, toDate }),
      onExcel: () => exportMonthlyStatementExcel(dataset, group, { fromDate, toDate }),
    },
    {
      id: 'loans',
      titleKey: 'reports.loanRegisterTitle',
      descKey: 'reports.loanRegisterDesc',
      Icon: Landmark,
      needsMember: false,
      onPdf: () => exportLoanRegisterPDF(dataset, group, { fromDate, toDate }),
      onExcel: () => exportLoanRegisterExcel(dataset, group, { fromDate, toDate }),
    },
    {
      id: 'bank',
      titleKey: 'reports.bankLinkageTitle',
      descKey: 'reports.bankLinkageDesc',
      Icon: Building2,
      needsMember: false,
      onPdf: () => exportBankLinkagePDF(dataset, group, { fromDate, toDate }),
      onExcel: () => exportBankLinkageExcel(dataset, group, { fromDate, toDate }),
    },
  ];

  return (
    <div className="space-y-4">
      <BilingualText
        as="h1"
        i18nKey="reports.title"
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />

      {/* Period selector */}
      <Card className="space-y-3">
        <div className="flex items-center gap-2 text-brand">
          <CalendarRange className="h-4 w-4" aria-hidden="true" />
          <BilingualText
            i18nKey="reports.periodTitle"
            primaryClassName="text-sm font-bold text-ink-primary"
          />
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {presets.map((p) => {
            const active = preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`min-h-[42px] rounded-xl border px-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-brand bg-brand text-white'
                    : 'border-surface-border bg-surface-muted text-ink-primary'
                }`}
              >
                {t(p.labelKey)}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <BilingualText
              i18nKey="reports.fromDate"
              primaryClassName="text-xs font-semibold text-ink-secondary"
              secondaryClassName="text-[10px]"
            />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-surface-border bg-white px-2.5 text-sm text-ink-primary"
            />
          </label>
          <label className="block space-y-1">
            <BilingualText
              i18nKey="reports.toDate"
              primaryClassName="text-xs font-semibold text-ink-secondary"
              secondaryClassName="text-[10px]"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-surface-border bg-white px-2.5 text-sm text-ink-primary"
            />
          </label>
        </div>

        <p className="rounded-xl bg-surface-muted px-3 py-2 text-[11px] text-ink-secondary">
          {t('reports.pdfNote')}
        </p>
      </Card>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
            feedback.kind === 'ok'
              ? 'bg-status-successBg text-status-success'
              : 'bg-status-dangerBg text-status-danger'
          }`}
        >
          {feedback.kind === 'ok' && (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Report Export Cards */}
      <div className="space-y-3">
        {reportCards.map(({ id, titleKey, descKey, Icon, needsMember, onPdf, onExcel }) => (
          <Card key={id} className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-light text-brand">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <BilingualText
                  i18nKey={titleKey}
                  primaryClassName="text-sm font-bold text-ink-primary"
                />
                <BilingualText
                  i18nKey={descKey}
                  className="mt-0.5"
                  primaryClassName="text-xs text-ink-secondary leading-snug"
                />
              </div>
            </div>

            {needsMember && (
              <label className="block space-y-1">
                <BilingualText
                  i18nKey="reports.selectMember"
                  primaryClassName="text-xs font-semibold text-ink-secondary"
                />
                <select
                  value={effectiveMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-surface-border bg-white px-3 text-sm text-ink-primary"
                >
                  {dataset.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {isTamil ? `${m.name_ta} (${m.name_en})` : m.name_en}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busyKey !== null || (needsMember && !effectiveMemberId)}
                onClick={() => void runExport(`${id}-pdf`, () => onPdf())}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white active:bg-brand-dark disabled:opacity-60"
              >
                <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {busyKey === `${id}-pdf` ? t('reports.generating') : t('reports.exportPdf')}
                </span>
              </button>

              <button
                type="button"
                disabled={busyKey !== null || (needsMember && !effectiveMemberId)}
                onClick={() => void runExport(`${id}-xlsx`, () => onExcel())}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-brand bg-white px-3 py-2 text-xs font-semibold text-brand active:bg-brand-light disabled:opacity-60"
              >
                <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {busyKey === `${id}-xlsx` ? t('reports.generating') : t('reports.exportExcel')}
                </span>
              </button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
