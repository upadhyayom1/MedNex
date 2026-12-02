import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Lock, Mail } from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { MorningWellnessIllustration } from '@/components/common/EditorialIllustrations';
import { useAuth } from '@/context/AuthContext';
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
      email: '',
      password: '',
      rememberMe: false,
    },
  });

  const handleLogin = async (values: LoginForm) => {
    try {
      const user = await login(values);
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
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold text-[#171717] leading-tight">
            Clear medication routines and trusted care coordination.
          </h1>
          <p className="text-base leading-relaxed text-[#666666]">
            Ranger MED-CORE brings together your daily Power Capsules, symptom notes, doctor
            appointments, and consent-based Care Grants in one calm, readable space.
          </p>

          <div className="rounded-2xl border border-[#E5E8E8] bg-[#F7F9F9] p-5 flex items-center gap-4">
            <MorningWellnessIllustration className="w-24 h-20 shrink-0" />
            <ul className="space-y-2 text-xs text-[#666666]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#15803D] shrink-0" />
                <span>You control exactly which doctors can view your shared records.</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#15803D] shrink-0" />
                <span>Automated insights stay strictly advisory and non-diagnostic.</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Right Sign-In Card */}
        <div className="lg:col-span-6 med-card rounded-2xl p-6 sm:p-8">
          <h2 className="font-serif-editorial text-2xl font-semibold text-[#171717]">
            Sign in to your account
          </h2>
          <p className="mt-1 text-sm text-[#666666]">
            Use your registered email.
          </p>

          <form onSubmit={handleSubmit((v) => handleLogin(v))} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-[#171717]">
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#666666]" />
                <input
                  id="email"
                  type="email"
                  {...register('email')}
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] py-2.5 pl-10 pr-3 text-sm text-[#171717] focus:border-[#07858A] focus:bg-white"
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-[#B91C1C]">{errors.email.message}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="block text-xs font-semibold text-[#171717]">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-[#07858A] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#666666]" />
                <input
                  id="password"
                  type="password"
                  {...register('password')}
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] py-2.5 pl-10 pr-3 text-sm text-[#171717] focus:border-[#07858A] focus:bg-white"
                />
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-[#B91C1C]">{errors.password.message}</p>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-[#666666] cursor-pointer">
              <input
                type="checkbox"
                {...register('rememberMe')}
                className="h-4 w-4 rounded border-[#D1D5DB] accent-[#07858A]"
              />
              Keep this session active on this device
            </label>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-full bg-[#07858A] py-2.5 text-sm font-semibold text-white hover:bg-[#05696D] disabled:opacity-50"
            >
              {isLoading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-[#666666]">
            New here?{' '}
            <Link to="/register" className="font-semibold text-[#07858A] hover:underline">
              Create a Ranger account
            </Link>{' '}
            •{' '}
            <Link to="/register-doctor" className="font-semibold text-[#07858A] hover:underline">
              Clinician registration
            </Link>
          </p>
        </div>
      </div>

      <p className="max-w-5xl w-full mx-auto text-center text-[11px] text-[#666666]">
        Ranger MED-CORE is an informational health companion and never replaces professional medical care.
      </p>
    </div>
  );
};
