-- =============================================================================
-- SHG Digital Register - Migration 010: Replace Old Members & Set Family Codes
-- =============================================================================
-- What this does (safe & idempotent):
--   1. Upserts the exact 51 members from the updated Member Index sheet,
--      including member_no, name_ta, name_en, index_page, ledger_page, and
--      uppercase family_code (matching Billing page expectations).
--   2. Reuses existing row IDs when matched by member_no or exact name_en so
--      migrated loans, disbursements, repayments, and savings stay intact.
--   3. Deletes ALL other old/sample/duplicate members NOT in this 51-member list.
--   4. Returns the final member count + family_code summary.
--
-- Note: family_code column is added by 007_family_code_and_admin_updates.sql;
--       member_no / index_page / ledger_page by 008_member_pages_disbursements.sql.
--       Both are ensured safely below just in case.
-- =============================================================================

BEGIN;

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS family_code text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS member_no integer CHECK (member_no IS NULL OR member_no > 0),
  ADD COLUMN IF NOT EXISTS index_page integer CHECK (index_page IS NULL OR index_page > 0),
  ADD COLUMN IF NOT EXISTS ledger_page integer CHECK (ledger_page IS NULL OR ledger_page > 0);

DO $$
DECLARE
  v_g uuid := '11111111-1111-4111-8111-111111111111';
  v_id uuid;
  v_kept_ids uuid[] := ARRAY[]::uuid[];
  v_deleted integer := 0;
  r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    (1,  'S. Lingapushpam',     'S. லிங்கபுஷ்பம்',      2,   150, 'SL'),
    (2,  'S. Muthuchitra',      'S. முத்துசித்ரா',      4,   152, 'SL'),
    (3,  'M. Uchimakali',       'M. உச்சிமாளி',        6,   154, 'SL'),
    (4,  'Paimpon',             'பைம்பொன்',            8,   156, 'RB'),
    (5,  'Rancy',               'ரான்சி',             10,  158, 'RB'),
    (6,  'Paulselvi',           'பால்செல்வி',           12,  160, 'SL'),
    (7,  'Priya',               'பிரியா',              14,  162, 'SL'),
    (8,  'B. Sundari',          'B. சுந்தரி',           16,  164, 'BS'),
    (9,  'G. Vasu',             'G. வாசு',             18,  166, 'BS'),
    (10, 'mugil',               'முகில்',              20,  168, 'PANDI'),
    (11, 'P. Murugeswari 1',    'P. முருகேஸ்வரி 1',    22,  170, 'MURUGESWARI'),
    (12, 'R. Aruna',            'R. அருணா',            24,  172, ''),
    (13, 'P. Krishnammal',      'P. கிருஷ்ணம்மாள்',     26,  174, ''),
    (14, 'N. Meena',            'N. மீனா',             28,  176, 'MEENA'),
    (15, 'N. Santhiya',         'N. சந்தியா',          30,  178, 'MEENA'),
    (16, 'A.roothu',            'A.ரூத்து',            32,  180, 'MEENA'),
    (17, 'A. Anushka',          'A. அனுஷ்கா',          34,  182, 'MEENA'),
    (18, 'P. Mahalakshmi',      'P. மகாலட்சுமி',        36,  184, 'MEENA'),
    (19, 'P. Suganthi',         'P. சுகந்தி',           38,  186, 'MEENA'),
    (20, 'K. Sumathi',          'K. சுமதி',            40,  188, ''),
    (21, 'B. Madathi',          'B. மாடத்தி',           42,  190, ''),
    (22, 'P. Sankareswari',     'P. சங்கரேஸ்வரி',       44,  192, ''),
    (23, 'S. Saraswathi',       'S. சரஸ்வதி',          46,  194, 'SW'),
    (24, 'Vasumathi',           'வசுமதி',              48,  196, 'SW'),
    (25, 'Malathi',             'மாலதி',               50,  198, 'SW'),
    (26, 'R. Krishnaveni',      'R. கிருஷ்ணவேணி',       52,  200, 'VENI'),
    (27, 'R. Bharathi',         'R. பாரதி',            54,  202, 'VENI'),
    (28, 'Lingammal',           'லிங்கம்மாள்',          56,  204, 'MATHAN'),
    (29, 'S. Vasanthi',         'S. வசந்தி',           58,  206, 'MATHAN'),
    (30, 'Manju',               'மஞ்சு',               60,  208, 'MATHAN'),
    (31, 'R. Tamilarasi',       'R. தமிழரசி',          62,  210, 'SL'),
    (32, 'roshini',             'ரோஷினி',              64,  212, 'MAGESH'),
    (33, 'Yutharani',           'யூதாராணி',            66,  214, 'YUTHA'),
    (34, 'P. Azhagammal',       'ப. அழகம்மாள்',        68,  216, ''),
    (35, 'Pandiyammal',         'பாண்டியம்மாள்',        70,  218, 'PANDI'),
    (36, 'Murugeswari 2',       'முருகேஸ்வரி 2',       72,  220, 'MURUGESWARI'),
    (37, 'Maheswari',           'மகேஸ்வரி',            74,  222, 'MAGESH'),
    (38, 'Geetha',              'கீதா',                76,  224, 'GEETHA'),
    (39, 'Banumathi',           'பானுமதி',             78,  226, ''),
    (40, 'Janaki',              'ஜானகி',               80,  228, 'GEETHA'),
    (41, 'Jaya',                'ஜெயா',                82,  230, 'JAYA'),
    (42, 'Muniyasami',          'முனியசாமி',           84,  232, 'JAYA'),
    (43, 'Dharshini (Raji)',    'தர்ஷினி (ராஜி)',      86,  234, ''),
    (44, 'P. Poorani',          'P. பூரணி',            88,  236, 'SL'),
    (45, 'P. Dhanalakshmi',     'P. தனலெட்சுமி',        90,  238, ''),
    (46, 'A. Rani',             'A. ராணி',             92,  240, 'RANI'),
    (47, 'Anandaraj',           'ஆனந்தராஜ்',           94,  242, 'RANI'),
    (48, 'M. Rajeswari',        'M. ராஜேஸ்வரி',        96,  244, ''),
    (49, 'Indira (Azhwar)',     'இந்திரா (ஆழ்வார்)',    98,  246, ''),
    (50, 'M. Pavithra (Yutha)', 'M. பவித்ரா (யூதா)',   100, 248, 'YUTHA'),
    (51, 'Kavitha',             'கவிதா',               102, 250, '')
  ) AS t(member_no, name_en, name_ta, index_page, ledger_page, family_code)
  LOOP
    SELECT id INTO v_id
    FROM public.members
    WHERE group_id = v_g
      AND (
        member_no = r.member_no
        OR lower(trim(name_en)) = lower(trim(r.name_en))
      )
    ORDER BY
      (member_no = r.member_no) DESC NULLS LAST,
      (member_no IS NOT NULL) DESC,
      created_at ASC
    LIMIT 1;

    IF v_id IS NULL THEN
      INSERT INTO public.members (
        group_id, member_no, name_en, name_ta, index_page, ledger_page, family_code, joined_on, status
      )
      VALUES (
        v_g, r.member_no, trim(r.name_en), trim(r.name_ta), r.index_page, r.ledger_page, upper(trim(r.family_code)), '2023-01-10', 'active'
      )
      RETURNING id INTO v_id;
    ELSE
      UPDATE public.members
      SET
        member_no   = r.member_no,
        name_en     = trim(r.name_en),
        name_ta     = trim(r.name_ta),
        index_page  = r.index_page,
        ledger_page = r.ledger_page,
        family_code = upper(trim(r.family_code)),
        status      = 'active'
      WHERE id = v_id;
    END IF;

    v_kept_ids := array_append(v_kept_ids, v_id);
  END LOOP;

  -- Remove ALL old/sample/extra members not in the 51-member list
  DELETE FROM public.members
  WHERE group_id = v_g
    AND NOT (id = ANY(v_kept_ids));

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RAISE NOTICE 'Kept/updated % members, deleted % old members.', array_length(v_kept_ids, 1), v_deleted;
END $$;

COMMIT;

-- Verification summary
SELECT
  COUNT(*) AS total_members,
  COUNT(*) FILTER (WHERE family_code <> '') AS with_family_code,
  COUNT(DISTINCT NULLIF(family_code, '')) AS family_groups
FROM public.members
WHERE group_id = '11111111-1111-4111-8111-111111111111';

