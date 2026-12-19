'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { fetchMe } from '@/lib/api';
import type { MeResponse } from '@/lib/auth/types';

type AccountStatus = 'idle' | 'loading' | 'ready' | 'error';

type AuthState = {
  user: FirebaseUser | null;
  me: MeResponse | null;
  loading: boolean;
  accountStatus: AccountStatus;
  hasPermission: (permission: string) => boolean;
  refreshMe: () => Promise<void>;
};

type AccountState = Pick<AuthState, 'user' | 'me' | 'loading' | 'accountStatus'>;

const initialState: AccountState = {
  user: null,
  me: null,
  loading: true,
  accountStatus: 'idle',
};

const AuthContext = createContext<AuthState>({
  ...initialState,
  hasPermission: () => false,
  refreshMe: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AccountState>(initialState);
  const currentUser = useRef<FirebaseUser | null>(null);
  const generation = useRef(0);
  const mounted = useRef(false);

  const loadAccount = useCallback(async (user: FirebaseUser, request: number) => {
    const me = await fetchMe(user);
    if (
      !mounted.current ||
      generation.current !== request ||
      currentUser.current !== user ||
      auth.currentUser !== user
    ) return;
    setState({ user, me, loading: false, accountStatus: me ? 'ready' : 'error' });
  }, []);

  const refreshMe = useCallback(async () => {
    const user = currentUser.current;
    if (!mounted.current || !user || auth.currentUser !== user) return;
    const request = ++generation.current;
    setState({ user, me: null, loading: true, accountStatus: 'loading' });
    await loadAccount(user, request);
  }, [loadAccount]);

  useEffect(() => {
    mounted.current = true;
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!mounted.current || auth.currentUser !== user) return;
      const request = ++generation.current;
      currentUser.current = user;
      if (!user) {
        setState({ user: null, me: null, loading: false, accountStatus: 'idle' });
        return;
      }

      setState({ user, me: null, loading: true, accountStatus: 'loading' });
      void loadAccount(user, request);
    }, () => {
      if (!mounted.current) return;
      generation.current++;
      currentUser.current = null;
      setState({ user: null, me: null, loading: false, accountStatus: 'error' });
    });

    return () => {
      mounted.current = false;
      generation.current++;
      currentUser.current = null;
      unsub();
    };
  }, [loadAccount]);

  const hasPermission = (permission: string) =>
    !!state.user &&
    state.accountStatus === 'ready' &&
    state.me?.uid === state.user.uid &&
    state.me.permissions.includes(permission);

  return (
    <AuthContext.Provider value={{ ...state, hasPermission, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
