import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { saveMeetingSavings } from '../features/savings/api';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  getPendingQueue,
  incrementQueuedAttempts,
  removeQueuedItem,
} from '../lib/offlineQueue';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

interface SyncContextValue {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  refreshPendingCount: () => Promise<void>;
  syncNow: () => Promise<void>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  const isOnline = useOnlineStatus();
  const { group, isDemoMode } = useAuth();
  const queryClient = useQueryClient();

  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const syncingRef = useRef(false);

  const refreshPendingCount = useCallback(async () => {
    const items = await getPendingQueue();
    setPendingCount(items.length);
  }, []);

  const syncNow = useCallback(async () => {
    if (!navigator.onLine || syncingRef.current) return;
    const queue = await getPendingQueue();
    setPendingCount(queue.length);
    if (queue.length === 0) return;

    syncingRef.current = true;
    setIsSyncing(true);
    let syncedAny = false;

    try {
      for (const item of queue) {
        try {
          if (item.kind === 'savings') {
            await saveMeetingSavings(
              item.payload.meetingDate,
              item.payload.venue,
              item.payload.rows,
              item.payload.groupId ?? group?.id ?? null,
              isDemoMode,
            );
            await removeQueuedItem(item.id);
            syncedAny = true;
          } else if (item.kind === 'attendance') {
            if (!isDemoMode && supabase && item.payload.meetingId) {
              const { error } = await supabase.from('attendance').upsert(
                item.payload.entries.map((e) => ({
                  meeting_id: item.payload.meetingId,
                  member_id: e.memberId,
                  present: e.present,
                })),
                { onConflict: 'meeting_id,member_id' },
              );
              if (error) throw new Error(error.message);
            }
            await removeQueuedItem(item.id);
            syncedAny = true;
          }
        } catch {
          await incrementQueuedAttempts(item);
        }
      }

      if (syncedAny) {
        setLastSyncedAt(new Date().toISOString());
        void queryClient.invalidateQueries({ queryKey: ['savings-sheet'] });
        void queryClient.invalidateQueries({ queryKey: ['members'] });
        void queryClient.invalidateQueries({ queryKey: ['member-passbook'] });
        void queryClient.invalidateQueries({ queryKey: ['group-dataset'] });
      }
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
      await refreshPendingCount();
    }
  }, [group?.id, isDemoMode, queryClient, refreshPendingCount]);

  useEffect(() => {
    void refreshPendingCount();
  }, [refreshPendingCount]);

  // Automatically flush IndexedDB queue when connection returns
  useEffect(() => {
    if (isOnline) {
      void syncNow();
    }
  }, [isOnline, syncNow]);

  return (
    <SyncContext.Provider
      value={{
        isOnline,
        pendingCount,
        isSyncing,
        lastSyncedAt,
        refreshPendingCount,
        syncNow,
      }}
    >
      {children}
    </SyncContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) {
    throw new Error('useSync must be used inside SyncProvider');
  }
  return ctx;
}

