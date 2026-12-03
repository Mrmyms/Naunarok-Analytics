'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

const EVENT_STORAGE_KEY = 'ragnarok_analytics_event_v1';
const DEFAULT_EVENT_CODE = 'MXTLQ';

function RootRedirectInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    let targetEvent = DEFAULT_EVENT_CODE;
    try {
      const urlEv = (searchParams.get('event') || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      if (urlEv) {
        targetEvent = urlEv;
      } else {
        const saved = localStorage.getItem(EVENT_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          const code = String(parsed?.event?.code || '')
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9_-]/g, '');
          if (code) targetEvent = code;
        }
      }
    } catch {
      // ignore storage errors
    }

    const teamParam = searchParams.get('team');
    if (teamParam && /^\d+$/.test(teamParam)) {
      router.replace(`/e/${targetEvent}/team/${teamParam}`);
      return;
    }

    router.replace(`/e/${targetEvent}`);
  }, [router, searchParams]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#090A0F] text-slate-300 gap-3">
      <div className="h-9 w-9 rounded-full border-2 border-purple-500/30 border-t-purple-400 animate-spin" />
      <p className="text-xs font-semibold tracking-wide text-slate-400">
        Cargando…
      </p>
    </div>
  );
}

export default function RootPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#090A0F] text-slate-400 text-xs">
          Cargando…
        </div>
      }
    >
      <RootRedirectInner />
    </Suspense>
  );
}
