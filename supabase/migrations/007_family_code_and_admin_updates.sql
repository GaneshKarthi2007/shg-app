-- =============================================================================
-- SHG Digital Register - Migration 007: Family Code Support
-- =============================================================================
-- Allows grouping multiple chits/members under a shared family_code so one
-- family member can pay for all linked chits together in Billing.
-- =============================================================================

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS family_code text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_members_group_family_code
  ON public.members(group_id, family_code)
  WHERE family_code <> '';

