import { GatheringShelf } from '../components/GatheringShelf';
import { ScreenShell } from '../components/ScreenShell';
import { BellButton, BottomNav } from '../components/TripParts';
import { useNav } from '../lib/navigation';

/** 모임 모아보기 (프로필 > 모임 더보기) — 참여 중인 모임과 지난 모임 */
export function GatheringList() {
  const { back, canGoBack, reset } = useNav();
  return (
    <ScreenShell
      frame="Gathering List"
      tone="brand"
      title="나의 모임"
      subtitle="함께한 모임을 모아 봐요"
      onBack={canGoBack ? back : () => reset({ name: 'profile' })}
      trailing={<BellButton />}
      contentClassName="post-content"
      bottomNav={<BottomNav active="profile" />}
    >
      <GatheringShelf />
    </ScreenShell>
  );
}
