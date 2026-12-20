import { describe, expect, it } from 'vitest';
import type { SavingsEntry } from '../../../types/database';
import { upsertSavingsEntries } from '../upsertLogic';

describe('savings upsert logic', () => {
  const groupId = 'g1';
  const meetingId = 'm1';

  it('inserts new entries and calculates meeting total', () => {
    const res = upsertSavingsEntries([], groupId, meetingId, '2026-12-10', [
      { memberId: 'mem-1', paid: true, amount: 500 },
      { memberId: 'mem-2', paid: true, amount: 750 },
      { memberId: 'mem-3', paid: false, amount: 500 },
    ]);

    expect(res.entries).toHaveLength(2);
    expect(res.insertedCount).toBe(2);
    expect(res.updatedCount).toBe(0);
    expect(res.removedCount).toBe(0);
    expect(res.meetingTotal).toBe(1250);
  });

  it('updates existing entries instead of duplicating when saved twice', () => {
    const initial: SavingsEntry[] = [
      {
        id: 'sav-m1-mem-1',
        group_id: groupId,
        meeting_id: meetingId,
        member_id: 'mem-1',
        amount: 500,
        paid_on: '2026-12-10',
      },
      {
        id: 'sav-m2-mem-1',
        group_id: groupId,
        meeting_id: 'm2',
        member_id: 'mem-1',
        amount: 500,
        paid_on: '2026-11-10',
      },
    ];

    const res = upsertSavingsEntries(initial, groupId, meetingId, '2026-12-10', [
      { memberId: 'mem-1', paid: true, amount: 1000 },
      { memberId: 'mem-2', paid: true, amount: 500 },
    ]);

    // Total entries: 1 updated (m1/mem-1) + 1 untouched (m2/mem-1) + 1 inserted (m1/mem-2)
    expect(res.entries).toHaveLength(3);
    expect(res.updatedCount).toBe(1);
    expect(res.insertedCount).toBe(1);
    expect(res.meetingTotal).toBe(1500);

    const updatedRow = res.entries.find(
      (e) => e.meeting_id === meetingId && e.member_id === 'mem-1',
    );
    expect(updatedRow?.amount).toBe(1000);
    expect(updatedRow?.id).toBe('sav-m1-mem-1');
  });

  it('removes an existing entry when member is unchecked or set to 0', () => {
    const initial: SavingsEntry[] = [
      {
        id: 'sav-m1-mem-1',
        group_id: groupId,
        meeting_id: meetingId,
        member_id: 'mem-1',
        amount: 500,
        paid_on: '2026-12-10',
      },
      {
        id: 'sav-m1-mem-2',
        group_id: groupId,
        meeting_id: meetingId,
        member_id: 'mem-2',
        amount: 500,
        paid_on: '2026-12-10',
      },
    ];

    const res = upsertSavingsEntries(initial, groupId, meetingId, '2026-12-10', [
      { memberId: 'mem-1', paid: false, amount: 500 },
      { memberId: 'mem-2', paid: true, amount: 0 },
    ]);

    expect(res.entries).toHaveLength(0);
    expect(res.removedCount).toBe(2);
    expect(res.meetingTotal).toBe(0);
  });
});

