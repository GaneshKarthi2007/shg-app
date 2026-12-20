import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import {
  approveLoanRequest,
  createLoan,
  deleteLoan,
  fetchLoansWithDetails,
  recordRepayment,
  type EnrichedLoan,
} from './api';
import type { LoanFormValues } from './schema';

function invalidateLoanRelated(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ['loans'] });
  void queryClient.invalidateQueries({ queryKey: ['members'] });
  void queryClient.invalidateQueries({ queryKey: ['member-passbook'] });
  void queryClient.invalidateQueries({ queryKey: ['group-dataset'] });
}

export function useLoans() {
  const { group, isDemoMode, isLoading: authLoading } = useAuth();
  const groupId = group?.id ?? null;

  return useQuery({
    queryKey: ['loans', isDemoMode ? 'demo' : groupId],
    queryFn: () => fetchLoansWithDetails(groupId, isDemoMode),
    enabled: !authLoading && (isDemoMode || Boolean(groupId)),
  });
}

export function useCreateLoan() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (values: LoanFormValues) =>
      createLoan(values, group?.id ?? null, isDemoMode),
    onSuccess: () => invalidateLoanRelated(queryClient),
  });
}

export function useApproveLoan() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (loanId: string) =>
      approveLoanRequest(loanId, group?.id ?? null, isDemoMode),
    onSuccess: () => invalidateLoanRelated(queryClient),
  });
}

export function useDeleteLoan() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (loanId: string) =>
      deleteLoan(loanId, group?.id ?? null, isDemoMode),
    onSuccess: () => invalidateLoanRelated(queryClient),
  });
}

export function useRecordRepayment() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (input: { loan: EnrichedLoan; amount: number; paidOn: string }) =>
      recordRepayment(input.loan, input.amount, input.paidOn, group?.id ?? null, isDemoMode),
    onSuccess: () => invalidateLoanRelated(queryClient),
  });
}

