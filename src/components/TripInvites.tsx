import { useCallback, useEffect, useState } from 'react';
import {
  acceptTripInvite,
  fetchTripInvites,
  notifySharedTripsChanged,
  rejectTripInvite,
  SharedTripDTO,
  useSharedTripsChanged,
} from '../api/tripShare';
import { useAppState } from '../lib/appState';
import { Avatar } from './WorldParts';

/** 종 알림 시트의 "초대" 탭 — 받은 일정 초대 + 수락 · 거절. 수락하면 onAccepted 로 그 여행을 연다 */
export function TripInvites({ onAccepted }: { onAccepted: (tripId: number) => void }) {
  const { showToast } = useAppState();
  const [list, setList] = useState<SharedTripDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    const r = await fetchTripInvites();
    if (r.ok) {
      setList(r.value);
      setError(null);
    } else setError(r.message);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useSharedTripsChanged(load);

  const handle = async (t: SharedTripDTO, accept: boolean) => {
    setBusyId(t.tripId);
    const r = accept ? await acceptTripInvite(t.tripId) : await rejectTripInvite(t.tripId);
    setBusyId(null);
    notifySharedTripsChanged(); // 실패(취소된 초대 등)해도 목록을 다시 맞춘다
    if (!r.ok) {
      showToast(r.message, 'error');
      return;
    }
    showToast(accept ? `${t.ownerAlias}님의 여행에 함께해요.` : '일정 초대를 거절했어요.', accept ? 'success' : undefined);
    if (accept) onAccepted(t.tripId);
  };

  if (error) return <p className="profile-load-error" role="alert">{error}</p>;
  if (list === null) return <p className="member-loading" role="status">불러오는 중…</p>;
  if (list.length === 0) return null;

  return (
    <ul className="friend-list">
      {list.map((t) => (
        <li key={t.tripId} className="friend-row companion-invite">
          <span className="friend-who">
            <Avatar nickname={t.ownerAlias} avatar={t.ownerAvatarUrl ?? 'initial'} size={40} />
            <span>
              <strong>{t.tripTitle || '여행'}</strong>
              <small>
                {t.ownerAlias}님의 초대 · {t.tripStartDate.slice(5).replace('-', '.')} – {t.tripEndDate.slice(5).replace('-', '.')} · {t.peopleCount}명
              </small>
            </span>
          </span>
          <span className="friend-actions">
            <button type="button" className="friend-action is-primary" disabled={busyId === t.tripId} onClick={() => void handle(t, true)}>
              수락
            </button>
            <button type="button" className="friend-action" disabled={busyId === t.tripId} onClick={() => void handle(t, false)}>
              거절
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}
