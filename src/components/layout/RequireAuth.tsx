import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { LoadingState } from '../ui/States';
import { useAuth } from '../../contexts/AuthContext';
import { AppLockGate } from './AppLockGate';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-surface-bg p-6">
        <div className="w-full max-w-[360px]">
          <LoadingState />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <AppLockGate>{children}</AppLockGate>;
}
