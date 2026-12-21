/**
 * Generates idempotent SQL migration supabase/migrations/009_migrate_real_ledger.sql
 * directly from the uploaded Member_Index.xlsx and Member_Loan_Ledger.xlsx files.
 *
 * Run: node scripts/generate-migration.mjs
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';

const GROUP_ID = '11111111-1111-4111-8111-111111111111';
const INDEX_PATH =
  process.argv[2] ||
  'C:/Users/acer/.gemini/antigravity/brain/814f35e8-dbeb-4269-abd8-802015de386e/.user_uploaded/media_1797819692983_6ffe6038.xlsx';
const LEDGER_PATH =
  process.argv[3] ||
  'C:/Users/acer/.gemini/antigravity/brain/814f35e8-dbeb-4269-abd8-802015de386e/.user_uploaded/media_1797818828380_02e81a78.xlsx';
const OUT_PATH = path.resolve('supabase/migrations/009_migrate_real_ledger.sql');

function detUuid(key) {
  const hash = crypto.createHash('sha1').update(`shg-real-ledger:${key}`).digest('hex');
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `5${hash.slice(13, 16)}`,
    ((parseInt(hash.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0') +
      hash.slice(18, 20),
    hash.slice(20, 32),
  ].join('-');
}

function sqlStr(v) {
  if (v === null || v === undefined) return 'NULL';
  return `'${String(v).replace(/'/g, "''")}'`;
}

function excelSerialToIso(serial) {
  if (typeof serial === 'string') {
    const trimmed = serial.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const m = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  }
  const n = Number(serial);
  if (!Number.isFinite(n)) throw new Error(`Invalid Excel date: ${serial}`);
  // Excel epoch: 1899-12-30 UTC
  const utcMs = Math.round((n - 25569) * 86400 * 1000);
  const d = new Date(utcMs);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function sanitizePhone(raw) {
  const first = String(raw || '')
    .split(',')[0]
    .replace(/[^0-9+\-\s]/g, '')
    .trim();
  if (/^[0-9+\-\s]{7,15}$/.test(first)) return first;
  return '';
}

const indexWb = XLSX.readFile(INDEX_PATH);
const ledgerWb = XLSX.readFile(LEDGER_PATH);

const indexRows = XLSX.utils.sheet_to_json(indexWb.Sheets['Member Index'], { defval: '' });
const summaryRows = XLSX.utils.sheet_to_json(ledgerWb.Sheets['Summary'], { defval: '' });
const txRows = XLSX.utils.sheet_to_json(ledgerWb.Sheets['All_Transactions'], { defval: '' });

// Build phone map from Summary (skip total row)
const phoneByNo = new Map();
for (const r of summaryRows) {
  const rawNo = r['Member No'];
  const name = String(r['Member Name'] || '').trim();
  if (!name || name.toUpperCase() === 'TOTAL') continue;
  const no = rawNo === '' || rawNo === null ? 51 : Number(rawNo);
  const phone = sanitizePhone(r['Phone']);
  if (phone) phoneByNo.set(no, phone);
}

// Parse 51 canonical members from Member Index
const members = indexRows.map((r) => {
  const memberNo = Number(r['S.No']);
  return {
    memberNo,
    id: detUuid(`member:${memberNo}`),
    nameEn: String(r['Member Name']).trim(),
    nameTa: String(r['Name (Tamil)']).trim(),
    indexPage: Number(r['Index Page']) || null,
    ledgerPage: Number(r['Ledger Page']) || null,
    phone: phoneByNo.get(memberNo) || '',
    earliestDate: null,
  };
});

if (members.length !== 51) {
  throw new Error(`Expected 51 members in Member Index, found ${members.length}`);
}

const memberByNo = new Map(members.map((m) => [m.memberNo, m]));

// Group All_Transactions by memberNo (preserving exact Excel order!)
const txByMember = new Map();
for (let i = 0; i < txRows.length; i += 1) {
  const r = txRows[i];
  const rawNo = r['Member No'];
  const memberNo = rawNo === '' || rawNo === null ? 51 : Number(rawNo);
  if (!memberByNo.has(memberNo)) {
    throw new Error(`Unknown memberNo ${memberNo} at row ${i + 2} (${r['Member Name']})`);
  }
  const entry = {
    rowIndex: i + 1,
    memberNo,
    date: excelSerialToIso(r['Date']),
    entryType: String(r['Entry Type']).trim(),
    loanAmount: Number(r['Loan Amount'] || 0),
    principalPaid: Number(r['Principal Paid'] || 0),
    interest: Number(r['Interest'] || 0),
    bookBalance: r['Balance (as written)'] === '' ? null : Number(r['Balance (as written)']),
    reviewNote: String(r['Review Note'] || '').trim(),
  };
  const arr = txByMember.get(memberNo) ?? [];
  arr.push(entry);
  txByMember.set(memberNo, arr);

  const m = memberByNo.get(memberNo);
  if (!m.earliestDate || entry.date < m.earliestDate) {
    m.earliestDate = entry.date;
  }
}

// Build contiguous loan cycles per member
const loans = [];
const disbursements = [];
const repayments = [];

let totalLoan = 0;
let totalPrincipal = 0;
let totalInterest = 0;
let totalTxAccounted = 0;

for (const m of members) {
  const list = txByMember.get(m.memberNo) ?? [];
  if (list.length === 0) continue;

  let cycleIndex = 0;
  let currentLoan = null;
  let runningBalance = 0;

  const startCycle = (tx) => {
    cycleIndex += 1;
    currentLoan = {
      id: detUuid(`loan:${m.memberNo}:${cycleIndex}`),
      memberNo: m.memberNo,
      issuedOn: tx.date,
      principal: 0,
      txCount: 0,
      status: 'active',
      purpose: cycleIndex > 1 ? `Internal Loan #${cycleIndex}` : 'Internal Loan',
    };
    loans.push(currentLoan);
  };

  for (const tx of list) {
    totalTxAccounted += 1;

    if (tx.entryType === 'Loan') {
      if (!currentLoan || runningBalance <= 0.01) {
        startCycle(tx);
        runningBalance = 0;
      }
      currentLoan.principal += tx.loanAmount;
      currentLoan.txCount += 1;
      runningBalance += tx.loanAmount;
      totalLoan += tx.loanAmount;

      disbursements.push({
        id: detUuid(`disb:${m.memberNo}:${tx.rowIndex}`),
        loanId: currentLoan.id,
        amount: tx.loanAmount,
        disbursedOn: tx.date,
        note: tx.reviewNote || (currentLoan.principal > tx.loanAmount ? 'Top-up loan' : 'Initial loan'),
      });
    } else if (tx.entryType === 'Loan + Payment') {
      if (!currentLoan || runningBalance <= 0.01) {
        startCycle(tx);
        runningBalance = 0;
      }
      currentLoan.principal += tx.loanAmount;
      currentLoan.txCount += 1;
      runningBalance += tx.loanAmount;
      totalLoan += tx.loanAmount;

      disbursements.push({
        id: detUuid(`disb:${m.memberNo}:${tx.rowIndex}`),
        loanId: currentLoan.id,
        amount: tx.loanAmount,
        disbursedOn: tx.date,
        note: tx.reviewNote || 'Top-up loan',
      });

      const amt = tx.principalPaid + tx.interest;
      if (amt > 0) {
        runningBalance -= tx.principalPaid;
        totalPrincipal += tx.principalPaid;
        totalInterest += tx.interest;
        repayments.push({
          id: detUuid(`rep:${m.memberNo}:${tx.rowIndex}`),
          loanId: currentLoan.id,
          amount: amt,
          principalPart: tx.principalPaid,
          interestPart: tx.interest,
          paidOn: tx.date,
          note: tx.reviewNote || 'Interest with top-up loan',
        });
      }
    } else if (tx.entryType === 'Interest only') {
      if (!currentLoan) throw new Error(`Interest only before loan for #${m.memberNo} row ${tx.rowIndex}`);
      currentLoan.txCount += 1;
      totalInterest += tx.interest;
      repayments.push({
        id: detUuid(`rep:${m.memberNo}:${tx.rowIndex}`),
        loanId: currentLoan.id,
        amount: tx.interest,
        principalPart: 0,
        interestPart: tx.interest,
        paidOn: tx.date,
        note: tx.reviewNote || 'Interest only',
      });
    } else if (tx.entryType === 'Payment') {
      if (!currentLoan) throw new Error(`Payment before loan for #${m.memberNo} row ${tx.rowIndex}`);
      currentLoan.txCount += 1;
      runningBalance -= tx.principalPaid;
      totalPrincipal += tx.principalPaid;
      totalInterest += tx.interest;

      const amt = tx.principalPaid + tx.interest;
      repayments.push({
        id: detUuid(`rep:${m.memberNo}:${tx.rowIndex}`),
        loanId: currentLoan.id,
        amount: amt,
        principalPart: tx.principalPaid,
        interestPart: tx.interest,
        paidOn: tx.date,
        note: tx.reviewNote || '',
      });
    } else {
      throw new Error(`Unexpected entry type: ${tx.entryType}`);
    }

    if (runningBalance <= 0.01 && currentLoan) {
      currentLoan.status = 'closed';
      runningBalance = 0;
    } else if (currentLoan) {
      currentLoan.status = 'active';
    }
  }
}

// Verify exact totals
console.log('Migration verification:', {
  members: members.length,
  txAccounted: totalTxAccounted,
  loans: loans.length,
  disbursements: disbursements.length,
  repayments: repayments.length,
  totalLoan,
  totalPrincipal,
  totalInterest,
  calcLatestBalance: totalLoan - totalPrincipal,
  activeLoans: loans.filter((l) => l.status === 'active').length,
  closedLoans: loans.filter((l) => l.status === 'closed').length,
});

// Emit compact multi-row idempotent SQL migration (fits comfortably in Supabase SQL Editor)
const lines = [];
lines.push('-- SHG Digital Register - Real Data Migration (51 Members, 756 Loan Entries)');
lines.push(`-- Totals: Loan ₹${totalLoan.toLocaleString('en-IN')} | Principal ₹${totalPrincipal.toLocaleString('en-IN')} | Interest ₹${totalInterest.toLocaleString('en-IN')}`);
lines.push('-- Idempotent (safe to re-run). Generated by scripts/generate-migration.mjs');
lines.push('BEGIN;');
lines.push(`UPDATE public.groups SET default_interest_pct = 24 WHERE id = ${sqlStr(GROUP_ID)};`);
lines.push('');
lines.push('-- 1. Upsert 51 canonical members from Member_Index.xlsx');
lines.push('DO $$');
lines.push('DECLARE');
lines.push(`  v_g uuid := ${sqlStr(GROUP_ID)};`);
lines.push('  v_id uuid;');
lines.push('  r record;');
lines.push('BEGIN');
lines.push('  FOR r IN SELECT * FROM (VALUES');
lines.push(
  members
    .map((m, idx) => {
      const joinedOn = m.earliestDate || '2023-01-10';
      const comma = idx < members.length - 1 ? ',' : '';
      return `    (${sqlStr(m.id)}::uuid, ${m.memberNo}, ${sqlStr(m.nameTa)}, ${sqlStr(m.nameEn)}, ${sqlStr(m.phone)}, ${sqlStr(joinedOn)}::date, ${m.indexPage ?? 'NULL'}, ${m.ledgerPage ?? 'NULL'})${comma}`;
    })
    .join('\n'),
);
lines.push('  ) AS t(id, member_no, name_ta, name_en, phone, joined_on, index_page, ledger_page)');
lines.push('  LOOP');
lines.push('    SELECT id INTO v_id FROM public.members');
lines.push('    WHERE group_id = v_g AND (member_no = r.member_no OR lower(trim(name_en)) = lower(r.name_en)) LIMIT 1;');
lines.push('    IF v_id IS NULL THEN');
lines.push('      INSERT INTO public.members (id, group_id, member_no, name_ta, name_en, phone, joined_on, status, index_page, ledger_page)');
lines.push("      VALUES (r.id, v_g, r.member_no, r.name_ta, r.name_en, r.phone, r.joined_on, 'active', r.index_page, r.ledger_page)");
lines.push('      ON CONFLICT (id) DO UPDATE SET member_no = EXCLUDED.member_no, name_ta = EXCLUDED.name_ta, name_en = EXCLUDED.name_en,');
lines.push("        phone = CASE WHEN EXCLUDED.phone <> '' THEN EXCLUDED.phone ELSE public.members.phone END, index_page = EXCLUDED.index_page, ledger_page = EXCLUDED.ledger_page;");
lines.push('    ELSE');
lines.push("      UPDATE public.members SET member_no = r.member_no, name_ta = r.name_ta, name_en = r.name_en, phone = CASE WHEN r.phone <> '' THEN r.phone ELSE phone END, index_page = r.index_page, ledger_page = r.ledger_page WHERE id = v_id;");
lines.push('    END IF;');
lines.push('  END LOOP;');
lines.push('END $$;');
lines.push('');
lines.push('-- 2. Loan cycles');
lines.push('INSERT INTO public.loans (id, group_id, member_id, principal, interest_pct, term_months, issued_on, status, purpose)');
lines.push('SELECT v.id::uuid, m.group_id, m.id, v.principal, 24.00, v.term_months, v.issued_on::date, v.status, v.purpose');
lines.push('FROM (VALUES');
lines.push(
  loans
    .map((l, idx) => {
      const termMonths = Math.max(1, Math.min(120, l.txCount));
      const comma = idx < loans.length - 1 ? ',' : '';
      return `  (${sqlStr(l.id)}, ${l.memberNo}, ${l.principal.toFixed(2)}, ${termMonths}, ${sqlStr(l.issuedOn)}, ${sqlStr(l.status)}, ${sqlStr(l.purpose)})${comma}`;
    })
    .join('\n'),
);
lines.push(') AS v(id, member_no, principal, term_months, issued_on, status, purpose)');
lines.push(`JOIN public.members m ON m.group_id = ${sqlStr(GROUP_ID)} AND m.member_no = v.member_no`);
lines.push('ON CONFLICT (id) DO UPDATE SET principal = EXCLUDED.principal, interest_pct = EXCLUDED.interest_pct, term_months = EXCLUDED.term_months, issued_on = EXCLUDED.issued_on, status = EXCLUDED.status, purpose = EXCLUDED.purpose;');
lines.push('');
lines.push('-- 3. Disbursements (initial loans + top-ups)');
lines.push('INSERT INTO public.loan_disbursements (id, loan_id, amount, disbursed_on, note) VALUES');
lines.push(
  disbursements
    .map((d, idx) => {
      const comma = idx < disbursements.length - 1 ? ',' : '';
      return `  (${sqlStr(d.id)}, ${sqlStr(d.loanId)}, ${d.amount.toFixed(2)}, ${sqlStr(d.disbursedOn)}, ${sqlStr(d.note)})${comma}`;
    })
    .join('\n'),
);
lines.push('ON CONFLICT (id) DO UPDATE SET amount = EXCLUDED.amount, disbursed_on = EXCLUDED.disbursed_on, note = EXCLUDED.note;');
lines.push('');
lines.push('-- 4. Repayments (book values preserved)');
lines.push('INSERT INTO public.loan_repayments (id, loan_id, amount, principal_part, interest_part, paid_on, note) VALUES');
lines.push(
  repayments
    .map((r, idx) => {
      const comma = idx < repayments.length - 1 ? ',' : '';
      return `  (${sqlStr(r.id)}, ${sqlStr(r.loanId)}, ${r.amount.toFixed(2)}, ${r.principalPart.toFixed(2)}, ${r.interestPart.toFixed(2)}, ${sqlStr(r.paidOn)}, ${sqlStr(r.note)})${comma}`;
    })
    .join('\n'),
);
lines.push('ON CONFLICT (id) DO UPDATE SET amount = EXCLUDED.amount, principal_part = EXCLUDED.principal_part, interest_part = EXCLUDED.interest_part, paid_on = EXCLUDED.paid_on, note = EXCLUDED.note;');
lines.push('');
lines.push('COMMIT;');
lines.push('');

fs.writeFileSync(OUT_PATH, lines.join('\n'), 'utf8');
console.log(`Wrote ${OUT_PATH} (${lines.length} lines).`);

