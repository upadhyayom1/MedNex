import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BrandLogo } from '@/components/common/BrandLogo';
import { TIMEZONES } from '@/constants';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';

const registerSchema = z
  .object({
    fullName: z.string().min(2, 'Full name is required'),
    email: z.string().email('Valid email is required'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string(),
    timezone: z.string().min(1, 'Timezone is required'),
    emailAlerts: z.boolean(),
    pushAlerts: z.boolean(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterForm = z.infer<typeof registerSchema>;

export const RegisterPage: React.FC = () => {
  const { register: registerUser, isLoading } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      timezone: 'Asia/Kolkata',
      emailAlerts: true,
      pushAlerts: true,
    },
  });

  const onSubmit = async (values: RegisterForm) => {
    try {
      await registerUser({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        timezone: values.timezone,
        notificationPreferences: {
          email: values.emailAlerts,
          push: values.pushAlerts,
        },
      });
      toast.success('Ranger account created');
      navigate('/dashboard');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  return (
    <div className="editorial-canvas min-h-screen flex items-center justify-center p-4 py-10">
      <div className="w-full max-w-lg space-y-6">
        <div className="flex flex-col items-center text-center">
          <BrandLogo />
          <span className="editorial-kicker mt-5">New Member Onboarding</span>
          <h1 className="mt-1 font-serif-editorial text-3xl font-semibold text-[#16302B]">
            Create your Ranger profile
          </h1>
          <p className="mt-1 text-sm text-[#415953]">
            Set your primary timezone so dose schedules and reminders stay accurate wherever you travel.
          </p>
        </div>

        <div className="med-card rounded-2xl p-6 sm:p-8">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="fullName" className="block text-xs font-semibold text-[#16302B]">
                Full Name
              </label>
              <input
                id="fullName"
                type="text"
                placeholder="Kimberly Ann Hart"
                {...register('fullName')}
                className="mt-1.5 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#16302B] focus:border-[#0E7C7B] focus:bg-white"
              />
              {errors.fullName && (
                <p className="mt-1 text-xs text-[#B33A3A]">{errors.fullName.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-semibold text-[#16302B]">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                placeholder="ranger@rangermed.io"
                {...register('email')}
                className="mt-1.5 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#16302B] focus:border-[#0E7C7B] focus:bg-white"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-[#B33A3A]">{errors.email.message}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-pass" className="block text-xs font-semibold text-[#16302B]">
                  Password
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  {...register('password')}
                  className="mt-1.5 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#16302B] focus:border-[#0E7C7B] focus:bg-white"
                />
                {errors.password && (
                  <p className="mt-1 text-xs text-[#B33A3A]">{errors.password.message}</p>
                )}
              </div>
              <div>
                <label htmlFor="reg-confirm" className="block text-xs font-semibold text-[#16302B]">
                  Confirm Password
                </label>
                <input
                  id="reg-confirm"
                  type="password"
                  {...register('confirmPassword')}
                  className="mt-1.5 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#16302B] focus:border-[#0E7C7B] focus:bg-white"
                />
                {errors.confirmPassword && (
                  <p className="mt-1 text-xs text-[#B33A3A]">{errors.confirmPassword.message}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="timezone" className="block text-xs font-semibold text-[#16302B]">
                Primary IANA Timezone
              </label>
              <select
                id="timezone"
                {...register('timezone')}
                className="mt-1.5 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#16302B] focus:border-[#0E7C7B] focus:bg-white"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl border border-[#E5E0D5] bg-[#FAF9F6] p-3.5 space-y-2">
              <p className="text-xs font-semibold text-[#16302B]">Notification Preferences</p>
              <label className="flex items-center gap-2 text-xs text-[#415953]">
                <input type="checkbox" {...register('emailAlerts')} className="h-4 w-4 accent-[#0E7C7B]" />
                Weekly summary & appointment updates
              </label>
              <label className="flex items-center gap-2 text-xs text-[#415953]">
                <input type="checkbox" {...register('pushAlerts')} className="h-4 w-4 accent-[#0E7C7B]" />
                Web Push dose reminders
              </label>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-full bg-[#0E7C7B] py-2.5 text-sm font-semibold text-white hover:bg-[#0A6261] disabled:opacity-50"
            >
              {isLoading ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-[#415953]">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-[#0E7C7B] hover:underline">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
