'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Calendar,
  ChevronDown,
  CloudOff,
  ListChecks,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  UploadCloud,
} from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import { CommandPalette } from '@/components/shell/CommandPalette';
import { EventPickerModal } from '@/components/shell/EventPickerModal';
import { OpsHealthDrawer } from '@/components/shell/OpsHealthDrawer';
import { TeamQuickPeekDrawer } from '@/components/shell/TeamQuickPeekDrawer';
import { cn } from '@/lib/cn';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    eventCode,
    program,
    setProgram,
    season,
    payload,
    loading,
    isRevalidating,
    isOffline,
    pendingSyncCount,
    refreshAnalytics,
    flushPicklistQueue,
    myTeam,
    setMyTeam,
    timestoneRefreshing,
    timestoneStatusMsg,
    setTimestoneStatusMsg,
    setCommandOpen,
    setEventPickerOpen,
    setOpsDrawerOpen,
    liveAnnouncement,
  } = useBeyonder();

  const [editingMyTeam, setEditingMyTeam] = useState(false);
  const [teamDraft, setTeamDraft] = useState(String(myTeam || 4010));
  const [brandMenuOpen, setBrandMenuOpen] = useState(false);
  const brandMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!brandMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (brandMenuRef.current && !brandMenuRef.current.contains(e.target as Node)) {
        setBrandMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBrandMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [brandMenuOpen]);

  const base = `/e/${eventCode}`;
  const seasonSuffix = season !== 2026 ? `?season=${season}` : '';
  const navItems = [
    { href: `${base}${seasonSuffix}`, path: base, label: 'Match', icon: Swords, exact: true },
    { href: `${base}/rankings${seasonSuffix}`, path: `${base}/rankings`, label: 'Equipos', icon: Trophy, exact: false },
    {
      href: `${base}/matches${seasonSuffix}`,
      path: `${base}/matches`,
      label: 'Horario',
      icon: Calendar,
      exact: false,
      matchPrefix: `${base}/match`,
    },
    {
      href: `${base}/picklist${seasonSuffix}`,
      path: `${base}/picklist`,
      label: 'Picklist',
      icon: ListChecks,
      exact: false,
    },
    {
      href: `${base}/simulator${seasonSuffix}`,
      path: `${base}/simulator`,
      label: 'Sinergia',
      icon: Sparkles,
      exact: false,
    },
  ];

  const isNavActive = (item: (typeof navItems)[number]) => {
    if (item.exact) return pathname === item.path;
    if (item.matchPrefix && pathname.startsWith(item.matchPrefix)) return true;
    return pathname.startsWith(item.path);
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
          {/* Brand + Program Switcher Panel */}
          <div className="flex items-center gap-3 min-w-0">
            <div ref={brandMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setBrandMenuOpen((v) => !v)}
                className="flex items-center gap-2.5 group rounded-lg px-1.5 py-1 hover:bg-[#131622] transition-colors"
                aria-expanded={brandMenuOpen}
                aria-haspopup="menu"
                title="Cambiar entre FTC BIOBUZZ y HAR 2026"
              >
                <img
                  src="/beyonder-logo.svg"
                  alt="The Beyonder"
                  width={34}
                  height={34}
                  className="rounded-lg transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-105"
                />
                <div className="leading-none text-left">
                  <div className="flex items-center gap-1.5 text-sm font-black tracking-tight text-white">
                    <span>
                      THE <span className="text-purple-400">BEYONDER</span>
                    </span>
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider',
                        program === 'FRC'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                      )}
                    >
                      {program === 'FRC' ? 'HAR 2026' : 'FTC'}
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 text-slate-400 transition-transform duration-150',
                        brandMenuOpen && 'rotate-180'
                      )}
                    />
                  </div>
                </div>
              </button>

              {brandMenuOpen && (
                <div
                  role="menu"
                  className="absolute left-0 top-[calc(100%+8px)] z-50 w-64 rounded-xl border border-[#2A304A] bg-[#0F121E]/95 p-2.5 shadow-2xl backdrop-blur-xl"
                >
                  <div className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Programa activo
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(
                      [
                        {
                          id: 'FTC' as const,
                          title: 'FTC • BIOBUZZ',
                          desc: '2v2 • FTCScout / TOA / Scouting',
                        },
                        {
                          id: 'FRC' as const,
                          title: 'HAR 2026 • DOOMSDAY',
                          desc: '1v1 / 2v2 • Reto Interno HAR 2026 + Timestone',
                        },
                      ]
                    ).map((item) => {
                      const active = program === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setProgram(item.id);
                            setBrandMenuOpen(false);
                          }}
                          className={cn(
                            'flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors',
                            active
                              ? item.id === 'FRC'
                                ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                                : 'border-purple-400/60 bg-purple-500/15 text-purple-200'
                              : 'border-[#23283D] bg-[#131622] text-slate-300 hover:border-slate-600'
                          )}
                        >
                          <div className="flex w-full items-center justify-between text-xs font-extrabold">
                            <span>{item.title}</span>
                            {active && <span className="text-[10px]">ACTIVO</span>}
                          </div>
                          <span className="mt-0.5 text-[10px] text-slate-400">{item.desc}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2 border-t border-[#23283D] pt-2 flex flex-col gap-1">
                    <Link
                      href={base}
                      onClick={() => setBrandMenuOpen(false)}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-[#1A1E2E] hover:text-white"
                    >
                      Ir al inicio de {eventCode}
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setBrandMenuOpen(false);
                        setEventPickerOpen(true);
                      }}
                      className="rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-slate-300 hover:bg-[#1A1E2E] hover:text-white"
                    >
                      Cambiar evento...
                    </button>
                  </div>
                </div>
              )}
            </div>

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

            {/* Offline / Pending Sync Pill */}
            {(isOffline || pendingSyncCount > 0) && (
              <button
                type="button"
                onClick={() => flushPicklistQueue()}
                title={
                  isOffline
                    ? 'Sin conexión — mostrando caché local'
                    : `${pendingSyncCount} cambios de Picklist pendientes de sincronizar`
                }
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-bold tabular cursor-pointer transition-colors',
                  isOffline
                    ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                    : 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                )}
              >
                {isOffline ? (
                  <CloudOff className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
                ) : (
                  <UploadCloud className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {isOffline ? 'Offline' : `Sync (${pendingSyncCount})`}
                </span>
                {isOffline && pendingSyncCount > 0 && (
                  <span className="font-mono">({pendingSyncCount})</span>
                )}
              </button>
            )}

            {/* Ops & Timestone Drawer Trigger */}
            <button
              type="button"
              onClick={() => setOpsDrawerOpen(true)}
              aria-label="Abrir panel de operaciones y Timestone"
              title={
                ts?.updatedAt
                  ? `Operaciones & Datos · Timestone: ${new Date(ts.updatedAt).toLocaleString('es-MX')}`
                  : 'Operaciones, Cobertura y Timestone'
              }
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#23283D] bg-[#131622] px-2 sm:px-2.5 text-xs font-semibold text-slate-200 hover:border-[#343B59] hover:bg-[#1A1E2E] transition-colors cursor-pointer tabular focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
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
              <span className="hidden sm:inline">
                {timestoneRefreshing
                  ? 'Simulando'
                  : ts?.ageMinutes !== null && ts?.ageMinutes !== undefined
                    ? `TS ${ts.ageMinutes}m`
                    : 'Ops'}
              </span>
            </button>

            {/* Refresh */}
            <button
              type="button"
              aria-label="Actualizar datos"
              onClick={() => refreshAnalytics(true)}
              disabled={loading || isRevalidating}
              title={
                isRevalidating
                  ? 'Sincronizando datos en segundo plano…'
                  : 'Refrescar datos en vivo (Neon + FTCScout + TOA)'
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-purple-500/35 bg-gradient-to-br from-purple-600/25 to-indigo-600/25 text-purple-200 hover:from-purple-600/40 hover:to-indigo-600/40 disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', (loading || isRevalidating) && 'animate-spin')} aria-hidden="true" />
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
                className="text-slate-400 hover:text-slate-200 cursor-pointer"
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
      <footer className="hidden md:block border-t border-[#23283D]/60 bg-[#090A0F]/80 py-3 text-xs text-slate-400">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5">
          <div className="flex items-center gap-2.5">
            <img src="/nautilus-logo.png" alt="Nautilus 4010" width={16} height={16} className="h-4 w-auto opacity-80" />
            <span aria-hidden="true">×</span>
            <img src="/ragnarok-logo.svg" alt="Ragnarok" width={16} height={16} className="h-4 w-auto opacity-80" />
          </div>
          <div className="tabular">
            <span className="text-slate-200 font-semibold">{eventCode}</span>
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
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <TeamQuickPeekDrawer />
      <OpsHealthDrawer />
      <CommandPalette />
      <EventPickerModal />
    </div>
  );
}
