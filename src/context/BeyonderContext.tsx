'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  computeTeamClassification,
  NEXT_PICK_TAG,
  type PickTag,
  type ScoringProfileId,
  type TeamClassification,
} from '@/lib/roles';
import type { AnalyticsPayload, PicklistEntry, TeamAnalytics } from '@/lib/types';

const MY_TEAM_STORAGE_KEY = 'beyonder_my_team_v1';
const STRATEGIST_STORAGE_KEY = 'beyonder_strategist_name_v1';
const EVENT_STORAGE_KEY = 'ragnarok_analytics_event_v1';

interface BeyonderContextValue {
  eventCode: string;
  season: number;
  setSeason: (s: number) => void;
  payload: AnalyticsPayload | null;
  loading: boolean;
  error: string | null;
  refreshAnalytics: (force?: boolean) => Promise<AnalyticsPayload | null>;

  myTeam: number;
  setMyTeam: (num: number) => void;
  strategistName: string;
  setStrategistName: (name: string) => void;

  scoringProfile: ScoringProfileId;
  setScoringProfile: (p: ScoringProfileId) => void;
  classificationByTeam: Map<number, TeamClassification>;
  teamMap: Map<number, TeamAnalytics>;

  picklistEntries: PicklistEntry[];
  picklistMap: Map<number, PicklistEntry>;
  picklistSaving: boolean;
  upsertPicklist: (
    teamNumber: number,
    patch: { tag?: PickTag; rankOrder?: number; notes?: string }
  ) => Promise<void>;
  cyclePickTag: (teamNumber: number) => Promise<void>;
  reorderPicklist: (orderedTeams: number[]) => Promise<void>;
  seedPicklist: (
    entries: Array<{ teamNumber: number; tag: PickTag; rankOrder: number }>
  ) => Promise<void>;
  resetDrafted: () => Promise<void>;

  timestoneRefreshing: boolean;
  timestoneStatusMsg: string | null;
  setTimestoneStatusMsg: (msg: string | null) => void;
  triggerTimestoneRefresh: (isAuto?: boolean) => Promise<void>;

  commandOpen: boolean;
  setCommandOpen: React.Dispatch<React.SetStateAction<boolean>>;
  eventPickerOpen: boolean;
  setEventPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;

  liveAnnouncement: string;
  announce: (msg: string) => void;
}

const BeyonderContext = createContext<BeyonderContextValue | null>(null);

