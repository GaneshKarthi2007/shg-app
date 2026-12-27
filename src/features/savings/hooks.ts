import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { deleteSavingsEntry, fetchSavingsSheet, saveMeetingSavings } from './api';
import type { SavingsInputRow } from './upsertLogic';

export function useSavingsSheet(meetingDate: string) {
  const { group, isDemoMode, isLoading: authLoading } = useAuth();
  const groupId = group?.id ?? null;

  return useQuery({
    queryKey: ['savings-sheet', isDemoMode ? 'demo' : groupId, meetingDate],
    queryFn: () => fetchSavingsSheet(meetingDate, groupId, isDemoMode),
    enabled: Boolean(meetingDate) && !authLoading && (isDemoMode || Boolean(groupId)),
  });
}

export function useSaveMeetingSavings() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (input: { meetingDate: string; venue: string; rows: SavingsInputRow[] }) =>
      saveMeetingSavings(input.meetingDate, input.venue, input.rows, group?.id ?? null, isDemoMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['savings-sheet'] });
      void queryClient.invalidateQueries({ queryKey: ['members'] });
      void queryClient.invalidateQueries({ queryKey: ['member-passbook'] });
      void queryClient.invalidateQueries({ queryKey: ['group-dataset'] });
    },
  });
}

export function useDeleteSavingsEntry() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (entryId: string) =>
      deleteSavingsEntry(entryId, group?.id ?? null, isDemoMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['savings-sheet'] });
      void queryClient.invalidateQueries({ queryKey: ['members'] });
      void queryClient.invalidateQueries({ queryKey: ['member-passbook'] });
      void queryClient.invalidateQueries({ queryKey: ['group-dataset'] });
    },
  });
}

