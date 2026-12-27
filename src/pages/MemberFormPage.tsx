import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BilingualText } from '../components/ui/BilingualText';
import { Card, ErrorState, LoadingState } from '../components/ui/States';
import { useAuth } from '../contexts/AuthContext';
import { MemberForm } from '../features/members/MemberForm';
import {
  useCreateMember,
  useMemberPassbook,
  useUpdateMember,
} from '../features/members/hooks';
import type { MemberFormValues } from '../features/members/schema';
import { saveBulkMemberSavings } from '../features/savings/api';
import { buildBulkSavingsSchedule } from '../features/savings/bulkLogic';

export function MemberFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { group, isPrimaryAdmin: isAdmin, isDemoMode } = useAuth();

  const { data: passbook, isLoading, isError, refetch } = useMemberPassbook(
    isEdit ? id : undefined,
  );
  const createMutation = useCreateMember();
  const updateMutation = useUpdateMember(id ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isAdmin) {
    return (
      <div className="space-y-4">
        <Card className="flex flex-col items-center gap-3 py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-status-warnBg text-status-warn">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <BilingualText
            i18nKey="members.adminOnlyForm"
            primaryClassName="text-sm font-semibold text-ink-primary"
          />
          <Link
            to="/members"
            className="inline-flex min-h-touch items-center justify-center rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            <BilingualText
              i18nKey="members.backToMembers"
              secondaryClassName="text-white/90"
              compact
            />
          </Link>
        </Card>
      </div>
    );
  }

  if (isEdit && isLoading) {
    return <LoadingState />;
  }

  if (isEdit && (isError || !passbook)) {
    return <ErrorState messageKey="members.memberNotFound" onRetry={() => void refetch()} />;
  }

  const today = new Date().toISOString().slice(0, 10);
  const currentYearMonth = today.slice(0, 7);
  const defaultJoinedDate = `${currentYearMonth}-10`;
  const defaultValues: MemberFormValues = isEdit && passbook
    ? {
        member_no: passbook.member.member_no ?? undefined,
        index_page: passbook.member.index_page ?? undefined,
        ledger_page: passbook.member.ledger_page ?? undefined,
        name_ta: passbook.member.name_ta,
        name_en: passbook.member.name_en,
        phone: passbook.member.phone,
        joined_on: passbook.member.joined_on,
        status: passbook.member.status,
        id_last4: passbook.member.id_last4 ?? '',
        family_code: passbook.member.family_code ?? '',
        bank_name: passbook.member.bank_name ?? '',
        bank_account_no: passbook.member.bank_account_no ?? '',
        bank_ifsc: passbook.member.bank_ifsc ?? '',
        upi_id: passbook.member.upi_id ?? '',
        bulk_amount: 0,
        bulk_upto_month: currentYearMonth,
      }
    : {
        member_no: undefined,
        index_page: undefined,
        ledger_page: undefined,
        name_ta: '',
        name_en: '',
        phone: '',
        joined_on: defaultJoinedDate,
        status: 'active',
        id_last4: '',
        family_code: '',
        bank_name: '',
        bank_account_no: '',
        bank_ifsc: '',
        upi_id: '',
        bulk_amount: 0,
        bulk_upto_month: currentYearMonth,
      };

  const handleSubmit = async (values: MemberFormValues) => {
    setErrorMessage(null);
    try {
      if (isEdit && id) {
        await updateMutation.mutateAsync(values);
        navigate(`/members/${id}`);
      } else {
        const created = await createMutation.mutateAsync(values);
        const bulkAmount = Number(values.bulk_amount) || 0;
        const uptoMonth = values.bulk_upto_month || currentYearMonth;
        if (bulkAmount > 0) {
          const schedule = buildBulkSavingsSchedule(
            bulkAmount,
            group?.default_saving ?? 500,
            uptoMonth,
          );
          if (schedule.rows.length > 0) {
            await saveBulkMemberSavings(
              created.id,
              schedule.rows,
              group?.id ?? null,
              isDemoMode,
            );
            void queryClient.invalidateQueries({ queryKey: ['savings-sheet'] });
            void queryClient.invalidateQueries({ queryKey: ['members'] });
            void queryClient.invalidateQueries({ queryKey: ['member-passbook'] });
            void queryClient.invalidateQueries({ queryKey: ['group-dataset'] });
          }
        }
        navigate(`/members/${created.id}`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Error saving member');
    }
  };

  return (
    <div className="space-y-4">
      <BilingualText
        as="h1"
        i18nKey={isEdit ? 'members.editMember' : 'members.addMember'}
        primaryClassName="text-xl font-bold text-ink-primary"
        secondaryClassName="text-xs"
      />

      <MemberForm
        defaultValues={defaultValues}
        isEdit={isEdit}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        errorMessage={errorMessage}
        onSubmit={handleSubmit}
        onCancel={() => navigate(isEdit && id ? `/members/${id}` : '/members')}
      />
    </div>
  );
}

