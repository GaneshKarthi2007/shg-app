import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { ShgLoaderOverlay } from '../ui/ShgLoader';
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

  // Show loader animation on every module change & page load
  useEffect(() => {
    setNavKey((k) => k + 1);
    setRouteLoading(true);
    const timer = window.setTimeout(() => {
      setRouteLoading(false);
    }, 360);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  return (
    <div className="min-h-dvh bg-surface-bg text-ink-primary">
      <Header onOpenMenu={() => setMenuOpen(true)} />
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <UpdateBanner />
      <main className="mx-auto w-full max-w-[480px] px-4 pt-4 nav-spacer">
        <Outlet />
      </main>
      <BottomNav />
      {routeLoading && (
        <ShgLoaderOverlay
          key={navKey}
          variant={isGoldRoute ? 'coin' : 'random'}
          messageKey="common.loading"
        />
      )}
    </div>
  );
}
