import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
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
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

const RANGER_NAV: NavItem[] = [
  { label: 'Command Center', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Power Capsules', to: '/capsules', icon: Pill },
  { label: 'Dose Tracker', to: '/doses', icon: Clock },
  { label: 'Health Timeline', to: '/timeline', icon: Activity },
  { label: 'Symptom Checker', to: '/symptoms', icon: HeartPulse },
  { label: 'AI Health Assistant', to: '/assistant', icon: Bot },
  { label: 'Find a Doctor', to: '/doctors', icon: Stethoscope },
  { label: 'Appointments', to: '/appointments', icon: CalendarClock },
  { label: 'Nearby Hospitals', to: '/hospitals', icon: Hospital },
  { label: 'Morphin Grid Calendar', to: '/calendar', icon: Calendar },
  { label: 'Health Insights', to: '/insights', icon: BarChart3 },
  { label: 'Notifications', to: '/notifications', icon: Bell },
  { label: 'Settings', to: '/settings', icon: Settings },
];

const DOCTOR_NAV: NavItem[] = [
  { label: 'Doctor Console', to: '/doctor/dashboard', icon: LayoutDashboard },
  { label: 'Appointments', to: '/doctor/appointments', icon: CalendarClock },
  { label: 'Assigned Rangers', to: '/doctor/rangers', icon: Users },
  { label: 'Availability', to: '/doctor/availability', icon: Calendar },
  { label: 'Doctor Profile', to: '/doctor/profile', icon: Stethoscope },
];

const ADMIN_NAV: NavItem[] = [
  { label: 'Admin Console', to: '/admin/dashboard', icon: ShieldCheck },
  { label: 'User Management', to: '/admin/users', icon: Users },
  { label: 'Doctor Verifications', to: '/admin/verifications', icon: FileCheck2 },
  { label: 'System & Jobs', to: '/admin/jobs', icon: ServerCog },
  { label: 'Audit Logs', to: '/admin/audit', icon: ShieldAlert },
];

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Command Center',
  '/capsules': 'Power Capsules',
  '/doses': 'Dose Tracker',
  '/timeline': 'Health Timeline',
  '/symptoms': 'Symptom Checker',
  '/assistant': 'AI Health Assistant',
  '/doctors': 'Find a Doctor',
  '/appointments': 'Appointments',
  '/hospitals': 'Nearby Hospitals',
  '/calendar': 'Morphin Grid Calendar',
  '/insights': 'Health Insights & Analytics',
  '/notifications': 'Notifications Center',
  '/settings': 'Ranger Profile & Settings',
  '/doctor/dashboard': 'Doctor Command Console',
  '/doctor/appointments': 'Appointment Management',
  '/doctor/rangers': 'Assigned Rangers (CareGrant)',
  '/doctor/availability': 'Availability Schedule',
  '/doctor/profile': 'Doctor Profile',
  '/admin/dashboard': 'Health Admin Console',
  '/admin/users': 'User Management',
  '/admin/verifications': 'Doctor Verifications',
  '/admin/jobs': 'Background Jobs & Sync Health',
  '/admin/audit': 'Restricted Audit Logs',
};

