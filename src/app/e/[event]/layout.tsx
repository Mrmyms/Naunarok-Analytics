import React from 'react';
import { BeyonderProvider } from '@/context/BeyonderContext';
import { AppShell } from '@/components/shell/AppShell';
import { getCachedFastAnalyticsPayload } from '@/lib/analyticsService';
import type { AnalyticsPayload } from '@/lib/types';

export default async function EventLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ event: string }>;
}) {
  const { event } = await params;
  const decoded =
    decodeURIComponent(event || 'MXTLQ')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '') || 'MXTLQ';

  let initialPayload: AnalyticsPayload | null = null;
  try {
    initialPayload = await Promise.race([
      getCachedFastAnalyticsPayload(decoded, 2026).catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 900)),
    ]);
  } catch {
    initialPayload = null;
  }

  return (
    <BeyonderProvider eventCode={decoded} initialPayload={initialPayload}>
      <AppShell>{children}</AppShell>
    </BeyonderProvider>
  );
}