export function BeyonderProvider({
  eventCode,
  children,
}: {
  eventCode: string;
  children: React.ReactNode;
}) {
  const cleanEvent = eventCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'MXTLQ';

  const [season, setSeason] = useState<number>(2026);
  const [payload, setPayload] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [myTeam, setMyTeamState] = useState<number>(4010);
  const [strategistName, setStrategistNameState] = useState<string>('');
  const [scoringProfile, setScoringProfile] = useState<ScoringProfileId>('balanced');

  const [picklistEntries, setPicklistEntries] = useState<PicklistEntry[]>([]);
  const [picklistSaving, setPicklistSaving] = useState<boolean>(false);

  const [timestoneRefreshing, setTimestoneRefreshing] = useState<boolean>(false);
  const [timestoneStatusMsg, setTimestoneStatusMsg] = useState<string | null>(null);

  const [commandOpen, setCommandOpen] = useState<boolean>(false);
  const [eventPickerOpen, setEventPickerOpen] = useState<boolean>(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');

  const autoTriggeredRef = useRef<Set<string>>(new Set());
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const picklistFingerprintRef = useRef<string>('');

  const announce = useCallback((msg: string) => {
    setLiveAnnouncement('');
    requestAnimationFrame(() => setLiveAnnouncement(msg));
  }, []);

  useEffect(() => {
    try {
      const savedTeam = localStorage.getItem(MY_TEAM_STORAGE_KEY);
      if (savedTeam) {
        const n = Number(savedTeam);
        if (Number.isFinite(n) && n > 0) setMyTeamState(n);
      }
      const savedName = localStorage.getItem(STRATEGIST_STORAGE_KEY);
      if (savedName) setStrategistNameState(savedName);

      // Persist last visited event
      localStorage.setItem(
        EVENT_STORAGE_KEY,
        JSON.stringify({ event: { code: cleanEvent, name: cleanEvent, season } })
      );
    } catch {
      // ignore localStorage errors
    }
  }, [cleanEvent, season]);

  const setMyTeam = useCallback((num: number) => {
    const clean = Math.max(0, Math.round(num));
    setMyTeamState(clean);
    try {
      if (clean > 0) localStorage.setItem(MY_TEAM_STORAGE_KEY, String(clean));
    } catch {
      // ignore
    }
  }, []);

  const setStrategistName = useCallback((name: string) => {
    const clean = name.slice(0, 60);
    setStrategistNameState(clean);
    try {
      localStorage.setItem(STRATEGIST_STORAGE_KEY, clean);
    } catch {
      // ignore
    }
  }, []);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const refreshAnalytics = useCallback(
    async (force = false): Promise<AnalyticsPayload | null> => {
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({ event: cleanEvent, season: String(season) });
        if (force) qs.set('force', '1');
        const res = await fetch(`/api/analytics?${qs.toString()}`, { cache: 'no-store' });
        const data: AnalyticsPayload = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Error obteniendo analíticas');
        }
        setPayload(data);
        if (Array.isArray(data.picklist)) {
          setPicklistEntries(data.picklist);
        }
        return data;
      } catch (err: any) {
        setError(err?.message || 'Error de red');
        return null;
      } finally {
        setLoading(false);
      }
    },
    [cleanEvent, season]
  );

  const triggerTimestoneRefresh = useCallback(
    async (isAuto = false) => {
      const prevUpdatedAt = payload?.timestone?.updatedAt ?? null;
      setTimestoneRefreshing(true);
      setTimestoneStatusMsg(
        isAuto
          ? `Datos Timestone (${cleanEvent}) con >1h; actualizando en segundo plano...`
          : `Ejecutando simulación Timestone (${cleanEvent})...`
      );

      try {
        const res = await fetch('/api/timestone/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eventCode: cleanEvent, season, force: !isAuto }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          if (res.status === 501 && isAuto) {
            setTimestoneStatusMsg(null);
            setTimestoneRefreshing(false);
            return;
          }
          throw new Error(json.error || 'Error iniciando Timestone');
        }

        if (json.mode === 'local-python') {
          setTimestoneStatusMsg(`Timestone (${cleanEvent}) actualizado.`);
          await refreshAnalytics(true);
          setTimestoneRefreshing(false);
          return;
        }

        setTimestoneStatusMsg(json.message || `Sincronizando Timestone (${cleanEvent})...`);
        stopPolling();
        let attempts = 0;
        pollTimerRef.current = setInterval(async () => {
          attempts += 1;
          const fresh = await refreshAnalytics(true);
          const nextTs = fresh?.timestone?.updatedAt ?? null;
          const changed = nextTs !== null && nextTs !== prevUpdatedAt && !fresh?.timestone?.isStale;
          if (changed || attempts >= 6) {
            stopPolling();
            setTimestoneRefreshing(false);
            setTimestoneStatusMsg(
              changed
                ? `Timestone (${cleanEvent}) sincronizado.`
                : `Actualización enviada para ${cleanEvent}.`
            );
          }
        }, 12_000);
      } catch (err: any) {
        setTimestoneRefreshing(false);
        setTimestoneStatusMsg(err?.message || 'Error en Timestone');
      }
    },
    [cleanEvent, payload?.timestone?.updatedAt, refreshAnalytics, season, stopPolling]
  );

  // Initial fetch on event mount
  useEffect(() => {
    refreshAnalytics(false).then((data) => {
      const ts = data?.timestone;
      if (ts && ts.available && ts.isStale && !autoTriggeredRef.current.has(ts.eventCode)) {
        autoTriggeredRef.current.add(ts.eventCode);
        triggerTimestoneRefresh(true);
      }
    });
    return () => stopPolling();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanEvent, season]);

  // Lightweight live poll for collaborative picklist every 12s while tab is visible
  useEffect(() => {
    const id = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch(`/api/picklist?event=${encodeURIComponent(cleanEvent)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const json = await res.json();
        if (json.success && Array.isArray(json.entries)) {
          const fp = (json.entries as PicklistEntry[])
            .map((e) => `${e.teamNumber}:${e.tag}:${e.rankOrder}:${e.notes}`)
            .join('|');
          if (fp !== picklistFingerprintRef.current) {
            picklistFingerprintRef.current = fp;
            setPicklistEntries(json.entries);
          }
        }
      } catch {
        // silent poll failure
      }
    }, 12_000);
    return () => clearInterval(id);
  }, [cleanEvent]);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    picklistFingerprintRef.current = picklistEntries
      .map((e) => `${e.teamNumber}:${e.tag}:${e.rankOrder}:${e.notes}`)
      .join('|');
  }, [picklistEntries]);

  const picklistMap = useMemo(() => {
    const m = new Map<number, PicklistEntry>();
    for (const entry of picklistEntries) {
      m.set(entry.teamNumber, entry);
    }
    return m;
  }, [picklistEntries]);

  const upsertPicklist = useCallback(
    async (
      teamNumber: number,
      patch: { tag?: PickTag; rankOrder?: number; notes?: string }
    ) => {
      const who = strategistName.trim() || 'Equipo';
      setPicklistEntries((prev) => {
        const idx = prev.findIndex((p) => p.teamNumber === teamNumber);
        const current: PicklistEntry =
          idx >= 0
            ? prev[idx]
            : {
                eventCode: cleanEvent,
                teamNumber,
                tag: 'none',
                rankOrder: prev.length + 1,
                notes: '',
                updatedBy: who,
                updatedAt: new Date().toISOString(),
              };
        const updated: PicklistEntry = {
          ...current,
          ...(patch.tag !== undefined ? { tag: patch.tag } : {}),
          ...(patch.rankOrder !== undefined ? { rankOrder: patch.rankOrder } : {}),
          ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
          updatedBy: who,
          updatedAt: new Date().toISOString(),
        };
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = updated;
          return copy.sort((a, b) => a.rankOrder - b.rankOrder);
        }
        return [...prev, updated].sort((a, b) => a.rankOrder - b.rankOrder);
      });

      setPicklistSaving(true);
      try {
        const res = await fetch('/api/picklist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'upsert',
            eventCode: cleanEvent,
            teamNumber,
            ...patch,
            updatedBy: who,
          }),
        });
        const json = await res.json();
        if (res.ok && json.success && Array.isArray(json.entries)) {
          setPicklistEntries(json.entries);
        }
      } finally {
        setPicklistSaving(false);
      }
    },
    [cleanEvent, strategistName]
  );

  const cyclePickTag = useCallback(
    async (teamNumber: number) => {
      const curr = (picklistMap.get(teamNumber)?.tag || 'none') as PickTag;
      const next = NEXT_PICK_TAG[curr];
      await upsertPicklist(teamNumber, { tag: next });
    },
    [picklistMap, upsertPicklist]
  );

  const reorderPicklist = useCallback(
    async (orderedTeams: number[]) => {
      const who = strategistName.trim() || 'Equipo';
      setPicklistEntries((prev) => {
        const map = new Map(prev.map((e) => [e.teamNumber, e]));
        const nextList: PicklistEntry[] = orderedTeams.map((t, i) => {
          const existing = map.get(t);
          return existing
            ? { ...existing, rankOrder: i + 1, updatedBy: who }
            : {
                eventCode: cleanEvent,
                teamNumber: t,
                tag: 'pick',
                rankOrder: i + 1,
                notes: '',
                updatedBy: who,
                updatedAt: new Date().toISOString(),
              };
        });
        // Append any untouched entries at the end
        for (const e of prev) {
          if (!orderedTeams.includes(e.teamNumber)) {
            nextList.push(e);
          }
        }
        return nextList;
      });

      setPicklistSaving(true);
      try {
        const res = await fetch('/api/picklist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'reorder',
            eventCode: cleanEvent,
            orderedTeams,
            updatedBy: who,
          }),
        });
        const json = await res.json();
        if (res.ok && json.success && Array.isArray(json.entries)) {
          setPicklistEntries(json.entries);
        }
      } finally {
        setPicklistSaving(false);
      }
    },
    [cleanEvent, strategistName]
  );

  const seedPicklist = useCallback(
    async (entries: Array<{ teamNumber: number; tag: PickTag; rankOrder: number }>) => {
      const who = strategistName.trim() || 'Equipo';
      setPicklistSaving(true);
      try {
        const res = await fetch('/api/picklist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'bulk_seed',
            eventCode: cleanEvent,
            entries,
            updatedBy: who,
          }),
        });
        const json = await res.json();
        if (res.ok && json.success && Array.isArray(json.entries)) {
          setPicklistEntries(json.entries);
        }
      } finally {
        setPicklistSaving(false);
      }
    },
    [cleanEvent, strategistName]
  );

  const resetDrafted = useCallback(async () => {
    const who = strategistName.trim() || 'Equipo';
    setPicklistSaving(true);
    try {
      const res = await fetch('/api/picklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reset_drafted',
          eventCode: cleanEvent,
          updatedBy: who,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success && Array.isArray(json.entries)) {
        setPicklistEntries(json.entries);
      }
    } finally {
      setPicklistSaving(false);
    }
  }, [cleanEvent, strategistName]);

  const teams = useMemo(() => payload?.teams || [], [payload]);
  const teamMap = useMemo(() => new Map(teams.map((t) => [t.team, t])), [teams]);

  const classificationByTeam = useMemo(() => {
    const map = new Map<number, TeamClassification>();
    for (const t of teams) {
      map.set(t.team, computeTeamClassification(t, teams, scoringProfile));
    }
    return map;
  }, [teams, scoringProfile]);

  const value: BeyonderContextValue = {
    eventCode: cleanEvent,
    season,
    setSeason,
    payload,
    loading,
    error,
    refreshAnalytics,
    myTeam,
    setMyTeam,
    strategistName,
    setStrategistName,
    scoringProfile,
    setScoringProfile,
    classificationByTeam,
    teamMap,
    picklistEntries,
    picklistMap,
    picklistSaving,
    upsertPicklist,
    cyclePickTag,
    reorderPicklist,
    seedPicklist,
    resetDrafted,
    timestoneRefreshing,
    timestoneStatusMsg,
    setTimestoneStatusMsg,
    triggerTimestoneRefresh,
    commandOpen,
    setCommandOpen,
    eventPickerOpen,
    setEventPickerOpen,
    liveAnnouncement,
    announce,
  };

  return <BeyonderContext.Provider value={value}>{children}</BeyonderContext.Provider>;
}

export function useBeyonder() {
  const ctx = useContext(BeyonderContext);
  if (!ctx) {
    throw new Error('useBeyonder debe usarse dentro de BeyonderProvider');
  }
  return ctx;
}
