import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { MorningWellnessIllustration } from '@/components/common/EditorialIllustrations';
import { useAuth } from '@/context/AuthContext';
import { UserRole } from '@/types';
import { toast } from 'sonner';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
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
      toast.success(`Signed in as ${user.fullName}`);
      if (user.role === 'DOCTOR') navigate('/doctor/dashboard');
      else if (user.role === 'HEALTH_ADMIN') navigate('/admin/dashboard');
      else navigate('/dashboard');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sign-in failed');
    }
  };

  return (
    <div className="editorial-canvas min-h-screen flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-5xl w-full mx-auto pt-4">
        <BrandLogo />
      </div>

      <div className="max-w-5xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Editorial Introduction */}
        <div className="lg:col-span-6 space-y-5">
          <span className="editorial-kicker">Calm, Everyday Health Tracking</span>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold text-[#16302B] leading-tight">
            Clear medication routines and trusted care coordination.
          </h1>
          <p className="text-base leading-relaxed text-[#415953]">
            Ranger MED-CORE brings together your daily Power Capsules, symptom notes, doctor
            appointments, and consent-based Care Grants in one calm, readable space.
          </p>

          <div className="rounded-2xl border border-[#E5E0D5] bg-[#F3F1EC] p-5 flex items-center gap-4">
            <MorningWellnessIllustration className="w-24 h-20 shrink-0" />
            <ul className="space-y-2 text-xs text-[#415953]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#1F6E4A] shrink-0" />
                <span>You control exactly which doctors can view your shared records.</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#1F6E4A] shrink-0" />
                <span>Automated insights stay strictly advisory and non-diagnostic.</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Right Sign-In Card */}
        <div className="lg:col-span-6 med-card rounded-2xl p-6 sm:p-8">
          <h2 className="font-serif-editorial text-2xl font-semibold text-[#16302B]">
            Sign in to your account
          </h2>
          <p className="mt-1 text-sm text-[#415953]">
            Use your registered email or choose a sample workspace below.
          </p>

          <form onSubmit={handleSubmit((v) => handleLogin(v))} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-[#16302B]">
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6A7F79]" />
                <input
                  id="email"
                  type="email"
                  {...register('email')}
                  className="w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] py-2.5 pl-10 pr-3 text-sm text-[#16302B] focus:border-[#0E7C7B] focus:bg-white"
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-[#B33A3A]">{errors.email.message}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="block text-xs font-semibold text-[#16302B]">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-[#0E7C7B] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6A7F79]" />
                <input
                  id="password"
                  type="password"
                  {...register('password')}
                  className="w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] py-2.5 pl-10 pr-3 text-sm text-[#16302B] focus:border-[#0E7C7B] focus:bg-white"
                />
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-[#B33A3A]">{errors.password.message}</p>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-[#415953] cursor-pointer">
              <input
                type="checkbox"
                {...register('rememberMe')}
                className="h-4 w-4 rounded border-[#CBD4CE] accent-[#0E7C7B]"
              />
              Keep this session active on this device
            </label>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-full bg-[#0E7C7B] py-2.5 text-sm font-semibold text-white hover:bg-[#0A6261] disabled:opacity-50"
            >
              {isLoading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 border-t border-[#E5E0D5] pt-4">
            <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6A7F79]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0E7C7B]" /> Explore Sample Workspaces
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
                  className="rounded-xl border border-[#E5E0D5] bg-[#FAF9F6] px-2 py-2 text-xs font-semibold text-[#16302B] hover:border-[#0E7C7B] hover:bg-[#E8F3F2] hover:text-[#0E7C7B]"
                >
                  {role === 'HEALTH_ADMIN' ? 'Admin' : role === 'DOCTOR' ? 'Doctor' : 'Ranger'}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-5 text-center text-xs text-[#415953]">
            New here?{' '}
            <Link to="/register" className="font-semibold text-[#0E7C7B] hover:underline">
              Create a Ranger account
            </Link>{' '}
            •{' '}
            <Link to="/register-doctor" className="font-semibold text-[#0E7C7B] hover:underline">
              Clinician registration
            </Link>
          </p>
        </div>
      </div>

      <p className="max-w-5xl w-full mx-auto text-center text-[11px] text-[#6A7F79]">
        Ranger MED-CORE is an informational health companion and never replaces professional medical care.
      </p>
    </div>
  );
};
