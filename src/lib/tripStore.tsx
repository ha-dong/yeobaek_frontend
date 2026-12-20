/**
 * 여행 데이터 저장소 (백엔드 /api/trip 와 자동 저장)
 *  - 로그인하면 내 여행 목록 + 상세를 불러온다. '작성 중'(write) 여행 중 가장 최근 것은 초안(draft)으로 이어 쓴다.
 *  - 여행 만들기 1단계(나라 · 날짜)를 마치면 commitBasics() 로 서버에 여행을 만든다 (status write).
 *  - 그 뒤의 변경은 바뀐 부분만 골라 자동 저장한다 (입력이 멈추고 0.6초 뒤, 한 번에 하나씩 차례로)
 *      여행 정보 · 동행 → trip/update (기간이 바뀌면 일차 id 를 다시 받는다)
 *      일차 제목 → trip/day/update
 *      일정 → schedule/add · update · delete
 *  - '저장' 버튼(saveDraft)은 상태를 save 로 바꾼다.
 *  - 서버에 없는 값(오늘의 한 문장 · 방문 기록 · 이동 메모 · 추천 장소 id)은 지금은 메모리에만 있다.
 */
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { dateRange, ISODate } from './dates';
import { loadDestinations, type Destination, type Region } from './destinations';
import type { MapProviderId, Place } from '../map';
import * as api from '../api/trips';
import { errorReason, logError, RETRY_MESSAGE } from '../api/error';

export interface Companion {
  id: string;
  /** 여백 회원이면 회원 id (없으면 비회원) */
  memberId?: number;
  name: string;
  relation: string; // '선택 안 함' 포함
  /** 회원 초대 상태 (서버가 정한다). 저장하기 전이거나 비회원이면 없음 */
  status?: 'pending' | 'done' | 'reject';
}

export interface Activity {
  id: string;
  /** tbl_schedule.id (서버에 저장되면 생긴다) */
  serverId?: number;
  time: string; // HH:MM
  place: string;
  memo: string;
  /** Mobile 13·14에서 좋아요로 추가한 추천 장소 */
  source?: 'ai';
  /** 추천 장소 id (nearby.ts) — 사진·카테고리 표시용 */
  placeId?: string;
  /** 다음 일정까지의 이동 메모 (Mobile 12 카드 아래 작은 글씨) */
  note?: string;
  /**
   * 장소 검색 · 지도에서 고른 위치 (이름 · 주소 · 좌표 · 공급자 id). 글자만 입력한 활동은 없음 → 동선에서 빠진다.
   * 서버에는 ScheduleDTO.place 로 보낸다 (provider 가 google 이면 googlePlaceId, kakao 면 kakaoPlaceId)
   */
  location?: Place;
}

export interface DayPlan {
  title: string;
  activities: Activity[];
  /** Mobile 21 수첩 "오늘의 한 문장" */
  diary?: string;
  /** Mobile 21 방문 기록 체크한 활동 id */
  visited?: string[];
}

export type TripStatus = 'write' | 'save' | 'finish';

export interface Trip {
  id: string;
  /** tbl_trip.id (1단계를 마쳐 서버에 만들어지면 생긴다) */
  serverId?: number;
  /** 작성 중 · 저장 · 완료 */
  status?: TripStatus;
  /** 날짜별 tbl_trip_day.id */
  dayIds?: Record<ISODate, number>;
  region: Region;
  destination: Destination | null;
  startDate: ISODate | null;
  endDate: ISODate | null;
  departureCountry: string;
  companions: Companion[];
  days: Record<ISODate, DayPlan>;
  /** 여행 이름 (Mobile 11·12 제목). 비어 있으면 tripTitle()이 자동으로 만든다 */
  title?: string;
  createdAt: number;
  updatedAt: number;
  savedAt?: number;
}

export function newId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function emptyTrip(): Trip {
  const now = Date.now();
  return {
    id: newId('trip'),
    status: 'write',
    region: 'overseas',
    destination: null,
    startDate: null,
    endDate: null,
    departureCountry: '대한민국',
    companions: [],
    days: {},
    createdAt: now,
    updatedAt: now,
  };
}

