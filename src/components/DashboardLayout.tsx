import React from 'react';
import { Sidebar } from './Sidebar';

interface DashboardLayoutProps {
  role: 'creator' | 'brand';
  children: React.ReactNode;
}

export function DashboardLayout({ role, children }: DashboardLayoutProps) {
  return (
    <div className="flex min-h-screen bg-white">
      <Sidebar role={role} />
      <main className="relative flex-1 px-8 py-7 lg:px-16 lg:py-8">
        {children}
      </main>
    </div>
  );
}
