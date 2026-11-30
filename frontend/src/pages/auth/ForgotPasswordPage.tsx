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
    <div className="morphin-grid-bg min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <BrandLogo />
          <h1 className="mt-5 font-display text-2xl font-bold text-[#F8FAFC]">
            Reset Access Credentials
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Enter your registered email to receive a secure password reset link.
          </p>
        </div>

        <div className="med-card-accent rounded-2xl p-6 sm:p-8">
          {sentTo ? (
            <div className="text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#22C55E]/15 text-[#4ADE80]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
                Reset Instructions Dispatched
              </h2>
              <p className="text-sm text-[#94A3B8]">
                If an account exists for <span className="text-[#F8FAFC]">{sentTo}</span>, a
                time-limited recovery link has been sent.
              </p>
              <Link
                to="/login"
                className="inline-block w-full rounded-xl bg-[#00D4FF]/15 border border-[#00D4FF]/40 py-2.5 text-sm font-semibold text-[#00D4FF] hover:bg-[#00D4FF]/25"
              >
                Return to Login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label htmlFor="reset-email" className="block text-xs font-medium text-[#94A3B8]">
                  Registered Email
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                  <input
                    id="reset-email"
                    type="email"
                    placeholder="ranger@rangermed.io"
                    {...register('email')}
                    className="w-full rounded-xl border border-slate-700 bg-[#0B1220] py-2.5 pl-10 pr-3 text-sm text-[#F8FAFC] focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
                {errors.email && (
                  <p className="mt-1 text-xs text-[#F87171]">{errors.email.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] py-2.5 text-sm font-semibold text-[#080D18] hover:opacity-95 disabled:opacity-50"
              >
                {isSubmitting ? 'Dispatching...' : 'Send Reset Instructions'}
              </button>

              <p className="text-center text-xs text-[#94A3B8]">
                Remembered your password?{' '}
                <Link to="/login" className="font-semibold text-[#00D4FF] hover:underline">
                  Back to Login
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
