import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Mail } from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { authService } from '@/services/api';

const forgotSchema = z.object({
  email: z.string().email('Enter a valid email address'),
});

type ForgotForm = z.infer<typeof forgotSchema>;

export const ForgotPasswordPage: React.FC = () => {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotForm>({ resolver: zodResolver(forgotSchema) });

  const onSubmit = async (values: ForgotForm) => {
    await authService.requestPasswordReset(values.email);
    setSentTo(values.email);
  };

  return (
    <div className="editorial-canvas min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <BrandLogo />
          <span className="editorial-kicker mt-5">Account Recovery</span>
          <h1 className="mt-1 font-serif-editorial text-3xl font-semibold text-[#171717]">
            Reset your password
          </h1>
          <p className="mt-1 text-sm text-[#666666]">
            Enter your registered email to receive password recovery instructions.
          </p>
        </div>

        <div className="med-card rounded-2xl p-6 sm:p-8">
          {sentTo ? (
            <div className="text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#ECFDF5] text-[#15803D]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="font-serif-editorial text-xl font-semibold text-[#171717]">
                Instructions Sent
              </h2>
              <p className="text-sm text-[#666666]">
                If an account exists for <strong className="text-[#171717]">{sentTo}</strong>, a
                time-limited reset link has been prepared.
              </p>
              <Link
                to="/login"
                className="inline-block w-full rounded-full bg-[#07858A] py-2.5 text-sm font-semibold text-white hover:bg-[#05696D]"
              >
                Return to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label htmlFor="reset-email" className="block text-xs font-semibold text-[#171717]">
                  Registered Email
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#666666]" />
                  <input
                    id="reset-email"
                    type="email"
                    placeholder="ranger@rangermed.io"
                    {...register('email')}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] py-2.5 pl-10 pr-3 text-sm text-[#171717] focus:border-[#07858A] focus:bg-white"
                  />
                </div>
                {errors.email && (
                  <p className="mt-1 text-xs text-[#B91C1C]">{errors.email.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-full bg-[#07858A] py-2.5 text-sm font-semibold text-white hover:bg-[#05696D] disabled:opacity-50"
              >
                {isSubmitting ? 'Sending...' : 'Send Reset Instructions'}
              </button>

              <p className="text-center text-xs text-[#666666]">
                Remembered your password?{' '}
                <Link to="/login" className="font-semibold text-[#07858A] hover:underline">
                  Back to Sign In
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
