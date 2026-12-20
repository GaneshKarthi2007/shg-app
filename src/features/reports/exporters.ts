import { saveExportFile } from '../../lib/fileDownload';
import { formatShortDate, localizeMixedText } from '../../lib/format';
import { computeLoanBalance } from '../../lib/interest';
import type { Group } from '../../types/database';
import type { GroupReportDataset } from './api';

export interface ReportFilter {
  fromDate: string;
  toDate: string;
  memberId?: string;
}

function pdfINR(amount: number): string {
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2,
  }).format(Math.round(amount * 100) / 100);
  return `Rs. ${formatted}`;
}

function inRange(date: string, fromDate: string, toDate: string): boolean {
  if (fromDate && date < fromDate) return false;
  if (toDate && date > toDate) return false;
  return true;
}

function safeFileSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shg';
}

function periodLabel(filter: ReportFilter): string {
  if (!filter.fromDate && !filter.toDate) return 'All Time';
  return `${filter.fromDate ? formatShortDate(filter.fromDate, 'en') : 'Start'} to ${
    filter.toDate ? formatShortDate(filter.toDate, 'en') : 'Today'
  }`;
}

async function savePdfDoc(doc: { output: (type: 'arraybuffer') => ArrayBuffer }, filename: string) {
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  await saveExportFile(bytes, filename, 'application/pdf');
}

async function createPdfDoc(title: string, group: Group | null, subtitle: string) {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const groupName = localizeMixedText(group?.name, 'en', 'SHG Group');
  const location = [
    localizeMixedText(group?.village, 'en'),
    localizeMixedText(group?.district, 'en'),
  ]
    .filter(Boolean)
    .join(', ');

  doc.setFillColor(15, 107, 79);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 74, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(groupName, 40, 32);
  doc.setFontSize(10);
  doc.text(`${location ? `${location}  |  ` : ''}${title}`, 40, 52);

  doc.setTextColor(23, 33, 29);
  doc.setFontSize(10);
  doc.text(subtitle, 40, 96);
  doc.setTextColor(82, 96, 89);
  doc.setFontSize(8.5);
  doc.text(`Generated: ${formatShortDate(new Date().toISOString().slice(0, 10), 'en')}`, 40, 111);

  return { doc, autoTable };
}

async function downloadWorkbook(
  filename: string,
  sheets: Array<{ name: string; rows: Array<Record<string, string | number>> }>,
) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws =
      sheet.rows.length > 0
        ? XLSX.utils.json_to_sheet(sheet.rows)
        : XLSX.utils.aoa_to_sheet([['No data for selected period']]);
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  const outBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  await saveExportFile(
    new Uint8Array(outBuffer),
    filename,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
}

// -----------------------------------------------------------------------------
// 1. Member Passbook
// -----------------------------------------------------------------------------
export async function exportMemberPassbookPDF(
  dataset: GroupReportDataset,
  group: Group | null,
  filter: ReportFilter,
) {
  const member = dataset.members.find((m) => m.id === filter.memberId);
  if (!member) throw new Error('Select a member first');

  const savings = dataset.savings
    .filter((s) => s.member_id === member.id && inRange(s.paid_on, filter.fromDate, filter.toDate))
    .sort((a, b) => a.paid_on.localeCompare(b.paid_on));
  const loans = dataset.loans.filter((l) => l.member_id === member.id);
  const loanIds = new Set(loans.map((l) => l.id));
  const reps = dataset.repayments
    .filter((r) => loanIds.has(r.loan_id) && inRange(r.paid_on, filter.fromDate, filter.toDate))
    .sort((a, b) => a.paid_on.localeCompare(b.paid_on));

  const totalSaved = savings.reduce((sum, s) => sum + Number(s.amount), 0);
  const { doc, autoTable } = await createPdfDoc(
    'Member Passbook',
    group,
    `Member: ${member.name_en}  |  Phone: ${member.phone || '-'}  |  Period: ${periodLabel(filter)}`,
  );

  doc.setFontSize(11);
  doc.setTextColor(23, 33, 29);
  doc.text(`Savings Entries (Total: ${pdfINR(totalSaved)})`, 40, 134);

  autoTable(doc, {
    startY: 142,
    head: [['Date', 'Amount']],
    body:
      savings.length > 0
        ? savings.map((s) => [s.paid_on, pdfINR(Number(s.amount))])
        : [['No savings in selected period', '-']],
    headStyles: { fillColor: [15, 107, 79] },
    styles: { fontSize: 9 },
  });

  const nextY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 220;
  doc.setFontSize(11);
  doc.text('Loans & Repayments', 40, nextY + 24);

  autoTable(doc, {
    startY: nextY + 32,
    head: [['Date', 'Type', 'Principal', 'Interest', 'Total']],
    body:
      reps.length > 0
        ? reps.map((r) => [
            r.paid_on,
            'Repayment',
            pdfINR(Number(r.principal_part)),
            pdfINR(Number(r.interest_part)),
            pdfINR(Number(r.amount)),
          ])
        : [['No repayments in selected period', '-', '-', '-', '-']],
    headStyles: { fillColor: [15, 107, 79] },
    styles: { fontSize: 9 },
  });

  await savePdfDoc(doc, `passbook-${safeFileSlug(member.name_en)}.pdf`);
}

