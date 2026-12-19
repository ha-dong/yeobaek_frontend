// //추가 (새 파일) 모임 여행 취향 목록 — 모임 만들기(GatheringCreate) · 인연 화면 취향 검색(Map) 이 같이 씀
//  백엔드 TogetherService.TASTES 와 같은 목록이어야 해요 (다르면 서버가 거절)

/** 고를 수 있는 여행 취향 14개 (이 순서대로 화면에 보임) */
// //수정 순서 바꿈: 많이 고를 것 같은 6개를 앞 두 줄(접었을 때 보이는 칸)에, 추상적인 표현 4개는 맨 뒤(더 보기 쪽)에 (서버는 목록에 있는지만 봐서 순서는 상관없음)
export const TASTES = [
  '힐링', '자연', '풍경', // 1줄 (접어도 보임)
  '쇼핑', '먹거리', '로컬', // 2줄 (접어도 보임)
  '디저트', '활동', '캠핑', // 3줄 ↓ 여기부터 "더 보기" · 디저트는 화면에 "후식" 으로 보임 (아래 tasteLabel)
  '축제', '조용한', '여유로운', // 4줄 (조용한부터 추상적인 표현)
  '활기찬', '계획적인', // 5줄
] as const;

/** //추가 화면에 보이는 이름만 바꾸는 표 (서버 · DB 에는 왼쪽 값 그대로 저장) */
const TASTE_LABELS: Record<string, string> = {
  디저트: '후식', // 먹거리와 헷갈려서 보이는 이름만 "후식"
};

/** //추가 취향 값 → 화면에 보일 이름 ("디저트" → "후식", 나머지는 그대로) */
export function tasteLabel(taste: string): string {
  return TASTE_LABELS[taste] ?? taste;
}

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
