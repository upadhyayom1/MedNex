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
          <h1 className="mt-1 font-serif-editorial text-3xl font-semibold text-[#16302B]">
            Register as a Clinician
          </h1>
          <p className="mt-1 text-sm text-[#415953]">
            Your credentials are reviewed by a Health Admin before you can receive patient Care Grants.
          </p>
        </div>

        <div className="med-card rounded-2xl p-6 sm:p-8">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#16302B]">Full Name</label>
                <input
                  type="text"
                  placeholder="Dr. Billy Cranston, MD"
                  {...register('fullName')}
                  className="mt-1 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#16302B]"
                />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-[#B33A3A]">{errors.fullName.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#16302B]">Work Email</label>
                <input
                  type="email"
                  placeholder="clinician@rangermed.io"
                  {...register('email')}
                  className="mt-1 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#16302B]"
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-[#B33A3A]">{errors.email.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#16302B]">Specialization</label>
                <input
                  type="text"
                  placeholder="Internal Medicine"
                  {...register('specialization')}
                  className="mt-1 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#16302B]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#16302B]">License ID</label>
                <input
                  type="text"
                  placeholder="MD-884210"
                  {...register('licenseNumber')}
                  className="mt-1 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#16302B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#16302B]">Clinic / Hospital</label>
                <input
                  type="text"
                  placeholder="Angel Grove Medical"
                  {...register('clinicName')}
                  className="mt-1 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#16302B]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#16302B]">City</label>
                <input
                  type="text"
                  placeholder="Angel Grove"
                  {...register('city')}
                  className="mt-1 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#16302B]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#16302B]">Password</label>
              <input
                type="password"
                {...register('password')}
                className="mt-1 w-full rounded-xl border border-[#CBD4CE] bg-[#FAF9F6] px-3 py-2 text-sm text-[#16302B]"
              />
              {errors.password && (
                <p className="mt-1 text-xs text-[#B33A3A]">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-full bg-[#0E7C7B] py-2.5 text-sm font-semibold text-white hover:bg-[#0A6261]"
            >
              {isLoading ? 'Submitting...' : 'Submit Clinician Application'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-[#415953]">
            Already verified?{' '}
            <Link to="/login" className="font-semibold text-[#0E7C7B] hover:underline">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
