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
import {
  countQueuedPicklistMutations,
  deleteQueuedPicklistMutation,
  enqueuePicklistMutation,
  getCachedAnalytics,
  getQueuedPicklistMutations,
  setCachedAnalytics,
} from '@/lib/offlineStore';
import { EVENT_ANALYTICS_QUERY, queryFTCScoutGraphQL } from '@/lib/ftcscoutShared';
import type { AnalyticsPayload, PicklistEntry, TeamAnalytics } from '@/lib/types';

const MY_TEAM_STORAGE_KEY = 'beyonder_my_team_v1';
const STRATEGIST_STORAGE_KEY = 'beyonder_strategist_name_v1';
const EVENT_STORAGE_KEY = 'ragnarok_analytics_event_v1';
const PROGRAM_STORAGE_KEY = 'beyonder_program_v1';

export type ProgramType = 'FTC' | 'FRC';

interface BeyonderContextValue {
  eventCode: string;
  program: ProgramType;
  setProgram: (p: ProgramType) => void;
  season: number;
  setSeason: (s: number) => void;
  payload: AnalyticsPayload | null;
  loading: boolean;
  isRevalidating: boolean;
  isOffline: boolean;
  pendingSyncCount: number;
  cachedAt: number | null;
  error: string | null;
  refreshAnalytics: (force?: boolean, opts?: { silent?: boolean }) => Promise<AnalyticsPayload | null>;
  flushPicklistQueue: () => Promise<void>;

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
  quickPeekTeam: number | null;
  openQuickPeek: (teamNum: number) => void;
  closeQuickPeek: () => void;
  opsDrawerOpen: boolean;
  setOpsDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;

  liveAnnouncement: string;
  announce: (msg: string) => void;
}

const BeyonderContext = createContext<BeyonderContextValue | null>(null);

