# SHG Digital Register (`SHG App`)

A mobile-first Progressive Web App (PWA) and Android APK for **Self Help Groups (SHG)** in Tamil Nadu, India. Built with large touch targets (`>= 44px`), accessible contrast (`>= 4.5:1`), Tamil (default) & pure English language switching, Supabase Postgres + Row Level Security, offline IndexedDB syncing, and bank-ready PDF/Excel exports.

---

## Features
- **Home Dashboard (`/`)**: Live Total Savings, Loan Balance, Active Members, Next Meeting, Quick Actions, and Recent Activity feed.
- **Members (`/members`)**: Search (Tamil/English name or phone), **All / Active / Loan due** filter chips, Add/Edit Member form (`id_last4` only — never full Aadhaar), Delete with confirmation, and Member Detail **Passbook** (Savings + Loans + Repayments + Attendance).
- **Savings (`/savings`)**: Meeting date picker with recent date chips, large `48×48` paid checkboxes, editable `₹` amounts, bulk **Mark All Paid / Clear All**, sticky running total, and **idempotent upsert** (saving twice updates instead of duplicating). Works offline via IndexedDB queue.
- **Loans (`/loans`)**: **Active / Requests / Closed** tabs, repayment progress bars, New Loan form with live schedule preview, and **Record Repayment** modal with reducing-balance monthly interest split and automatic loan closure at `₹0`.
- **Reports (`/reports`)**: Period presets (`This Mo. / 3 Months / 1 Year / All Time`) + custom date range, exporting **Member Passbook**, **Monthly Statement**, **Loan Register**, and **Bank Linkage Report** as both **PDF** and **Excel (`.xlsx`)**.
- **Auth & Settings (`/login`, `/settings`)**: Supabase Email/Password sign-in, group creation onboarding, Admin vs read-only Member RBAC, Tamil/English language switch, and editable Group Settings.
- **PWA & Offline Queue**: Installable app shell cached via `vite-plugin-pwa`, IndexedDB write queue (`src/lib/offlineQueue.ts`) with auto-sync when online, and live **Offline / Pending / Syncing / Synced** header indicator.
- **Android APK (Capacitor)**: Wrapped in `android/` with `#0F6B4F` icon, splash screen, and theme. Debug APK built at `android/app/build/outputs/apk/debug/app-debug.apk`.

*(Note: Phase 6 — Meetings & Attendance UI was intentionally skipped per user request; the `meetings` and `attendance` SQL tables, RLS policies, and route placeholder remain in place if needed later.)*

---

## Tech Stack
- **Frontend**: React 19, TypeScript, Vite 7, Tailwind CSS v3.4 (`Noto Sans Tamil` + `Inter`)
- **State & Forms**: React Router, TanStack Query, `react-hook-form` + `zod`, `react-i18next`
- **Backend**: Supabase (Postgres, Auth, Row Level Security, PL/pgSQL RPCs)
- **Exports**: `jspdf` + `jspdf-autotable` (PDF), `xlsx` / SheetJS (Excel)
- **Offline & Mobile**: `vite-plugin-pwa`, `idb` (IndexedDB), Capacitor 8 (Android)
- **Testing**: Vitest

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` and enter your Supabase project URL and anon/publishable key (**never commit `.env`**):
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_OR_PUBLISHABLE_KEY
```
*(If `.env` is omitted, the app runs safely in **Demo Mode** using seeded sample data stored in `localStorage`.)*

### 3. Run Supabase SQL Migrations (in order)
Paste and execute these files in the **Supabase SQL Editor**:
1. `supabase/migrations/001_initial_schema.sql` — 8 tables, constraints, indexes, loan auto-close trigger.
2. `supabase/migrations/002_rls_policies.sql` — RLS on every table, `group_id` isolation, `admin` write / `member` read-only policies, `create_group_with_admin` RPC.
3. `supabase/migrations/003_seed.sql` — Sample **Malligai Women SHG** with 7 members, 3 meetings, savings, loans, and repayments.
4. `supabase/migrations/004_backend_logic.sql` — Atomic RPCs (`upsert_meeting_savings`, `record_loan_repayment`, `get_group_dashboard_summary`).
5. `supabase/migrations/005_assign_admin.sql` — Idempotent script to assign the configured admin user (`slganesh413@gmail.com`) to the seeded group.

See [supabase/README.md](supabase/README.md) for RLS verification steps.

### 4. Run locally
```bash
npm run dev
```

---

## Scripts
| Command | Purpose |
|---|---|
| `npm run dev` | Start Vite dev server |
| `npm run build` | Type-check (`tsc -b`) and build production + PWA bundle (`dist/`) |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest unit tests |
| `npx cap sync android` | Copy `dist/` into the Android Capacitor project |

---

## Hosting & Android APK
- **Free Web/PWA Hosting (Recommended)**: Deploy `dist/` to **Cloudflare Pages** (unlimited static bandwidth, HTTPS, auto-deploys from GitHub).
- **Android APK**: See [BUILD_APK.md](BUILD_APK.md) for debug APK builds, keystore generation, and signed release APK / AAB steps.

---

## Project Structure
```text
src/
  components/       # Layout (Header, BottomNav, AppLayout) & UI (BilingualText, States, ConfirmDialog)
  contexts/         # AuthContext (Supabase Auth + RBAC + Demo Mode), SyncContext (IndexedDB sync)
  features/
    members/        # API, hooks, schema, MemberForm
    savings/        # API, hooks, pure upsertLogic + unit tests
    loans/          # API, hooks, schema, RepaymentModal
    reports/        # Dataset API, hooks, dynamic PDF & Excel exporters
  hooks/            # useOnlineStatus
  lib/              # supabase, i18n, format, interest, offlineQueue, demoData + unit tests
  locales/          # ta.json (Tamil default), en.json (pure English)
  pages/            # Home, Members, Savings, Loans, Meetings, Reports, Settings, Login
  types/            # database.ts
supabase/
  migrations/       # 001..005 SQL files
android/            # Capacitor Android project (#0F6B4F themed)
```

---

## Security & Privacy Rules
- Row Level Security (RLS) is enabled on all 8 tables.
- Only `role = 'admin'` can insert, update, or delete records; `role = 'member'` is strictly read-only.
- **Never store full Aadhaar numbers** — `members.id_last4` accepts only 4 optional digits.
- `.env`, keystores (`*.jks`, `*.keystore`), and `android/local.properties` are gitignored.

