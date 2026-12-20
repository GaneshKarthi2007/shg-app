import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { fetchGroupDataset } from './api';

export function useGroupDataset() {
  const { group, isDemoMode, isLoading: authLoading } = useAuth();
  const groupId = group?.id ?? null;

  return useQuery({
    queryKey: ['group-dataset', isDemoMode ? 'demo' : groupId],
    queryFn: () => fetchGroupDataset(groupId, isDemoMode),
    enabled: !authLoading && (isDemoMode || Boolean(groupId)),
  });
}

