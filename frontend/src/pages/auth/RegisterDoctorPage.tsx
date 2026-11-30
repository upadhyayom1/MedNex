import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BrandLogo } from '@/components/common/BrandLogo';
import { authService } from '@/services/api';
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
  const { switchDemoRole } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DocForm>({ resolver: zodResolver(docSchema) });

  const onSubmit = async (values: DocForm) => {
    await authService.registerDoctor(values);
    switchDemoRole('DOCTOR');
    toast.success('Doctor onboarding submitted for Health Admin verification');
    navigate('/doctor/dashboard');
  };

  return (
    <div className="morphin-grid-bg min-h-screen flex items-center justify-center p-4 py-10">
      <div className="w-full max-w-lg space-y-6">
        <div className="flex flex-col items-center text-center">
          <BrandLogo />
          <h1 className="mt-5 text-2xl font-bold text-[#F2F4EF]">Clinician Registration</h1>
          <p className="mt-1 text-sm text-[#9CA396]">
            Submit medical credentials for Health Admin verification before accessing CareGrants.
          </p>
        </div>

        <div className="med-card-accent rounded-[20px] p-6 sm:p-8">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#9CA396]">Full Name</label>
                <input
                  type="text"
                  placeholder="Dr. Billy Cranston, MD"
                  {...register('fullName')}
                  className="mt-1 w-full rounded-[12px] border border-white/10 bg-[#10130E] px-3 py-2 text-sm text-[#F2F4EF]"
                />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-[#E59890]">{errors.fullName.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9CA396]">Work Email</label>
                <input
                  type="email"
                  placeholder="clinician@rangermed.io"
                  {...register('email')}
                  className="mt-1 w-full rounded-[12px] border border-white/10 bg-[#10130E] px-3 py-2 text-sm text-[#F2F4EF]"
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-[#E59890]">{errors.email.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#9CA396]">Specialization</label>
                <input
                  type="text"
                  placeholder="Internal Medicine"
                  {...register('specialization')}
                  className="mt-1 w-full rounded-[12px] border border-white/10 bg-[#10130E] px-3 py-2 text-sm text-[#F2F4EF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9CA396]">License Number</label>
                <input
                  type="text"
                  placeholder="MD-884210"
                  {...register('licenseNumber')}
                  className="mt-1 w-full rounded-[12px] border border-white/10 bg-[#10130E] px-3 py-2 text-sm text-[#F2F4EF]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#9CA396]">Clinic / Hospital</label>
                <input
                  type="text"
                  placeholder="Angel Grove Medical"
                  {...register('clinicName')}
                  className="mt-1 w-full rounded-[12px] border border-white/10 bg-[#10130E] px-3 py-2 text-sm text-[#F2F4EF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9CA396]">City</label>
                <input
                  type="text"
                  placeholder="Angel Grove"
                  {...register('city')}
                  className="mt-1 w-full rounded-[12px] border border-white/10 bg-[#10130E] px-3 py-2 text-sm text-[#F2F4EF]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#9CA396]">Password</label>
              <input
                type="password"
                {...register('password')}
                className="mt-1 w-full rounded-[12px] border border-white/10 bg-[#10130E] px-3 py-2 text-sm text-[#F2F4EF]"
              />
              {errors.password && (
                <p className="mt-1 text-xs text-[#E59890]">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-full bg-[#A6C965] py-2.5 text-sm font-semibold text-[#0B0D0A] hover:bg-[#B9DC78]"
            >
              {isSubmitting ? 'Submitting...' : 'Submit Clinician Application'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-[#9CA396]">
            Already verified?{' '}
            <Link to="/login" className="font-semibold text-[#A6C965] hover:underline">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
