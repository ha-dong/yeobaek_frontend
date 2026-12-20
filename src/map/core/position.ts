import { isInKorea } from './region';
import type { LatLng, MapHandle } from './types';

let last: LatLng | null = null;

/** 이번 접속에서 마지막으로 받은 회원 위치 (지도를 처음부터 그 자리에서 열 때) */
export const lastPosition = () => last;

/** 브라우저 위치 (실패하거나 거절하면 null). 화면에서 지도를 옮기는 데만 쓰고 서버로 보내지 않는다 */
export function currentPosition(timeoutMs = 8000): Promise<LatLng | null> {
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        last = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        resolve(last);
      },
      () => resolve(null),
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 5 * 60_000 },
    );
  });
}

/** 위도/경도 0.002 ≈ 200m. 이보다 많이 움직였으면 회원이 지도를 옮긴 것으로 본다 */
const MOVED = 0.002;

/**
 * 방금 연 지도를 회원이 있는 위치로 옮긴다.
 * 위치를 기다리는 동안 회원이 지도를 옮겼거나(장소를 골랐거나), 카카오 지도인데 해외에 있으면 그대로 둔다.
 */
export async function startAtMe(handle: MapHandle, zoom: number, stillOpen: () => boolean): Promise<void> {
  const from = handle.getCenter();
  const me = await currentPosition();
  if (!me || !stillOpen()) return;
  if (handle.provider === 'kakao' && !isInKorea(me)) return;
  const now = handle.getCenter();
  if (Math.abs(now.lat - from.lat) > MOVED || Math.abs(now.lng - from.lng) > MOVED) return;
  handle.setCenter(me, zoom);
}