/** Mobile 11·12의 여행 제목 — "일본, 우리의 5일" */
export function tripTitle(trip: Trip): string {
  if (trip.title?.trim()) return trip.title.trim();
  const city = trip.destination?.city ?? '새 여행';
  const n = tripDates(trip).length;
  return n > 0 ? `${city}, 우리의 ${n}일` : `${city} 여행`;
}

/** 나 + 동행 수 */
export function peopleCount(trip: Trip): number {
  return 1 + trip.companions.length;
}

export function tripDates(trip: Trip): ISODate[] {
  if (!trip.startDate || !trip.endDate) return [];
  return dateRange(trip.startDate, trip.endDate);
}

export function sortActivities(list: Activity[]): Activity[] {
  return [...list].sort((a, b) => a.time.localeCompare(b.time));
}

/** 여행 기간 밖의 날짜에 들어 있는 활동 수 (날짜를 줄일 때 경고용) */
export function activitiesOutsideRange(trip: Trip, start: ISODate, end: ISODate): number {
  return Object.entries(trip.days)
    .filter(([date]) => date < start || date > end)
    .reduce((n, [, plan]) => n + plan.activities.length, 0);
}

export type SyncState = { status: 'idle' | 'saving' | 'saved' } | { status: 'error'; message: string };

export type CommitResult = { ok: true } | { ok: false; message: string };

interface TripApi {
  trips: Trip[];
  draft: Trip | null;
  /** 서버에서 여행 목록을 불러오는 중 */
  loading: boolean;
  /** 자동 저장 상태 (화면의 '저장 중 · 저장됨') */
  syncState: SyncState;
  /** 새 여행 작성 시작 (작성 중인 초안이 있으면 그대로 이어감) */
  startNewTrip: (opts?: { fresh?: boolean }) => Trip;
  /** 저장된 여행을 수정하려고 초안으로 불러오기 */
  editTrip: (id: string) => Trip | null;
  updateDraft: (patch: Partial<Trip> | ((t: Trip) => Trip)) => void;
  /** 초안 버리기 — 서버에 만든 '작성 중' 여행이면 서버에서도 지운다 */
  discardDraft: () => void;
  /** 1단계(나라 · 날짜 · 동행)를 서버에 반영. 처음이면 여행을 만들고, 이미 있으면 바뀐 부분을 바로 저장 */
  commitBasics: () => Promise<CommitResult>;
  /** '저장' — 상태를 save 로 바꾸고 나의 여행 목록에 올린다 */
  saveDraft: () => Trip | null;
  deleteTrip: (id: string) => void;
  isSaved: (id: string) => boolean;
  /** 저장된 여행을 바로 고친다 (Mobile 12~15 추천 추가, Mobile 21 기록). 같은 여행을 편집 중이면 초안에도 반영 */
  updateTrip: (id: string, fn: (t: Trip) => Trip) => void;
  getTrip: (id: string | undefined) => Trip | undefined;
  /** 서버가 수첩에 저장한(완료 finish) 여행을 화면에도 반영 — 서버에 다시 보내지 않는다 */
  markFinished: (serverIds: number[]) => void;
  /** 자동 저장이 실패했을 때 다시 시도 */
  retrySync: () => void;
}

const TripContext = createContext<TripApi | null>(null);

const SYNC_DELAY_MS = 600;

interface State {
  trips: Trip[];
  draft: Trip | null;
}

/** 여행 정보(일차 · 일정 제외)가 바뀌었는지 비교할 값 */
function basicsKey(t: Trip): string {
  return JSON.stringify([
    t.region,
    t.destination?.serverId ?? null,
    t.startDate,
    t.endDate,
    t.departureCountry,
    t.title?.trim() || null,
    t.status ?? 'write',
    t.companions.map((c) => [c.memberId ?? null, c.name.trim(), c.relation]),
  ]);
}