export async function exportMemberPassbookExcel(
  dataset: GroupReportDataset,
  _group: Group | null,
  filter: ReportFilter,
) {
  const member = dataset.members.find((m) => m.id === filter.memberId);
  if (!member) throw new Error('Select a member first');

  const savings = dataset.savings
    .filter((s) => s.member_id === member.id && inRange(s.paid_on, filter.fromDate, filter.toDate))
    .sort((a, b) => a.paid_on.localeCompare(b.paid_on));
  const loans = dataset.loans.filter((l) => l.member_id === member.id);
  const loanIds = new Set(loans.map((l) => l.id));
  const reps = dataset.repayments
    .filter((r) => loanIds.has(r.loan_id) && inRange(r.paid_on, filter.fromDate, filter.toDate))
    .sort((a, b) => a.paid_on.localeCompare(b.paid_on));

  await downloadWorkbook(`passbook-${safeFileSlug(member.name_en)}.xlsx`, [
    {
      name: 'Savings',
      rows: savings.map((s) => ({
        Date: s.paid_on,
        'Name (EN)': member.name_en,
        'Name (TA)': member.name_ta,
        'Amount (INR)': Number(s.amount),
      })),
    },
    {
      name: 'Loans',
      rows: loans.map((l) => {
        const bal = computeLoanBalance(
          l.principal,
          dataset.repayments.filter((r) => r.loan_id === l.id),
        );
        return {
          'Issued On': l.issued_on,
          Principal: Number(l.principal),
          'Interest %': Number(l.interest_pct),
          'Term (Months)': l.term_months,
          'Repaid Principal': bal.repaidPrincipal,
          Balance: bal.remainingBalance,
          Status: l.status,
          Purpose: l.purpose,
        };
      }),
    },
    {
      name: 'Repayments',
      rows: reps.map((r) => ({
        Date: r.paid_on,
        'Principal Part': Number(r.principal_part),
        'Interest Part': Number(r.interest_part),
        Total: Number(r.amount),
      })),
    },
  ]);
}

