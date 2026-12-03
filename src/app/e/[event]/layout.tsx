import React from 'react';
import { BeyonderProvider } from '@/context/BeyonderContext';
import { AppShell } from '@/components/shell/AppShell';

export default async function EventLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ event: string }>;
}) {
  const { event } = await params;
  const decoded = decodeURIComponent(event || 'MXTLQ')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '') || 'MXTLQ';

  return (
    <BeyonderProvider eventCode={decoded}>
      <AppShell>{children}</AppShell>
    </BeyonderProvider>
  );
}
