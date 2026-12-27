import {
  DEMO_GROUP_ID,
  INITIAL_DEMO_MEETINGS,
  INITIAL_DEMO_MEMBERS,
  INITIAL_DEMO_SAVINGS,
} from '../../lib/demoData';
import { supabase } from '../../lib/supabase';
import type { Meeting, Member, SavingsEntry } from '../../types/database';
import type { BulkSavingsRow } from './bulkLogic';
import { upsertSavingsEntries, type SavingsInputRow } from './upsertLogic';

const DEMO_MEETINGS_KEY = 'shg_demo_meetings_v1';
const DEMO_SAVINGS_KEY = 'shg_demo_savings_v1';
const DEMO_MEMBERS_KEY = 'shg_demo_members_v1';

export interface SavingsSheetData {
  meeting: Meeting | null;
  meetings: Meeting[];
  members: Member[];
  entries: SavingsEntry[];
}

export interface SaveMeetingSavingsResult {
  meetingId: string;
  meetingDate: string;
  savedCount: number;
  removedCount: number;
  meetingTotal: number;
}

function loadDemoList<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as T[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return fallback;
}

function saveDemoList<T>(key: string, value: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage write errors
  }
}

export async function fetchSavingsSheet(
  meetingDate: string,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<SavingsSheetData> {
  if (isDemoMode) {
    const meetings = loadDemoList(DEMO_MEETINGS_KEY, INITIAL_DEMO_MEETINGS).sort((a, b) =>
      b.meeting_date.localeCompare(a.meeting_date),
    );
    const members = loadDemoList(DEMO_MEMBERS_KEY, INITIAL_DEMO_MEMBERS).filter(
      (m) => m.status === 'active',
    );
    const allSavings = loadDemoList(DEMO_SAVINGS_KEY, INITIAL_DEMO_SAVINGS);
    const meeting = meetings.find((m) => m.meeting_date === meetingDate) ?? null;
    const entries = meeting
      ? allSavings.filter((s) => s.meeting_id === meeting.id)
      : [];
    return { meeting, meetings, members, entries };
  }

  if (!supabase || !groupId) {
    return { meeting: null, meetings: [], members: [], entries: [] };
  }

  const [meetingsRes, membersRes] = await Promise.all([
    supabase
      .from('meetings')
      .select('id, group_id, meeting_date, venue, minutes')
      .eq('group_id', groupId)
      .order('meeting_date', { ascending: false }),
    supabase
      .from('members')
      .select('*')
      .eq('group_id', groupId)
      .eq('status', 'active')
      .order('name_en', { ascending: true }),
  ]);

  if (meetingsRes.error) throw new Error(meetingsRes.error.message);
  if (membersRes.error) throw new Error(membersRes.error.message);

  const meetings = (meetingsRes.data ?? []) as Meeting[];
  const members = (membersRes.data ?? []) as Member[];
  const meeting = meetings.find((m) => m.meeting_date === meetingDate) ?? null;

  let entries: SavingsEntry[] = [];
  if (meeting) {
    const entriesRes = await supabase
      .from('savings')
      .select('id, group_id, member_id, meeting_id, amount, paid_on')
      .eq('group_id', groupId)
      .eq('meeting_id', meeting.id);
    if (entriesRes.error) throw new Error(entriesRes.error.message);
    entries = (entriesRes.data ?? []) as SavingsEntry[];
  }

  return { meeting, meetings, members, entries };
}

export async function saveMeetingSavings(
  meetingDate: string,
  venue: string,
  rows: SavingsInputRow[],
  groupId: string | null,
  isDemoMode: boolean,
): Promise<SaveMeetingSavingsResult> {
  if (isDemoMode) {
    const effectiveGroupId = groupId ?? DEMO_GROUP_ID;
    const meetings = loadDemoList(DEMO_MEETINGS_KEY, INITIAL_DEMO_MEETINGS);
    let meeting = meetings.find((m) => m.meeting_date === meetingDate);
    if (!meeting) {
      meeting = {
        id: `demo-meeting-${meetingDate}`,
        group_id: effectiveGroupId,
        meeting_date: meetingDate,
        venue: venue.trim(),
        minutes: '',
      };
      saveDemoList(DEMO_MEETINGS_KEY, [meeting, ...meetings]);
    }

    const existing = loadDemoList(DEMO_SAVINGS_KEY, INITIAL_DEMO_SAVINGS);
    const result = upsertSavingsEntries(
      existing,
      effectiveGroupId,
      meeting.id,
      meetingDate,
      rows,
    );
    saveDemoList(DEMO_SAVINGS_KEY, result.entries);

    return {
      meetingId: meeting.id,
      meetingDate,
      savedCount: result.insertedCount + result.updatedCount,
      removedCount: result.removedCount,
      meetingTotal: result.meetingTotal,
    };
  }

  if (!supabase || !groupId) {
    throw new Error('Not connected to a group');
  }

  // Prefer atomic transactional RPC from 004_backend_logic.sql
  const rpcRes = await supabase.rpc('upsert_meeting_savings', {
    p_meeting_date: meetingDate,
    p_venue: venue.trim(),
    p_entries: rows.map((r) => ({
      member_id: r.memberId,
      paid: r.paid,
      amount: r.amount,
    })),
  });

  if (!rpcRes.error && rpcRes.data) {
    const d = rpcRes.data as {
      meeting_id: string;
      meeting_date: string;
      saved_count: number;
      removed_count: number;
      meeting_total: number;
    };
    return {
      meetingId: d.meeting_id,
      meetingDate: d.meeting_date,
      savedCount: Number(d.saved_count),
      removedCount: Number(d.removed_count),
      meetingTotal: Number(d.meeting_total),
    };
  }

  // Fallback if 004_backend_logic.sql hasn't been executed yet:
  // still uses UNIQUE (meeting_id, member_id) ON CONFLICT upsert!
  const { data: existingMeeting, error: meetFetchErr } = await supabase
    .from('meetings')
    .select('id, venue')
    .eq('group_id', groupId)
    .eq('meeting_date', meetingDate)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (meetFetchErr) throw new Error(meetFetchErr.message);

  let meetingId = existingMeeting?.id as string | undefined;
  if (!meetingId) {
    const { data: created, error: createErr } = await supabase
      .from('meetings')
      .insert({
        group_id: groupId,
        meeting_date: meetingDate,
        venue: venue.trim(),
        minutes: '',
      })
      .select('id')
      .single();
    if (createErr) throw new Error(createErr.message);
    meetingId = created.id as string;
  }

  const paidRows = rows.filter((r) => r.paid && Number(r.amount) > 0);
  const unpaidIds = rows
    .filter((r) => !r.paid || Number(r.amount) <= 0)
    .map((r) => r.memberId);

  if (paidRows.length > 0) {
    const { error: upsertErr } = await supabase.from('savings').upsert(
      paidRows.map((r) => ({
        group_id: groupId,
        member_id: r.memberId,
        meeting_id: meetingId,
        amount: Math.round(Number(r.amount) * 100) / 100,
        paid_on: meetingDate,
      })),
      { onConflict: 'meeting_id,member_id' },
    );
    if (upsertErr) throw new Error(upsertErr.message);
  }

  if (unpaidIds.length > 0) {
    const { error: delErr } = await supabase
      .from('savings')
      .delete()
      .eq('group_id', groupId)
      .eq('meeting_id', meetingId)
      .in('member_id', unpaidIds);
    if (delErr) throw new Error(delErr.message);
  }

  const meetingTotal = paidRows.reduce((sum, r) => sum + Number(r.amount), 0);
  return {
    meetingId,
    meetingDate,
    savedCount: paidRows.length,
    removedCount: unpaidIds.length,
    meetingTotal: Math.round(meetingTotal * 100) / 100,
  };
}

/**
 * Inserts/updates multiple monthly savings entries for a single member
 * (used when creating an existing member with a bulk opening savings amount).
 */
export async function saveBulkMemberSavings(
  memberId: string,
  rows: BulkSavingsRow[],
  groupId: string | null,
  isDemoMode: boolean,
): Promise<number> {
  if (rows.length === 0) return 0;

  if (isDemoMode) {
    const effectiveGroupId = groupId ?? DEMO_GROUP_ID;
    let meetings = loadDemoList(DEMO_MEETINGS_KEY, INITIAL_DEMO_MEETINGS);
    let savings = loadDemoList(DEMO_SAVINGS_KEY, INITIAL_DEMO_SAVINGS);

    for (const row of rows) {
      let meeting = meetings.find((m) => m.meeting_date === row.meetingDate);
      if (!meeting) {
        meeting = {
          id: `demo-meeting-${row.meetingDate}`,
          group_id: effectiveGroupId,
          meeting_date: row.meetingDate,
          venue: '',
          minutes: '',
        };
        meetings = [meeting, ...meetings];
      }

      const result = upsertSavingsEntries(
        savings,
        effectiveGroupId,
        meeting.id,
        row.meetingDate,
        [{ memberId, paid: true, amount: row.amount }],
      );
      savings = result.entries;
    }

    saveDemoList(DEMO_MEETINGS_KEY, meetings);
    saveDemoList(DEMO_SAVINGS_KEY, savings);
    return rows.length;
  }

  if (!supabase || !groupId) {
    throw new Error('Not connected to a group');
  }

  // Fetch existing meetings for the target dates in one query
  const targetDates = rows.map((r) => r.meetingDate);
  const { data: existingMeetings, error: meetErr } = await supabase
    .from('meetings')
    .select('id, meeting_date')
    .eq('group_id', groupId)
    .in('meeting_date', targetDates);

  if (meetErr) throw new Error(meetErr.message);

  const meetingIdByDate = new Map<string, string>();
  for (const m of existingMeetings ?? []) {
    if (!meetingIdByDate.has(m.meeting_date as string)) {
      meetingIdByDate.set(m.meeting_date as string, m.id as string);
    }
  }

  const missingDates = targetDates.filter((d) => !meetingIdByDate.has(d));
  if (missingDates.length > 0) {
    const { data: createdMeetings, error: createErr } = await supabase
      .from('meetings')
      .insert(
        missingDates.map((d) => ({
          group_id: groupId,
          meeting_date: d,
          venue: '',
          minutes: '',
        })),
      )
      .select('id, meeting_date');

    if (createErr) throw new Error(createErr.message);
    for (const m of createdMeetings ?? []) {
      meetingIdByDate.set(m.meeting_date as string, m.id as string);
    }
  }

  const upsertPayload = rows.map((row) => ({
    group_id: groupId,
    member_id: memberId,
    meeting_id: meetingIdByDate.get(row.meetingDate) as string,
    amount: Math.round(row.amount * 100) / 100,
    paid_on: row.meetingDate,
  }));

  const { error: upsertErr } = await supabase
    .from('savings')
    .upsert(upsertPayload, { onConflict: 'meeting_id,member_id' });

  if (upsertErr) throw new Error(upsertErr.message);
  return rows.length;
}

/**
 * Deletes a single mistaken savings entry by ID.
 */
export async function deleteSavingsEntry(
  entryId: string,
  groupId: string | null,
  isDemoMode: boolean,
): Promise<void> {
  if (isDemoMode) {
    const savings = loadDemoList(DEMO_SAVINGS_KEY, INITIAL_DEMO_SAVINGS);
    saveDemoList(
      DEMO_SAVINGS_KEY,
      savings.filter((s) => s.id !== entryId),
    );
    return;
  }

  if (!supabase || !groupId) {
    throw new Error('Not connected to a group');
  }

  const { error } = await supabase
    .from('savings')
    .delete()
    .eq('id', entryId)
    .eq('group_id', groupId);

  if (error) throw new Error(error.message);
}