/** 일정이 바뀌었는지 비교할 값 (장소는 공급자 id · 좌표 · 이름만) */
function scheduleKey(a: Activity | undefined): string {
  if (!a) return '';
  const l = a.location;
  return JSON.stringify([
    a.time,
    a.place.trim(),
    a.memo.trim(),
    a.source ?? null,
    l ? [l.provider ?? null, l.providerPlaceId ?? null, l.lat, l.lng, l.name, l.address] : null,
  ]);
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** 저장 목록 · 초안 양쪽에서 같은 여행을 바꾼다 */
function mapBoth(state: State, id: string, fn: (t: Trip) => Trip): State {
  return {
    trips: state.trips.map((t) => (t.id === id ? fn(t) : t)),
    draft: state.draft?.id === id ? fn(state.draft) : state.draft,
  };
}

// owner 는 App 에서 key={owner} 로 계정이 바뀔 때 Provider 를 새로 마운트하는 데 쓴다 (계정별 데이터 분리)
export function TripProvider({ owner, children }: { owner: string | null; children: ReactNode }) {
  const [state, setState] = useState<State>({ trips: [], draft: null });
  const [loading, setLoading] = useState(Boolean(owner));
  const [syncState, setSyncState] = useState<SyncState>({ status: 'idle' });
  const { trips, draft } = state;

  // 비동기 저장에서 최신 값을 읽기 위한 참조
  const stateRef = useRef(state);
  stateRef.current = state;
  const syncStateRef = useRef(syncState);
  syncStateRef.current = syncState;
  /** 여행 id → 서버에 반영된 모습 */
  const snapshots = useRef(new Map<string, Trip>());
  /** 여행 id → 서버에 반영한 updatedAt */
  const syncedAt = useRef(new Map<string, number>());
  const timers = useRef(new Map<string, number>());
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const failed = useRef(new Set<string>());

  const current = useCallback((id: string): Trip | undefined => {
    const s = stateRef.current;
    return s.draft?.id === id ? s.draft : s.trips.find((t) => t.id === id);
  }, []);

  /** 서버에서 받은 id 를 화면 상태에 넣는다 (updatedAt 은 건드리지 않아 다시 저장되지 않는다) */
  const patch = useCallback((id: string, fn: (t: Trip) => Trip) => setState((s) => mapBoth(s, id, fn)), []);

  // ---------- 불러오기 ----------
  useEffect(() => {
    if (!owner) return;
    let alive = true;
    (async () => {
      try {
        await loadDestinations();
        const list = await api.fetchTripList();
        const details = await Promise.all(
          list.map((t) => api.fetchTrip(t.id as number).catch(() => ({ ...t, days: [], companions: [] }))),
        );
        if (!alive) return;
        const now = Date.now();
        const loaded = details.map((d) => api.fromTripDTO(d, now));
        loaded.forEach((t) => {
          snapshots.current.set(t.id, clone(t));
          syncedAt.current.set(t.id, t.updatedAt);
        });
        // 가장 최근의 '작성 중' 여행은 초안으로 이어 쓴다
        const resume = loaded.find((t) => t.status === 'write');
        setState((s) => ({
          trips: loaded.filter((t) => t !== resume),
          draft: s.draft ?? resume ?? null,
        }));
      } catch (error) {
        if (alive) setSyncState({ status: 'error', message: errorReason(error).message ?? RETRY_MESSAGE });
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [owner]);

  // ---------- 자동 저장 ----------

  // schedule 은 syncTrip 안에서도 쓰므로 참조로 둔다
  const scheduleRef = useRef<(id: string, delay?: number) => void>(() => undefined);

  /**
   * force = 1단계 '다음'(commitBasics)에서 부를 때.
   * 지역 · 여행지 · 날짜 변경은 그때만 보낸다 — 날짜를 고르는 도중에 보내면 서버가 기간 밖 일차의 일정을 바로 지우기 때문
   */
  const syncTrip = useCallback(
    async (id: string, force = false) => {
      const t = current(id);
      const base = snapshots.current.get(id);
      if (!t?.serverId || !base) return;
      const version = t.updatedAt;
      if (!force && (syncedAt.current.get(id) ?? 0) >= version && !failed.current.has(id)) return;
      setSyncState({ status: 'saving' });
      const snap = clone(base);
      const keep = () => snapshots.current.set(id, clone(snap));
      try {
        // 1. 여행 정보 · 동행 (지역 · 여행지 · 날짜가 바뀌었으면 force 일 때만)
        const datesChanged = t.startDate !== snap.startDate || t.endDate !== snap.endDate;
        const whereChanged = t.region !== snap.region || t.destination?.serverId !== snap.destination?.serverId;
        if (basicsKey(t) !== basicsKey(snap) && (force || (!datesChanged && !whereChanged))) {
          await api.updateTrip(api.toTripDTO(t));
          Object.assign(snap, { ...clone(t), days: snap.days, dayIds: snap.dayIds });
          if (datesChanged) {
            // 서버가 기간 밖 일차를 일정과 함께 지우고 새 날짜 일차를 만들었다 → 일차 id 를 다시 받는다
            const fresh = api.fromDays((await api.fetchTrip(t.serverId)).days);
            snap.dayIds = fresh.dayIds;
            snap.days = Object.fromEntries(Object.entries(snap.days).filter(([d]) => d in fresh.dayIds));
            patch(id, (x) => ({ ...x, dayIds: fresh.dayIds }));
          }
          keep();
        }

        // 2. 일차 제목 · 일정
        const now = current(id) ?? t;
        const dayIds = snap.dayIds ?? {};
        for (const date of tripDates(now)) {
          const dayId = dayIds[date];
          if (!dayId) continue;
          const plan = now.days[date] ?? { title: '', activities: [] };
          const prev = snap.days[date] ?? { title: '', activities: [] };
          const next: DayPlan = { ...prev, activities: [...prev.activities] };

          if ((plan.title ?? '').trim() !== (prev.title ?? '').trim()) {
            await api.updateDay(dayId, plan.title.trim());
            next.title = plan.title;
          }

          // 지운 일정
          for (const old of prev.activities) {
            if (old.serverId && !plan.activities.some((a) => a.id === old.id)) {
              await api.deleteSchedule(old.serverId);
              next.activities = next.activities.filter((x) => x.id !== old.id);
            }
          }
          // 추가 · 수정한 일정
          for (const a of plan.activities) {
            const old = prev.activities.find((x) => x.id === a.id);
            if (!old?.serverId) {
              // 이 날에 처음 들어온 일정 (다른 날에서 옮겨 온 일정도 새로 만든다 — 원래 날에서는 지워진다)
              const saved = await api.addSchedule(api.toScheduleDTO({ ...a, serverId: undefined }, dayId, date));
              const placeId = saved.place?.id ?? saved.placeId ?? undefined;
              const withIds = (x: Activity): Activity =>
                x.id === a.id
                  ? { ...x, serverId: saved.id, location: x.location && placeId ? { ...x.location, id: placeId } : x.location }
                  : x;
              patch(id, (tr) => {
                const d = tr.days[date];
                return d ? { ...tr, days: { ...tr.days, [date]: { ...d, activities: d.activities.map(withIds) } } } : tr;
              });
              next.activities = [...next.activities.filter((x) => x.id !== a.id), withIds(clone(a))];
            } else if (scheduleKey(a) !== scheduleKey(old)) {
              await api.updateSchedule(api.toScheduleDTO({ ...a, serverId: old.serverId }, dayId, date));
              next.activities = next.activities.map((x) => (x.id === a.id ? { ...clone(a), serverId: old.serverId } : x));
            }
          }
          snap.days[date] = next;
          keep();
        }

        syncedAt.current.set(id, version);
        failed.current.delete(id);
        setSyncState({ status: 'saved' });
        // 저장하는 동안 또 바뀌었으면 이어서 저장
        const latest = current(id);
        if (latest && latest.updatedAt > version) scheduleRef.current(id, 0);
      } catch (error) {
        keep();
        failed.current.add(id);
        setSyncState({ status: 'error', message: errorReason(error).message ?? RETRY_MESSAGE });
      }
    },
    [current, patch],
  );

  /** 차례대로 저장 (요청이 서로 앞지르지 않게) */
  const enqueue = useCallback(
    (id: string, force = false) => {
      const run = queue.current.then(() => syncTrip(id, force));
      queue.current = run.catch(() => undefined);
      return run;
    },
    [syncTrip],
  );

  const schedule = useCallback(
    (id: string, delay = SYNC_DELAY_MS) => {
      const prev = timers.current.get(id);
      if (prev) window.clearTimeout(prev);
      timers.current.set(
        id,
        window.setTimeout(() => {
          timers.current.delete(id);
          enqueue(id);
        }, delay),
      );
    },
    [enqueue],
  );
  scheduleRef.current = schedule;

  /** 기다리던 저장을 바로 실행하고 끝날 때까지 기다린다 */
  const flush = useCallback(
    (id: string) => {
      const prev = timers.current.get(id);
      if (prev) window.clearTimeout(prev);
      timers.current.delete(id);
      return enqueue(id, true);
    },
    [enqueue],
  );

  const forget = useCallback((id: string) => {
    const prev = timers.current.get(id);
    if (prev) window.clearTimeout(prev);
    timers.current.delete(id);
    snapshots.current.delete(id);
    syncedAt.current.delete(id);
    failed.current.delete(id);
  }, []);

  // 바뀐 여행이 있으면 저장 예약
  useEffect(() => {
    const all = draft ? [draft, ...trips.filter((t) => t.id !== draft.id)] : trips;
    for (const t of all) {
      if (t.serverId && snapshots.current.has(t.id) && t.updatedAt > (syncedAt.current.get(t.id) ?? 0)) schedule(t.id);
    }
  }, [draft, trips, schedule]);

  // ---------- 화면에서 쓰는 함수 ----------

  const startNewTrip = useCallback((opts?: { fresh?: boolean }) => {
    const s = stateRef.current;
    const d = s.draft;
    if (d && !opts?.fresh && !s.trips.some((t) => t.id === d.id)) return d;
    const t = emptyTrip();
    setState((x) => ({ ...x, draft: t }));
    return t;
  }, []);

  const editTrip = useCallback((id: string) => {
    const s = stateRef.current;
    if (s.draft?.id === id) return s.draft;
    const found = s.trips.find((t) => t.id === id);
    if (!found) return null;
    const copy = clone(found);
    setState((x) => ({ ...x, draft: copy }));
    return copy;
  }, []);

  // 저장된 여행을 편집 중이면 목록의 여행도 같이 바뀐다 (어차피 서버에 바로 저장되므로)
  const updateDraft = useCallback((p: Partial<Trip> | ((t: Trip) => Trip)) => {
    setState((s) => {
      const base = s.draft ?? emptyTrip();
      const next = { ...(typeof p === 'function' ? p(base) : { ...base, ...p }), updatedAt: Date.now() };
      return {
        draft: next,
        trips: s.trips.some((t) => t.id === next.id) ? s.trips.map((t) => (t.id === next.id ? next : t)) : s.trips,
      };
    });
  }, []);

  const discardDraft = useCallback(() => {
    const d = stateRef.current.draft;
    const listed = d ? stateRef.current.trips.some((t) => t.id === d.id) : false;
    if (d?.serverId && !listed) {
      forget(d.id);
      const serverId = d.serverId;
      queue.current = queue.current.then(() => api.deleteTrip(serverId)).catch(() => undefined);
    }
    setState((s) => ({ ...s, draft: null }));
  }, [forget]);

  const commitBasics = useCallback(async (): Promise<CommitResult> => {
    const d = stateRef.current.draft;
    if (!d) return { ok: false, message: '작성 중인 여행이 없어요.' };
    if (!d.destination?.serverId) {
      logError('여행 만들기', '여행지에 서버 번호가 없음 (여행지 목록을 못 불러옴)');
      return { ok: false, message: RETRY_MESSAGE };
    }
    if (d.serverId) {
      await flush(d.id);
      if (failed.current.has(d.id)) {
        const st = syncStateRef.current;
        return { ok: false, message: st.status === 'error' ? st.message : RETRY_MESSAGE };
      }
      return { ok: true };
    }
    try {
      setSyncState({ status: 'saving' });
      const created = await api.createTrip({ ...api.toTripDTO(d), tripStatus: 'write' });
      const { dayIds } = api.fromDays(created.days);
      const serverId = created.id as number;
      // 서버에 만든 모습 = 여행 정보만 (일정 · 일차 제목은 이어서 자동 저장)
      snapshots.current.set(d.id, { ...clone(d), serverId, status: 'write', dayIds, days: {} });
      syncedAt.current.set(d.id, 0);
      patch(d.id, (x) => ({ ...x, serverId, status: x.status ?? 'write', dayIds, updatedAt: Date.now() }));
      setSyncState({ status: 'saved' });
      return { ok: true };
    } catch (error) {
      const message = errorReason(error).message ?? RETRY_MESSAGE;
      setSyncState({ status: 'error', message });
      return { ok: false, message };
    }
  }, [flush, patch]);

  const saveDraft = useCallback(() => {
    const d = stateRef.current.draft;
    if (!d || !d.startDate || !d.endDate) return null;
    const { startDate, endDate } = d;
    const days: Record<ISODate, DayPlan> = {};
    Object.entries(d.days).forEach(([date, plan]) => {
      if (date >= startDate && date <= endDate) days[date] = plan;
    });
    const now = Date.now();
    const saved: Trip = { ...d, days, status: d.status === 'finish' ? 'finish' : 'save', savedAt: now, updatedAt: now };
    setState((s) => {
      const exists = s.trips.some((t) => t.id === saved.id);
      return { trips: exists ? s.trips.map((t) => (t.id === saved.id ? saved : t)) : [saved, ...s.trips], draft: saved };
    });
    return saved;
  }, []);

  const deleteTrip = useCallback(
    (id: string) => {
      const t = current(id);
      if (t?.serverId) {
        const serverId = t.serverId;
        forget(id);
        queue.current = queue.current
          .then(() => api.deleteTrip(serverId))
          .catch((error) => {
            setSyncState({ status: 'error', message: errorReason(error).message ?? RETRY_MESSAGE });
          });
      }
      setState((s) => ({ trips: s.trips.filter((x) => x.id !== id), draft: s.draft?.id === id ? null : s.draft }));
    },
    [current, forget],
  );

  const isSaved = useCallback((id: string) => trips.some((t) => t.id === id), [trips]);

  const updateTrip = useCallback((id: string, fn: (t: Trip) => Trip) => {
    const now = Date.now();
    setState((s) => mapBoth(s, id, (t) => ({ ...fn(t), updatedAt: now, savedAt: t.savedAt ? now : t.savedAt })));
  }, []);

  const getTrip = useCallback((id: string | undefined) => (id ? trips.find((t) => t.id === id) : undefined), [trips]);

  const markFinished = useCallback((serverIds: number[]) => {
    const ids = new Set(serverIds);
    const targets = stateRef.current.trips.filter((t) => t.serverId != null && ids.has(t.serverId) && t.status !== 'finish');
    for (const t of targets) {
      const snap = snapshots.current.get(t.id);
      if (snap) snap.status = 'finish'; // 비교 기준도 같이 바꿔야 자동 저장이 '바뀌었다'고 보지 않는다
      patch(t.id, (x) => ({ ...x, status: 'finish' }));
    }
  }, [patch]);

  const retrySync = useCallback(() => {
    failed.current.forEach((id) => schedule(id, 0));
  }, [schedule]);

  const value = useMemo(
    () => ({
      trips,
      draft,
      loading,
      syncState,
      startNewTrip,
      editTrip,
      updateDraft,
      discardDraft,
      commitBasics,
      saveDraft,
      deleteTrip,
      isSaved,
      updateTrip,
      getTrip,
      markFinished,
      retrySync,
    }),
    [trips, draft, loading, syncState, startNewTrip, editTrip, updateDraft, discardDraft, commitBasics, saveDraft, deleteTrip, isSaved, updateTrip, getTrip, markFinished, retrySync],
  );
  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}

export function useTrips(): TripApi {
  const ctx = useContext(TripContext);
  if (!ctx) throw new Error('useTrips must be used inside TripProvider');
  return ctx;
}

/** 여행 지역 → 지도 · 장소 검색 공급자 (국내 = 카카오, 해외 = 구글) */
export function mapProviderOf(trip: Pick<Trip, 'region'>): MapProviderId {
  return trip.region === 'domestic' ? 'kakao' : 'google';
}
