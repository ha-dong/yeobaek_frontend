/**
 * 여행지 (백엔드 tbl_destination, GET /api/destinations)
 *  - 국내 여행 = 국내 도시 (type city, code KR) / 해외 여행 = 나라 (type country, KR 제외)
 *  - 출발 국가 = 나라 (type country)
 *  - 실제로 가는 도시 · 가게는 일정의 장소(tbl_place)로 고른다. 해외는 나라만 정하고 도시는 일정에서 자유롭게.
 * 서버에는 이름 · 국가 코드만 있으므로 화면용 문구 · 색 · 사진 · 지도 기본 중심은 아래 META 에 이름으로 둔다.
 */
import { useEffect, useState } from 'react';
import ajax from '../utils/ajax';
import { errorReason, RETRY_MESSAGE } from '../api/error';
import type { LatLng } from '../map';
import tokyoPhoto from '../assets/destination-tokyo.jpg';
import jejuPhoto from '../assets/destination-jeju.jpg';

export type Region = 'domestic' | 'overseas';
export type DestinationKind = 'city' | 'country';

export interface Destination {
  /** 화면 안에서 쓰는 키 — `${kind}:${이름}` */
  id: string;
  /** tbl_destination.id (서버 목록을 못 불러왔으면 없음 → 여행을 만들 수 없다) */
  serverId?: number;
  /** ISO 3166-1 alpha-2 (KR, JP ...) */
  code: string;
  kind: DestinationKind;
  region: Region;
  /** 화면에 크게 보이는 이름 — 국내는 도시, 해외는 나라 */
  city: string;
  /** 보조 이름 — 국내는 '대한민국', 해외는 '해외' */
  country: string;
  tagline: string;
  photo?: string;
  tint: [string, string];
  /** 지도 · 장소 검색 기본 중심 (그날 고른 장소가 없을 때) */
  center: LatLng;
}

/** 백엔드 DestinationDTO */
export interface DestinationDTO {
  id: number;
  destinationName: string;
  destinationCode: string;
  destinationType: DestinationKind;
}

interface Meta {
  tagline: string;
  tint: [string, string];
  photo?: string;
  center: LatLng;
}

const DEFAULT_META: Meta = { tagline: '일정에서 가고 싶은 곳을 골라요', tint: ['#b9cdee', '#244790'], center: { lat: 37.5665, lng: 126.978 } };

/** 국내 도시 (이름으로 찾는다) */
const CITY_META: Record<string, Meta> = {
  서울: { tagline: '궁궐 산책과 골목 맛집', tint: ['#a9b8ee', '#3a4fa6'], center: { lat: 37.5665, lng: 126.978 } },
  부산: { tagline: '해변 카페와 골목 시장', tint: ['#88b9f0', '#2c62a8'], center: { lat: 35.1796, lng: 129.0756 } },
  제주: { tagline: '오름과 바다를 내 속도로', photo: jejuPhoto, tint: ['#8fd3a9', '#2e8a55'], center: { lat: 33.4996, lng: 126.5312 } },
  강릉: { tagline: '커피 거리와 동해 일출', tint: ['#a5c8e8', '#3b6f9c'], center: { lat: 37.7519, lng: 128.8761 } },
  경주: { tagline: '천년 고도의 느린 산책', tint: ['#e3c18f', '#8d6326'], center: { lat: 35.8562, lng: 129.2247 } },
  여수: { tagline: '밤바다와 섬 여행', tint: ['#93c6e0', '#245f86'], center: { lat: 34.7604, lng: 127.6622 } },
};

/** 나라 (국가 코드로 찾는다). center 는 대표 도시 */
const COUNTRY_META: Record<string, Meta & { tz: string }> = {
  KR: { tagline: '', tint: ['#a9b8ee', '#3a4fa6'], center: { lat: 37.5665, lng: 126.978 }, tz: '한국 시간' },
  JP: { tagline: '도시를 옮겨 다니며 맛집과 풍경을', photo: tokyoPhoto, tint: ['#7fb1e6', '#244790'], center: { lat: 35.6812, lng: 139.7671 }, tz: '현지 JST · 한국과 같은 UTC+9' },
  VN: { tagline: '바다 앞에서 쉬어 가기', tint: ['#86d3e8', '#1f7ea1'], center: { lat: 16.0544, lng: 108.2022 }, tz: '현지 ICT · 한국보다 2시간 느림' },
  TW: { tagline: '야시장과 차 한 잔의 여유', tint: ['#f4c26b', '#b0721c'], center: { lat: 25.033, lng: 121.5654 }, tz: '현지 CST · 한국보다 1시간 느림' },
  TH: { tagline: '사원과 강, 밤의 루프탑', tint: ['#e9a6c7', '#9c3f6f'], center: { lat: 13.7563, lng: 100.5018 }, tz: '현지 ICT · 한국보다 2시간 느림' },
  FR: { tagline: '미술관과 오래 걷는 저녁', tint: ['#b3b8f0', '#4c55b6'], center: { lat: 48.8566, lng: 2.3522 }, tz: '현지 CET · 한국보다 8시간 느림(서머타임 7시간)' },
  US: { tagline: '넓은 땅, 도시마다 다른 얼굴', tint: ['#f0a8a0', '#a8403a'], center: { lat: 40.7128, lng: -74.006 }, tz: '현지 시간 · 도시마다 시차가 달라요' },
  CN: { tagline: '오래된 골목과 거대한 도시', tint: ['#f2b07e', '#c2552f'], center: { lat: 31.2304, lng: 121.4737 }, tz: '현지 CST · 한국보다 1시간 느림' },
  ZZ: { tagline: '목록에 없는 나라 — 일정에서 장소를 직접 골라요', tint: ['#b9cdee', '#244790'], center: { lat: 20, lng: 0 }, tz: '현지 시간 · 시차는 직접 확인해 주세요' },
};