export const AppShell: React.FC = () => {
  const { user, logout, switchDemoRole } = useAuth();
  const { notifications } = useAppData();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [nowStr, setNowStr] = useState(() => format(new Date(), 'EEE, MMM d • HH:mm'));

  useEffect(() => {
    const timer = setInterval(() => {
      setNowStr(format(new Date(), 'EEE, MMM d • HH:mm'));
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

  const currentTitle = useMemo(() => {
    if (ROUTE_TITLES[location.pathname]) return ROUTE_TITLES[location.pathname];
    if (location.pathname.startsWith('/capsules/')) return 'Capsule Details';
    if (location.pathname.startsWith('/doctors/')) return 'Doctor Profile';
    return 'Command Center';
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
    <div className="flex h-full flex-col justify-between bg-[#0B1220] border-r border-slate-800/80">
      <div>
        <div className="flex h-16 items-center justify-between px-4 border-b border-slate-800/80">
          <BrandLogo compact={!isMobile && collapsed} />
          {!isMobile ? (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-slate-800 hover:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#00D4FF]"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-slate-800 hover:text-[#F8FAFC]"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav className="mt-3 space-y-1 px-2.5 overflow-y-auto max-h-[calc(100vh-14rem)]" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-[#00D4FF]/12 text-[#00D4FF] border border-[#00D4FF]/30 shadow-[0_0_12px_rgba(0,212,255,0.08)]'
                      : 'text-[#94A3B8] hover:bg-slate-800/60 hover:text-[#F8FAFC] border border-transparent'
                  }`
                }
                title={!isMobile && collapsed ? item.label : undefined}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  {(isMobile || !collapsed) && <span className="truncate">{item.label}</span>}
                </div>
                {(isMobile || !collapsed) && item.badge && item.badge > 0 ? (
                  <span className="ml-2 rounded-full bg-[#00D4FF] px-1.5 py-0.5 text-[10px] font-bold text-[#080D18]">
                    {item.badge}
                  </span>
                ) : null}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-800/80 p-3 space-y-2.5">
        {(isMobile || !collapsed) && user && (
          <div className="rounded-xl bg-[#151F30]/80 border border-slate-800 p-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#00D4FF]/15 border border-[#00D4FF]/35 font-display text-xs font-bold text-[#00D4FF]">
                {user.fullName
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#F8FAFC]">{user.fullName}</p>
                <p className="truncate text-[10px] font-mono text-[#00D4FF]">{user.role}</p>
              </div>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-800 px-3 py-2 text-xs font-medium text-[#94A3B8] hover:border-[#EF4444]/40 hover:bg-[#EF4444]/10 hover:text-[#F87171] transition-colors"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(isMobile || !collapsed) && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="morphin-grid-bg min-h-screen flex text-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[74px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile / Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">{renderSidebarContent(true)}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-800/80 bg-[#080D18]/85 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-[#94A3B8] hover:bg-slate-800 hover:text-[#F8FAFC]"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                <span>Ranger Med-Core</span>
                <span>/</span>
                <span className="text-[#00D4FF]">{user?.role || 'RANGER'}</span>
              </div>
              <h1 className="truncate font-display text-base sm:text-lg font-semibold text-[#F8FAFC]">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Global Search */}
            <form onSubmit={handleSearchSubmit} className="hidden md:flex relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to module..."
                aria-label="Global search"
                className="w-48 lg:w-64 rounded-xl border border-slate-800 bg-[#101827] py-1.5 pl-9 pr-3 text-xs text-[#F8FAFC] placeholder-[#64748B] focus:border-[#00D4FF]/50 focus:outline-none"
              />
            </form>

            {/* Date & Time */}
            <div className="hidden xl:flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#101827] px-3 py-1.5 text-xs font-mono text-[#94A3B8]">
              <span>{nowStr}</span>
            </div>

            {/* Quick Add (Ranger only) */}
            {user?.role === 'RANGER' && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setQuickAddOpen((v) => !v)}
                  className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#3478F6] px-3 py-1.5 text-xs font-semibold text-[#080D18] shadow-[0_0_14px_rgba(0,212,255,0.25)] hover:opacity-95"
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Quick Add</span>
                </button>
                {quickAddOpen && (
                  <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-700 bg-[#151F30] p-1.5 shadow-xl z-40">
                    <button
                      type="button"
                      onClick={() => navigate('/capsules?new=1')}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-[#F8FAFC] hover:bg-slate-800"
                    >
                      <Pill className="h-3.5 w-3.5 text-[#00D4FF]" /> Add Power Capsule
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/symptoms')}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-[#F8FAFC] hover:bg-slate-800"
                    >
                      <HeartPulse className="h-3.5 w-3.5 text-[#F59E0B]" /> Log Symptom
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/appointments?new=1')}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-[#F8FAFC] hover:bg-slate-800"
                    >
                      <CalendarClock className="h-3.5 w-3.5 text-[#3478F6]" /> Book Appointment
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Notifications Bell */}
            {user?.role === 'RANGER' && (
              <button
                type="button"
                onClick={() => navigate('/notifications')}
                className="relative rounded-xl border border-slate-800 bg-[#101827] p-2 text-[#94A3B8] hover:border-[#00D4FF]/40 hover:text-[#F8FAFC]"
                aria-label={`Notifications (${unreadCount} unread)`}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#00D4FF] px-1 text-[10px] font-bold text-[#080D18]">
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
                className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#101827] px-2.5 py-1.5 text-xs hover:border-[#00D4FF]/40"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#00D4FF]/15 font-display text-[11px] font-bold text-[#00D4FF]">
                  {user?.fullName?.[0] || 'R'}
                </span>
                <span className="hidden sm:inline font-medium text-[#F8FAFC] max-w-[110px] truncate">
                  {user?.fullName}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#94A3B8]" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-700 bg-[#151F30] p-2 shadow-xl z-40">
                  <div className="border-b border-slate-800 px-2.5 py-2">
                    <p className="text-xs font-semibold text-[#F8FAFC]">{user?.fullName}</p>
                    <p className="text-[11px] text-[#94A3B8]">{user?.email}</p>
                    <p className="mt-1 text-[10px] font-mono text-[#00D4FF]">
                      ID: {user?.rangerId}
                    </p>
                  </div>

                  <div className="py-1.5 border-b border-slate-800">
                    <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Demo Role Switcher
                    </p>
                    {(['RANGER', 'DOCTOR', 'HEALTH_ADMIN'] as UserRole[]).map((role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => handleRoleSwitch(role)}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                          user?.role === role
                            ? 'bg-[#00D4FF]/15 text-[#00D4FF] font-semibold'
                            : 'text-[#94A3B8] hover:bg-slate-800 hover:text-[#F8FAFC]'
                        }`}
                      >
                        <span>{role}</span>
                        {user?.role === role && <span>Active</span>}
                      </button>
                    ))}
                  </div>

                  <div className="pt-1.5">
                    {user?.role === 'RANGER' && (
                      <button
                        type="button"
                        onClick={() => navigate('/settings')}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[#94A3B8] hover:bg-slate-800 hover:text-[#F8FAFC]"
                      >
                        <Settings className="h-3.5 w-3.5" /> Settings & Permissions
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[#F87171] hover:bg-[#EF4444]/10"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation (Ranger) */}
      {user?.role === 'RANGER' && (
        <nav
          className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden items-center justify-around border-t border-slate-800 bg-[#0B1220]/95 py-2 backdrop-blur-md"
          aria-label="Mobile Quick Navigation"
        >
          {[
            { label: 'Home', to: '/dashboard', icon: LayoutDashboard },
            { label: 'Capsules', to: '/capsules', icon: Pill },
            { label: 'Doses', to: '/doses', icon: Clock },
            { label: 'Symptoms', to: '/symptoms', icon: HeartPulse },
            { label: 'AI', to: '/assistant', icon: Bot },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                    isActive ? 'text-[#00D4FF]' : 'text-[#94A3B8]'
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
