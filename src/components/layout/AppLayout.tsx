import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { ShgLoader } from '../ui/ShgLoader';
import { UpdateBanner } from '../ui/UpdateBanner';
import { BottomNav } from './BottomNav';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const [routeLoading, setRouteLoading] = useState(false);
  const [navKey, setNavKey] = useState(0);

  const isGoldRoute =
    location.pathname.startsWith('/billing') ||
    location.pathname.startsWith('/loans');

  // Show integrated loader directly inside the app content area on every module change
  useEffect(() => {
    setNavKey((k) => k + 1);
    setRouteLoading(true);
    const timer = window.setTimeout(() => {
      setRouteLoading(false);
    }, 340);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  return (
    <div className="min-h-dvh bg-surface-bg text-ink-primary">
      <Header onOpenMenu={() => setMenuOpen(true)} />
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <UpdateBanner />
      <main className="mx-auto w-full max-w-[480px] px-4 pt-4 nav-spacer">
        {routeLoading ? (
          <div className="flex min-h-[60vh] items-center justify-center">
            <ShgLoader
              key={navKey}
              variant={isGoldRoute ? 'coin' : 'random'}
              messageKey="common.loading"
            />
          </div>
        ) : (
          <Outlet />
        )}
      </main>
      <BottomNav />
    </div>
  );
}
