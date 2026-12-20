/**
 * 지도 모듈 공개 창구 — 화면(pages/*)은 여기서만 import 한다.
 *
 *   import { MapView, type Place } from '../map';
 *
 * 구성 · 규칙 · 역할 분담은 src/map/README.md 참고
 */
export { MapView } from './core/MapView';
export type { MapViewProps } from './core/MapView';
export { resolveProvider, providerForCountry, isInKorea } from './core/region';
export { currentPosition, lastPosition, startAtMe } from './core/position';
export { hasKey, DEFAULT_CENTER, DEFAULT_ZOOM, MAP_COLORS } from './core/config';
/** 공급자 id → 장소 검색기 (지도와 검색은 같은 회사로) */
export { getSearcher as searcherFor } from './core/engines';
export type {
  LatLng,
  LatLngBounds,
  MapHandle,
  MapMarker,
  MapPolyline,
  MapProviderId,
  Place,
  PlaceSearcher,
  RouteLeg,
  RouteMode,
  RouteResult,
} from './core/types';

// 기능 모듈
export { RouteMap, useRoute, fetchRoute, formatDistance, formatDuration, ROUTE_MODE_LABEL } from './route';
export type { RouteMapProps, RouteStop, RouteState } from './route';
export { PlaceSearchBox, PlacePicker, cityOf, citiesOnTheWay } from './place';
export type { PlaceSearchBoxProps, PlacePickerProps } from './place';
