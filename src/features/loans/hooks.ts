import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import {
  approveLoanRequest,
  createLoan,
  deleteLoan,
  deleteRepayment,
  fetchLoansWithDetails,
  recordRepayment,
  updateLoan,
  updateRepayment,
  type EnrichedLoan,
  type RepaymentInput,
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

export function useUpdateLoan() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (input: { loanId: string; values: LoanFormValues }) =>
      updateLoan(input.loanId, input.values, group?.id ?? null, isDemoMode),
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
    mutationFn: (input: { loan: EnrichedLoan; repayment: RepaymentInput }) =>
      recordRepayment(input.loan, input.repayment, group?.id ?? null, isDemoMode),
    onSuccess: () => invalidateLoanRelated(queryClient),
  });
}

export function useUpdateRepayment() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (input: {
      loan: EnrichedLoan;
      repaymentId: string;
      repayment: RepaymentInput;
    }) =>
      updateRepayment(
        input.loan,
        input.repaymentId,
        input.repayment,
        group?.id ?? null,
        isDemoMode,
      ),
    onSuccess: () => invalidateLoanRelated(queryClient),
  });
}

export function useDeleteRepayment() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (input: { loan: EnrichedLoan; repaymentId: string }) =>
      deleteRepayment(input.loan, input.repaymentId, group?.id ?? null, isDemoMode),
    onSuccess: () => invalidateLoanRelated(queryClient),
  });
}
