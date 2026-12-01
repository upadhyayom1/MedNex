import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { AppShell } from '@/components/layout/AppShell';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { RegisterDoctorPage } from '@/pages/auth/RegisterDoctorPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { DashboardPage } from '@/pages/ranger/DashboardPage';
import { CapsulesPage } from '@/pages/ranger/CapsulesPage';
import { CapsuleDetailPage } from '@/pages/ranger/CapsuleDetailPage';
import { DoseTrackerPage } from '@/pages/ranger/DoseTrackerPage';
import { TimelinePage } from '@/pages/ranger/TimelinePage';
import { SymptomCheckerPage } from '@/pages/ranger/SymptomCheckerPage';
import { AssistantPage } from '@/pages/ranger/AssistantPage';
import { DoctorsPage } from '@/pages/ranger/DoctorsPage';
import { DoctorProfilePage } from '@/pages/ranger/DoctorProfilePage';
import { AppointmentsPage } from '@/pages/ranger/AppointmentsPage';
import { HospitalsPage } from '@/pages/ranger/HospitalsPage';
import { CalendarPage } from '@/pages/ranger/CalendarPage';
import { InsightsPage } from '@/pages/ranger/InsightsPage';
import { NotificationsPage } from '@/pages/ranger/NotificationsPage';
import { SettingsPage } from '@/pages/ranger/SettingsPage';
import { DoctorDashboardPage } from '@/pages/doctor/DoctorDashboardPage';
import { DoctorRangersPage } from '@/pages/doctor/DoctorRangersPage';
import {
  DoctorAppointmentsPage,
  DoctorAvailabilityPage,
  DoctorProfileSettingsPage,
} from '@/pages/doctor/DoctorSubPages';
import { AdminDashboardPage, AdminUsersPage } from '@/pages/admin/AdminPages';
import { UserRole } from '@/types';

const ProtectedRoute: React.FC<{ children: React.ReactNode; roles?: UserRole[] }> = ({
  children,
  roles,
}) => {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated || !user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    if (user.role === 'DOCTOR') return <Navigate to="/doctor/dashboard" replace />;
    if (user.role === 'HEALTH_ADMIN') return <Navigate to="/admin/dashboard" replace />;
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
};

export const AppRouter: React.FC = () => {
  const { user, isRestoring } = useAuth();
  if (isRestoring) return null;

  const homeRedirect =
    user?.role === 'DOCTOR'
      ? '/doctor/dashboard'
      : user?.role === 'HEALTH_ADMIN'
      ? '/admin/dashboard'
      : '/dashboard';

  return (
    <BrowserRouter>
      <Routes>
        {/* Public Auth Routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/register-doctor" element={<RegisterDoctorPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        {/* Protected Command Center Shell */}
        <Route
          element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }
        >
          {/* Ranger Routes */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/capsules"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <CapsulesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/capsules/:id"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <CapsuleDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doses"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <DoseTrackerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/timeline"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <TimelinePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/symptoms"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <SymptomCheckerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/assistant"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <AssistantPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctors"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <DoctorsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctors/:id"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <DoctorProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/appointments"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <AppointmentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/hospitals"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <HospitalsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/calendar"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <CalendarPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/insights"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <InsightsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute roles={['RANGER']}>
                <SettingsPage />
              </ProtectedRoute>
            }
          />

          {/* Doctor Routes */}
          <Route
            path="/doctor/dashboard"
            element={
              <ProtectedRoute roles={['DOCTOR']}>
                <DoctorDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor/appointments"
            element={
              <ProtectedRoute roles={['DOCTOR']}>
                <DoctorAppointmentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor/rangers"
            element={
              <ProtectedRoute roles={['DOCTOR']}>
                <DoctorRangersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor/availability"
            element={
              <ProtectedRoute roles={['DOCTOR']}>
                <DoctorAvailabilityPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor/profile"
            element={
              <ProtectedRoute roles={['DOCTOR']}>
                <DoctorProfileSettingsPage />
              </ProtectedRoute>
            }
          />

          {/* Health Admin Routes */}
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute roles={['HEALTH_ADMIN']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute roles={['HEALTH_ADMIN']}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/verifications"
            element={
              <ProtectedRoute roles={['HEALTH_ADMIN']}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/jobs"
            element={
              <ProtectedRoute roles={['HEALTH_ADMIN']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/audit"
            element={
              <ProtectedRoute roles={['HEALTH_ADMIN']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to={homeRedirect} replace />} />
      </Routes>
    </BrowserRouter>
  );
};
