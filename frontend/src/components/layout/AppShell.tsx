import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Calendar,
  CalendarClock,
  ChevronDown,
  Clock,
  FileCheck2,
  HeartPulse,
  Hospital,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Plus,
  Search,
  ServerCog,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { useAuth } from '@/context/AuthContext';
import { useAppData } from '@/context/AppDataContext';
import { UserRole } from '@/types';

interface NavDestination {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface TopNavGroup {
  label: string;
  items: NavDestination[];
}

const RANGER_GROUPS: TopNavGroup[] = [
  {
    label: 'Daily Health',
    items: [
      { label: 'Command Center', to: '/dashboard', icon: LayoutDashboard },
      { label: 'Power Capsules', to: '/capsules', icon: Pill },
      { label: 'Dose Tracker', to: '/doses', icon: Clock },
      { label: 'Health Timeline', to: '/timeline', icon: Activity },
    ],
  },
  {
    label: 'Symptoms & AI',
    items: [
      { label: 'Symptom Checker', to: '/symptoms', icon: HeartPulse },
      { label: 'AI Health Assistant', to: '/assistant', icon: Bot },
      { label: 'Health Insights', to: '/insights', icon: BarChart3 },
    ],
  },
  {
    label: 'Care & Clinics',
    items: [
      { label: 'Find a Doctor', to: '/doctors', icon: Stethoscope },
      { label: 'Appointments', to: '/appointments', icon: CalendarClock },
      { label: 'Nearby Hospitals', to: '/hospitals', icon: Hospital },
      { label: 'Morphin Grid Calendar', to: '/calendar', icon: Calendar },
    ],
  },
  {
    label: 'Privacy & Alerts',
    items: [
      { label: 'Notifications', to: '/notifications', icon: Bell },
      { label: 'Settings & Care Grants', to: '/settings', icon: Settings },
    ],
  },
];

const DOCTOR_LINKS: NavDestination[] = [
  { label: 'Doctor Console', to: '/doctor/dashboard', icon: LayoutDashboard },
  { label: 'Appointments', to: '/doctor/appointments', icon: CalendarClock },
  { label: 'Shared Rangers', to: '/doctor/rangers', icon: Users },
  { label: 'Availability', to: '/doctor/availability', icon: Calendar },
  { label: 'Doctor Profile', to: '/doctor/profile', icon: Stethoscope },
];

const ADMIN_LINKS: NavDestination[] = [
  { label: 'Admin Console', to: '/admin/dashboard', icon: ShieldCheck },
  { label: 'User Management', to: '/admin/users', icon: Users },
  { label: 'Verifications', to: '/admin/verifications', icon: FileCheck2 },
  { label: 'System Jobs', to: '/admin/jobs', icon: ServerCog },
  { label: 'Audit Logs', to: '/admin/audit', icon: ShieldAlert },
];

export const AppShell: React.FC = () => {
  const { user, isDemoSession, logout, switchDemoRole } = useAuth();
  const {
    notifications,
    apiConnected,
    doses,
    appointments,
    googleCalendarConnected,
    adminUsers,
    systemJobs,
    assignedRangers,
  } = useAppData();
  const location = useLocation();
  const navigate = useNavigate();

  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  useEffect(() => {
    setOpenDropdown(null);
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    setQuickAddOpen(false);
  }, [location.pathname]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const allFlatLinks = useMemo(() => {
    if (user?.role === 'DOCTOR') return DOCTOR_LINKS;
    if (user?.role === 'HEALTH_ADMIN') return ADMIN_LINKS;
    return RANGER_GROUPS.flatMap((g) => g.items);
  }, [user?.role]);

  const handleRoleSwitch = (role: UserRole) => {
    switchDemoRole(role);
    setProfileMenuOpen(false);
    if (role === 'DOCTOR') navigate('/doctor/dashboard');
    else if (role === 'HEALTH_ADMIN') navigate('/admin/dashboard');
    else navigate('/dashboard');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const match = allFlatLinks.find((item) => item.label.toLowerCase().includes(q));
    if (match) {
      navigate(match.to);
      setSearchQuery('');
      setSearchOpen(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  // Real role-appropriate data for the pale blue (#E4F1F3) info strip
  const takenDoses = doses.filter((d) => d.status === 'TAKEN').length;
  const upcomingApts = appointments.filter(
    (a) => a.status === 'CONFIRMED' || a.status === 'PENDING'
  ).length;
  const pendingDocs = adminUsers.filter((u) => u.role === 'DOCTOR' && !u.doctorVerified).length;
  const failedJobs = systemJobs.reduce((sum, j) => sum + j.failedCount, 0);

  return (
    <div className="editorial-canvas min-h-screen flex flex-col text-[#171717]">
      {/* PRIMARY BLACK HORIZONTAL HEADER (#000000) */}
      <header className="sticky top-0 z-40 bg-[#000000] text-white border-b border-white/10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Left: Wordmark + Dynamic Top Navigation */}
          <div className="flex items-center gap-6 min-w-0">
            <Link
              to={
                user?.role === 'DOCTOR'
                  ? '/doctor/dashboard'
                  : user?.role === 'HEALTH_ADMIN'
                  ? '/admin/dashboard'
                  : '/dashboard'
              }
              className="shrink-0"
            >
              <BrandLogo onDark />
            </Link>

            {/* Desktop Horizontal Nav */}
            <nav className="hidden lg:flex items-center gap-1" aria-label="Primary Navigation">
              {user?.role === 'RANGER' &&
                RANGER_GROUPS.map((group) => {
                  const isGroupActive = group.items.some((item) =>
                    location.pathname.startsWith(item.to)
                  );
                  const isOpen = openDropdown === group.label;
                  return (
                    <div
                      key={group.label}
                      className="relative"
                      onMouseEnter={() => setOpenDropdown(group.label)}
                      onMouseLeave={() => setOpenDropdown(null)}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenDropdown((cur) => (cur === group.label ? null : group.label))
                        }
                        className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors ${
                          isGroupActive
                            ? 'text-[#2DD4BF]'
                            : 'text-white/90 hover:text-[#2DD4BF]'
                        }`}
                      >
                        <span>{group.label}</span>
                        <ChevronDown className="h-3.5 w-3.5 opacity-80" />
                      </button>

                      {isOpen && (
                        <div className="absolute left-0 top-full pt-1 w-56 z-50">
                          <div className="rounded-lg border border-[#E5E8E8] bg-white p-1.5 shadow-xl text-[#171717]">
                            {group.items.map((item) => {
                              const Icon = item.icon;
                              return (
                                <NavLink
                                  key={item.to}
                                  to={item.to}
                                  className={({ isActive }) =>
                                    `flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                                      isActive
                                        ? 'bg-[#E4F1F3] text-[#07858A] font-semibold'
                                        : 'text-[#171717] hover:bg-[#F7F9F9] hover:text-[#07858A]'
                                    }`
                                  }
                                >
                                  <Icon className="h-3.5 w-3.5 shrink-0" />
                                  <span>{item.label}</span>
                                </NavLink>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

              {user?.role === 'DOCTOR' &&
                DOCTOR_LINKS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `px-3 py-2 text-xs font-semibold rounded-md transition-colors ${
                        isActive ? 'text-[#2DD4BF]' : 'text-white/90 hover:text-[#2DD4BF]'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}

              {user?.role === 'HEALTH_ADMIN' &&
                ADMIN_LINKS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `px-3 py-2 text-xs font-semibold rounded-md transition-colors ${
                        isActive ? 'text-[#2DD4BF]' : 'text-white/90 hover:text-[#2DD4BF]'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
            </nav>
          </div>

          {/* Right: Search, Quick Add, Notifications, Profile, Mobile Hamburger */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Search Toggle / Bar */}
            {searchOpen ? (
              <form onSubmit={handleSearchSubmit} className="hidden sm:flex items-center">
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Jump to page..."
                  className="w-44 rounded-md border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white placeholder-white/60 focus:border-[#2DD4BF] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="ml-1 p-1 text-white/70 hover:text-white"
                  aria-label="Close search"
                >
                  <X className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full text-white/85 hover:bg-white/10 hover:text-[#2DD4BF]"
                aria-label="Search modules"
              >
                <Search className="h-4 w-4" />
              </button>
            )}

            {/* Quick Add (Ranger) */}
            {user?.role === 'RANGER' && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setQuickAddOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#07858A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#05696D]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Quick Add</span>
                </button>
                {quickAddOpen && (
                  <div className="absolute right-0 mt-2 w-48 rounded-lg border border-[#E5E8E8] bg-white p-1.5 shadow-xl text-[#171717] z-50">
                    <button
                      type="button"
                      onClick={() => navigate('/capsules?new=1')}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium hover:bg-[#F7F9F9]"
                    >
                      <Pill className="h-3.5 w-3.5 text-[#07858A]" /> Add Power Capsule
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/symptoms')}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium hover:bg-[#F7F9F9]"
                    >
                      <HeartPulse className="h-3.5 w-3.5 text-[#B45309]" /> Log Symptom
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/appointments?new=1')}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium hover:bg-[#F7F9F9]"
                    >
                      <CalendarClock className="h-3.5 w-3.5 text-[#07858A]" /> Book Appointment
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Notification Bell */}
            {user?.role === 'RANGER' && (
              <button
                type="button"
                onClick={() => navigate('/notifications')}
                className="relative flex h-8 w-8 items-center justify-center rounded-full text-white/85 hover:bg-white/10 hover:text-[#2DD4BF]"
                aria-label={`Notifications (${unreadCount} unread)`}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#07858A] px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            {/* Profile & Role Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-xs hover:border-[#2DD4BF]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#07858A] text-[11px] font-bold text-white">
                  {user?.fullName?.[0] || 'R'}
                </span>
                <span className="hidden md:inline font-medium text-white max-w-[110px] truncate">
                  {user?.fullName}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-white/70" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-lg border border-[#E5E8E8] bg-white p-2 shadow-xl text-[#171717] z-50">
                  <div className="border-b border-[#E5E8E8] px-2.5 py-2">
                    <p className="text-xs font-bold text-[#171717]">{user?.fullName}</p>
                    <p className="text-[11px] text-[#666666]">{user?.email}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-[#07858A]">
                      {user?.role.replace('_', ' ')} • {user?.rangerId}
                    </p>
                  </div>

                  <div className="py-1.5 border-b border-[#E5E8E8]">
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#666666]">
                      Switch Role Workspace
                    </p>
                    {(['RANGER', 'DOCTOR', 'HEALTH_ADMIN'] as UserRole[]).map((role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => handleRoleSwitch(role)}
                        className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs ${
                          user?.role === role
                            ? 'bg-[#E4F1F3] text-[#07858A] font-semibold'
                            : 'text-[#171717] hover:bg-[#F7F9F9]'
                        }`}
                      >
                        <span>{role.replace('_', ' ')}</span>
                        {user?.role === role && <span>Active</span>}
                      </button>
                    ))}
                  </div>

                  <div className="pt-1.5">
                    {user?.role === 'RANGER' && (
                      <button
                        type="button"
                        onClick={() => navigate('/settings')}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-[#171717] hover:bg-[#F7F9F9]"
                      >
                        <Settings className="h-3.5 w-3.5 text-[#07858A]" /> Settings & Care Grants
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile Hamburger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden rounded-md p-1.5 text-white hover:bg-white/10"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-white/10 bg-[#111111] px-4 py-4 space-y-4 max-h-[80vh] overflow-y-auto">
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/60" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to page..."
                className="w-full rounded-md border border-white/20 bg-white/10 py-2 pl-9 pr-3 text-xs text-white placeholder-white/60"
              />
            </form>
            <div className="grid grid-cols-2 gap-1.5">
              {allFlatLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium ${
                        isActive
                          ? 'bg-[#07858A] text-white'
                          : 'text-white/85 hover:bg-white/10'
                      }`
                    }
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* SECONDARY PALE BLUE INFORMATION STRIP (#E4F1F3) */}
      <div className="bg-[#E4F1F3] border-b border-[#CFE4E7] text-[#171717]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          {user?.role === 'RANGER' && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              <span>
                <strong className="text-[#07858A]">Today’s Schedule:</strong> {takenDoses} of{' '}
                {doses.length} doses taken
              </span>
              <span>
                <strong className="text-[#07858A]">Appointments:</strong> {upcomingApts} upcoming
              </span>
              <span>
                <strong className="text-[#07858A]">Calendar Sync:</strong>{' '}
                {googleCalendarConnected ? 'Google Calendar Connected' : 'Not Connected'}
              </span>
            </div>
          )}

          {user?.role === 'DOCTOR' && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              <span>
                <strong className="text-[#07858A]">Verification:</strong>{' '}
                {user.doctorVerified === false ? 'Pending Admin Review' : 'Verified Clinician'}
              </span>
              <span>
                <strong className="text-[#07858A]">Shared Rangers:</strong> {assignedRangers.length}{' '}
                active Care Grants
              </span>
              <span>
                <strong className="text-[#07858A]">Upcoming Visits:</strong> {upcomingApts}
              </span>
            </div>
          )}

          {user?.role === 'HEALTH_ADMIN' && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              <span>
                <strong className="text-[#07858A]">System Health:</strong> 99.2% operational
              </span>
              <span>
                <strong className="text-[#07858A]">Pending Verifications:</strong> {pendingDocs}{' '}
                clinician(s)
              </span>
              <span>
                <strong className="text-[#07858A]">Queue Failures (24h):</strong> {failedJobs}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2 text-[11px]">
            {isDemoSession ? (
              <span className="text-[#666666]">
                <strong className="text-[#171717]">Sample Data Mode</strong> •{' '}
                <Link to="/login" className="font-semibold text-[#07858A] underline">
                  Sign in for live /api/v1 sync
                </Link>
              </span>
            ) : (
              <span className="font-semibold text-[#15803D]">Live Backend Session (/api/v1)</span>
            )}
            <span
              className={`rounded-full px-2 py-0.5 font-semibold ${
                apiConnected
                  ? 'bg-white text-[#15803D] border border-[#BBF7D0]'
                  : 'bg-white text-[#666666] border border-[#E5E8E8]'
              }`}
            >
              {apiConnected ? 'API Live' : 'API Offline'}
            </span>
          </div>
        </div>
      </div>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-8">
        <Outlet />
      </main>

      {/* CLEAN EDITORIAL FOOTER */}
      <footer className="border-t border-[#E5E8E8] bg-[#F7F9F9] px-4 sm:px-6 py-8">
        <div className="max-w-[1280px] mx-auto flex flex-col md:flex-row justify-between gap-6 text-xs text-[#666666]">
          <div className="max-w-md space-y-2">
            <BrandLogo />
            <p className="leading-relaxed">
              Ranger MED-CORE provides personal medication tracking, educational wellness insights,
              and consent-based clinician coordination. Automated summaries and symptom guidance are
              informational only and never replace professional medical advice.
            </p>
          </div>
          <div className="flex flex-wrap gap-8">
            <div className="space-y-1.5">
              <p className="font-bold uppercase tracking-wider text-[10px] text-[#171717]">
                Health Tools
              </p>
              <div className="flex flex-col gap-1">
                <Link to="/capsules" className="hover:text-[#07858A]">Power Capsules</Link>
                <Link to="/doses" className="hover:text-[#07858A]">Dose Tracker</Link>
                <Link to="/symptoms" className="hover:text-[#07858A]">Symptom Checker</Link>
                <Link to="/hospitals" className="hover:text-[#07858A]">Nearby Hospitals</Link>
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="font-bold uppercase tracking-wider text-[10px] text-[#171717]">
                Care & Privacy
              </p>
              <div className="flex flex-col gap-1">
                <Link to="/doctors" className="hover:text-[#07858A]">Find a Doctor</Link>
                <Link to="/appointments" className="hover:text-[#07858A]">Appointments</Link>
                <Link to="/settings" className="hover:text-[#07858A]">Care Grants & Settings</Link>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
