/**
 * 카카오 장소 검색 · 좌표→주소 (한국)
 * SDK 의 services 라이브러리(kakaoEngine 이 함께 로드)를 쓴다.
 *  - 검색: kakao.maps.services.Places#keywordSearch
 *  - 주소: kakao.maps.services.Geocoder#coord2Address
 * 결과의 x = 경도, y = 위도.
 */
import type { LatLng, Place, PlaceSearcher } from '../../core/types';
import { kakaoEngine } from './kakaoEngine';

/* eslint-disable @typescript-eslint/no-explicit-any */

const MAX_RESULTS = 8;
/** near 가 있으면 먼저 이 반경(m, 카카오 최대 20km) 안에서 찾고, 없으면 전국에서 다시 찾는다 */
const NEAR_RADIUS_M = 20_000;

function toPlace(item: any): Place {
  return {
    provider: 'kakao',
    providerPlaceId: String(item.id),
    name: item.place_name,
    address: item.road_address_name || item.address_name || '',
    lat: Number(item.y),
    lng: Number(item.x),
  };
}

export const kakaoSearcher: PlaceSearcher = {
  provider: 'kakao',

  async search(query: string, near?: LatLng): Promise<Place[]> {
    await kakaoEngine.load();
    const k = window.kakao;
    const places = new k.maps.services.Places();
    const run = (options: Record<string, unknown>) =>
      new Promise<Place[]>((resolve, reject) => {
        places.keywordSearch(
          query,
          (data: any[], status: string) => {
            if (status === k.maps.services.Status.OK) resolve(data.slice(0, MAX_RESULTS).map(toPlace));
            else if (status === k.maps.services.Status.ZERO_RESULT) resolve([]);
            else reject(new Error('카카오 장소 검색에 실패했어요.'));
          },
          options,
        );
      });
    if (!near) return run({ size: 15 });
    // 국내 여행 지역(그날 장소 · 여행 도시) 주변 20km 안을 먼저 — 다른 지역의 같은 이름 가게가 섞이지 않게
    const nearby = await run({
      size: 15,
      location: new k.maps.LatLng(near.lat, near.lng),
      radius: NEAR_RADIUS_M,
      sort: k.maps.services.SortBy.ACCURACY,
    });
    if (nearby.length > 0) return nearby;
    return run({ size: 15, location: new k.maps.LatLng(near.lat, near.lng), sort: k.maps.services.SortBy.DISTANCE });
  },

  async reverseGeocode(at: LatLng): Promise<Place | null> {
    await kakaoEngine.load();
    const k = window.kakao;
    const geocoder = new k.maps.services.Geocoder();
    return new Promise((resolve) => {
      geocoder.coord2Address(at.lng, at.lat, (result: any[], status: string) => {
        if (status !== k.maps.services.Status.OK || !result[0]) {
          resolve(null);
          return;
        }
        const address = result[0].road_address?.address_name || result[0].address?.address_name || '';
        resolve({ provider: 'kakao', name: address || '선택한 위치', address, lat: at.lat, lng: at.lng });
      });
    });
  },
};