// -----------------------------------------------------------------------------
// 2. Monthly Statement
// -----------------------------------------------------------------------------
export async function exportMonthlyStatementPDF(
  dataset: GroupReportDataset,
  group: Group | null,
  filter: ReportFilter,
) {
  const memberMap = new Map(dataset.members.map((m) => [m.id, m]));
  const loanMap = new Map(dataset.loans.map((l) => [l.id, l]));

  const savings = dataset.savings.filter((s) => inRange(s.paid_on, filter.fromDate, filter.toDate));
  const reps = dataset.repayments.filter((r) => inRange(r.paid_on, filter.fromDate, filter.toDate));
  const issuedLoans = dataset.loans.filter(
    (l) => l.status !== 'requested' && inRange(l.issued_on, filter.fromDate, filter.toDate),
  );

  const totalSavings = savings.reduce((s, x) => s + Number(x.amount), 0);
  const totalRepaid = reps.reduce((s, x) => s + Number(x.amount), 0);
  const totalDisbursed = issuedLoans.reduce((s, x) => s + Number(x.principal), 0);

  const { doc, autoTable } = await createPdfDoc(
    'Monthly Statement',
    group,
    `Period: ${periodLabel(filter)}`,
  );

  autoTable(doc, {
    startY: 128,
    head: [['Summary Metric', 'Amount']],
    body: [
      ['Savings Collected', pdfINR(totalSavings)],
      ['Loan Repayments Received', pdfINR(totalRepaid)],
      ['Loans Disbursed', pdfINR(totalDisbursed)],
      ['Net Cash Flow (In - Out)', pdfINR(totalSavings + totalRepaid - totalDisbursed)],
    ],
    headStyles: { fillColor: [15, 107, 79] },
    styles: { fontSize: 9.5 },
  });

  const rows: string[][] = [
    ...savings.map((s) => [
      s.paid_on,
      'Saving',
      memberMap.get(s.member_id)?.name_en ?? '-',
      pdfINR(Number(s.amount)),
    ]),
    ...reps.map((r) => {
      const loan = loanMap.get(r.loan_id);
      return [
        r.paid_on,
        'Repayment',
        loan ? memberMap.get(loan.member_id)?.name_en ?? '-' : '-',
        pdfINR(Number(r.amount)),
      ];
    }),
    ...issuedLoans.map((l) => [
      l.issued_on,
      'Loan Issued',
      memberMap.get(l.member_id)?.name_en ?? '-',
      `-${pdfINR(Number(l.principal))}`,
    ]),
  ].sort((a, b) => a[0].localeCompare(b[0]));

  const nextY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 240;
  autoTable(doc, {
    startY: nextY + 20,
    head: [['Date', 'Type', 'Member', 'Amount']],
    body: rows.length > 0 ? rows : [['No transactions in selected period', '-', '-', '-']],
    headStyles: { fillColor: [15, 107, 79] },
    styles: { fontSize: 8.5 },
  });

  await savePdfDoc(doc, `monthly-statement-${filter.fromDate || 'all'}.pdf`);
}

export async function exportMonthlyStatementExcel(
  dataset: GroupReportDataset,
  _group: Group | null,
  filter: ReportFilter,
) {
  const memberMap = new Map(dataset.members.map((m) => [m.id, m]));
  const loanMap = new Map(dataset.loans.map((l) => [l.id, l]));

  const savings = dataset.savings.filter((s) => inRange(s.paid_on, filter.fromDate, filter.toDate));
  const reps = dataset.repayments.filter((r) => inRange(r.paid_on, filter.fromDate, filter.toDate));
  const issuedLoans = dataset.loans.filter(
    (l) => l.status !== 'requested' && inRange(l.issued_on, filter.fromDate, filter.toDate),
  );

  await downloadWorkbook(`monthly-statement-${filter.fromDate || 'all'}.xlsx`, [
    {
      name: 'Savings',
      rows: savings.map((s) => ({
        Date: s.paid_on,
        'Member (EN)': memberMap.get(s.member_id)?.name_en ?? '-',
        'Member (TA)': memberMap.get(s.member_id)?.name_ta ?? '-',
        Amount: Number(s.amount),
      })),
    },
    {
      name: 'Repayments',
      rows: reps.map((r) => {
        const loan = loanMap.get(r.loan_id);
        const m = loan ? memberMap.get(loan.member_id) : undefined;
        return {
          Date: r.paid_on,
          'Member (EN)': m?.name_en ?? '-',
          'Principal Part': Number(r.principal_part),
          'Interest Part': Number(r.interest_part),
          Total: Number(r.amount),
        };
      }),
    },
    {
      name: 'Loans Issued',
      rows: issuedLoans.map((l) => ({
        Date: l.issued_on,
        'Member (EN)': memberMap.get(l.member_id)?.name_en ?? '-',
        Principal: Number(l.principal),
        'Interest %': Number(l.interest_pct),
        'Term (Months)': l.term_months,
        Purpose: l.purpose,
      })),
    },
  ]);
}

