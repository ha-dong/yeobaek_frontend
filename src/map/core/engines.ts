import { googleEngine } from '../engines/google/googleEngine';
import { googleSearcher } from '../engines/google/search';
import { googleSearcher } from '../engines/google/search';
import { kakaoEngine } from '../engines/kakao/kakaoEngine';
import { kakaoSearcher } from '../engines/kakao/search';
import type { MapEngine, MapProviderId, PlaceSearcher } from './types';
import { kakaoSearcher } from '../engines/kakao/search';
import type { MapEngine, MapProviderId, PlaceSearcher } from './types';

/**
 * 공급자 id → 엔진. 공급자를 바꾸거나 추가할 때는 여기와 engines/ 만 바꾼다.
 * (core 가 engines 를 아는 유일한 곳. 기능 모듈 route · place 는 이 파일을 거쳐서만 엔진을 쓴다)
 */
const ENGINES: Record<MapProviderId, MapEngine> = {
  google: googleEngine,
  kakao: kakaoEngine,
};

export function getEngine(provider: MapProviderId): MapEngine {
  return ENGINES[provider];
}

/** 공급자 id → 장소 검색 (place/ 모듈이 이 함수로만 검색 엔진을 쓴다) */
const SEARCHERS: Record<MapProviderId, PlaceSearcher> = {
  google: googleSearcher,
  kakao: kakaoSearcher,
};

export function getSearcher(provider: MapProviderId): PlaceSearcher {
  return SEARCHERS[provider];
}

/** 공급자 id → 장소 검색 (place/ 모듈이 이 함수로만 검색 엔진을 쓴다) */
const SEARCHERS: Record<MapProviderId, PlaceSearcher> = {
  google: googleSearcher,
  kakao: kakaoSearcher,
};

export function getSearcher(provider: MapProviderId): PlaceSearcher {
  return SEARCHERS[provider];
}
