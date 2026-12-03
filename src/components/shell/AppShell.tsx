'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Calendar,
  ChevronDown,
  Compass,
  ListChecks,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import { CommandPalette } from '@/components/shell/CommandPalette';
import { EventPickerModal } from '@/components/shell/EventPickerModal';
import { cn } from '@/lib/cn';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    eventCode,
    payload,
    loading,
    refreshAnalytics,
    myTeam,
    setMyTeam,
    timestoneRefreshing,
    timestoneStatusMsg,
    setTimestoneStatusMsg,
    triggerTimestoneRefresh,
    setCommandOpen,
    setEventPickerOpen,
    liveAnnouncement,
  } = useBeyonder();

  const [editingMyTeam, setEditingMyTeam] = useState(false);
  const [teamDraft, setTeamDraft] = useState(String(myTeam || 4010));

  const base = `/e/${eventCode}`;
  const navItems = [
    { href: base, label: 'Comando', mobileLabel: 'Comando', icon: Compass, exact: true },
    { href: `${base}/rankings`, label: 'Rankings', mobileLabel: 'Stats', icon: Trophy, exact: false },
    {
      href: `${base}/matches`,
      label: 'Matches',
      mobileLabel: 'Matches',
      icon: Calendar,
      exact: false,
      matchPrefix: `${base}/match`,
    },
    { href: `${base}/picklist`, label: 'Picklist', mobileLabel: 'Picklist', icon: ListChecks, exact: false },
    { href: `${base}/simulator`, label: 'Simulador', mobileLabel: 'Alianza', icon: Sparkles, exact: false },
  ];

  const isNavActive = (item: (typeof navItems)[number]) => {
    if (item.exact) return pathname === item.href;
    if (item.matchPrefix && pathname.startsWith(item.matchPrefix)) return true;
    return pathname.startsWith(item.href);
  };

  const ts = payload?.timestone;
  const ftcScout = payload?.ftcScout;

  const saveMyTeam = () => {
    const n = parseInt(teamDraft.replace(/\D/g, ''), 10);
    if (Number.isFinite(n) && n > 0) setMyTeam(n);
    setEditingMyTeam(false);
  };

  return (
    <div className="min-h-dvh flex flex-col beyonder-mesh bg-[#090A0F] pb-20 md:pb-0">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:border focus:border-purple-400 focus:bg-[#131622] focus:px-3 focus:py-2 focus:text-xs focus:font-bold focus:text-white"
      >
        Saltar al contenido
      </a>
      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>
      {/* Compact Sticky Top Navigation */}
      <header
        className="sticky top-0 z-40 border-b border-[#23283D]/80 bg-[#090A0F]/90 backdrop-blur-md"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="mx-auto flex h-15 max-w-[1440px] items-center justify-between gap-3 px-3 sm:px-5">
          {/* Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <Link href={base} className="flex items-center gap-2.5 group shrink-0">
              <img
                src="/beyonder-logo.svg"
                alt="The Beyonder"
                width={34}
                height={34}
                className="rounded-lg transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-105"
              />
              <div className="leading-none">
                <div className="text-sm font-black tracking-tight text-white">
                  THE <span className="text-purple-400">BEYONDER</span>
                </div>
              </div>
            </Link>

            {/* Desktop Nav */}
            <nav className="hidden md:flex items-center gap-1 ml-2 pl-3 border-l border-[#23283D]" aria-label="Navegación principal">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-[background-color,border-color,color] duration-150 whitespace-nowrap',
                      active
                        ? 'bg-[#1A1E2E] text-white border border-purple-500/40 shadow-sm'
                        : 'text-slate-400 border border-transparent hover:text-slate-100 hover:bg-[#131622]'
                    )}
                  >
                    <Icon className={cn('h-3.5 w-3.5', active ? 'text-purple-400' : 'text-slate-400')} aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Search ⌘K */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="inline-flex h-8 items-center gap-2 rounded-lg border border-[#23283D] bg-[#131622] px-2.5 text-xs text-slate-300 hover:border-[#343B59] hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              title="Búsqueda rápida (⌘K)"
            >
              <Search className="h-3.5 w-3.5 text-purple-400" aria-hidden="true" />
              <span className="hidden lg:inline text-slate-400">Buscar…</span>
              <kbd className="hidden sm:inline rounded border border-[#343B59] bg-[#0E1018] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                ⌘K
              </kbd>
            </button>

            {/* My Team Pill */}
            <div className="relative">
              {editingMyTeam ? (
                <div className="flex items-center gap-1 rounded-lg border border-purple-500/50 bg-[#131622] px-2 py-1 focus-within:ring-2 focus-within:ring-purple-400">
                  <span className="text-[10px] font-bold text-purple-300">#</span>
                  <input
                    autoFocus
                    type="text"
                    inputMode="numeric"
                    enterKeyHint="done"
                    aria-label="Número de Mi Equipo"
                    value={teamDraft}
                    onChange={(e) => setTeamDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveMyTeam();
                      if (e.key === 'Escape') setEditingMyTeam(false);
                    }}
                    onBlur={saveMyTeam}
                    className="w-14 bg-transparent font-mono text-xs font-bold text-white focus:outline-none"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setTeamDraft(String(myTeam || 4010));
                    setEditingMyTeam(true);
                  }}
                  title="Cambiar Mi Equipo (por defecto 4010)"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-purple-500/35 bg-purple-500/12 px-2.5 font-mono text-xs font-bold text-purple-200 hover:bg-purple-500/20 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-purple-400" aria-hidden="true" />
                  <span>#{myTeam}</span>
                </button>
              )}
            </div>

            {/* Event Switcher */}
            <button
              type="button"
              onClick={() => setEventPickerOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#23283D] bg-[#131622] px-2.5 text-xs font-bold text-slate-100 hover:border-[#343B59] hover:bg-[#1A1E2E] transition-colors cursor-pointer tabular focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              title={ftcScout?.eventName || `Evento ${eventCode}`}
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
              <span>{eventCode}</span>
              <ChevronDown className="h-3 w-3 text-slate-400" aria-hidden="true" />
            </button>

            {/* Timestone button (compact on mobile) */}
            <button
              type="button"
              onClick={() => triggerTimestoneRefresh(false)}
              disabled={timestoneRefreshing}
              title={
                ts?.updatedAt
                  ? `Timestone actualizado: ${new Date(ts.updatedAt).toLocaleString('es-MX')} — Clic para recalcular`
                  : 'Ejecutar simulación Monte Carlo Timestone'
              }
              className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#23283D] bg-[#131622] px-2.5 text-xs font-semibold text-slate-200 hover:border-[#343B59] hover:bg-[#1A1E2E] disabled:opacity-60 transition-colors cursor-pointer tabular focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
            >
              <Activity
                aria-hidden="true"
                className={cn(
                  'h-3.5 w-3.5',
                  timestoneRefreshing
                    ? 'animate-pulse text-amber-300'
                    : ts?.available && !ts?.isStale
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                )}
              />
              <span>
                {timestoneRefreshing
                  ? 'Simulando'
                  : `TS${ts?.ageMinutes !== null && ts?.ageMinutes !== undefined ? ` ${ts.ageMinutes}m` : ''}`}
              </span>
            </button>

            {/* Refresh */}
            <button
              type="button"
              aria-label="Actualizar datos"
              onClick={() => refreshAnalytics(true)}
              disabled={loading}
              title="Refrescar datos en vivo (Neon + FTCScout + TOA)"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-purple-500/35 bg-gradient-to-br from-purple-600/25 to-indigo-600/25 text-purple-200 hover:from-purple-600/40 hover:to-indigo-600/40 disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Subtle status strip for Timestone messages */}
        {timestoneStatusMsg && (
          <div className="border-t border-[#23283D]/60 bg-[#0E1018]/95 px-4 py-1.5">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-sky-300">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400 animate-pulse" aria-hidden="true" />
                {timestoneStatusMsg}
              </span>
              <button
                type="button"
                onClick={() => setTimestoneStatusMsg(null)}
                className="text-slate-500 hover:text-slate-300 cursor-pointer"
              >
                Ocultar
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1440px] flex-1 px-3 py-3 sm:px-5 sm:py-4 focus:outline-none">
        {children}
      </main>

      {/* Footer */}
      <footer className="hidden md:block border-t border-[#23283D]/60 bg-[#090A0F]/80 py-3 text-xs text-slate-500">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5">
          <div className="flex items-center gap-2.5">
            <img src="/nautilus-logo.png" alt="Nautilus 4010" width={16} height={16} className="h-4 w-auto opacity-75" />
            <span aria-hidden="true">×</span>
            <img src="/ragnarok-logo.svg" alt="Ragnarok" width={16} height={16} className="h-4 w-auto opacity-75" />
          </div>
          <div className="tabular">
            <span className="text-slate-300 font-semibold">{eventCode}</span>
            {payload?.updatedAt ? ` · ${payload.updatedAt}` : ''}
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#23283D] bg-[#090A0F]/95 backdrop-blur-lg"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Navegación móvil"
      >
        <div className="grid grid-cols-5 h-15">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors',
                  active ? 'text-purple-300' : 'text-slate-400 hover:text-slate-200'
                )}
              >
                <div
                  className={cn(
                    'flex h-7 w-11 items-center justify-center rounded-full transition-colors',
                    active ? 'bg-purple-500/20 text-purple-300' : 'bg-transparent'
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <CommandPalette />
      <EventPickerModal />
    </div>
  );
}
