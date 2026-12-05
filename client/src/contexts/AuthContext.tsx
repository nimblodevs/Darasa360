import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Context, ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { fetchProfile, fetchTenant, touchLastLogin } from '@/lib/api';
import type { Profile, Role } from '@/types/types';

interface SignUpInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

interface SignUpResult {
  requiresEmailConfirmation: boolean;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  devRole: Role | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: SignUpInput) => Promise<SignUpResult>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setDevRole: (roleType: 'platform_admin' | 'school_admin' | 'user' | string, customRole?: Role | null) => void;
}

const AUTH_CONTEXT_KEY = Symbol.for('darasa360.AuthContext');
const globalWithAuth = globalThis as typeof globalThis & {
  [AUTH_CONTEXT_KEY]?: Context<AuthContextValue | undefined>;
};
const AuthContext =
  globalWithAuth[AUTH_CONTEXT_KEY] ??
  (globalWithAuth[AUTH_CONTEXT_KEY] = createContext<AuthContextValue | undefined>(undefined));

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (userId: string) => {
    const next = await fetchProfile(userId);
    setProfile(next);
    return next;
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (data.session?.user) {
        try {
          await loadProfile(data.session.user.id);
        } catch {
          setProfile(null);
        }
      }
      if (active) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        void loadProfile(nextSession.user.id).catch(() => setProfile(null));
      } else {
        setProfile(null);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      throw new Error('Enter a valid email address.');
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
    if (error) throw new Error(error.message);

    const nextProfile = await fetchProfile(data.user.id);
    if (!nextProfile) {
      await supabase.auth.signOut();
      throw new Error('No profile is linked to this account. Contact your administrator.');
    }
    if (!nextProfile.is_active) {
      await supabase.auth.signOut();
      throw new Error('This account has been deactivated. Contact your administrator.');
    }

    const tenant = await fetchTenant();
    if (
      !nextProfile.is_platform_admin &&
      tenant &&
      (tenant.status === 'SUSPENDED' || tenant.status === 'ARCHIVED')
    ) {
      await supabase.auth.signOut();
      throw new Error(`This workspace is ${tenant.status.toLowerCase()}. Access is not permitted.`);
    }

    setProfile(nextProfile);
    await touchLastLogin(data.user.id);
  }, []);

  const signUp = useCallback(async ({ email, password, firstName, lastName }: SignUpInput) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      throw new Error('Enter a valid email address.');
    }
    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: { data: { first_name: firstName.trim(), last_name: lastName.trim() } },
    });
    if (error) {
      if (error.message.toLowerCase().includes('email rate limit')) {
        throw new Error(
          'Supabase has temporarily rate-limited signup emails. Wait for the cooldown, then retry. Configure verified custom SMTP in the Supabase Dashboard to avoid the default email limit.'
        );
      }
      throw new Error(error.message);
    }
    if (!data.user) {
      throw new Error('Supabase did not return a user after signup.');
    }
    if (data.session) {
      await loadProfile(data.user.id);
    }
    return { requiresEmailConfirmation: !data.session };
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setSession(null);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      throw new Error('Enter a valid email address.');
    }
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
      redirectTo,
    });
    if (error) {
      if (error.message.toLowerCase().includes('email rate limit')) {
        throw new Error(
          'Too many reset emails requested. Wait a moment before trying again.'
        );
      }
      throw new Error(error.message);
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    if (newPassword.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  }, []);

  const [devRole, setDevRoleState] = useState<Role | null>(null);

  const userId = session?.user.id;
  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    await loadProfile(userId);
  }, [loadProfile, userId]);

  const setDevRole = useCallback((roleType: 'platform_admin' | 'school_admin' | 'user' | string, customRole?: Role | null) => {
    if (roleType === 'platform_admin') {
      setDevRoleState(null);
      setProfile((prev) => (prev ? { ...prev, is_platform_admin: true, role: 'admin' } : prev));
    } else if (roleType === 'school_admin') {
      setDevRoleState(null);
      setProfile((prev) => (prev ? { ...prev, is_platform_admin: false, role: 'admin' } : prev));
    } else if (roleType === 'user') {
      setDevRoleState(null);
      setProfile((prev) => (prev ? { ...prev, is_platform_admin: false, role: 'user' } : prev));
    } else if (customRole) {
      setDevRoleState(customRole);
      setProfile((prev) => (prev ? { ...prev, is_platform_admin: false, role: 'user' } : prev));
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      devRole,
      loading,
      signIn,
      signUp,
      sendPasswordReset,
      updatePassword,
      signOut,
      refreshProfile,
      setDevRole,
    }),
    [session, profile, devRole, loading, signIn, signUp, sendPasswordReset, updatePassword, signOut, refreshProfile, setDevRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}