import { CSSProperties, ReactNode, useMemo } from 'react';
import { MapView } from '../core/MapView';
import type { LatLng, MapMarker, MapPolyline, MapProviderId, RouteResult } from '../core/types';

export interface RouteStop {
  id: string;
  position: LatLng;
  title: string;
  /** 마커 글자 (없으면 순서 번호). 일정 목록 번호와 맞출 때 */
  label?: string;
}

export interface RouteMapProps {
  provider: MapProviderId;
  /** 순서대로 (마커에 1, 2, 3 … 번호가 붙는다) */
  stops: RouteStop[];
  /** useRoute 결과. 없으면(불러오는 중 등) 경유지를 직선 점선으로 잇는다 */
  route?: RouteResult | null;
  selectedId?: string;
  onSelect?: (id: string) => void;
  /** 경유지가 없을 때 보여 줄 중심 (여행지 기본 중심 등) */
  center?: LatLng;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

/**
 * 동선 지도: 번호 마커 + 경로 선
 * 실제 경로를 받은 구간은 실선, 직선으로 이은 구간(approximate)은 점선.
 */
export function RouteMap({ provider, stops, route, selectedId, onSelect, center, className, style, children }: RouteMapProps) {
  const markers = useMemo<MapMarker[]>(
    () =>
      stops.map((s, i) => ({
        id: s.id,
        position: s.position,
        label: s.label ?? String(i + 1),
        title: `${s.label ?? i + 1}. ${s.title}`,
        selected: s.id === selectedId,
        onClick: onSelect ? () => onSelect(s.id) : undefined,
      })),
    [stops, selectedId, onSelect],
  );

  const polylines = useMemo<MapPolyline[]>(() => {
    if (route && route.legs.length > 0) {
      return route.legs.map((leg, i) => ({ id: `leg-${i}`, path: leg.path, dashed: Boolean(leg.approximate) }));
    }
    if (stops.length < 2) return [];
    return [{ id: 'pending', path: stops.map((s) => s.position), dashed: true }];
  }, [route, stops]);

  return (
    <MapView
      provider={provider}
      center={stops.length === 0 ? center : undefined}
      zoom={stops.length === 0 ? 12 : undefined}
      markers={markers}
      polylines={polylines}
      fitToContent
      className={className}
      style={style}
    >
      {children}
    </MapView>
  );
}
