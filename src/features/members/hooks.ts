import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import {
  createMember,
  deleteMember,
  fetchMemberPassbook,
  fetchMembersWithSummary,
  updateMember,
} from './api';
import type { MemberFormValues } from './schema';

export function useMembers() {
  const { group, isDemoMode, isLoading: authLoading } = useAuth();
  const groupId = group?.id ?? null;

  return useQuery({
    queryKey: ['members', isDemoMode ? 'demo' : groupId],
    queryFn: () => fetchMembersWithSummary(groupId, isDemoMode),
    enabled: !authLoading && (isDemoMode || Boolean(groupId)),
  });
}

export function useMemberPassbook(memberId: string | undefined) {
  const { group, isDemoMode, isLoading: authLoading } = useAuth();
  const groupId = group?.id ?? null;

  return useQuery({
    queryKey: ['member-passbook', isDemoMode ? 'demo' : groupId, memberId],
    queryFn: () => fetchMemberPassbook(memberId as string, groupId, isDemoMode),
    enabled: Boolean(memberId) && !authLoading && (isDemoMode || Boolean(groupId)),
  });
}

export function useCreateMember() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (values: MemberFormValues) =>
      createMember(values, group?.id ?? null, isDemoMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['members'] });
      void queryClient.invalidateQueries({ queryKey: ['group-dataset'] });
    },
  });
}

export function useUpdateMember(memberId: string) {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (values: MemberFormValues) =>
      updateMember(memberId, values, group?.id ?? null, isDemoMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['members'] });
      void queryClient.invalidateQueries({ queryKey: ['member-passbook'] });
      void queryClient.invalidateQueries({ queryKey: ['group-dataset'] });
    },
  });
}

export function useDeleteMember() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (memberId: string) =>
      deleteMember(memberId, group?.id ?? null, isDemoMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['members'] });
      void queryClient.invalidateQueries({ queryKey: ['member-passbook'] });
      void queryClient.invalidateQueries({ queryKey: ['group-dataset'] });
    },
  });
}

