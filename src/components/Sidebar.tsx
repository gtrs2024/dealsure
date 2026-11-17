import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Briefcase, User, Settings, LogOut } from 'lucide-react';
import { cn } from '../lib/utils';
import { useAuth } from '../contexts/AuthContext';

interface SidebarProps { role: 'creator' | 'brand'; }
export function Sidebar({ role }: SidebarProps) {
  const links = [
    { name: 'Dashboard', to: `/${role}`, icon: LayoutDashboard },
    { name: 'Active Campaigns', to: `/${role}/campaigns`, icon: Briefcase },
    { name: 'Profile', to: `/${role}/profile`, icon: User },
    { name: 'Settings', to: `/${role}/settings`, icon: Settings },
  ];
  const { logout } = useAuth();
  const navigate = useNavigate();
  const handleLogout = async () => { await logout(); navigate('/'); };
  return <div className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-gray-100 bg-white px-4 py-8">
    <div className="mb-14 px-4"><h1 className="text-[25px] font-bold tracking-tight text-black">DEALSURE</h1><p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-500">{role} Portal</p></div>
    <nav className="flex flex-1 flex-col gap-2">{links.map((link) => <NavLink key={link.name} to={link.to} end={link.to === `/${role}`} className={({ isActive }) => cn('flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition-colors', isActive ? 'bg-black text-white' : 'text-gray-600 hover:bg-gray-50 hover:text-black')}><link.icon className="h-5 w-5" />{link.name}</NavLink>)}</nav>
    <button type="button" onClick={handleLogout} className="flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-black"><LogOut className="h-5 w-5" />Sign Out</button>
  </div>;
}
