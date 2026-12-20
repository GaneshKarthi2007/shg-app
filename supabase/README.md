# Supabase Setup & RLS Verification

## 1. Create a Free Supabase Project
1. Sign in at [supabase.com](https://supabase.com) and create a project in the **Mumbai (`ap-south-1`)** region.
2. Copy the **Project URL** and **anon public key** from **Settings → API**.
3. Create `.env` in the project root (copy from `.env.example`):
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
   ```

## 2. Run Migrations
Run these SQL files in order inside the **Supabase SQL Editor** (or via `supabase db push` if using Supabase CLI):
1. `migrations/001_initial_schema.sql` — tables, constraints, indexes, and loan auto-close trigger.
2. `migrations/002_rls_policies.sql` — enables RLS on every table, helper functions, onboarding RPC (`create_group_with_admin`), and strict `group_id` + `admin`/`member` policies.
3. `migrations/003_seed.sql` — idempotent sample data (1 group, 7 members, 3 meetings, savings, loans, repayments).

## 3. Attach Test Users (Admin & Member)
1. In **Authentication → Users**, create two users (e.g., `treasurer@example.com` and `member@example.com`) and copy their UUIDs.
2. Run in the SQL Editor:
   ```sql
   INSERT INTO public.profiles (user_id, group_id, role, full_name)
   VALUES
     ('<TREASURER_UUID>', '11111111-1111-4111-8111-111111111111', 'admin', 'Meenakshi Sundaram'),
     ('<MEMBER_UUID>', '11111111-1111-4111-8111-111111111111', 'member', 'Selvi Murugan')
   ON CONFLICT (user_id) DO NOTHING;
   ```
   *(New users who sign up from the app without a profile row can also create a fresh group via the "Create Group" onboarding form, which calls `create_group_with_admin`.)*

## 4. Verify RLS Rules
Sign in as `member@example.com`:
- `SELECT` on members, savings, loans, loan_repayments, meetings, attendance succeeds (scoped to group `11111111-...`).
- `INSERT` / `UPDATE` / `DELETE` on any table is **rejected** with `new row violates row-level security policy`.
- Sign in as a user in a different group: rows from group `11111111-...` are invisible.

