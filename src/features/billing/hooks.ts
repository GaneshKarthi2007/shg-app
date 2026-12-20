import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import type { SettlementStatus } from '../../types/database';
import {
  createBankAccount,
  deleteBankAccount,
  deleteSettlement,
  fetchBankAccounts,
  fetchSettlements,
  settleBills,
  submitMemberBill,
  updateSettlementStatus,
  type SubmitMemberBillInput,
} from './api';
import type { BankAccount, PaymentMode } from '../../types/database';

export function useBankAccounts() {
  const { group, isDemoMode, isLoading: authLoading } = useAuth();
  const groupId = group?.id ?? null;

  return useQuery({
    queryKey: ['bank-accounts', isDemoMode ? 'demo' : groupId],
    queryFn: () => fetchBankAccounts(groupId, isDemoMode),
    enabled: !authLoading && (isDemoMode || Boolean(groupId)),
  });
}

export function useCreateBankAccount() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (input: {
      account_name: string;
      bank_name: string;
      account_number_last4: string;
      ifsc: string;
      upi_id: string;
    }) => createBankAccount(input, group?.id ?? null, isDemoMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
    },
  });
}

export function useDeleteBankAccount() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (accountId: string) =>
      deleteBankAccount(accountId, group?.id ?? null, isDemoMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
    },
  });
}

export function useSettlements() {
  const { group, isDemoMode, isLoading: authLoading } = useAuth();
  const groupId = group?.id ?? null;

  return useQuery({
    queryKey: ['settlements', isDemoMode ? 'demo' : groupId],
    queryFn: () => fetchSettlements(groupId, isDemoMode),
    enabled: !authLoading && (isDemoMode || Boolean(groupId)),
  });
}

export function useSubmitMemberBill() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (input: SubmitMemberBillInput) =>
      submitMemberBill(input, group?.id ?? null, isDemoMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['settlements'] });
      void queryClient.invalidateQueries({ queryKey: ['savings-sheet'] });
      void queryClient.invalidateQueries({ queryKey: ['loans'] });
      void queryClient.invalidateQueries({ queryKey: ['members'] });
      void queryClient.invalidateQueries({ queryKey: ['member-passbook'] });
      void queryClient.invalidateQueries({ queryKey: ['group-dataset'] });
    },
  });
}

export function useSettleBills() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (input: {
      ids: string[];
      paymentMode: PaymentMode;
      bankAccount: BankAccount | null;
      referenceNo: string;
    }) =>
      settleBills(
        input.ids,
        input.paymentMode,
        input.bankAccount,
        input.referenceNo,
        group?.id ?? null,
        isDemoMode,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['settlements'] });
    },
  });
}

export function useUpdateSettlementStatus() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (input: { id: string; status: SettlementStatus }) =>
      updateSettlementStatus(input.id, input.status, group?.id ?? null, isDemoMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['settlements'] });
    },
  });
}

export function useDeleteSettlement() {
  const queryClient = useQueryClient();
  const { group, isDemoMode } = useAuth();

  return useMutation({
    mutationFn: (id: string) =>
      deleteSettlement(id, group?.id ?? null, isDemoMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['settlements'] });
    },
  });
}

