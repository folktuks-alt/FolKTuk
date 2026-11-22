'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, refreshSession, setAccessToken, setOnRefreshFailure } from '../lib/api';
import type { User } from '../lib/types';

type AuthContextValue = {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (identifier: string, password: string) => Promise<LoginResult>;
  completeMfaLogin: (challenge: string, code: string) => Promise<'reactivated' | 'deletion_cancelled' | null>;
  register: (input: Record<string, string | boolean>) => Promise<{ verificationRequired: boolean; verificationDelivery: string }>;
  logout: () => Promise<void>;
  clearAuthentication: () => void;
  updateUser: (user: User) => void;
  policiesRequireAcceptance: boolean;
};

type LoginResult =
  | { mfaRequired: true; challenge: string; expiresAt: string }
  | {
      mfaRequired: false;
      accountLifecycleAction?: 'reactivated' | 'deletion_cancelled';
    };

type LoginResponse =
  | { mfaRequired: true; challenge: string; expiresAt: string }
  | {
      mfaRequired?: false;
      accessToken: string;
      user: User;
      accountLifecycleAction?: 'reactivated' | 'deletion_cancelled';
    };

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [policiesRequireAcceptance, setPoliciesRequireAcceptance] = useState(false);

  useEffect(() => {
    let active = true;

    setOnRefreshFailure(() => {
      if (!active) return;
      setToken(null);
      setUser(null);
      setPoliciesRequireAcceptance(false);
      setIsLoading(false);
    });

    refreshSession()
      .then(async (accessToken) => {
        if (!accessToken) {
          if (active) setIsLoading(false);
          return;
        }
        if (!active) return;
        setToken(accessToken);
        const [currentUser, policyStatus] = await Promise.all([
          api<User>('/identity/me'),
          api<{ allAccepted: boolean }>('/identity/policies'),
        ]);
        if (active) {
          setUser(currentUser);
          setPoliciesRequireAcceptance(!policyStatus.allAccepted);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!active) return;
        setAccessToken(null);
        setToken(null);
        setUser(null);
        setIsLoading(false);
      });

    return () => {
      active = false;
      setOnRefreshFailure(null);
    };
  }, []);

  const save = (result: { accessToken: string; user: User }) => {
    setAccessToken(result.accessToken);
    setToken(result.accessToken);
    setUser(result.user);
  };

  const login = async (identifier: string, password: string) => {
    const result = await api<LoginResponse>('/identity/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    if (result.mfaRequired) return result;
    save(result);
    const policyStatus = await api<{ allAccepted: boolean }>('/identity/policies');
    setPoliciesRequireAcceptance(!policyStatus.allAccepted);
    return {
      mfaRequired: false as const,
      accountLifecycleAction: result.accountLifecycleAction,
    };
  };

  const completeMfaLogin = async (challenge: string, code: string) => {
    const result = await api<{
      accessToken: string;
      user: User;
      accountLifecycleAction?: 'reactivated' | 'deletion_cancelled';
    }>('/identity/mfa/login/verify', {
      method: 'POST',
      body: JSON.stringify({ challenge, code }),
    });
    save(result);
    const policyStatus = await api<{ allAccepted: boolean }>('/identity/policies');
    setPoliciesRequireAcceptance(!policyStatus.allAccepted);
    return result.accountLifecycleAction ?? null;
  };

  const register = async (input: Record<string, string | boolean>) => {
    return api<{ verificationRequired: boolean; verificationDelivery: string }>(
      '/identity/register',
      { method: 'POST', body: JSON.stringify(input) },
    );
  };

  const clearAuthentication = useCallback(() => {
    setAccessToken(null);
    setToken(null);
    setUser(null);
    setPoliciesRequireAcceptance(false);
    setIsLoading(false);
  }, []);

  const logout = async () => {
    try {
      if (token) {
        await api<{ loggedOut: boolean }>('/identity/logout', { method: 'POST' });
      }
    } finally {
      clearAuthentication();
    }
  };

  const updateUser = (updatedUser: User) => setUser(updatedUser);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        completeMfaLogin,
        register,
        logout,
        clearAuthentication,
        updateUser,
        policiesRequireAcceptance,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}