export const RELATIONS = ['선택 안 함', '친구', '가족', '연인', '동료', '기타'];

export function toDestination(dto: DestinationDTO): Destination {
  const domestic = dto.destinationType === 'city';
  const meta = domestic ? CITY_META[dto.destinationName] : COUNTRY_META[dto.destinationCode];
  const m = meta ?? DEFAULT_META;
  return {
    id: `${dto.destinationType}:${dto.destinationName}`,
    serverId: dto.id,
    code: dto.destinationCode,
    kind: dto.destinationType,
    region: domestic ? 'domestic' : 'overseas',
    city: dto.destinationName,
    country: domestic ? '대한민국' : '해외',
    tagline: m.tagline,
    photo: m.photo,
    tint: m.tint,
    center: m.center,
  };
}

/** 서버 목록을 못 불러왔을 때 보여 줄 기본 목록 (serverId 가 없어 여행을 만들 수는 없다) */
const FALLBACK: DestinationDTO[] = [
  ...Object.keys(CITY_META).map((name, i) => ({ id: -(i + 1), destinationName: name, destinationCode: 'KR', destinationType: 'city' as const })),
  ...[['대한민국', 'KR'], ['일본', 'JP'], ['베트남', 'VN'], ['대만', 'TW'], ['태국', 'TH'], ['프랑스', 'FR'], ['미국', 'US'], ['중국', 'CN'], ['기타', 'ZZ']].map(
    ([name, code], i) => ({ id: -(i + 100), destinationName: name, destinationCode: code, destinationType: 'country' as const }),
  ),
];

function fallbackList(): Destination[] {
  return FALLBACK.map((d) => ({ ...toDestination(d), serverId: undefined }));
}

// ---------- 서버 목록 (한 번만 불러와 모든 화면이 같이 쓴다) ----------

let cache: Destination[] | null = null;
let pending: Promise<Destination[]> | null = null;
let lastError: string | null = null;
const listeners = new Set<() => void>();

export function loadDestinations(force = false): Promise<Destination[]> {
  if (cache && !force) return Promise.resolve(cache);
  if (pending && !force) return pending;
  pending = ajax
    .get('/destinations')
    .then(({ data }: { data: DestinationDTO[] }) => {
      cache = data.map(toDestination);
      lastError = null;
      return cache;
    })
    .catch((error: unknown) => {
      lastError = errorReason(error).message ?? RETRY_MESSAGE;
      return fallbackList();
    })
    .finally(() => {
      pending = null;
      listeners.forEach((fn) => fn());
    });
  return pending;
}

/** 지금 가진 목록 (아직 못 불러왔으면 기본 목록) */
export function destinationList(): Destination[] {
  return cache ?? fallbackList();
}

export function useDestinations(): { list: Destination[]; loaded: boolean; error: string | null; reload: () => void } {
  const [, tick] = useState(0);
  useEffect(() => {
    const fn = () => tick((n) => n + 1);
    listeners.add(fn);
    if (!cache) loadDestinations();
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return { list: destinationList(), loaded: cache !== null, error: cache ? null : lastError, reload: () => loadDestinations(true) };
}

/** 여행지로 고를 수 있는 목록 — 국내는 국내 도시, 해외는 한국을 뺀 나라 */
export function pickable(list: Destination[], region: Region): Destination[] {
  return list.filter((d) => (region === 'domestic' ? d.kind === 'city' && d.code === 'KR' : d.kind === 'country' && d.code !== 'KR'));
}

/** 출발 국가로 고를 수 있는 나라 */
export function departureCountries(list: Destination[]): Destination[] {
  return list.filter((d) => d.kind === 'country');
}

export function findByServerId(id: number | null | undefined, list = destinationList()): Destination | undefined {
  return id == null ? undefined : list.find((d) => d.serverId === id);
}

export function findCountryByName(name: string, list = destinationList()): Destination | undefined {
  return list.find((d) => d.kind === 'country' && d.city === name);
}

/** "제주 · 대한민국" / "일본" */
export function destinationLabel(d: Destination | null | undefined): string {
  if (!d) return '여행지 미정';
  return d.region === 'domestic' ? `${d.city} · ${d.country}` : d.city;
}

/** 시간대 안내 */
export function timezoneOf(d: Destination | null | undefined): string {
  if (!d) return '현지 시간';
  if (d.region === 'domestic') return '한국 시간';
  return COUNTRY_META[d.code]?.tz ?? '현지 시간 · 시차는 직접 확인해 주세요';
}
