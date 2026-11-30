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
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCheck2,
  HeartPulse,
  Hospital,
  Info,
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
import { format } from 'date-fns';

interface NavItem {
  label: string;
  to: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

const RANGER_NAV: NavItem[] = [
  { label: 'Today Overview', to: '/dashboard', group: 'Daily Health', icon: LayoutDashboard },
  { label: 'Power Capsules', to: '/capsules', group: 'Daily Health', icon: Pill },
  { label: 'Dose Tracker', to: '/doses', group: 'Daily Health', icon: Clock },
  { label: 'Health Timeline', to: '/timeline', group: 'Daily Health', icon: Activity },
  { label: 'Symptom Checker', to: '/symptoms', group: 'Guidance & Insights', icon: HeartPulse },
  { label: 'AI Health Assistant', to: '/assistant', group: 'Guidance & Insights', icon: Bot },
  { label: 'Health Insights', to: '/insights', group: 'Guidance & Insights', icon: BarChart3 },
  { label: 'Find a Doctor', to: '/doctors', group: 'Care & Clinics', icon: Stethoscope },
  { label: 'Appointments', to: '/appointments', group: 'Care & Clinics', icon: CalendarClock },
  { label: 'Nearby Hospitals', to: '/hospitals', group: 'Care & Clinics', icon: Hospital },
  { label: 'Health Calendar', to: '/calendar', group: 'Care & Clinics', icon: Calendar },
  { label: 'Notifications', to: '/notifications', group: 'Account & Privacy', icon: Bell },
  { label: 'Settings & Care Grants', to: '/settings', group: 'Account & Privacy', icon: Settings },
];

const DOCTOR_NAV: NavItem[] = [
  { label: 'Clinician Overview', to: '/doctor/dashboard', group: 'Practice', icon: LayoutDashboard },
  { label: 'Appointments', to: '/doctor/appointments', group: 'Practice', icon: CalendarClock },
  { label: 'Shared Rangers', to: '/doctor/rangers', group: 'Practice', icon: Users },
  { label: 'Availability', to: '/doctor/availability', group: 'Practice', icon: Calendar },
  { label: 'Doctor Profile', to: '/doctor/profile', group: 'Practice', icon: Stethoscope },
];

const ADMIN_NAV: NavItem[] = [
  { label: 'Operations Overview', to: '/admin/dashboard', group: 'Operations', icon: ShieldCheck },
  { label: 'User Management', to: '/admin/users', group: 'Operations', icon: Users },
  { label: 'Doctor Verifications', to: '/admin/verifications', group: 'Operations', icon: FileCheck2 },
  { label: 'System & Jobs', to: '/admin/jobs', group: 'Operations', icon: ServerCog },
  { label: 'Audit Activity', to: '/admin/audit', group: 'Operations', icon: ShieldAlert },
];

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Your Daily Health Overview',
  '/capsules': 'Medications & Power Capsules',
  '/doses': 'Daily Dose Tracker',
  '/timeline': 'Health Activity Timeline',
  '/symptoms': 'Guided Symptom Checker',
  '/assistant': 'Health Assistant',
  '/doctors': 'Find a Verified Doctor',
  '/appointments': 'Your Appointments',
  '/hospitals': 'Nearby Hospitals & Clinics',
  '/calendar': 'Health & Medication Calendar',
  '/insights': 'Health Insights & Trends',
  '/notifications': 'Notifications & Reminders',
  '/settings': 'Profile, Privacy & Care Grants',
  '/doctor/dashboard': 'Clinician Workspace',
  '/doctor/appointments': 'Patient Appointments',
  '/doctor/rangers': 'Shared Ranger Records',
  '/doctor/availability': 'Clinic Availability',
  '/doctor/profile': 'Clinician Profile & Verification',
  '/admin/dashboard': 'Platform Operations Overview',
  '/admin/users': 'Account Management',
  '/admin/verifications': 'Clinician Verification Queue',
  '/admin/jobs': 'Background Jobs & Sync Health',
  '/admin/audit': 'Operational Audit Activity',
};

