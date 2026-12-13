import type { RouteMode } from '../core/types';

export const ROUTE_MODE_LABEL: Record<RouteMode, string> = {
  walk: '도보',
  car: '자동차',
  transit: '대중교통',
};

/** 850 → '850m', 12400 → '12.4km' */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.max(0, Math.round(meters / 10) * 10)}m`;
  const km = meters / 1000;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)}km`;
}

/** 90 → '2분', 4000 → '1시간 7분' (1분 미만도 1분) */
export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes}분`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}
