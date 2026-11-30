import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BrandLogo } from '@/components/common/BrandLogo';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';

const docSchema = z.object({
  fullName: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  specialization: z.string().min(2, 'Specialization is required'),
  licenseNumber: z.string().min(4, 'Medical license number is required'),
  clinicName: z.string().min(2, 'Clinic or hospital name is required'),
  city: z.string().min(2, 'City is required'),
});

type DocForm = z.infer<typeof docSchema>;

export const RegisterDoctorPage: React.FC = () => {
  const { registerDoctor, isLoading } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<DocForm>({ resolver: zodResolver(docSchema) });

  const onSubmit = async (values: DocForm) => {
    try {
      await registerDoctor(values);
      toast.success('Clinician registration submitted for Health Admin verification');
      navigate('/doctor/dashboard');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Clinician registration failed');
    }
  };

  return (
    <div className="editorial-canvas min-h-screen flex items-center justify-center p-4 py-10">
      <div className="w-full max-w-lg space-y-6">
        <div className="flex flex-col items-center text-center">
          <BrandLogo />
          <span className="editorial-kicker mt-5">Clinician Verification Flow</span>
          <h1 className="mt-1 font-serif-editorial text-3xl font-semibold text-[#171717]">
            Register as a Clinician
          </h1>
          <p className="mt-1 text-sm text-[#666666]">
            Your credentials are reviewed by a Health Admin before you can receive patient Care Grants.
          </p>
        </div>

        <div className="med-card rounded-2xl p-6 sm:p-8">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#171717]">Full Name</label>
                <input
                  type="text"
                  placeholder="Dr. Billy Cranston, MD"
                  {...register('fullName')}
                  className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
                />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-[#B91C1C]">{errors.fullName.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#171717]">Work Email</label>
                <input
                  type="email"
                  placeholder="clinician@rangermed.io"
                  {...register('email')}
                  className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-[#B91C1C]">{errors.email.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#171717]">Specialization</label>
                <input
                  type="text"
                  placeholder="Internal Medicine"
                  {...register('specialization')}
                  className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#171717]">License ID</label>
                <input
                  type="text"
                  placeholder="MD-884210"
                  {...register('licenseNumber')}
                  className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#171717]">Clinic / Hospital</label>
                <input
                  type="text"
                  placeholder="Angel Grove Medical"
                  {...register('clinicName')}
                  className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#171717]">City</label>
                <input
                  type="text"
                  placeholder="Angel Grove"
                  {...register('city')}
                  className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717]">Password</label>
              <input
                type="password"
                {...register('password')}
                className="mt-1 w-full rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171717]"
              />
              {errors.password && (
                <p className="mt-1 text-xs text-[#B91C1C]">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-full bg-[#07858A] py-2.5 text-sm font-semibold text-white hover:bg-[#05696D]"
            >
              {isLoading ? 'Submitting...' : 'Submit Clinician Application'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-[#666666]">
            Already verified?{' '}
            <Link to="/login" className="font-semibold text-[#07858A] hover:underline">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
