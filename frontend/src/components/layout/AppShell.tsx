import React, { useEffect, useMemo, useRef, useState } from 'react';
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
      { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
      { label: 'Medications', to: '/capsules', icon: Pill },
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
      { label: 'Calendar', to: '/calendar', icon: Calendar },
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
  const { user, logout } = useAuth();
  const { notifications, apiConnected } = useAppData();
  const location = useLocation();
  const navigate = useNavigate();

  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const headerRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const quickAddRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const closeAllMenus = () => {
    setOpenDropdown(null);
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    setQuickAddOpen(false);
  };

  useEffect(() => {
    closeAllMenus();
  }, [location.pathname, location.search]);

  useEffect(() => {
    const anyOpen = Boolean(openDropdown || quickAddOpen || profileMenuOpen || searchOpen || mobileMenuOpen);
    if (!anyOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;

      if (openDropdown && navRef.current && !navRef.current.contains(target)) {
        setOpenDropdown(null);
      }
      if (quickAddOpen && quickAddRef.current && !quickAddRef.current.contains(target)) {
        setQuickAddOpen(false);
      }
      if (profileMenuOpen && profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
      if (searchOpen && searchRef.current && !searchRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (mobileMenuOpen && headerRef.current && !headerRef.current.contains(target)) {
        setMobileMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeAllMenus();
        setSearchOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openDropdown, quickAddOpen, profileMenuOpen, searchOpen, mobileMenuOpen]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const allFlatLinks = useMemo(() => {
    if (user?.role === 'DOCTOR') return DOCTOR_LINKS;
    if (user?.role === 'HEALTH_ADMIN') return ADMIN_LINKS;
    return RANGER_GROUPS.flatMap((g) => g.items);
  }, [user?.role]);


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

  return (
    <div className="editorial-canvas min-h-screen flex flex-col text-[#171717]">
      {/* PRIMARY BLACK HORIZONTAL HEADER (#000000) */}
      <header ref={headerRef} className="sticky top-0 z-40 bg-[#000000] text-white border-b border-white/10">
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
            <nav ref={navRef} className="hidden lg:flex items-center gap-1" aria-label="Primary Navigation">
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
                      onMouseEnter={() => {
                        setQuickAddOpen(false);
                        setProfileMenuOpen(false);
                        setOpenDropdown(group.label);
                      }}
                      onMouseLeave={() => setOpenDropdown(null)}
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-haspopup="menu"
                        onClick={() => {
                          setQuickAddOpen(false);
                          setProfileMenuOpen(false);
                          setOpenDropdown((cur) => (cur === group.label ? null : group.label));
                        }}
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
            <div ref={searchRef} className="hidden sm:flex items-center">
              {searchOpen ? (
                <form onSubmit={handleSearchSubmit} className="flex items-center">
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
                  onClick={() => {
                    closeAllMenus();
                    setSearchOpen(true);
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-white/85 hover:bg-white/10 hover:text-[#2DD4BF]"
                  aria-label="Search modules"
                >
                  <Search className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Quick Add (Ranger) */}
            {user?.role === 'RANGER' && (
              <div ref={quickAddRef} className="relative">
                <button
                  type="button"
                  aria-expanded={quickAddOpen}
                  aria-haspopup="menu"
                  onClick={() => {
                    setOpenDropdown(null);
                    setProfileMenuOpen(false);
                    setMobileMenuOpen(false);
                    setQuickAddOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-[#07858A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#05696D]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Quick Add</span>
                </button>
                {quickAddOpen && (
                  <div className="absolute right-0 mt-2 w-48 rounded-lg border border-[#E5E8E8] bg-white p-1.5 shadow-xl text-[#171717] z-50">
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddOpen(false);
                        navigate('/capsules?new=1');
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium hover:bg-[#F7F9F9]"
                    >
                      <Pill className="h-3.5 w-3.5 text-[#07858A]" /> Add Power Capsule
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddOpen(false);
                        navigate('/symptoms');
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium hover:bg-[#F7F9F9]"
                    >
                      <HeartPulse className="h-3.5 w-3.5 text-[#B45309]" /> Log Symptom
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddOpen(false);
                        navigate('/appointments?new=1');
                      }}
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
                onClick={() => {
                  closeAllMenus();
                  navigate('/notifications');
                }}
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
            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setOpenDropdown(null);
                  setQuickAddOpen(false);
                  setMobileMenuOpen(false);
                  setProfileMenuOpen((v) => !v);
                }}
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

                  <div className="pt-1.5">
                    {user?.role === 'RANGER' && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigate('/settings');
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-[#171717] hover:bg-[#F7F9F9]"
                      >
                        <Settings className="h-3.5 w-3.5 text-[#07858A]" /> Settings & Care Grants
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void handleLogout();
                      }}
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

      {!apiConnected && (
        <p className="bg-amber-50 px-4 py-2 text-center text-xs text-amber-800">The server is unavailable. Reload to reconnect.</p>
      )}

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-8">
        <Outlet />
      </main>

    </div>
  );
};
