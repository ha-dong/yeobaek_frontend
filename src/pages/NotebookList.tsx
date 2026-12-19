import { NotebookShelf } from '../components/NotebookShelf';
import { ScreenShell } from '../components/ScreenShell';
import { BellButton, BottomNav } from '../components/TripParts';
import { useNav } from '../lib/navigation';

/** 수첩 모아보기 (프로필 > 수첩 더보기) — 지난 여행의 수첩을 연도별로 */
export function NotebookList() {
  const { back, canGoBack, reset } = useNav();
  return (
    <ScreenShell
      frame="Notebook List"
      tone="brand"
      title="나의 수첩"
      subtitle="다녀온 여행을 모아 봐요"
      onBack={canGoBack ? back : () => reset({ name: 'profile' })}
      trailing={<BellButton />}
      contentClassName="post-content"
      bottomNav={<BottomNav active="profile" />}
    >
      <NotebookShelf />
    </ScreenShell>
  );
}
