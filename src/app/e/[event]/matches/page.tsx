'use client';

import React, { useDeferredValue, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Calendar, Search, Sparkles } from 'lucide-react';
import { useBeyonder } from '@/context/BeyonderContext';
import { buildUnifiedMatches, getTeamNpOpr } from '@/lib/metrics';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SegmentedTabs } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

type MatchFilter = 'all' | 'mine' | 'upcoming' | 'played' | 'playoffs';

export default function MatchesPage() {
  const { eventCode, payload, loading, myTeam, teamMap, openQuickPeek } = useBeyonder();
  const [filter, setFilter] = useState<MatchFilter>('all');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  const matches = useMemo(() => buildUnifiedMatches(payload), [payload]);

  const scoutCountByMatch = useMemo(() => {
    const map = new Map<number, Set<number>>();
    for (const r of payload?.matches || []) {
      const s = map.get(r.match) || new Set<number>();
      s.add(r.team);
      map.set(r.match, s);
    }
    return map;
  }, [payload?.matches]);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return matches.filter((m) => {
      if (filter === 'mine' && !m.red.includes(myTeam) && !m.blue.includes(myTeam)) return false;
      if (filter === 'upcoming' && m.played) return false;
      if (filter === 'played' && !m.played) return false;
      if (filter === 'playoffs' && m.isQual) return false;
      if (q) {
        const hay = `${m.matchNum} ${m.level} ${m.red.join(' ')} ${m.blue.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [matches, filter, deferredQuery, myTeam]);

  const base = `/e/${eventCode}`;

  if (loading && !payload) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">
          Horario · {eventCode}
        </h1>

        <Link href={`${base}/simulator`}>
          <Button variant="secondary" size="sm">
            <Sparkles className="h-3.5 w-3.5 text-purple-400" aria-hidden="true" />
            Simulador 2v2
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <Card className="p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <SegmentedTabs
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: 'Todos', badge: matches.length },
            {
              id: 'mine',
              label: `#${myTeam}`,
              badge: matches.filter((m) => m.red.includes(myTeam) || m.blue.includes(myTeam)).length,
            },
            { id: 'upcoming', label: 'Próximos' },
            { id: 'played', label: 'Jugados' },
            { id: 'playoffs', label: 'Playoffs' },
          ]}
        />

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            enterKeyHint="search"
            aria-label="Buscar por número de match o equipo"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Match o equipo…"
            className="h-9 w-full rounded-lg border border-[#23283D] bg-[#131622] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-purple-500/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          />
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card className="p-10 text-center text-xs text-slate-400">
          <Calendar className="mx-auto mb-2 h-6 w-6 text-slate-500" aria-hidden="true" />
          Sin matches con este filtro.
        </Card>
      ) : (
        <div className="space-y-1.5">
          {filtered.map((m) => {
            const isMine = m.red.includes(myTeam) || m.blue.includes(myTeam);
            const scoutCount = m.isQual ? scoutCountByMatch.get(m.matchNum)?.size ?? 0 : 0;
            const redWin = m.played && m.redScore !== null && m.blueScore !== null && m.redScore > m.blueScore;
            const blueWin = m.played && m.redScore !== null && m.blueScore !== null && m.blueScore > m.redScore;

            return (
              <Card
                key={m.key}
                className={cn(
                  'py-2 px-3 sm:px-3.5 cv-row transition-colors hover:border-[#343B59]',
                  isMine && 'border-sky-500/35 bg-[#0E1018]/88'
                )}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  {/* Match ID + Status */}
                  <div className="flex items-center justify-between md:w-44 shrink-0 gap-2">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`${base}/match/${m.matchNum}`}
                        className="font-mono text-sm font-black text-white hover:text-purple-300"
                      >
                        {m.isQual ? `Q${m.matchNum}` : `${m.level} #${m.matchNum}`}
                      </Link>
                      {isMine && <Badge variant="default">#{myTeam}</Badge>}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {scoutCount > 0 && (
                        <span
                          title="Robots con captura de scouting BIOBUZZ"
                          className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300"
                        >
                          {scoutCount}/4
                        </span>
                      )}
                      <Badge variant={m.played ? 'emerald' : 'amber'}>
                        {m.played ? 'Final' : 'Próx.'}
                      </Badge>
                    </div>
                  </div>

                  {/* Red vs Blue Grid */}
                  <div className="grid flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 tabular">
                    {/* Red */}
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {m.red.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => openQuickPeek(t)}
                          className={cn(
                            'rounded-md border px-2 py-1 font-mono text-xs font-bold transition-colors cursor-pointer',
                            t === myTeam
                              ? 'border-rose-400 bg-rose-500/25 text-white ring-1 ring-white/70'
                              : 'border-rose-500/30 bg-rose-500/10 text-rose-200 hover:border-rose-400'
                          )}
                          title={`npOPR: ${getTeamNpOpr(teamMap.get(t))?.toFixed(1) ?? '—'}`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>

                    {/* Score / Prediction Pill */}
                    <Link
                      href={`${base}/match/${m.matchNum}`}
                      className="flex flex-col items-center justify-center rounded-lg border border-[#23283D] bg-[#131622] px-3 py-1.5 min-w-[104px] hover:border-purple-500/50 transition-colors"
                    >
                      {m.played ? (
                        <div className="flex items-center gap-1.5 font-mono text-sm font-black">
                          <span className={redWin ? 'text-rose-300' : 'text-slate-300'}>
                            {m.redScore ?? '—'}
                          </span>
                          <span className="text-slate-400">:</span>
                          <span className={blueWin ? 'text-blue-300' : 'text-slate-300'}>
                            {m.blueScore ?? '—'}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 font-mono text-xs font-bold">
                          <span className="text-rose-300">{m.redEst?.toFixed(0) ?? '—'}</span>
                          <span className="text-slate-400">vs</span>
                          <span className="text-blue-300">{m.blueEst?.toFixed(0) ?? '—'}</span>
                        </div>
                      )}
                      {m.redWinPct !== null && m.blueWinPct !== null && (
                        <div
                          className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-[#090A0F]"
                          title={`Rojo ${m.redWinPct.toFixed(0)}% · Azul ${m.blueWinPct.toFixed(0)}%`}
                        >
                          <div
                            className="bg-gradient-to-r from-rose-600 to-rose-400"
                            style={{ width: `${m.redWinPct}%` }}
                          />
                          <div
                            className="bg-gradient-to-r from-blue-400 to-blue-600"
                            style={{ width: `${m.blueWinPct}%` }}
                          />
                        </div>
                      )}
                    </Link>

                    {/* Blue */}
                    <div className="flex flex-wrap items-center justify-start gap-1.5">
                      {m.blue.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => openQuickPeek(t)}
                          className={cn(
                            'rounded-md border px-2 py-1 font-mono text-xs font-bold transition-colors cursor-pointer',
                            t === myTeam
                              ? 'border-blue-400 bg-blue-500/25 text-white ring-1 ring-white/70'
                              : 'border-blue-500/30 bg-blue-500/10 text-blue-200 hover:border-blue-400'
                          )}
                          title={`npOPR: ${getTeamNpOpr(teamMap.get(t))?.toFixed(1) ?? '—'}`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Action */}
                  <div className="hidden md:flex items-center justify-end shrink-0">
                    <Link
                      href={`${base}/match/${m.matchNum}`}
                      aria-label={`Ver match ${m.matchNum}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-[#131622] hover:text-purple-300 transition-colors"
                    >
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