// -----------------------------------------------------------------------------
// 3. Loan Register
// -----------------------------------------------------------------------------
export async function exportLoanRegisterPDF(
  dataset: GroupReportDataset,
  group: Group | null,
  filter: ReportFilter,
) {
  const memberMap = new Map(dataset.members.map((m) => [m.id, m]));
  const loans = dataset.loans.filter((l) => inRange(l.issued_on, filter.fromDate, filter.toDate));

  const { doc, autoTable } = await createPdfDoc(
    'Loan Register',
    group,
    `Period: ${periodLabel(filter)}  |  Loans: ${loans.length}`,
  );

  autoTable(doc, {
    startY: 128,
    head: [['Date', 'Member', 'Principal', 'Rate', 'Repaid (P)', 'Interest Paid', 'Balance', 'Status']],
    body:
      loans.length > 0
        ? loans.map((l) => {
            const bal = computeLoanBalance(
              l.principal,
              dataset.repayments.filter((r) => r.loan_id === l.id),
            );
            return [
              l.issued_on,
              memberMap.get(l.member_id)?.name_en ?? '-',
              pdfINR(Number(l.principal)),
              `${l.interest_pct}%`,
              pdfINR(bal.repaidPrincipal),
              pdfINR(bal.repaidInterest),
              pdfINR(bal.remainingBalance),
              l.status.toUpperCase(),
            ];
          })
        : [['No loans in selected period', '-', '-', '-', '-', '-', '-', '-']],
    headStyles: { fillColor: [15, 107, 79] },
    styles: { fontSize: 8 },
  });

  await savePdfDoc(doc, `loan-register-${filter.fromDate || 'all'}.pdf`);
}

export async function exportLoanRegisterExcel(
  dataset: GroupReportDataset,
  _group: Group | null,
  filter: ReportFilter,
) {
  const memberMap = new Map(dataset.members.map((m) => [m.id, m]));
  const loans = dataset.loans.filter((l) => inRange(l.issued_on, filter.fromDate, filter.toDate));

  await downloadWorkbook(`loan-register-${filter.fromDate || 'all'}.xlsx`, [
    {
      name: 'Loan Register',
      rows: loans.map((l) => {
        const bal = computeLoanBalance(
          l.principal,
          dataset.repayments.filter((r) => r.loan_id === l.id),
        );
        return {
          'Issued On': l.issued_on,
          'Member (EN)': memberMap.get(l.member_id)?.name_en ?? '-',
          'Member (TA)': memberMap.get(l.member_id)?.name_ta ?? '-',
          Principal: Number(l.principal),
          'Interest %': Number(l.interest_pct),
          'Term (Months)': l.term_months,
          'Repaid Principal': bal.repaidPrincipal,
          'Interest Paid': bal.repaidInterest,
          Balance: bal.remainingBalance,
          Status: l.status,
          Purpose: l.purpose,
        };
      }),
    },
  ]);
}

// -----------------------------------------------------------------------------
// 4. Bank Linkage Report
// -----------------------------------------------------------------------------
export async function exportBankLinkagePDF(
  dataset: GroupReportDataset,
  group: Group | null,
  filter: ReportFilter,
) {
  const savingsByMember = new Map<string, number>();
  for (const s of dataset.savings) {
    if (!inRange(s.paid_on, filter.fromDate, filter.toDate)) continue;
    savingsByMember.set(s.member_id, (savingsByMember.get(s.member_id) ?? 0) + Number(s.amount));
  }

  const totalDisbursed = dataset.loans
    .filter((l) => l.status !== 'requested')
    .reduce((sum, l) => sum + Number(l.principal), 0);
  const totalPrincipalRepaid = dataset.repayments.reduce(
    (sum, r) => sum + Number(r.principal_part),
    0,
  );
  const totalInterestEarned = dataset.repayments.reduce(
    (sum, r) => sum + Number(r.interest_part),
    0,
  );
  const recoveryPct =
    totalDisbursed > 0 ? Math.min(100, Math.round((totalPrincipalRepaid / totalDisbursed) * 100)) : 100;

  const { doc, autoTable } = await createPdfDoc(
    'SHG Bank Linkage Report',
    group,
    `Reporting Period: ${periodLabel(filter)}`,
  );

  autoTable(doc, {
    startY: 128,
    head: [['SHG Profile & Financial Summary', 'Value']],
    body: [
      ['Group Name', localizeMixedText(group?.name, 'en', '-')],
      ['Village / District', `${localizeMixedText(group?.village, 'en', '-')} / ${localizeMixedText(group?.district, 'en', '-')}`],
      ['Total Active Members', String(dataset.activeMemberCount)],
      ['Default Monthly Saving', pdfINR(Number(group?.default_saving ?? 0))],
      ['Default Annual Interest Rate', `${group?.default_interest_pct ?? 0}%`],
      ['Total Group Savings (Corpus)', pdfINR(dataset.totalSavings)],
      ['Total Internal Loans Disbursed', pdfINR(totalDisbursed)],
      ['Cumulative Principal Repaid', pdfINR(totalPrincipalRepaid)],
      ['Cumulative Interest Earned', pdfINR(totalInterestEarned)],
      ['Current Outstanding Loan Balance', pdfINR(dataset.totalLoanBalance)],
      ['Active Loans / Pending Requests', `${dataset.activeLoanCount} / ${dataset.requestedLoanCount}`],
      ['Loan Repayment Recovery %', `${recoveryPct}%`],
    ],
    headStyles: { fillColor: [15, 107, 79] },
    styles: { fontSize: 9 },
  });

  const nextY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 360;
  doc.setFontSize(11);
  doc.setTextColor(23, 33, 29);
  doc.text('Member-wise Savings & Loan Summary', 40, nextY + 24);

  autoTable(doc, {
    startY: nextY + 32,
    head: [['Member', 'Phone', 'Joined', 'ID (Last 4)', 'Savings', 'Loan Balance']],
    body: dataset.members.map((m) => {
      const loanBal = dataset.loans
        .filter((l) => l.member_id === m.id && l.status === 'active')
        .reduce((sum, l) => {
          const b = computeLoanBalance(
            l.principal,
            dataset.repayments.filter((r) => r.loan_id === l.id),
          );
          return sum + b.remainingBalance;
        }, 0);
      return [
        m.name_en,
        m.phone || '-',
        m.joined_on,
        m.id_last4 ? `XXXX-${m.id_last4}` : '-',
        pdfINR(savingsByMember.get(m.id) ?? 0),
        pdfINR(loanBal),
      ];
    }),
    headStyles: { fillColor: [15, 107, 79] },
    styles: { fontSize: 8 },
  });

  await savePdfDoc(doc, `bank-linkage-${safeFileSlug(localizeMixedText(group?.name, 'en', 'shg'))}.pdf`);
}

