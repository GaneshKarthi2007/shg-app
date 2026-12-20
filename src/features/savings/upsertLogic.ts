import type { SavingsEntry } from '../../types/database';

export interface SavingsInputRow {
  memberId: string;
  paid: boolean;
  amount: number;
}

export interface UpsertSavingsResult {
  entries: SavingsEntry[];
  updatedCount: number;
  insertedCount: number;
  removedCount: number;
  meetingTotal: number;
}

/**
 * Pure, idempotent savings upsert function.
 * Saving the same (meeting_id, member_id) twice UPDATES the existing entry
 * rather than creating a duplicate row. Unchecked rows (paid=false or amount<=0)
 * remove any existing entry for that meeting & member.
 */
export function upsertSavingsEntries(
  existing: SavingsEntry[],
  groupId: string,
  meetingId: string,
  paidOn: string,
  inputs: SavingsInputRow[],
  idFactory: (memberId: string) => string = (memberId) => `sav-${meetingId}-${memberId}`,
): UpsertSavingsResult {
  const result = [...existing];
  const indexByKey = new Map<string, number>();

  result.forEach((entry, idx) => {
    indexByKey.set(`${entry.meeting_id}::${entry.member_id}`, idx);
  });

  let updatedCount = 0;
  let insertedCount = 0;
  let removedCount = 0;
  const indicesToRemove = new Set<number>();

  for (const input of inputs) {
    const key = `${meetingId}::${input.memberId}`;
    const existingIdx = indexByKey.get(key);
    const cleanAmount = Math.round(Number(input.amount) * 100) / 100;

    if (input.paid && Number.isFinite(cleanAmount) && cleanAmount > 0) {
      if (existingIdx !== undefined) {
        result[existingIdx] = {
          ...result[existingIdx],
          amount: cleanAmount,
          paid_on: paidOn,
        };
        updatedCount += 1;
      } else {
        const nextEntry: SavingsEntry = {
          id: idFactory(input.memberId),
          group_id: groupId,
          member_id: input.memberId,
          meeting_id: meetingId,
          amount: cleanAmount,
          paid_on: paidOn,
        };
        indexByKey.set(key, result.length);
        result.push(nextEntry);
        insertedCount += 1;
      }
    } else if (existingIdx !== undefined) {
      indicesToRemove.add(existingIdx);
      removedCount += 1;
    }
  }

  const finalEntries =
    indicesToRemove.size > 0
      ? result.filter((_, idx) => !indicesToRemove.has(idx))
      : result;

  const meetingTotal = finalEntries
    .filter((entry) => entry.meeting_id === meetingId)
    .reduce((sum, entry) => sum + Number(entry.amount), 0);

  return {
    entries: finalEntries,
    updatedCount,
    insertedCount,
    removedCount,
    meetingTotal: Math.round(meetingTotal * 100) / 100,
  };
}

