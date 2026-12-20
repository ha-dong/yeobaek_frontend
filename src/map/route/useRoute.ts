import { useEffect, useMemo, useState } from 'react';
import { errorReason, RETRY_MESSAGE } from '../../api/error';
import ajax from '../../utils/ajax';
import type { LatLng, RouteMode, RouteResult } from '../core/types';

/**
 * 동선 계산 — 백엔드 POST /api/routes (RouteAPIController)
 * 공급자(구글 · 카카오모빌리티 · TMAP)는 백엔드가 고르고, 실패한 구간은 직선(approximate)으로 온다.
 */
export async function fetchRoute(stops: LatLng[], mode: RouteMode): Promise<RouteResult> {
  const { data } = await ajax.post('/routes', { mode, stops: stops.map(({ lat, lng }) => ({ lat, lng })) });
  return data as RouteResult;
}

export type RouteState =
  | { status: 'idle'; result: null }
  | { status: 'loading'; result: RouteResult | null }
  | { status: 'ready'; result: RouteResult }
  | { status: 'error'; result: null; message: string };

/** 같은 경유지 · 같은 수단은 다시 부르지 않는다 (화면을 오가도 할당량을 아끼려고) */
const cache = new Map<string, RouteResult>();
const CACHE_SIZE = 50;

function routeKey(stops: LatLng[], mode: RouteMode): string {
  return `${mode}|${stops.map((s) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`).join('|')}`;
}

/**
 * 경유지가 2곳 이상이면 동선을 불러온다. 경유지나 수단이 바뀌면 다시 부른다.
 *   const route = useRoute(stops, 'walk');
 *   route.status === 'ready' && route.result.legs ...
 */
export function useRoute(stops: LatLng[], mode: RouteMode): RouteState {
  const key = useMemo(() => (stops.length >= 2 ? routeKey(stops, mode) : ''), [stops, mode]);
  const [state, setState] = useState<RouteState>(() => {
    const hit = key ? cache.get(key) : undefined;
    return hit ? { status: 'ready', result: hit } : { status: 'idle', result: null };
  });

  useEffect(() => {
    if (!key) {
      setState({ status: 'idle', result: null });
      return undefined;
    }
    const hit = cache.get(key);
    if (hit) {
      setState({ status: 'ready', result: hit });
      return undefined;
    }
    let cancelled = false;
    // 이전 결과는 그대로 둔 채 불러온다 (지도가 깜빡이지 않게)
    setState((prev) => ({ status: 'loading', result: prev.result }));
    fetchRoute(stops, mode)
      .then((result) => {
        if (cancelled) return;
        cache.set(key, result);
        if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value as string);
        setState({ status: 'ready', result });
      })
      .catch((error) => {
        if (cancelled) return;
        setState({ status: 'error', result: null, message: errorReason(error).message ?? RETRY_MESSAGE });
      });
    return () => {
      cancelled = true;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return state;
}
