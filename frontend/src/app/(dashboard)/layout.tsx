import { ReactNode } from 'react';
import { Sidebar } from '@/components/layout/sidebar';
import { Header } from '@/components/layout/header';
import { DashboardAuthGate } from '@/components/layout/dashboard-auth-gate';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardAuthGate>
    <DashboardAuthGate>
      <div className="min-h-screen flex bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col bg-background">
        <Header />
        <main className="flex-1 p-4 md:p-6 overflow-auto bg-background">
          {children}
        </main>
      </div>
    </div>
    </DashboardAuthGate>
  );
}