function setClientCookie(name: string, value: string) {
  if (typeof document === 'undefined') return;
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=2592000; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

export function BeyonderProvider({
  eventCode,
  initialPayload = null,
  children,
}: {
  eventCode: string;
  initialPayload?: AnalyticsPayload | null;
  children: React.ReactNode;
}) {
  const cleanEvent = eventCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'MXTLQ';

  const [program, setProgramState] = useState<ProgramType>(() => {
    if (initialPayload?.program === 'FRC') return 'FRC';
    return 'FTC';
  });

  const [season, setSeasonState] = useState<number>(() => {
    if (initialPayload?.season && initialPayload.season >= 2020) return initialPayload.season;
    return 2026;
  });

  const matchingInitial =
    initialPayload &&
    initialPayload.success &&
    initialPayload.eventCode === cleanEvent &&
    (initialPayload.season ?? 2026) === season
      ? initialPayload
      : null;

  const [payload, setPayload] = useState<AnalyticsPayload | null>(matchingInitial);
  const [loading, setLoading] = useState<boolean>(!matchingInitial);
  const [isRevalidating, setIsRevalidating] = useState<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [cachedAt, setCachedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [myTeam, setMyTeamState] = useState<number>(4010);
  const [strategistName, setStrategistNameState] = useState<string>('');
  const [scoringProfile, setScoringProfile] = useState<ScoringProfileId>('balanced');

  const [picklistEntries, setPicklistEntries] = useState<PicklistEntry[]>(
    matchingInitial?.picklist || []
  );
  const [picklistSaving, setPicklistSaving] = useState<boolean>(false);

  const [timestoneRefreshing, setTimestoneRefreshing] = useState<boolean>(false);
  const [timestoneStatusMsg, setTimestoneStatusMsg] = useState<string | null>(null);

  const [commandOpen, setCommandOpen] = useState<boolean>(false);
  const [eventPickerOpen, setEventPickerOpen] = useState<boolean>(false);
  const [quickPeekTeam, setQuickPeekTeam] = useState<number | null>(null);
  const [opsDrawerOpen, setOpsDrawerOpen] = useState<boolean>(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');

  const openQuickPeek = useCallback((teamNum: number) => {
    if (Number.isFinite(teamNum) && teamNum > 0) {
      setOpsDrawerOpen(false);
      setQuickPeekTeam(Math.round(teamNum));
    }
  }, []);

  const closeQuickPeek = useCallback(() => {
    setQuickPeekTeam(null);
  }, []);

  useEffect(() => {
    setQuickPeekTeam(null);
  }, [cleanEvent]);

  const autoTriggeredRef = useRef<Set<string>>(new Set());
  const ftcScoutSyncedRef = useRef<Set<string>>(new Set());
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const picklistFingerprintRef = useRef<string>('');
  const payloadRef = useRef<AnalyticsPayload | null>(payload);
  const reqSeqRef = useRef<number>(0);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const flushingQueueRef = useRef<boolean>(false);

  useEffect(() => {
    payloadRef.current = payload;
  }, [payload]);

  const announce = useCallback((msg: string) => {
    setLiveAnnouncement('');
    requestAnimationFrame(() => setLiveAnnouncement(msg));
  }, []);

  const setProgram = useCallback((nextProgram: ProgramType) => {
    const clean: ProgramType = nextProgram === 'FRC' ? 'FRC' : 'FTC';
    setProgramState(clean);
    setClientCookie('beyonder_last_program', clean);
    try {
      localStorage.setItem(PROGRAM_STORAGE_KEY, clean);
    } catch {
      // ignore
    }
  }, []);

  const setSeason = useCallback((nextSeason: number) => {
    const clean = Number.isFinite(nextSeason) && nextSeason >= 2020 ? Math.round(nextSeason) : 2026;
    setSeasonState(clean);
    setClientCookie('beyonder_last_season', String(clean));
  }, []);

  // Read URL ?program= on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const urlProg = new URLSearchParams(window.location.search).get('program')?.trim().toUpperCase();
      if (urlProg === 'FRC' || urlProg === 'FTC') {
        setProgram(urlProg);
        return;
      }
      const saved = localStorage.getItem(PROGRAM_STORAGE_KEY)?.trim().toUpperCase();
      if (saved === 'FRC' || saved === 'FTC') {
        setProgramState(saved);
      }
    } catch {
      // ignore
    }
  }, [setProgram]);

  // Read URL ?season= on mount + track online/offline state
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const urlSeason = parseInt(sp.get('season') || '', 10);
      if (Number.isFinite(urlSeason) && urlSeason >= 2020 && urlSeason !== season) {
        setSeasonState(urlSeason);
      }
    } catch {
      // ignore
    }

    if (typeof navigator !== 'undefined') {
      setIsOffline(!navigator.onLine);
    }

    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    countQueuedPicklistMutations()
      .then(setPendingSyncCount)
      .catch(() => {});

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

      localStorage.setItem(
        EVENT_STORAGE_KEY,
        JSON.stringify({ event: { code: cleanEvent, name: cleanEvent, season } })
      );
    } catch {
      // ignore localStorage errors
    }

    setClientCookie('beyonder_last_event', cleanEvent);
    setClientCookie('beyonder_last_season', String(season));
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

  const applySuccessPayload = useCallback(
    (data: AnalyticsPayload, persistToIdb = true) => {
      setPayload(data);
      setCachedAt(null);
      setError(null);
      if (Array.isArray(data.picklist)) {
        setPicklistEntries(data.picklist);
      }
      if (persistToIdb && !data.partial) {
        setCachedAnalytics(season, cleanEvent, data).catch(() => {});
      }
    },
    [cleanEvent, season]
  );

  const syncFtcScoutFromBrowser = useCallback(
    async (targetEvent: string, targetSeason: number): Promise<boolean> => {
      if (typeof window === 'undefined' || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return false;
      }
      try {
        const data = await queryFTCScoutGraphQL(EVENT_ANALYTICS_QUERY, {
          season: targetSeason,
          code: targetEvent,
        });
        const rawEvent = data?.eventByCode;
        if (!rawEvent) return false;

        const saveRes = await fetch('/api/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: targetEvent,
            season: targetSeason,
            rawEvent,
          }),
        });
        return saveRes.ok;
      } catch {
        return false;
      }
    },
    []
  );

  const refreshAnalytics = useCallback(
    async (
      force = false,
      opts?: { silent?: boolean; skipBrowserSync?: boolean }
    ): Promise<AnalyticsPayload | null> => {
      const hasData = Boolean(payloadRef.current);
      if (opts?.silent || hasData) {
        setIsRevalidating(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        if (force && program === 'FTC' && !opts?.skipBrowserSync) {
          await syncFtcScoutFromBrowser(cleanEvent, season);
        }

        const qs = new URLSearchParams({
          event: cleanEvent,
          program,
          season: String(season),
          mode: 'full',
        });
        if (force) qs.set('force', '1');
        const res = await fetch(`/api/analytics?${qs.toString()}`, {
          ...(force ? { cache: 'no-store' as const } : {}),
        });
        const data: AnalyticsPayload = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Error obteniendo analíticas');
        }
        applySuccessPayload(data, true);
        return data;
      } catch (err: any) {
        if (!payloadRef.current) {
          setError(err?.message || 'Error de red');
        }
        return null;
      } finally {
        setLoading(false);
        setIsRevalidating(false);
      }
    },
    [applySuccessPayload, cleanEvent, program, season, syncFtcScoutFromBrowser]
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
          body: JSON.stringify({ eventCode: cleanEvent, program, season, force: !isAuto }),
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
          await refreshAnalytics(true, { silent: true });
          setTimestoneRefreshing(false);
          return;
        }

        setTimestoneStatusMsg(json.message || `Sincronizando Timestone (${cleanEvent})...`);
        stopPolling();
        let attempts = 0;
        pollTimerRef.current = setInterval(async () => {
          attempts += 1;
          const fresh = await refreshAnalytics(true, { silent: true });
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
    [cleanEvent, payload?.timestone?.updatedAt, program, refreshAnalytics, season, stopPolling]
  );

  // Two-stage progressive hydration: SSR/IndexedDB instant hydrate -> fast Neon -> full TOA/FTCScout
  useEffect(() => {
    const seq = ++reqSeqRef.current;
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    const currentMatchesEvent =
      payloadRef.current &&
      payloadRef.current.success &&
      payloadRef.current.eventCode === cleanEvent &&
      (payloadRef.current.season ?? 2026) === season;

    if (!currentMatchesEvent) {
      setPayload(null);
      setLoading(true);
      setError(null);
    }

    let hasScreenData = Boolean(currentMatchesEvent);
    let fullResolved = false;

    // Stage 0: Instant IndexedDB hydration
    getCachedAnalytics(season, cleanEvent)
      .then((cached) => {
        if (seq !== reqSeqRef.current || fullResolved || !cached?.payload) return;
        const curr = payloadRef.current;
        const shouldUseCached =
          !curr ||
          curr.eventCode !== cleanEvent ||
          (curr.partial && !cached.payload.partial);
        if (shouldUseCached) {
          setPayload(cached.payload);
          setCachedAt(cached.savedAt);
          if (Array.isArray(cached.payload.picklist)) {
            setPicklistEntries(cached.payload.picklist);
          }
          setLoading(false);
          setError(null);
          hasScreenData = true;
        }
      })
      .catch(() => {});

    const maybeTriggerAutoTimestone = (data: AnalyticsPayload) => {
      const ts = data?.timestone;
      if (ts && ts.available && ts.isStale && !autoTriggeredRef.current.has(ts.eventCode)) {
        autoTriggeredRef.current.add(ts.eventCode);
        triggerTimestoneRefresh(true);
      }
    };

    const runNetworkLoad = async () => {
      setIsRevalidating(true);
      const baseQs = new URLSearchParams({ event: cleanEvent, program, season: String(season) });

      const fullPromise = fetch(`/api/analytics?${baseQs.toString()}&mode=full`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          const data: AnalyticsPayload = await res.json();
          if (!res.ok || !data.success) {
            throw new Error(data.error || 'Error obteniendo analíticas');
          }
          return data;
        });

      // Only race mode=fast if we don't already have SSR data on screen
      if (!hasScreenData) {
        fetch(`/api/analytics?${baseQs.toString()}&mode=fast`, {
          signal: controller.signal,
        })
          .then(async (res) => {
            if (!res.ok) return;
            const fastData: AnalyticsPayload = await res.json();
            if (seq !== reqSeqRef.current || fullResolved || !fastData?.success) return;
            if (!payloadRef.current) {
              setPayload(fastData);
              if (Array.isArray(fastData.picklist)) {
                setPicklistEntries(fastData.picklist);
              }
              setLoading(false);
              hasScreenData = true;
            }
          })
          .catch(() => {});
      }

      try {
        const fullData = await fullPromise;
        if (seq !== reqSeqRef.current) return;
        fullResolved = true;
        applySuccessPayload(fullData, true);
        setLoading(false);
        setIsRevalidating(false);
        maybeTriggerAutoTimestone(fullData);

        const syncKey = `${program}:${season}:${cleanEvent}`;
        if (
          program === 'FTC' &&
          (!fullData.ftcScout?.available || (fullData.scheduleMatches?.length ?? 0) === 0) &&
          !ftcScoutSyncedRef.current.has(syncKey)
        ) {
          ftcScoutSyncedRef.current.add(syncKey);
          syncFtcScoutFromBrowser(cleanEvent, season).then((synced) => {
            if (synced && seq === reqSeqRef.current) {
              void refreshAnalytics(true, { silent: true, skipBrowserSync: true });
            }
          });
        }
      } catch (err: any) {
        if (seq !== reqSeqRef.current || controller.signal.aborted) return;
        setLoading(false);
        setIsRevalidating(false);
        if (!payloadRef.current) {
          setError(err?.message || 'Error de red');
        }
      }
    };

    runNetworkLoad();

    return () => {
      controller.abort();
      stopPolling();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanEvent, program, season]);

  // Flush offline Picklist queue whenever back online or on mount
  const flushPicklistQueue = useCallback(async () => {
    if (flushingQueueRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    flushingQueueRef.current = true;
    try {
      const queued = await getQueuedPicklistMutations();
      if (queued.length === 0) {
        setPendingSyncCount(0);
        return;
      }

      let syncedCount = 0;
      for (const item of queued) {
        try {
          const res = await fetch('/api/picklist', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.body),
          });
          if (!res.ok) break;
          const json = await res.json();
          await deleteQueuedPicklistMutation(item.id);
          syncedCount += 1;
          if (json.success && Array.isArray(json.entries) && item.eventCode === cleanEvent) {
            setPicklistEntries(json.entries);
          }
        } catch {
          break;
        }
      }

      const remaining = await countQueuedPicklistMutations();
      setPendingSyncCount(remaining);
      if (syncedCount > 0 && remaining === 0) {
        announce(`Picklist sincronizado (${syncedCount} cambios)`);
      }
    } finally {
      flushingQueueRef.current = false;
    }
  }, [announce, cleanEvent]);

  useEffect(() => {
    if (!isOffline) {
      flushPicklistQueue();
    }
  }, [isOffline, flushPicklistQueue]);

  // Lightweight live poll for collaborative picklist every 12s while tab is visible & online
  useEffect(() => {
    const id = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (pendingSyncCount > 0) return;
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
  }, [cleanEvent, pendingSyncCount]);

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

  const sendPicklistMutation = useCallback(
    async (body: Record<string, unknown>, nextLocalEntries?: PicklistEntry[]) => {
      const cacheOfflineFallback = async () => {
        await enqueuePicklistMutation(cleanEvent, body);
        const count = await countQueuedPicklistMutations();
        setPendingSyncCount(count);
        if (payloadRef.current && nextLocalEntries) {
          setCachedAnalytics(season, cleanEvent, {
            ...payloadRef.current,
            picklist: nextLocalEntries,
          }).catch(() => {});
        }
        announce('Guardado offline (se sincronizará al volver la red)');
      };

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await cacheOfflineFallback();
        return;
      }

      setPicklistSaving(true);
      try {
        const res = await fetch('/api/picklist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          if (res.status >= 500) {
            await cacheOfflineFallback();
          }
          return;
        }
        const json = await res.json();
        if (json.success && Array.isArray(json.entries)) {
          setPicklistEntries(json.entries);
          if (payloadRef.current) {
            setCachedAnalytics(season, cleanEvent, {
              ...payloadRef.current,
              picklist: json.entries,
            }).catch(() => {});
          }
        }
      } catch {
        await cacheOfflineFallback();
      } finally {
        setPicklistSaving(false);
      }
    },
    [announce, cleanEvent, season]
  );

  const upsertPicklist = useCallback(
    async (
      teamNumber: number,
      patch: { tag?: PickTag; rankOrder?: number; notes?: string }
    ) => {
      const who = strategistName.trim() || 'Equipo';
      let nextEntriesSnapshot: PicklistEntry[] = [];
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
          nextEntriesSnapshot = copy.sort((a, b) => a.rankOrder - b.rankOrder);
        } else {
          nextEntriesSnapshot = [...prev, updated].sort((a, b) => a.rankOrder - b.rankOrder);
        }
        return nextEntriesSnapshot;
      });

      await sendPicklistMutation(
        {
          action: 'upsert',
          eventCode: cleanEvent,
          teamNumber,
          ...patch,
          updatedBy: who,
        },
        nextEntriesSnapshot
      );
    },
    [cleanEvent, sendPicklistMutation, strategistName]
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
      let nextEntriesSnapshot: PicklistEntry[] = [];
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
        for (const e of prev) {
          if (!orderedTeams.includes(e.teamNumber)) {
            nextList.push(e);
          }
        }
        nextEntriesSnapshot = nextList;
        return nextList;
      });

      await sendPicklistMutation(
        {
          action: 'reorder',
          eventCode: cleanEvent,
          orderedTeams,
          updatedBy: who,
        },
        nextEntriesSnapshot
      );
    },
    [cleanEvent, sendPicklistMutation, strategistName]
  );

  const seedPicklist = useCallback(
    async (entries: Array<{ teamNumber: number; tag: PickTag; rankOrder: number }>) => {
      const who = strategistName.trim() || 'Equipo';
      await sendPicklistMutation({
        action: 'bulk_seed',
        eventCode: cleanEvent,
        entries,
        updatedBy: who,
      });
    },
    [cleanEvent, sendPicklistMutation, strategistName]
  );

  const resetDrafted = useCallback(async () => {
    const who = strategistName.trim() || 'Equipo';
    await sendPicklistMutation({
      action: 'reset_drafted',
      eventCode: cleanEvent,
      updatedBy: who,
    });
  }, [cleanEvent, sendPicklistMutation, strategistName]);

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
    program,
    setProgram,
    season,
    setSeason,
    payload,
    loading,
    isRevalidating,
    isOffline,
    pendingSyncCount,
    cachedAt,
    error,
    refreshAnalytics,
    flushPicklistQueue,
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
    quickPeekTeam,
    openQuickPeek,
    closeQuickPeek,
    opsDrawerOpen,
    setOpsDrawerOpen,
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
