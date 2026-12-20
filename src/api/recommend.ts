/**
 * Spring Boot RecommendAPIController(/api/recommend) — 일정 빈 시간 AI 추천
 *  POST /recommend/gap { scheduleId } → 그 일정과 같은 날 다음 일정 사이에 들를 곳 최대 5곳
 *   (AI 가 고른 곳 최대 3곳이 앞, 나머지는 거리 · 시간 점수 순. 결과는 서버에 저장하지 않는다)
 */
import ajax from '../utils/ajax';
import { errorReason, RETRY_MESSAGE } from './error';
import type { PlaceDTO } from './trips';

export type RecommendKind = 'meal' | 'cafe' | 'sight' | 'culture' | 'shopping' | 'other';

export interface RecommendPick {
  place: PlaceDTO;
  kind: RecommendKind;
  reason: string;
  stayMinutes: number;
  /** "2026-12-07T11:52:00" — 도착 예상 시각 */
  suggestedStartTime: string;
  detourM: number;
  moveInMin: number;
  slackMin: number;
  rating?: number | null;
  reviewCount?: number | null;
  /** 영업시간을 확인했는지 (null: 모름 — 카카오는 영업시간을 주지 않는다) */
  openConfirmed?: boolean | null;
  score: number;
  /** 자유게시판에서 추천한 여백 회원 수 (없으면 0) */
  recommendCount: number;
  /** AI 가 고른 곳인지 (false: 점수 순으로 더한 곳) */
  ai: boolean;
}

export interface RecommendResult {
  scheduleId: number;
  nextScheduleId: number;
  gapStart: string;
  gapEnd: string;
  provider?: 'kakao' | 'google' | null;
  aiUsed: boolean;
  /** picks 가 비었을 때 이유 */
  message?: string | null;
  picks: RecommendPick[];
}

export type RecommendFetch =
  | { ok: true; data: RecommendResult }
  | { ok: false; reason: string; message: string };

export async function fetchGapRecommend(scheduleId: number): Promise<RecommendFetch> {
  try {
    const { data } = await ajax.post('/recommend/gap', { scheduleId });
    return { ok: true, data: data as RecommendResult };
  } catch (error) {
    const e = errorReason(error);
    return { ok: false, reason: e.reason, message: e.message ?? RETRY_MESSAGE };
  }
}

export const KIND_LABEL: Record<RecommendKind, string> = {
  meal: '맛집',
  cafe: '카페',
  sight: '관광',
  culture: '문화',
  shopping: '쇼핑',
  other: '장소',
};

/** 같은 장소인지 비교할 때 쓰는 키 (카카오 · 구글 id, 없으면 이름 + 좌표) */
export function pickKey(p: RecommendPick): string {
  const pl = p.place;
  return pl.kakaoPlaceId ?? pl.googlePlaceId ?? `${pl.placeName}@${pl.placeLat},${pl.placeLng}`;
}
