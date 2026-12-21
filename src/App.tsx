import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { RequireAuth } from './components/layout/RequireAuth';
import { AuthProvider } from './contexts/AuthContext';
import { SyncProvider } from './contexts/SyncContext';
import { BankAccountsPage } from './pages/BankAccountsPage';
import { BillingPage } from './pages/BillingPage';
import { HomePage } from './pages/HomePage';
import { LoanFormPage } from './pages/LoanFormPage';
import { LoansPage } from './pages/LoansPage';
import { LoginPage } from './pages/LoginPage';
import { MeetingsPage } from './pages/MeetingsPage';
import { MemberDetailPage } from './pages/MemberDetailPage';
import { MemberFormPage } from './pages/MemberFormPage';
import { MembersPage } from './pages/MembersPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ReportsPage } from './pages/ReportsPage';
import { SavingsPage } from './pages/SavingsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SettlementsPage } from './pages/SettlementsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SyncProvider>
          <BrowserRouter>
            <Routes>
              {/* Standalone attractive Login route */}
              <Route path="/login" element={<LoginPage />} />

              {/* Protected app shell with Sidebar + Header + BottomNav */}
              <Route
                element={
                  <RequireAuth>
                    <AppLayout />
                  </RequireAuth>
                }
              >
                <Route index element={<HomePage />} />
                <Route path="members" element={<MembersPage />} />
                <Route path="members/new" element={<MemberFormPage />} />
                <Route path="members/:id" element={<MemberDetailPage />} />
                <Route path="members/:id/edit" element={<MemberFormPage />} />
                <Route path="billing" element={<BillingPage />} />
                <Route path="settlements" element={<SettlementsPage />} />
                <Route path="bank-accounts" element={<BankAccountsPage />} />
                <Route path="savings" element={<SavingsPage />} />
                <Route path="loans" element={<LoansPage />} />
                <Route path="loans/new" element={<LoanFormPage />} />
                <Route path="loans/:id/edit" element={<LoanFormPage />} />
                <Route path="meetings" element={<MeetingsPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </SyncProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
