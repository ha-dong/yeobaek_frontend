/**
 * 장소의 실제 사진 (Google Places API (New) — Maps JavaScript API 의 Place 클래스)
 *  - 구글 장소 id 가 있으면 new Place({ id }).fetchFields({ fields: ['photos'] })
 *  - 없으면(카카오 등) 장소 이름 + 좌표 주변(locationBias)으로 Place.searchByText 1건
 *  - 같은 장소는 한 번만 요청 (모듈 캐시, 실패도 캐시해 재시도하지 않는다)
 *  - 화면에 보이기 전에는 요청하지 않는다 (IntersectionObserver)
 * 사진을 못 찾으면 photo 가 null → 화면은 빈 칸을 그대로 둔다. 데모 · 임의 이미지는 쓰지 않는다.
 * 브라우저 키에 Places API (New) 가 허용돼 있어야 한다.
 */
import { useEffect, useState } from 'react';
import { MAP_CONFIG } from '../map/core/config';
import { googleEngine } from '../map/engines/google/googleEngine';

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface PlacePhotoQuery {
  googlePlaceId?: string | null;
  name: string;
  lat?: number | null;
  lng?: number | null;
}

export interface PlacePhoto {
  url: string;
  /** 촬영자 이름들 (구글 정책상 사진과 함께 표시) */
  authors: string[];
}

/** 이름 검색 결과가 요청 좌표에서 이 거리(m)보다 멀면 다른 장소로 보고 버린다 */
const BIAS_RADIUS_M = 500;
const MAX_DISTANCE_M = 1000;

const cache = new Map<string, Promise<PlacePhoto | null>>();

function cacheKey(q: PlacePhotoQuery): string | null {
  if (q.googlePlaceId) return `id:${q.googlePlaceId}`;
  if (q.lat == null || q.lng == null || !q.name.trim()) return null;
  return `q:${q.name}@${q.lat.toFixed(5)},${q.lng.toFixed(5)}`;
}

function distanceM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

async function fetchPhoto(q: PlacePhotoQuery): Promise<PlacePhoto | null> {
  await googleEngine.load();
  const { Place } = await window.google.maps.importLibrary('places');
  let place: any;
  if (q.googlePlaceId) {
    place = new Place({ id: q.googlePlaceId });
    await place.fetchFields({ fields: ['photos'] });
  } else {
    const lat = q.lat as number;
    const lng = q.lng as number;
    const { places } = await Place.searchByText({
      textQuery: q.name,
      fields: ['photos', 'location'],
      locationBias: { center: { lat, lng }, radius: BIAS_RADIUS_M },
      maxResultCount: 1,
    });
    place = places?.[0];
    const loc = place?.location;
    if (!loc || distanceM(lat, lng, loc.lat(), loc.lng()) > MAX_DISTANCE_M) return null;
  }
  const photo = place?.photos?.[0];
  if (!photo) return null;
  const url: string = photo.getURI({ maxWidth: 400 });
  const authors = ((photo.authorAttributions ?? []) as any[]).map((a) => a.displayName).filter(Boolean) as string[];
  return { url, authors };
}

function loadPhoto(q: PlacePhotoQuery): Promise<PlacePhoto | null> {
  const key = cacheKey(q);
  if (!key || !MAP_CONFIG.googleApiKey) return Promise.resolve(null);
  let p = cache.get(key);
  if (!p) {
    p = fetchPhoto(q).catch(() => null);
    cache.set(key, p);
  }
  return p;
}

/** "사진: 홍길동" — 촬영자 표시 문구 */
export function photoCredit(photo: PlacePhoto | null): string | null {
  return photo && photo.authors.length ? `사진: ${photo.authors.join(', ')}` : null;
}

/**
 * @param query 장소 (없으면 아무것도 하지 않는다)
 * @returns ref: 사진 칸 근처 요소에 붙일 콜백 ref(화면에 보일 때 요청),
 *          photo: 사진(없으면 null), loading: 요청 중 (칸 크기를 미리 잡아 두는 데 쓴다)
 */
export function usePlacePhoto(query: PlacePhotoQuery | undefined) {
  const [el, setEl] = useState<Element | null>(null);
  const [visible, setVisible] = useState(false);
  const [result, setResult] = useState<{ key: string; photo: PlacePhoto | null } | null>(null);

  const key = query && MAP_CONFIG.googleApiKey ? cacheKey(query) : null;
  const name = query?.name ?? '';
  const googlePlaceId = query?.googlePlaceId;
  const lat = query?.lat;
  const lng = query?.lng;

  useEffect(() => {
    if (!key || visible) return;
    if (!el || typeof IntersectionObserver === 'undefined') {
      if (el) setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '120px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [el, key, visible]);

  useEffect(() => {
    if (!key || !visible) return;
    let alive = true;
    loadPhoto({ googlePlaceId, name, lat, lng }).then((photo) => {
      if (alive) setResult({ key, photo });
    });
    return () => {
      alive = false;
    };
  }, [key, visible, googlePlaceId, name, lat, lng]);

  const done = result?.key === key;
  return {
    ref: setEl,
    photo: done ? result.photo : null,
    loading: Boolean(key) && !done,
  };
}
