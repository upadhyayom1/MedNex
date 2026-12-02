import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from '@/types';
import {
  authService,
  hasSavedSession,
  LoginPayload,
  RegisterDoctorPayload,
  RegisterPayload,
  registerUnauthorizedHandler,
} from '@/services/api';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isRestoring: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  registerDoctor: (payload: RegisterDoctorPayload) => Promise<User>;
  logout: () => Promise<void>;
  updateUser: (patch: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const [isRestoring, setIsRestoring] = useState(hasSavedSession);

  useEffect(() => {
    let active = true;
    const unregister = registerUnauthorizedHandler(() => setUser(null));
    if (hasSavedSession()) {
      void authService.restoreSession().then((profile) => {
        if (active) setUser(profile);
      }).catch(() => undefined).finally(() => {
        if (active) setIsRestoring(false);
      });
    }
    return () => { active = false; unregister(); };
  }, []);

  const login = async (payload: LoginPayload) => {
    setIsLoading(true);
    try {
      const res = await authService.login(payload);
      setUser(res.user);
      return res.user;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (payload: RegisterPayload) => {
    setIsLoading(true);
    try {
      const res = await authService.register(payload);
      setUser(res.user);
      return res.user;
    } finally {
      setIsLoading(false);
    }
  };

  const registerDoctor = async (payload: RegisterDoctorPayload) => {
    setIsLoading(true);
    try {
      const res = await authService.registerDoctor(payload);
      setUser(res.user);
      return res.user;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    await authService.logout();
    setUser(null);
  };


  const updateUser = (patch: Partial<User>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        isRestoring,
        login,
        register,
        registerDoctor,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
