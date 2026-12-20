import React from 'react';
import {
  confirmSignUp,
  fetchAuthSession,
  getCurrentUser,
  resendSignUpCode,
  signIn,
  signOut,
  signUp,
} from 'aws-amplify/auth';
import { Hub } from 'aws-amplify/utils';
import type { UserRole } from '@blanket-run/shared';
import { api, ApiClientError, setApiUnauthorizedHandler, UserProfile } from '../services/api';

export interface AuthUser {
  sub: string;
  username: string;
  email?: string;
  name?: string;
}

export interface AuthState {
  isLoading: boolean;
  isAuthenticated: boolean;
  user: AuthUser | null;
  profile: UserProfile | null;
  profileStatus: 'idle' | 'loading' | 'loaded' | 'not_provisioned' | 'error';
  profileError: string | null;
  sessionExpiredMessage: string | null;
}

export interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<{ nextStep: string }>;
  register: (email: string, password: string, name: string) => Promise<{ nextStep: string }>;
  verifyEmail: (email: string, code: string) => Promise<{ nextStep: string }>;
  resendCode: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearSessionExpiredMessage: () => void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function getDefaultRouteForRole(_role?: UserRole | null): string {
  return '/home';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<AuthState>({
    isLoading: true,
    isAuthenticated: false,
    user: null,
    profile: null,
    profileStatus: 'idle',
    profileError: null,
    sessionExpiredMessage: null,
  });

  const loadUserProfile = React.useCallback(async (): Promise<{
    profile: UserProfile | null;
    profileStatus: AuthState['profileStatus'];
    profileError: string | null;
  }> => {
    try {
      const profile = await api.getMe();
      return { profile, profileStatus: 'loaded', profileError: null };
    } catch (err) {
      if (err instanceof ApiClientError && err.isNotFound) {
        return {
          profile: null,
          profileStatus: 'not_provisioned',
          profileError:
            'Your Cognito account is authenticated, but your user profile is not yet provisioned in the Blanket Run Users table.',
        };
      }
      if (err instanceof ApiClientError && err.isUnauthorized) {
        return {
          profile: null,
          profileStatus: 'error',
          profileError: err.message,
        };
      }
      const message = err instanceof Error ? err.message : 'Failed to load user profile';
      return {
        profile: null,
        profileStatus: 'error',
        profileError: message,
      };
    }
  }, []);

  const restoreSession = React.useCallback(async () => {
    setState((prev) => ({ ...prev, isLoading: true }));
    try {
      const currentUser = await getCurrentUser();
      const session = await fetchAuthSession();
      if (!session.tokens?.idToken && !session.tokens?.accessToken) {
        setState((prev) => ({
          ...prev,
          isLoading: false,
          isAuthenticated: false,
          user: null,
          profile: null,
          profileStatus: 'idle',
          profileError: null,
        }));
        return;
      }

      const idClaims = session.tokens?.idToken?.payload as Record<string, unknown> | undefined;
      const authUser: AuthUser = {
        sub: currentUser.userId,
        username: currentUser.username,
        email: typeof idClaims?.email === 'string' ? idClaims.email : currentUser.signInDetails?.loginId,
        name: typeof idClaims?.name === 'string' ? idClaims.name : undefined,
      };

      const profileResult = await loadUserProfile();
      setState((prev) => ({
        ...prev,
        isLoading: false,
        isAuthenticated: true,
        user: authUser,
        profile: profileResult.profile,
        profileStatus: profileResult.profileStatus,
        profileError: profileResult.profileError,
        sessionExpiredMessage: null,
      }));
    } catch {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        isAuthenticated: false,
        user: null,
        profile: null,
        profileStatus: 'idle',
        profileError: null,
      }));
    }
  }, [loadUserProfile]);

  React.useEffect(() => {
    setApiUnauthorizedHandler(() => {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        isAuthenticated: false,
        user: null,
        profile: null,
        profileStatus: 'idle',
        profileError: null,
        sessionExpiredMessage: 'Your session has expired. Please sign in again.',
      }));
    });
    return () => setApiUnauthorizedHandler(undefined);
  }, []);

  React.useEffect(() => {
    void restoreSession();
    const unsubscribe = Hub.listen('auth', ({ payload }) => {
      if (payload.event === 'signedIn') {
        void restoreSession();
      } else if (payload.event === 'signedOut') {
        setState((prev) => ({
          ...prev,
          isLoading: false,
          isAuthenticated: false,
          user: null,
          profile: null,
          profileStatus: 'idle',
          profileError: null,
        }));
      } else if (payload.event === 'tokenRefresh_failure') {
        setState((prev) => ({
          ...prev,
          isLoading: false,
          isAuthenticated: false,
          user: null,
          profile: null,
          profileStatus: 'idle',
          profileError: null,
          sessionExpiredMessage: 'Session refresh failed. Please sign in again.',
        }));
      }
    });
    return unsubscribe;
  }, [restoreSession]);

  const login = React.useCallback(
    async (email: string, password: string) => {
      const result = await signIn({ username: email.trim(), password });
      const step = result.nextStep.signInStep;
      if (result.isSignedIn || step === 'DONE') {
        await restoreSession();
      }
      return { nextStep: step };
    },
    [restoreSession]
  );

  const register = React.useCallback(async (email: string, password: string, name: string) => {
    const trimmedEmail = email.trim();
    const result = await signUp({
      username: trimmedEmail,
      password,
      options: {
        userAttributes: {
          email: trimmedEmail,
          name: name.trim(),
        },
      },
    });
    return { nextStep: result.nextStep.signUpStep };
  }, []);

  const verifyEmail = React.useCallback(async (email: string, code: string) => {
    const result = await confirmSignUp({
      username: email.trim(),
      confirmationCode: code.trim(),
    });
    return { nextStep: result.nextStep.signUpStep };
  }, []);

  const resendCode = React.useCallback(async (email: string) => {
    await resendSignUpCode({ username: email.trim() });
  }, []);

  const logout = React.useCallback(async () => {
    await signOut();
    setState({
      isLoading: false,
      isAuthenticated: false,
      user: null,
      profile: null,
      profileStatus: 'idle',
      profileError: null,
      sessionExpiredMessage: null,
    });
  }, []);

  const refreshProfile = React.useCallback(async () => {
    const profileResult = await loadUserProfile();
    setState((prev) => ({
      ...prev,
      profile: profileResult.profile,
      profileStatus: profileResult.profileStatus,
      profileError: profileResult.profileError,
    }));
  }, [loadUserProfile]);

  const clearSessionExpiredMessage = React.useCallback(() => {
    setState((prev) => ({ ...prev, sessionExpiredMessage: null }));
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      ...state,
      login,
      register,
      verifyEmail,
      resendCode,
      logout,
      refreshProfile,
      clearSessionExpiredMessage,
    }),
    [state, login, register, verifyEmail, resendCode, logout, refreshProfile, clearSessionExpiredMessage]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
