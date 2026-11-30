import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, UserRole } from '@/types';
import {
  authService,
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
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  registerDoctor: (payload: RegisterDoctorPayload) => Promise<User>;
  logout: () => Promise<void>;
  switchDemoRole: (role: UserRole) => void;
  updateUser: (patch: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(DEMO_USERS.RANGER);
  const [isDemoSession, setIsDemoSession] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setUser(null);
      setIsDemoSession(true);
    });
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
    setIsDemoSession(true);
  };

  const switchDemoRole = (role: UserRole) => {
    setUser({ ...DEMO_USERS[role] });
    setIsDemoSession(true);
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
