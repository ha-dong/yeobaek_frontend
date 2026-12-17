// //추가 (새 파일) 모임 여행 취향 목록 — 모임 만들기(GatheringCreate) · 인연 화면 취향 검색(Map) 이 같이 씀
//  백엔드 TogetherService.TASTES 와 같은 목록이어야 해요 (다르면 서버가 거절)

/** 고를 수 있는 여행 취향 14개 (이 순서대로 화면에 보임) */
export const TASTES = ['힐링', '풍경', '자연', '디저트', '먹거리', '여유로운', '조용한', '활동', '쇼핑', '캠핑', '축제', '로컬', '활기찬', '계획적인'] as const;

/** 모임 하나에 고를 수 있는 최대 개수 (모임 만들기 "모임의 여행 취향 (0/5)") */
export const MAX_TASTES = 5;

/** 취향 검색: 고른 취향과 모임 취향이 이만큼 이상 겹쳐야 보임 · //수정 2 → 1 (하나만 겹쳐도 보임) */
export const MIN_TASTE_MATCH = 1;

/**
 * 모임 취향이 고른 취향과 충분히 겹치는지
 *  - 아무것도 안 골랐으면 모든 모임 통과
 *  - 고른 취향 중 하나라도 모임 취향에 있으면 통과 (MIN_TASTE_MATCH 개 이상 겹침)
 */
export function matchesTastes(gatheringTastes: readonly string[] | undefined, picked: readonly string[]): boolean {
  const need = Math.min(MIN_TASTE_MATCH, picked.length);
  if (need === 0) return true;
  const mine = gatheringTastes ?? [];
  return picked.filter((t) => mine.includes(t)).length >= need;
}
