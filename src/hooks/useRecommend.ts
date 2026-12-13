/**
 * Mobile 13·14·15 가 함께 쓰는 추천 상태
 *  - useRecommend: 그날 여행 · 일정 (Mobile 13 동선 화면)
 *  - useGapRecommend: 빈 시간 AI 추천 (Mobile 14) — 서버 POST /api/recommend/gap
 *      빈 시간: 그날 일정 사이 중 가장 긴 곳 (일정에 끝 시각이 없어 앞 일정은 60분 머문다고 본다 · 서버와 같은 규칙)
 *      좋아요 → 장소가 담긴 일정으로 추가 (tripStore 가 서버에 자동 저장) → Mobile 15
 *      싫어요 → 이 날 추천에서 숨김 (다음 후보가 자리를 채운다)
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchGapRecommend, KIND_LABEL, pickKey, RecommendFetch, RecommendPick } from '../api/recommend';
import { fromPlaceDTO } from '../api/trips';
import { useAppState } from '../lib/appState';
import { useNav } from '../lib/navigation';
import { fromMinutes, toMinutes } from '../lib/nearby';
import { Activity, newId, sortActivities, useTrips } from '../lib/tripStore';
import { dayKey, useWorld } from '../lib/worldStore';

export const BASE_COUNT = 3;
export const MAX_COUNT = 5;
/** 앞 일정에 머문다고 보는 시간 (서버 RecommendService.PREV_STAY_MIN 과 같다) */
const PREV_STAY_MIN = 60;
const MIN_GAP_MIN = 30;

/** 그날 여행 · 일정 */
export function useRecommend(tripId: string, day: string) {
  const { getTrip } = useTrips();
  const trip = getTrip(tripId);
  const plan = trip?.days[day] ?? { title: '', activities: [] };
  return { trip, plan, activities: sortActivities(plan.activities) };
}

/** 추천받을 빈 시간: 앞 일정(서버에 저장됨) · 뒤 일정 중 한 곳에는 장소가 있어야 한다 */
export interface GapTarget {
  before: Activity;
  after: Activity;
  minutes: number;
}

export type GapProblem = 'none' | 'saving';

export function findTargetGap(activities: Activity[]): GapTarget | GapProblem {
  const list = sortActivities(activities).filter((a) => /^\d{2}:\d{2}$/.test(a.time));
  let best: GapTarget | null = null;
  let unsaved = false;
  for (let i = 0; i < list.length - 1; i += 1) {
    const before = list[i];
    const after = list[i + 1];
    const minutes = toMinutes(after.time) - (toMinutes(before.time) + PREV_STAY_MIN);
    if (minutes < MIN_GAP_MIN || (!before.location && !after.location)) continue;
    if (!before.serverId) {
      unsaved = true;
      continue;
    }
    if (!best || minutes > best.minutes) best = { before, after, minutes };
  }
  return best ?? (unsaved ? 'saving' : 'none');
}

/** 화면을 나갔다 와도 다시 부르지 않게 (하루 추천 횟수 보호). 실패한 요청은 남기지 않는다 */
const requests = new Map<string, Promise<RecommendFetch>>();

/** 좋아요로 추가한 일정 → 추천 정보 (Mobile 15 에서 이동 · 머무는 시간 설명에 쓴다. 새로고침하면 사라짐) */
const liked = new Map<string, RecommendPick>();

export function likedPickOf(activityId: string | undefined): RecommendPick | undefined {
  return activityId ? liked.get(activityId) : undefined;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'done'; result: Extract<RecommendFetch, { ok: true }>['data'] }
  | { status: 'error'; message: string };

export function useGapRecommend(tripId: string, day: string) {
  const { getTrip, updateTrip } = useTrips();
  const world = useWorld();
  const { push } = useNav();
  const { showToast } = useAppState();
  const { trip, activities } = useRecommend(tripId, day);
  const key = dayKey(tripId, day);

  const target = useMemo(() => findTargetGap(activities), [activities]);
  const targetId = typeof target === 'string' ? null : target.before.serverId ?? null;
  const requestKey = typeof target === 'string' ? null : `${targetId}|${target.before.time}|${target.after.time}`;
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!requestKey || targetId == null) return;
    let alive = true;
    setState({ status: 'loading' });
    let req = requests.get(requestKey);
    if (!req) {
      req = fetchGapRecommend(targetId);
      requests.set(requestKey, req);
    }
    req.then((res) => {
      if (!res.ok) requests.delete(requestKey);
      if (!alive) return;
      setState(res.ok ? { status: 'done', result: res.data } : { status: 'error', message: res.message });
    });
    return () => {
      alive = false;
    };
  }, [requestKey, targetId, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // 숨긴 곳 · 이미 그날 일정에 있는 곳은 빼고 보여 준다
  const dismissed = world.dismissed[key] ?? [];
  const inDay = new Set(activities.map((a) => a.location?.providerPlaceId).filter(Boolean) as string[]);
  const picks = state.status === 'done' ? state.result.picks : [];
  const ranked = picks.filter((p) => !dismissed.includes(pickKey(p)) && !inDay.has(pickKey(p)));
  const expanded = Boolean(world.expanded[key]);
  const visible = ranked.slice(0, expanded ? MAX_COUNT : BASE_COUNT);
  const canExpand = !expanded && ranked.length > BASE_COUNT;

  const like = (pick: RecommendPick) => {
    const t = getTrip(tripId);
    if (!t) return;
    const id = newId('act');
    // 도착 예상 시각을 5분 단위로 올림
    const arrive = toMinutes(pick.suggestedStartTime.slice(11, 16));
    const time = fromMinutes(Math.ceil(arrive / 5) * 5);
    const activity: Activity = {
      id,
      time,
      place: pick.place.placeName,
      memo: `${KIND_LABEL[pick.kind]} · 체류 ${pick.stayMinutes}분 · 좋아요로 추가됨`,
      source: 'ai',
      note: `이동 예상 ${pick.moveInMin}분`,
      location: fromPlaceDTO(pick.place),
    };
    liked.set(id, pick);
    updateTrip(t.id, (x) => {
      const p = x.days[day] ?? { title: '', activities: [] };
      return { ...x, days: { ...x.days, [day]: { ...p, activities: [...p.activities, activity] } } };
    });
    push({ name: 'review', tripId: t.id, day, activityId: id });
  };

  const dislike = (pick: RecommendPick) => {
    world.dismissPlace(key, pickKey(pick));
    showToast(`${pick.place.placeName}은(는) 추천에서 뺐어요. 일정에는 추가하지 않아요.`);
  };

  return {
    trip,
    activities,
    target,
    state,
    retry,
    visible,
    canExpand,
    dismissedCount: dismissed.length,
    expand: () => world.setExpanded(key, true),
    restore: () => world.restorePlaces(key),
    like,
    dislike,
  };
}
