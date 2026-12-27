import type { ReactNode } from 'react';
import { LiveNews } from './LiveNews';
import { Sidebar } from './Sidebar';
import type { UserRole } from '../../shared/types';

export function DashboardLayout({ role, children }: { role: UserRole; children: ReactNode }) {
  return (
    <div className="min-h-screen lg:flex">
      <Sidebar role={role} />
      {/* The space at the bottom keeps content clear of the phone menu. */}
      <main className="min-w-0 flex-1 px-4 pt-5 pb-28 sm:px-8 lg:px-12 lg:py-8">
        {children}
      </main>
      <LiveNews role={role} />
    </div>
  );
}
