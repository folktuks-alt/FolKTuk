'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { api, refreshSession, setAccessToken } from '../lib/api';
import type { User } from '../lib/types';

type AuthContextValue = {
  user: User | null;
  token: string | null;
  login: (identifier: string, password: string) => Promise<void>;
  register: (input: Record<string, string | boolean>) => Promise<{ verificationRequired: boolean; verificationDelivery: string }>;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
  policiesRequireAcceptance: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [policiesRequireAcceptance, setPoliciesRequireAcceptance] = useState(false);

  useEffect(() => {
    let active = true;
    refreshSession()
      .then(async (accessToken) => {
        if (!accessToken) return;
        if (!active) return;
        setToken(accessToken);
        const [currentUser, policyStatus] = await Promise.all([
          api<User>('/identity/me'),
          api<{ allAccepted: boolean }>('/identity/policies'),
        ]);
        if (active) {
          setUser(currentUser);
          setPoliciesRequireAcceptance(!policyStatus.allAccepted);
        }
      })
      .catch(() => {
        if (!active) return;
        setAccessToken(null);
        setToken(null);
        setUser(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const save = (result: { accessToken: string; user: User }) => {
    setAccessToken(result.accessToken);
    setToken(result.accessToken);
    setUser(result.user);
  };

  const login = async (identifier: string, password: string) => {
    save(await api('/identity/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }));
    const policyStatus = await api<{ allAccepted: boolean }>('/identity/policies');
    setPoliciesRequireAcceptance(!policyStatus.allAccepted);
  };

  const register = async (input: Record<string, string | boolean>) => {
    return api<{ verificationRequired: boolean; verificationDelivery: string }>(
      '/identity/register',
      { method: 'POST', body: JSON.stringify(input) },
    );
  };

  const logout = async () => {
    try {
      if (token) {
        await api<{ loggedOut: boolean }>('/identity/logout', { method: 'POST' });
      }
    } finally {
      setAccessToken(null);
      setToken(null);
      setUser(null);
      setPoliciesRequireAcceptance(false);
    }
  };

  const updateUser = (updatedUser: User) => setUser(updatedUser);

  return (
    <AuthContext.Provider
      value={{ user, token, login, register, logout, updateUser, policiesRequireAcceptance }}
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
