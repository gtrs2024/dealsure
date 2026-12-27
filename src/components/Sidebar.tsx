import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Briefcase, ClipboardCheck, User, Settings, LogOut } from 'lucide-react';
import { cn } from '../lib/utils';
import { useAuth } from '../contexts/AuthContext';
import type { UserRole } from '../../shared/types';

const portalNames: Record<UserRole, string> = { creator: 'Creator portal', brand: 'Brand portal', reviewer: 'Reviewer portal' };

/** The menu: down the side on a wide screen, along the bottom on a phone. */
export function Sidebar({ role }: { role: UserRole }) {
  const { logout } = useAuth();
  const links = role === 'reviewer' ? [{ name: 'Manual Reviews', shortName: 'Reviews', to: '/reviewer/campaigns', icon: ClipboardCheck }] : [
    { name: 'Dashboard', shortName: 'Dashboard', to: `/${role}`, icon: LayoutDashboard },
    { name: 'Campaigns', shortName: 'Campaigns', to: `/${role}/campaigns`, icon: Briefcase },
    { name: 'Profile', shortName: 'Profile', to: `/${role}/profile`, icon: User },
    { name: 'Settings', shortName: 'Settings', to: `/${role}/settings`, icon: Settings },
  ];

  return (
    <div className="flex items-center justify-between bg-white px-6 py-4 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:items-stretch lg:justify-start lg:px-4 lg:py-8">
      <div className="lg:mb-12 lg:px-4">
        <h1 className="text-2xl font-bold leading-none tracking-tight text-black lg:text-[1.75rem]">DEALSURE</h1>
        <p className="mt-1 text-sm leading-none text-quiet">{portalNames[role]}</p>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 flex gap-1 border-t border-gray-200 bg-white px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:static lg:flex-1 lg:flex-col lg:gap-2 lg:border-0 lg:p-0">
        {links.map(({ name, shortName, to, icon: Icon }) => (
          <NavLink
            key={name}
            to={to}
            end={to === `/${role}`}
            className={({ isActive }) => cn(
              'flex flex-1 flex-col items-center gap-1 rounded-2xl py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black lg:flex-none lg:flex-row lg:gap-3 lg:px-4 lg:py-3 lg:text-base',
              isActive ? 'bg-black text-white' : 'text-quiet hover:bg-paper hover:text-black',
            )}
          >
            <Icon className="h-5 w-5" />
            <span className="lg:hidden">{shortName}</span>
            <span className="hidden lg:inline">{name}</span>
          </NavLink>
        ))}
      </nav>
      {/* Signing out clears the user, and the protected routes then show the login page. */}
      <button type="button" onClick={logout} className="flex items-center gap-3 rounded-2xl px-3 py-2 font-medium text-quiet transition-colors hover:bg-paper hover:text-black lg:px-4 lg:py-3">
        <LogOut className="h-5 w-5" />
        Sign Out
      </button>
    </div>
  );
}
