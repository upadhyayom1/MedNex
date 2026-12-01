import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, UserRole } from '@/types';
import {
  authService,
  hasSavedSession,
  IS_DEMO_MODE,
  LoginPayload,
  RegisterDoctorPayload,
  RegisterPayload,
  registerUnauthorizedHandler,
} from '@/services/api';
import { DEMO_USERS } from '@/store/demoStore';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isDemoSession: boolean;
  isLoading: boolean;
  isRestoring: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  registerDoctor: (payload: RegisterDoctorPayload) => Promise<User>;
  logout: () => Promise<void>;
  switchDemoRole: (role: UserRole) => void;
  updateUser: (patch: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(IS_DEMO_MODE ? DEMO_USERS.RANGER : null);
  const [isDemoSession, setIsDemoSession] = useState(IS_DEMO_MODE);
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
      setIsDemoSession(res.isDemo);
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
      setIsDemoSession(res.isDemo);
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
      setIsDemoSession(res.isDemo);
      return res.user;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    await authService.logout();
    setUser(null);
    setIsDemoSession(IS_DEMO_MODE);
  };

  const switchDemoRole = (role: UserRole) => {
    if (!IS_DEMO_MODE) return;
    setUser({ ...DEMO_USERS[role] });
    setIsDemoSession(IS_DEMO_MODE);
  };

  const updateUser = (patch: Partial<User>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isDemoSession,
        isLoading,
        isRestoring,
        login,
        register,
        registerDoctor,
        logout,
        switchDemoRole,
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
