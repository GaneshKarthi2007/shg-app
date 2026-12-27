import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '@supabase/supabase-js';
import { INITIAL_DEMO_GROUP } from '../lib/demoData';
import { markFreshSignInUnlocked } from '../lib/deviceSso';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { APP_VERSION, shouldForceRelogin } from '../lib/version';
import type { Group, Profile, UserRole } from '../types/database';

const DEMO_GROUP_KEY = 'shg_demo_group_v1';
const DEMO_ROLE_KEY = 'shg_demo_role_v1';
const LAST_LOGIN_VERSION_KEY = 'shg_last_login_version';
export const PRIMARY_ADMIN_EMAIL = 'slganesh413@gmail.com';

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
  group: Group | null;
  role: UserRole;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  isAuthenticated: boolean;
  isDemoMode: boolean;
  isLoading: boolean;
  needsGroupSetup: boolean;
  versionUpdateRelogin: boolean;
  authEmail: string | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  createGroupAndAdminProfile: (input: {
    name: string;
    village: string;
    district: string;
    default_saving: number;
    default_interest_pct: number;
    full_name: string;
  }) => Promise<{ error: string | null }>;
  updateGroupSettings: (input: {
    name: string;
    village: string;
    district: string;
    default_saving: number;
    default_interest_pct: number;
  }) => Promise<{ error: string | null }>;
  setDemoRole: (role: UserRole) => void;
  demoLogin: (role: UserRole) => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadDemoGroup(): Group {
  try {
    const raw = window.localStorage.getItem(DEMO_GROUP_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Group>;
      if (parsed && typeof parsed.name === 'string') {
        return { ...INITIAL_DEMO_GROUP, ...parsed };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return INITIAL_DEMO_GROUP;
}

function loadDemoRole(): UserRole {
  try {
    const raw = window.localStorage.getItem(DEMO_ROLE_KEY);
    if (raw === 'member' || raw === 'admin') return raw;
  } catch {
    // Ignore storage read errors
  }
  return 'admin';
}

function readStoredLoginVersion(): string | null {
  try {
    return window.localStorage.getItem(LAST_LOGIN_VERSION_KEY);
  } catch {
    return null;
  }
}

function markLoggedInForCurrentVersion(): void {
  try {
    window.localStorage.setItem(LAST_LOGIN_VERSION_KEY, APP_VERSION);
  } catch {
    // Ignore storage write errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const isDemoMode = !isSupabaseConfigured || !supabase;

  const [lastVersionAtBoot] = useState<string | null>(() => readStoredLoginVersion());
  const [versionUpdateRelogin, setVersionUpdateRelogin] = useState<boolean>(() =>
    shouldForceRelogin(lastVersionAtBoot, APP_VERSION),
  );
  const [demoSignedIn, setDemoSignedIn] = useState<boolean>(
    () => isDemoMode && !shouldForceRelogin(lastVersionAtBoot, APP_VERSION),
  );

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [group, setGroup] = useState<Group | null>(() => (isDemoMode ? loadDemoGroup() : null));
  const [demoRole, setDemoRoleState] = useState<UserRole>(() => loadDemoRole());
  const [isLoading, setIsLoading] = useState<boolean>(!isDemoMode);

  const loadUserProfileAndGroup = useCallback(async (userId: string) => {
    if (!supabase) return;
    const { data: profileData, error: profileErr } = await supabase
      .from('profiles')
      .select('user_id, group_id, role, full_name, created_at, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (profileErr || !profileData) {
      setProfile(null);
      setGroup(null);
      return;
    }

    const typedProfile = profileData as Profile;
    setProfile(typedProfile);

    const { data: groupData } = await supabase
      .from('groups')
      .select('id, name, village, district, default_saving, default_interest_pct, created_at, updated_at')
      .eq('id', typedProfile.group_id)
      .maybeSingle();

    setGroup((groupData as Group | null) ?? null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (isDemoMode || !user) return;
    setIsLoading(true);
    try {
      await loadUserProfileAndGroup(user.id);
    } finally {
      setIsLoading(false);
    }
  }, [isDemoMode, user, loadUserProfileAndGroup]);

  useEffect(() => {
    if (isDemoMode || !supabase) {
      setIsLoading(false);
      return;
    }

    let mounted = true;

    void supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      const sessionUser = data.session?.user ?? null;

      // Force re-login whenever the running app version changes
      if (sessionUser && shouldForceRelogin(readStoredLoginVersion(), APP_VERSION)) {
        await supabase!.auth.signOut();
        if (!mounted) return;
        setUser(null);
        setProfile(null);
        setGroup(null);
        setVersionUpdateRelogin(true);
        setIsLoading(false);
        return;
      }

      setUser(sessionUser);
      if (sessionUser) {
        await loadUserProfileAndGroup(sessionUser.id);
      }
      if (mounted) {
        setIsLoading(false);
      }
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        void loadUserProfileAndGroup(nextUser.id);
      } else {
        setProfile(null);
        setGroup(null);
      }
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [isDemoMode, loadUserProfileAndGroup]);

  const setDemoRole = useCallback((nextRole: UserRole) => {
    setDemoRoleState(nextRole);
    try {
      window.localStorage.setItem(DEMO_ROLE_KEY, nextRole);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const demoLogin = useCallback(
    (nextRole: UserRole) => {
      setDemoRole(nextRole);
      markLoggedInForCurrentVersion();
      markFreshSignInUnlocked();
      setVersionUpdateRelogin(false);
      setDemoSignedIn(true);
    },
    [setDemoRole],
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error: string | null }> => {
      if (!supabase) return { error: 'login.supabaseNotConfigured' };
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return { error: error.message };
      markLoggedInForCurrentVersion();
      markFreshSignInUnlocked();
      setVersionUpdateRelogin(false);
      return { error: null };
    },
    [],
  );

  const signUp = useCallback(
    async (
      email: string,
      password: string,
    ): Promise<{ error: string | null; needsConfirmation: boolean }> => {
      if (!supabase) {
        return { error: 'login.supabaseNotConfigured', needsConfirmation: false };
      }
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) return { error: error.message, needsConfirmation: false };
      const needsConfirmation = !data.session;
      if (!needsConfirmation) {
        markLoggedInForCurrentVersion();
        markFreshSignInUnlocked();
        setVersionUpdateRelogin(false);
      }
      return { error: null, needsConfirmation };
    },
    [],
  );

  const signOut = useCallback(async () => {
    if (isDemoMode) {
      setDemoSignedIn(false);
      try {
        window.localStorage.removeItem(LAST_LOGIN_VERSION_KEY);
      } catch {
        // ignore
      }
      return;
    }
    if (!supabase) return;
    await supabase.auth.signOut();
    try {
      window.localStorage.removeItem(LAST_LOGIN_VERSION_KEY);
    } catch {
      // ignore
    }
    setUser(null);
    setProfile(null);
    setGroup(null);
  }, [isDemoMode]);

  const createGroupAndAdminProfile = useCallback(
    async (input: {
      name: string;
      village: string;
      district: string;
      default_saving: number;
      default_interest_pct: number;
      full_name: string;
    }): Promise<{ error: string | null }> => {
      if (!supabase || !user) return { error: 'login.supabaseNotConfigured' };
      const { error } = await supabase.rpc('create_group_with_admin', {
        p_name: input.name,
        p_village: input.village,
        p_district: input.district,
        p_default_saving: input.default_saving,
        p_default_interest_pct: input.default_interest_pct,
        p_full_name: input.full_name,
      });
      if (error) return { error: error.message };
      markLoggedInForCurrentVersion();
      setVersionUpdateRelogin(false);
      await loadUserProfileAndGroup(user.id);
      return { error: null };
    },
    [user, loadUserProfileAndGroup],
  );

  const updateGroupSettings = useCallback(
    async (input: {
      name: string;
      village: string;
      district: string;
      default_saving: number;
      default_interest_pct: number;
    }): Promise<{ error: string | null }> => {
      if (isDemoMode) {
        if (demoRole !== 'admin') return { error: 'settings.adminOnly' };
        const next: Group = { ...(group ?? INITIAL_DEMO_GROUP), ...input };
        setGroup(next);
        try {
          window.localStorage.setItem(DEMO_GROUP_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        return { error: null };
      }

      if (!supabase || !profile) return { error: 'settings.adminOnly' };
      const { data, error } = await supabase
        .from('groups')
        .update(input)
        .eq('id', profile.group_id)
        .select('id, name, village, district, default_saving, default_interest_pct, created_at, updated_at')
        .single();

      if (error) return { error: error.message };
      setGroup(data as Group);
      return { error: null };
    },
    [isDemoMode, demoRole, group, profile],
  );

  const role: UserRole = isDemoMode ? demoRole : profile?.role ?? 'member';
  const isAdmin = role === 'admin';
  const isPrimaryAdmin = isDemoMode
    ? demoRole === 'admin'
    : isAdmin && (user?.email ?? '').toLowerCase() === PRIMARY_ADMIN_EMAIL;
  const isAuthenticated = isDemoMode ? demoSignedIn : Boolean(user);
  const needsGroupSetup = !isDemoMode && Boolean(user) && !isLoading && !profile;
  const authEmail = isDemoMode
    ? demoRole === 'admin'
      ? 'demo-treasurer@shg.local'
      : 'demo-member@shg.local'
    : user?.email ?? null;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        group,
        role,
        isAdmin,
        isPrimaryAdmin,
        isAuthenticated,
        isDemoMode,
        isLoading,
        needsGroupSetup,
        versionUpdateRelogin,
        authEmail,
        signIn,
        signUp,
        signOut,
        createGroupAndAdminProfile,
        updateGroupSettings,
        setDemoRole,
        demoLogin,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