export async function exportBankLinkageExcel(
  dataset: GroupReportDataset,
  group: Group | null,
  filter: ReportFilter,
) {
  const totalDisbursed = dataset.loans
    .filter((l) => l.status !== 'requested')
    .reduce((sum, l) => sum + Number(l.principal), 0);
  const totalPrincipalRepaid = dataset.repayments.reduce(
    (sum, r) => sum + Number(r.principal_part),
    0,
  );
  const totalInterestEarned = dataset.repayments.reduce(
    (sum, r) => sum + Number(r.interest_part),
    0,
  );

  await downloadWorkbook(
    `bank-linkage-${safeFileSlug(localizeMixedText(group?.name, 'en', 'shg'))}.xlsx`,
    [
      {
        name: 'Summary',
        rows: [
          { Metric: 'Group Name', Value: group?.name ?? '-' },
          { Metric: 'Village', Value: group?.village ?? '-' },
          { Metric: 'District', Value: group?.district ?? '-' },
          { Metric: 'Period', Value: periodLabel(filter) },
          { Metric: 'Active Members', Value: dataset.activeMemberCount },
          { Metric: 'Total Savings (INR)', Value: dataset.totalSavings },
          { Metric: 'Total Loans Disbursed (INR)', Value: totalDisbursed },
          { Metric: 'Principal Repaid (INR)', Value: totalPrincipalRepaid },
          { Metric: 'Interest Earned (INR)', Value: totalInterestEarned },
          { Metric: 'Outstanding Balance (INR)', Value: dataset.totalLoanBalance },
        ],
      },
      {
        name: 'Members',
        rows: dataset.members.map((m) => {
          const saved = dataset.savings
            .filter((s) => s.member_id === m.id && inRange(s.paid_on, filter.fromDate, filter.toDate))
            .reduce((sum, s) => sum + Number(s.amount), 0);
          const loanBal = dataset.loans
            .filter((l) => l.member_id === m.id && l.status === 'active')
            .reduce((sum, l) => {
              const b = computeLoanBalance(
                l.principal,
                dataset.repayments.filter((r) => r.loan_id === l.id),
              );
              return sum + b.remainingBalance;
            }, 0);
          return {
            'Name (EN)': m.name_en,
            'Name (TA)': m.name_ta,
            Phone: m.phone || '-',
            'Joined On': m.joined_on,
            'ID Last 4': m.id_last4 || '-',
            'Savings (INR)': saved,
            'Loan Balance (INR)': loanBal,
            Status: m.status,
          };
        }),
      },
    ],
  );
}

