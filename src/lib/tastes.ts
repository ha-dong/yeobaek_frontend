// //추가 (새 파일) 모임 여행 취향 목록 — 모임 만들기(GatheringCreate) · 인연 화면 취향 검색(Map) 이 같이 씀
//  백엔드 TogetherService.TASTES 와 같은 목록이어야 해요 (다르면 서버가 거절)

// 취향 통일: 모임 찾기 · 모임 만들기 · 프로필 여행 취향이 모두 이 13개를 씀
/** 무엇을 하고 싶은지 (프로필 "여행 취향" = 서버 tbl_preference) */
export const TASTE_ACTIVITIES = ['힐링', '풍경', '자연', '먹거리', '디저트', '쇼핑', '로컬', '활동', '캠핑'] as const;
/** 어떤 분위기로 다니는지 (프로필 "여행 키워드" = 서버 tbl_vibe) · 화면 이름은 아래 TASTE_LABELS */
export const TASTE_MOODS = ['여유로운', '활기찬', '무계획의', '계획적인'] as const;

/** 고를 수 있는 여행 취향 13개 (이 순서대로 화면에 보임 · 접으면 앞 6개) */
// 취향 통일: 14개 → 13개 (축제 · 조용한 뺌, 즉흥 더함). 백엔드 TogetherService.TASTES 와 같은 목록이어야 해요 (다르면 서버가 거절)
export const TASTES = [...TASTE_ACTIVITIES, ...TASTE_MOODS] as const;

/** //추가 화면에 보이는 이름만 바꾸는 표 (서버 · DB 에는 왼쪽 값 그대로 저장) */
// 취향 통일: 디저트 → "후식" 은 뺌 (이름 그대로 "디저트"), 분위기 3개는 짧게
const TASTE_LABELS: Record<string, string> = {
  여유로운: '여유',
  무계획의: '즉흥', // 서버 · DB 값은 원래 키워드 "무계획의" 그대로 (회원이 고른 값을 옮기지 않아도 됨)
  계획적인: '계획',
};

/** //추가 취향 값 → 화면에 보일 이름 ("여유로운" → "여유", 나머지는 그대로) */
export function tasteLabel(taste: string): string {
  return TASTE_LABELS[taste] ?? taste;
}

/** 취향 통일: 고른 취향을 위 13개 순서대로 (목록에 없는 옛 값은 맨 뒤) → 프로필에 늘 같은 순서로 보임 */
export function orderTastes(list: readonly string[]): string[] {
  const rank = (t: string) => {
    const i = (TASTES as readonly string[]).indexOf(t);
    return i < 0 ? TASTES.length : i;
  };
  return [...list].sort((a, b) => rank(a) - rank(b));
}

/** 취향 칸 통일: 여행 취향 · 여행 키워드 최대 개수 (프로필 · 모임 만들기 · 인연 취향 검색 모두 같음) */
export const TASTE_LIMIT = 3;
export const KEYWORD_LIMIT = 2;

/** 모임 하나에 고를 수 있는 최대 개수 · 취향 칸 통일: 3 + 2 = 5 (백엔드 TogetherService 최대 5개와 같음) */
export const MAX_TASTES = TASTE_LIMIT + KEYWORD_LIMIT;

/** 취향 칸 통일: 한 줄 목록을 "여행 취향" · "여행 키워드" 로 나눌 때 씀 */
export const isActivity = (t: string) => (TASTE_ACTIVITIES as readonly string[]).includes(t);
export const isMood = (t: string) => (TASTE_MOODS as readonly string[]).includes(t);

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
