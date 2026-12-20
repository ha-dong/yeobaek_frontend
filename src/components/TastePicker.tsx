import { useAppState } from '../lib/appState';
import { KEYWORD_LIMIT, TASTE_ACTIVITIES, TASTE_LIMIT, TASTE_MOODS, tasteLabel } from '../lib/tastes';
import { ChoiceChips } from './WorldParts';

const LIMIT_TOAST_MS = 1000; // 경고는 1초 뒤 사라짐

/**
 * 취향 칸 통일: 여행 취향(최대 3개) · 여행 키워드(최대 2개) 고르는 칸
 *  프로필 세부 설정 · 모임 만들기 · 인연 "취향으로 모임 찾기" 가 모두 이 칸을 씀 → 모양 · 규칙이 늘 같음
 */
export function TastePicker({
  tastes,
  keywords,
  onToggleTaste,
  onToggleKeyword,
}: {
  tastes: readonly string[];
  keywords: readonly string[];
  onToggleTaste: (t: string) => void;
  onToggleKeyword: (t: string) => void;
}) {
  const { showToast } = useAppState();
  // 새로 고르려는데 이미 최대면 막고 1초 경고 (이미 고른 칩을 푸는 건 언제나 됨)
  const guard = (list: readonly string[], limit: number, warn: string, onToggle: (t: string) => void) => (t: string) => {
    if (!list.includes(t) && list.length >= limit) {
      showToast(warn, 'info', LIMIT_TOAST_MS);
      return;
    }
    onToggle(t);
  };

  return (
    <div className="settings-box taste-box">
      <p className="taste-box-title" aria-hidden="true">여행 취향 (<b className="people-now">{tastes.length}</b> / {TASTE_LIMIT})</p>
      <ChoiceChips
        label={`여행 취향 (최대 ${TASTE_LIMIT}개)`}
        options={TASTE_ACTIVITIES as readonly string[]}
        selected={tastes}
        variant="soft"
        onToggle={guard(tastes, TASTE_LIMIT, `여행 취향은 ${TASTE_LIMIT}개까지 고를 수 있어요.`, onToggleTaste)}
      />
      <p className="taste-box-title" aria-hidden="true">여행 키워드 (<b className="people-now">{keywords.length}</b> / {KEYWORD_LIMIT})</p>
      <ChoiceChips
        label={`여행 키워드 (최대 ${KEYWORD_LIMIT}개)`}
        options={TASTE_MOODS as readonly string[]}
        selected={keywords}
        variant="soft"
        labelOf={tasteLabel} // 여유 · 활기찬 · 즉흥 · 계획
        onToggle={guard(keywords, KEYWORD_LIMIT, `여행 키워드는 ${KEYWORD_LIMIT}개까지 고를 수 있어요.`, onToggleKeyword)}
      />
    </div>
  );
}
