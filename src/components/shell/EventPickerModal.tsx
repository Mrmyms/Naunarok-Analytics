'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Globe, MapPin, Search, X } from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { searchFtcScoutEventsDirect } from '@/lib/ftcscoutShared';

interface EventSummaryItem {
  code: string;
  name: string;
  regionCode?: string;
  start?: string;
  hasMatches?: boolean;
}

export function EventPickerModal() {
  const router = useRouter();
  const {
    eventCode,
    program,
    season,
    setSeason,
    payload,
    eventPickerOpen,
    setEventPickerOpen,
  } = useBeyonder();

  const [codeInput, setCodeInput] = useState(eventCode);
  const [region, setRegion] = useState<'MX' | 'ALL'>('MX');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<EventSummaryItem[]>([]);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  const localEvents = payload?.timestone?.availableEvents || [];

  const runSearch = useCallback(
    async (targetSeason: number, targetRegion: 'MX' | 'ALL', query: string) => {
      setSearching(true);
      setErrMsg(null);
      try {
        const qs = new URLSearchParams({
          action: 'search',
          season: String(targetSeason),
          region: targetRegion,
        });
        if (query.trim()) qs.set('q', query.trim());
        const res = await fetch(`/api/event?${qs.toString()}`);
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success) {
          setResults(Array.isArray(json.events) ? json.events : []);
          return;
        }
        // Browser fallback when Vercel IP is blocked by Cloudflare (HTTP 403)
        const directEvents = await searchFtcScoutEventsDirect({
          season: targetSeason,
          q: query.trim(),
          region: targetRegion,
        });
        setResults(directEvents);
      } catch (e: any) {
        setErrMsg(e?.message || 'No se pudo consultar FTCScout');
      } finally {
        setSearching(false);
      }
    },
    []
  );

  useEffect(() => {
    if (eventPickerOpen) {
      prevFocusRef.current = document.activeElement as HTMLElement | null;
      setCodeInput('');
      if (program === 'FTC') {
        runSearch(season, region, '');
      } else {
        setResults([]);
        setErrMsg(null);
      }
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (prevFocusRef.current) {
      prevFocusRef.current.focus?.();
      prevFocusRef.current = null;
    }
  }, [eventPickerOpen, program, region, runSearch, season]);

  useEffect(() => {
    if (!eventPickerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEventPickerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [eventPickerOpen, setEventPickerOpen]);

  if (!eventPickerOpen) return null;

  const goToEvent = (code: string) => {
    const clean = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!clean) return;
    setEventPickerOpen(false);
    const qs = season !== 2026 ? `?season=${season}` : '';
    router.push(`/e/${clean}${qs}`);
  };

  const filteredResults = results.filter((ev) => {
    const q = codeInput.trim().toLowerCase();
    if (!q) return true;
    return (
      ev.code.toLowerCase().includes(q) ||
      ev.name.toLowerCase().includes(q) ||
      (ev.regionCode || '').toLowerCase().includes(q)
    );
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Selector y explorador de eventos FTC"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => setEventPickerOpen(false)}
    >
      <div
        className="modal-enter w-full max-w-2xl overflow-hidden rounded-2xl border border-[#343B59] bg-[#0E1018] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#23283D] px-5 py-3">
          <h2 className="text-sm font-bold text-white">
            {program === 'FRC' ? 'Eventos HAR 2026' : 'Eventos FTC'}
          </h2>
          <button
            type="button"
            aria-label="Cerrar selector de eventos"
            onClick={() => setEventPickerOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1A1E2E] hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3.5 p-5">
          {program === 'FRC' && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => goToEvent('HAR2026')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-extrabold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
              >
                + Abrir HAR2026 (Reto Interno HAR 2026)
              </button>
            </div>
          )}

          {localEvents.length > 0 && (
            <div>
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Recientes
              </div>
              <div className="flex flex-wrap gap-2">
                {localEvents.map((ev) => {
                  const active = ev === eventCode;
                  return (
                    <button
                      key={ev}
                      type="button"
                      onClick={() => goToEvent(ev)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold tabular transition-colors cursor-pointer',
                        active
                          ? 'border-purple-500/50 bg-purple-500/20 text-purple-200'
                          : 'border-[#23283D] bg-[#131622] text-slate-200 hover:border-[#343B59] hover:bg-[#1A1E2E]'
                      )}
                    >
                      {active && <Check className="h-3.5 w-3.5 text-purple-300" aria-hidden="true" />}
                      <span>{ev}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                enterKeyHint="search"
                aria-label="Código o nombre de torneo FTC"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && codeInput.trim()) {
                    if (region === 'ALL') runSearch(season, 'ALL', codeInput);
                    else goToEvent(codeInput);
                  }
                }}
                placeholder="Código o nombre…"
                className="h-9 w-full rounded-lg border border-[#23283D] bg-[#131622] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-purple-500/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              />
            </div>

            <select
              aria-label="Temporada FTC"
              value={season}
              onChange={(e) => setSeason(Number(e.target.value))}
              className="h-9 rounded-lg border border-[#23283D] bg-[#131622] px-2.5 text-xs font-semibold text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
            >
              <option value={2026} className="bg-[#131622] text-slate-200">2026–2027</option>
              <option value={2025} className="bg-[#131622] text-slate-200">2025–2026</option>
            </select>

            <div className="inline-flex rounded-lg border border-[#23283D] bg-[#131622] p-0.5">
              <button
                type="button"
                onClick={() => setRegion('MX')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer',
                  region === 'MX' ? 'bg-purple-500/20 text-purple-200' : 'text-slate-400'
                )}
              >
                <MapPin className="h-3 w-3" aria-hidden="true" /> MX
              </button>
              <button
                type="button"
                onClick={() => setRegion('ALL')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer',
                  region === 'ALL' ? 'bg-purple-500/20 text-purple-200' : 'text-slate-400'
                )}
              >
                <Globe className="h-3 w-3" aria-hidden="true" /> Global
              </button>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (codeInput.trim()) goToEvent(codeInput);
                else runSearch(season, region, '');
              }}
            >
              {codeInput.trim() ? 'Abrir' : 'Buscar'}
            </Button>
          </div>

          {errMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {errMsg}
            </div>
          )}

          <div className="max-h-72 overflow-y-auto overscroll-contain rounded-xl border border-[#23283D] bg-[#090A0F]/60">
            {searching ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Buscando…
              </div>
            ) : filteredResults.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Sin resultados. Escribe un código exacto y pulsa Abrir.
              </div>
            ) : (
              <div className="divide-y divide-[#23283D]/60">
                {filteredResults.map((ev) => (
                  <button
                    key={ev.code}
                    type="button"
                    onClick={() => goToEvent(ev.code)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-[#131622] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-300">{ev.code}</span>
                        <span className="truncate text-xs font-semibold text-slate-100">
                          {ev.name}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                        {ev.regionCode && <span>{ev.regionCode}</span>}
                        {ev.start && <span>· {ev.start.slice(0, 10)}</span>}
                      </div>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold',
                        ev.hasMatches
                          ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                          : 'border-[#23283D] bg-[#131622] text-slate-400'
                      )}
                    >
                      {ev.hasMatches ? 'Con Matches' : 'Roster'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