export const AppShell: React.FC = () => {
  const { user, isDemoSession, logout, switchDemoRole } = useAuth();
  const { notifications, apiConnected } = useAppData();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [nowStr, setNowStr] = useState(() => format(new Date(), 'EEE, MMM d • h:mm a'));

  useEffect(() => {
    const timer = setInterval(() => {
      setNowStr(format(new Date(), 'EEE, MMM d • h:mm a'));
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setQuickAddOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const navItems = useMemo(() => {
    if (user?.role === 'DOCTOR') return DOCTOR_NAV;
    if (user?.role === 'HEALTH_ADMIN') return ADMIN_NAV;
    return RANGER_NAV.map((item) =>
      item.to === '/notifications' ? { ...item, badge: unreadCount } : item
    );
  }, [user?.role, unreadCount]);

  const groupedNav = useMemo(() => {
    const groups = new Map<string, NavItem[]>();
    for (const item of navItems) {
      const list = groups.get(item.group) || [];
      list.push(item);
      groups.set(item.group, list);
    }
    return Array.from(groups.entries());
  }, [navItems]);

  const currentTitle = useMemo(() => {
    if (ROUTE_TITLES[location.pathname]) return ROUTE_TITLES[location.pathname];
    if (location.pathname.startsWith('/capsules/')) return 'Medication Details';
    if (location.pathname.startsWith('/doctors/')) return 'Clinician Profile';
    return 'Health Overview';
  }, [location.pathname]);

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
    const match = navItems.find((n) => n.label.toLowerCase().includes(q));
    if (match) {
      navigate(match.to);
      setSearchQuery('');
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col justify-between bg-[#FFFFFF] border-r border-[#E5E0D5]">
      <div>
        <div className="px-4 pt-4 pb-3 border-b border-[#E5E0D5]">
          <div className="flex items-center justify-between">
            <BrandLogo compact={!isMobile && collapsed} />
            {!isMobile ? (
              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                className="rounded-lg p-1.5 text-[#6A7F79] hover:bg-[#F3F1EC] hover:text-[#16302B]"
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-[#6A7F79] hover:bg-[#F3F1EC] hover:text-[#16302B]"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          {(isMobile || !collapsed) && (
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl border border-[#E5E0D5] bg-[#FAF9F6] p-1">
              {(['RANGER', 'DOCTOR', 'HEALTH_ADMIN'] as UserRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => handleRoleSwitch(role)}
                  className={`rounded-lg px-1.5 py-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                    user?.role === role
                      ? 'bg-[#0E7C7B] text-white'
                      : 'text-[#415953] hover:text-[#16302B]'
                  }`}
                >
                  {role === 'HEALTH_ADMIN' ? 'Admin' : role === 'DOCTOR' ? 'Doctor' : 'Ranger'}
                </button>
              ))}
            </div>
          )}
        </div>

        <nav
          className="mt-2 px-2.5 overflow-y-auto max-h-[calc(100vh-16.5rem)] space-y-4 py-2"
          aria-label="Primary Navigation"
        >
          {groupedNav.map(([groupName, items]) => (
            <div key={groupName} className="space-y-0.5">
              {(isMobile || !collapsed) && (
                <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#6A7F79]">
                  {groupName}
                </p>
              )}
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `group flex items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium transition-colors ${
                        isActive
                          ? 'bg-[#E8F3F2] text-[#0E7C7B] font-semibold'
                          : 'text-[#415953] hover:bg-[#F3F1EC] hover:text-[#16302B]'
                      }`
                    }
                    title={!isMobile && collapsed ? item.label : undefined}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" />
                      {(isMobile || !collapsed) && <span className="truncate">{item.label}</span>}
                    </div>
                    {(isMobile || !collapsed) && item.badge && item.badge > 0 ? (
                      <span className="ml-2 rounded-full bg-[#0E7C7B] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {item.badge}
                      </span>
                    ) : null}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-[#E5E0D5] p-3 space-y-2">
        {(isMobile || !collapsed) && user && (
          <div className="rounded-xl bg-[#FAF9F6] border border-[#E5E0D5] p-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8F3F2] border border-[#B7D9D7] text-xs font-bold text-[#0E7C7B]">
                {user.fullName
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#16302B]">{user.fullName}</p>
                <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#0E7C7B]">
                  {user.role.replace('_', ' ')}
                </p>
              </div>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E5E0D5] px-3 py-2 text-xs font-semibold text-[#415953] hover:border-[#B33A3A]/40 hover:bg-[#FCECEC] hover:text-[#B33A3A] transition-colors"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(isMobile || !collapsed) && <span>Sign out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="editorial-canvas min-h-screen flex text-[#16302B]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[74px]' : 'w-[268px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#16302B]/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">{renderSidebarContent(true)}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Consistent Editorial Site Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E5E0D5] bg-[#FFFFFF]/95 px-4 sm:px-7 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-[#E5E0D5] bg-[#FAF9F6] p-2 text-[#415953] hover:text-[#16302B]"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-[#6A7F79]">
                <span>Ranger MED-CORE</span>
                <span>/</span>
                <span className="text-[#0E7C7B] font-semibold">
                  {user?.role === 'HEALTH_ADMIN' ? 'Health Admin' : user?.role === 'DOCTOR' ? 'Clinician' : 'Ranger'}
                </span>
              </div>
              <h1 className="truncate font-serif-editorial text-lg sm:text-xl font-semibold text-[#16302B]">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <form onSubmit={handleSearchSubmit} className="hidden md:flex relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6A7F79]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search health topics..."
                aria-label="Search modules"
                className="w-44 lg:w-56 rounded-full border border-[#E5E0D5] bg-[#FAF9F6] py-1.5 pl-8 pr-3 text-xs text-[#16302B] placeholder-[#6A7F79] focus:border-[#0E7C7B] focus:bg-white"
              />
            </form>

            <div className="hidden xl:flex items-center rounded-full border border-[#E5E0D5] bg-[#FAF9F6] px-3 py-1 text-xs text-[#415953]">
              <span>{nowStr}</span>
            </div>

            {user?.role === 'RANGER' && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setQuickAddOpen((v) => !v)}
                  className="flex items-center gap-1.5 rounded-full bg-[#0E7C7B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0A6261]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Quick Add</span>
                </button>
                {quickAddOpen && (
                  <div className="absolute right-0 mt-2 w-52 rounded-2xl border border-[#E5E0D5] bg-white p-1.5 shadow-xl z-40">
                    <button
                      type="button"
                      onClick={() => navigate('/capsules?new=1')}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#16302B] hover:bg-[#FAF9F6]"
                    >
                      <Pill className="h-3.5 w-3.5 text-[#0E7C7B]" /> Add Power Capsule
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/symptoms')}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#16302B] hover:bg-[#FAF9F6]"
                    >
                      <HeartPulse className="h-3.5 w-3.5 text-[#9A6314]" /> Log Symptom
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/appointments?new=1')}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#16302B] hover:bg-[#FAF9F6]"
                    >
                      <CalendarClock className="h-3.5 w-3.5 text-[#0E7C7B]" /> Book Appointment
                    </button>
                  </div>
                )}
              </div>
            )}

            {user?.role === 'RANGER' && (
              <button
                type="button"
                onClick={() => navigate('/notifications')}
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E0D5] bg-[#FAF9F6] text-[#415953] hover:border-[#0E7C7B] hover:text-[#16302B]"
                aria-label={`Notifications (${unreadCount} unread)`}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0E7C7B] px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-full border border-[#E5E0D5] bg-[#FAF9F6] px-2.5 py-1 text-xs hover:border-[#0E7C7B]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E8F3F2] text-[11px] font-bold text-[#0E7C7B]">
                  {user?.fullName?.[0] || 'R'}
                </span>
                <span className="hidden sm:inline font-semibold text-[#16302B] max-w-[120px] truncate">
                  {user?.fullName}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#6A7F79]" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-[#E5E0D5] bg-white p-2 shadow-xl z-40">
                  <div className="border-b border-[#E5E0D5] px-2.5 py-2">
                    <p className="text-xs font-semibold text-[#16302B]">{user?.fullName}</p>
                    <p className="text-[11px] text-[#415953]">{user?.email}</p>
                    <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-[#0E7C7B]">
                      ID: {user?.rangerId}
                    </p>
                  </div>

                  <div className="py-1.5 border-b border-[#E5E0D5]">
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6A7F79]">
                      Switch Workspace Role
                    </p>
                    {(['RANGER', 'DOCTOR', 'HEALTH_ADMIN'] as UserRole[]).map((role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => handleRoleSwitch(role)}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                          user?.role === role
                            ? 'bg-[#E8F3F2] text-[#0E7C7B] font-semibold'
                            : 'text-[#415953] hover:bg-[#FAF9F6] hover:text-[#16302B]'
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
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[#415953] hover:bg-[#FAF9F6] hover:text-[#16302B]"
                      >
                        <Settings className="h-3.5 w-3.5" /> Settings & Care Grants
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#B33A3A] hover:bg-[#FCECEC]"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Transparent Data Source Notice Banner */}
        <div className="border-b border-[#E5E0D5] bg-[#F3F1EC] px-4 sm:px-7 py-2 text-xs text-[#415953]">
          <div className="max-w-[1220px] mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Info className="h-3.5 w-3.5 text-[#0E7C7B] shrink-0" />
              {isDemoSession ? (
                <span>
                  <strong className="text-[#16302B]">Sample Data Mode:</strong> You are viewing illustrative demo health records.{' '}
                  <Link to="/login" className="font-semibold text-[#0E7C7B] underline">
                    Sign in with a backend account
                  </Link>{' '}
                  to sync live records from <code className="text-[11px]">/api/v1</code>.
                </span>
              ) : (
                <span>
                  <strong className="text-[#1F6E4A]">Live Backend Session:</strong> Connected to Express <code className="text-[11px]">/api/v1</code>.
                </span>
              )}
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                apiConnected
                  ? 'bg-[#E9F5EE] text-[#1F6E4A]'
                  : 'bg-white border border-[#E5E0D5] text-[#6A7F79]'
              }`}
            >
              {apiConnected ? 'API Reachable' : 'API Offline (Fallback Ready)'}
            </span>
          </div>
        </div>

        <main className="flex-1 px-4 py-7 sm:px-7 max-w-[1220px] w-full mx-auto">
          <Outlet />
        </main>

        {/* Consistent Warm Editorial Footer */}
        <footer className="border-t border-[#E5E0D5] bg-[#F3F1EC] px-4 py-8 sm:px-7 pb-24 lg:pb-8">
          <div className="max-w-[1220px] mx-auto flex flex-col md:flex-row justify-between gap-6 text-xs text-[#415953]">
            <div className="max-w-md space-y-2">
              <BrandLogo />
              <p className="leading-relaxed">
                Ranger MED-CORE provides personal medication tracking, educational insights, and
                clinician coordination. Automated summaries and symptom guidance are informational
                only and never replace professional medical advice or emergency care.
              </p>
            </div>
            <div className="flex flex-wrap gap-8">
              <div className="space-y-1.5">
                <p className="font-bold uppercase tracking-wider text-[10px] text-[#6A7F79]">
                  Health Tools
                </p>
                <div className="flex flex-col gap-1">
                  <Link to="/capsules" className="hover:text-[#0E7C7B]">Power Capsules</Link>
                  <Link to="/doses" className="hover:text-[#0E7C7B]">Dose Tracker</Link>
                  <Link to="/symptoms" className="hover:text-[#0E7C7B]">Symptom Checker</Link>
                  <Link to="/hospitals" className="hover:text-[#0E7C7B]">Nearby Hospitals</Link>
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="font-bold uppercase tracking-wider text-[10px] text-[#6A7F79]">
                  Privacy & Care
                </p>
                <div className="flex flex-col gap-1">
                  <Link to="/settings" className="hover:text-[#0E7C7B]">Care Grants & Consent</Link>
                  <Link to="/doctors" className="hover:text-[#0E7C7B]">Find a Doctor</Link>
                  <Link to="/assistant" className="hover:text-[#0E7C7B]">AI Health Assistant</Link>
                </div>
              </div>
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Dock */}
      {user?.role === 'RANGER' && (
        <nav
          className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden items-center justify-around border-t border-[#E5E0D5] bg-white/95 py-2 backdrop-blur-sm"
          aria-label="Mobile Quick Navigation"
        >
          {[
            { label: 'Today', to: '/dashboard', icon: LayoutDashboard },
            { label: 'Capsules', to: '/capsules', icon: Pill },
            { label: 'Doses', to: '/doses', icon: Clock },
            { label: 'Symptoms', to: '/symptoms', icon: HeartPulse },
            { label: 'Assistant', to: '/assistant', icon: Bot },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-semibold ${
                    isActive ? 'text-[#0E7C7B]' : 'text-[#6A7F79]'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      )}
    </div>
  );
};
