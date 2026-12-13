/**
 * 오늘의 동선 — Mobile 13(여행 일정 확인, pages/Recommend.tsx)에서 쓴다.
 *  위치가 있는 일정만 시간순으로 이어 백엔드 POST /api/routes 로 경로를 받는다
 *  (해외: 구글 · 한국 자동차: 카카오모빌리티 · 한국 도보: TMAP, 실패한 구간은 직선 점선 + "대략적인 동선").
 *  마커 번호는 일정 목록 번호와 같다 (위치 없는 일정이 있어도 어긋나지 않게).
 */
import { useMemo, useState } from 'react';
import { ChoiceChips } from './WorldParts';
import type { Activity } from '../lib/tripStore';
import {
  formatDistance,
  formatDuration,
  ROUTE_MODE_LABEL,
  useRoute,
  type RouteMode,
  type RouteResult,
  type RouteState,
  type RouteStop,
} from '../map';

export const ROUTE_MODES: RouteMode[] = ['walk', 'car', 'transit'];
const MODE_BY_LABEL = Object.fromEntries(ROUTE_MODES.map((m) => [ROUTE_MODE_LABEL[m], m])) as Record<string, RouteMode>;

/** list 는 시간순으로 정렬된 그날 일정 */
export function useDayRoute(list: Activity[]) {
  const [mode, setMode] = useState<RouteMode>('walk');
  const located = list.filter((a) => a.location);
  // 일정 목록은 렌더마다 새 배열이라, 위치 · 순서가 같으면 같은 값을 쓰도록 문자열 키로 묶는다
  const stopsKey = list.map((a) => (a.location ? `${a.id}:${a.location.lat},${a.location.lng}:${a.place}` : a.id)).join('|');
  const stops = useMemo<RouteStop[]>(
    () =>
      list
        .map((a, i) => ({ a, n: i + 1 }))
        .filter(({ a }) => a.location)
        .map(({ a, n }) => ({ id: a.id, position: { lat: a.location!.lat, lng: a.location!.lng }, title: a.place, label: String(n) })),
    [stopsKey], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const points = useMemo(() => stops.map((s) => s.position), [stops]);
  const route = useRoute(points, mode);
  return { mode, setMode, stops, route, result: route.result, skipped: list.length - located.length };
}

export function RouteModeChips({ mode, onChange }: { mode: RouteMode; onChange: (m: RouteMode) => void }) {
  return (
    <ChoiceChips
      label="이동 수단"
      options={ROUTE_MODES.map((m) => ROUTE_MODE_LABEL[m])}
      selected={[ROUTE_MODE_LABEL[mode]]}
      onToggle={(label) => onChange(MODE_BY_LABEL[label])}
      multiple={false}
      variant="soft"
    />
  );
}

/** 총 거리 · 시간 + 오류 · 안내 문구 */
export function RouteSummary({
  stopCount,
  route,
  mode,
  domestic,
  skipped,
}: {
  stopCount: number;
  route: RouteState;
  mode: RouteMode;
  domestic: boolean;
  skipped: number;
}) {
  const result = route.result;
  return (
    <>
      <p className="route-summary" aria-live="polite">
        {stopCount < 2 && '장소가 2곳 이상이면 이동 경로를 이어서 보여 드려요.'}
        {stopCount >= 2 && route.status === 'loading' && !result && '동선을 계산하는 중…'}
        {stopCount >= 2 && result && (
          <>
            총 {formatDistance(result.distanceM)} · {ROUTE_MODE_LABEL[mode]} {formatDuration(result.durationSec)}
            {result.approximate && <span className="route-badge">대략적인 동선</span>}
          </>
        )}
      </p>
      {route.status === 'error' && (
        <p className="profile-load-error" role="alert">
          {route.message}
        </p>
      )}
      {result?.approximate && (
        <p className="route-hint">점선 구간은 실제 길 정보를 받지 못해 직선으로 이었어요. 시간은 평균 속도로 어림한 값이에요.</p>
      )}
      {result?.legs.some((l) => l.interCity) && (
        <p className="route-hint">
          {domestic
            ? '30km 넘게 떨어진 도시 간 이동이 있어요. KTX · 고속버스 등은 직접 확인해 주세요.'
            : '30km 넘게 떨어진 도시 간 이동은 대중교통 기준으로 찾았어요. 기차 · 버스 시간표는 직접 확인해 주세요.'}
        </p>
      )}
      {skipped > 0 && stopCount > 0 && <p className="route-hint">위치가 없는 일정 {skipped}개는 동선에서 빠졌어요.</p>}
    </>
  );
}

/** 구간별 이동 (A → B · 도보 12분 · 850m) */
export function RouteLegs({
  result,
  stops,
  mode,
  domestic,
}: {
  result: RouteResult;
  stops: RouteStop[];
  mode: RouteMode;
  domestic: boolean;
}) {
  return (
    <>
      {result.legs.map((leg) => (
        <p key={`${leg.from}-${leg.to}`}>
          <strong>
            {stops[leg.from]?.title} → {stops[leg.to]?.title}
          </strong>{' '}
          · {leg.interCity && <span className="route-badge">도시 간 이동</span>}{' '}
          {leg.interCity && domestic && leg.approximate
            ? `직선 ${formatDistance(leg.distanceM)} · KTX·버스 등 직접 확인`
            : `${ROUTE_MODE_LABEL[leg.mode ?? mode]} ${formatDuration(leg.durationSec)} · ${formatDistance(leg.distanceM)}${leg.approximate ? ' (대략)' : ''}`}
        </p>
      ))}
    </>
  );
}
