/**
 * 구글 장소 검색 · 좌표→주소 (해외)
 *  - 검색: Places API (New) — google.maps.places.Place.searchByText
 *  - 주소: Geocoding API — google.maps.Geocoder
 * 브라우저 키에 Places API (New) · Geocoding API 가 허용돼 있어야 한다.
 */
import { MAP_CONFIG } from '../../core/config';
import type { LatLng, Place, PlaceSearcher, SearchOptions } from '../../core/types';
import { googleEngine } from './googleEngine';

/* eslint-disable @typescript-eslint/no-explicit-any */

const MAX_RESULTS = 8;
/** near 가 있을 때 이 반경(m) 안을 우선 */
const BIAS_RADIUS_M = 50_000;

export const googleSearcher: PlaceSearcher = {
  provider: 'google',

  async search(query: string, near?: LatLng, options?: SearchOptions): Promise<Place[]> {
    await googleEngine.load();
    const { Place } = await window.google.maps.importLibrary('places');
    const request: Record<string, unknown> = {
      textQuery: query,
      fields: ['id', 'displayName', 'formattedAddress', 'location', 'addressComponents'],
      language: MAP_CONFIG.language,
      maxResultCount: MAX_RESULTS,
    };
    if (near) request.locationBias = { center: near, radius: BIAS_RADIUS_M };
    // 여행 나라 안의 결과만 (구글은 나라로 '제한'하는 옵션이 없어 region 으로 우선순위를 주고, 주소의 나라로 거른다)
    const country = options?.country && options.country !== 'ZZ' ? options.country.toUpperCase() : null;
    if (country) request.region = country.toLowerCase();
    const { places } = await Place.searchByText(request);
    const inCountry = (p: any) => {
      if (!country) return true;
      const c = (p.addressComponents ?? []).find((x: any) => x.types?.includes('country'));
      return !c || c.shortText === country;
    };
    return (places ?? [])
      .filter((p: any) => p.location && inCountry(p))
      .map(
        (p: any): Place => ({
          provider: 'google',
          providerPlaceId: p.id,
          name: p.displayName ?? '',
          address: p.formattedAddress ?? '',
          lat: p.location.lat(),
          lng: p.location.lng(),
        }),
      );
  },

  async reverseGeocode(at: LatLng): Promise<Place | null> {
    await googleEngine.load();
    const geocoder = new window.google.maps.Geocoder();
    try {
      const { results } = await geocoder.geocode({ location: at, language: MAP_CONFIG.language });
      const first = results?.[0];
      if (!first) return null;
      return {
        provider: 'google',
        providerPlaceId: first.place_id,
        name: first.formatted_address,
        address: first.formatted_address,
        lat: at.lat,
        lng: at.lng,
      };
    } catch {
      return null;
    }
  },
};
