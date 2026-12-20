import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { UpdateBanner } from '../ui/UpdateBanner';
import { BottomNav } from './BottomNav';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-dvh bg-surface-bg text-ink-primary">
      <Header onOpenMenu={() => setMenuOpen(true)} />
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <UpdateBanner />
      <main className="mx-auto w-full max-w-[480px] px-4 pt-4 nav-spacer">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}
