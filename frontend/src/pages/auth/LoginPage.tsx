import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, Mail, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { useAuth } from '@/context/AuthContext';
import { UserRole } from '@/types';
import { toast } from 'sonner';

const loginSchema = z.object({
  email: z.string().email('Enter a valid Ranger Med-Core email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  rememberMe: z.boolean().optional(),
});

type LoginForm = z.infer<typeof loginSchema>;

export const LoginPage: React.FC = () => {
  const { login, isLoading } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: 'jason.scott@rangermed.io',
      password: 'MorphinGrid2026!',
      rememberMe: true,
    },
  });

  const handleLogin = async (values: LoginForm, roleOverride?: UserRole) => {
    try {
      const user = await login({ ...values, roleOverride });
      toast.success(`Authenticated as ${user.fullName}`);
      if (user.role === 'DOCTOR') navigate('/doctor/dashboard');
      else if (user.role === 'HEALTH_ADMIN') navigate('/admin/dashboard');
      else navigate('/dashboard');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Authentication failed');
    }
  };

  return (
    <div className="morphin-grid-bg min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <BrandLogo />
          <h1 className="mt-5 font-display text-2xl font-bold text-[#F8FAFC]">
            Command Center Access
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Authenticate to synchronize your Morphin Grid health telemetry.
          </p>
        </div>

        <div className="med-card-accent rounded-2xl p-6 sm:p-8">
          <form onSubmit={handleSubmit((v) => handleLogin(v))} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-[#94A3B8]">
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <input
                  id="email"
                  type="email"
                  {...register('email')}
                  className="w-full rounded-xl border border-slate-700 bg-[#0B1220] py-2.5 pl-10 pr-3 text-sm text-[#F8FAFC] focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-[#F87171]">{errors.email.message}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="block text-xs font-medium text-[#94A3B8]">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-[#00D4FF] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <input
                  id="password"
                  type="password"
                  {...register('password')}
                  className="w-full rounded-xl border border-slate-700 bg-[#0B1220] py-2.5 pl-10 pr-3 text-sm text-[#F8FAFC] focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-[#F87171]">{errors.password.message}</p>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-[#94A3B8] cursor-pointer">
              <input
                type="checkbox"
                {...register('rememberMe')}
                className="h-4 w-4 rounded border-slate-700 bg-[#0B1220] text-[#00D4FF]"
              />
              Remember this command terminal
            </label>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] py-2.5 text-sm font-semibold text-[#080D18] shadow-[0_0_20px_rgba(0,212,255,0.25)] hover:opacity-95 disabled:opacity-50"
            >
              {isLoading ? 'Authenticating...' : 'Initialize Session'}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-800 pt-4">
            <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#00D4FF]" /> Quick Demo Role Access
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['RANGER', 'DOCTOR', 'HEALTH_ADMIN'] as UserRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() =>
                    handleLogin(
                      { email: `${role.toLowerCase()}@rangermed.io`, password: 'MorphinGrid2026!' },
                      role
                    )
                  }
                  className="rounded-lg border border-slate-700 bg-[#0B1220] px-2 py-1.5 text-[11px] font-medium text-[#F8FAFC] hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                >
                  {role === 'HEALTH_ADMIN' ? 'Admin' : role}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-5 text-center text-xs text-[#94A3B8]">
            New Ranger unit?{' '}
            <Link to="/register" className="font-semibold text-[#A6C965] hover:underline">
              Create Ranger Account
            </Link>{' '}
            •{' '}
            <Link to="/register-doctor" className="font-semibold text-[#A6C965] hover:underline">
              Doctor Registration
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
