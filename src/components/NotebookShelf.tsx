import { RETRY_MESSAGE } from '../api/error';
import { useCallback, useEffect, useState } from 'react';
import { fetchNotebooks, NotebookDTO, saveTripNotebook } from '../api/notes';
import { fromTripDTO } from '../api/trips';
import { useAppState } from '../lib/appState';
import { destinationLabel, useDestinations } from '../lib/destinations';
import { useNav } from '../lib/navigation';
import { Trip, tripTitle, useTrips } from '../lib/tripStore';
import { tripDateRange } from '../utils/tripFormat';
import { ConfirmDialog } from './TripParts';
import { TripRow } from './TripRow';

type Books =
  | { state: 'loading' }
  | { state: 'ready'; notebooks: NotebookDTO[]; pending: Trip[] }
  | { state: 'error'; message: string };

/**
 * 수첩 목록 (서버 GET /api/notes/trips)
 *  - 자동 저장을 켠 회원이면 서버가 끝난 여행을 그 자리에서 수첩에 담아 준다
 *  - 끈 회원이면 끝난 여행이 pending 으로 와서 "저장" 버튼으로 담는다
 */
function useNotebooks() {
  const { markFinished } = useTrips();
  const [books, setBooks] = useState<Books>({ state: 'loading' });

  const load = useCallback(async () => {
    const r = await fetchNotebooks();
    if (!r.ok) {
      setBooks({ state: 'error', message: r.message ?? RETRY_MESSAGE });
      return;
    }
    markFinished(r.notebooks.map((n) => n.trip.id).filter((id): id is number => id != null));
    setBooks({ state: 'ready', notebooks: r.notebooks, pending: r.pending.map((t) => fromTripDTO(t)) });
  }, [markFinished]);

  useEffect(() => {
    void load();
  }, [load]);

  return { books, reload: load, setBooks };
}

/**
 * 수첩 카드 목록 — 최근 여행부터
 *  - 프로필: limit 만큼만 보여 주고, 더 있으면 더보기 (onMore)
 *  - 수첩 모아보기: limit 없이 연도별로 모두 + 삭제 버튼
 */
export function NotebookShelf({ limit, onMore }: { limit?: number; onMore?: () => void }) {
  const { push } = useNav();
  const { showToast } = useAppState();
  const { deleteTrip, getTrip } = useTrips();
  useDestinations(); // 여행지 이름이 늦게 와도 다시 그린다
  const { books, reload, setBooks } = useNotebooks();
  const [saving, setSaving] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<Trip | null>(null);

  if (books.state === 'loading') return <p className="empty-day">수첩을 불러오는 중이에요…</p>;
  if (books.state === 'error') {
    return (
      <p className="profile-load-error" role="alert">
        {books.message}{' '}
        <button type="button" className="link-button" onClick={() => void reload()}>
          다시 불러오기
        </button>
      </p>
    );
  }

  const items = [
    ...books.pending.map((trip) => ({ trip, photos: null as number | null })),
    ...books.notebooks.map((b) => ({ trip: getTrip(`trip_${b.trip.id}`) ?? fromTripDTO(b.trip), photos: b.photoCount as number | null })),
  ].sort((a, b) => (b.trip.startDate ?? '').localeCompare(a.trip.startDate ?? ''));
  if (items.length === 0) return <p className="empty-day">여행이 끝나면 여기에 수첩이 만들어져요.</p>;

  const save = async (serverId: number) => {
    setSaving(serverId);
    const r = await saveTripNotebook(serverId);
    setSaving(null);
    if (!r.ok) {
      showToast(r.message ?? RETRY_MESSAGE, 'error');
      return;
    }
    showToast('수첩에 저장했어요. 그날의 기억을 남겨 보세요.');
    await reload();
  };

  const row = ({ trip, photos }: (typeof items)[number]) => {
    const meta = [destinationLabel(trip.destination), tripDateRange(trip, '–')];
    if (photos === null) {
      const busy = saving === trip.serverId;
      return (
        <TripRow
          key={trip.id}
          title={tripTitle(trip)}
          meta={meta.join(' · ')}
          action={
            <button type="button" className="friend-action is-primary" disabled={busy} aria-label={`${tripTitle(trip)} 수첩에 저장`} onClick={() => trip.serverId != null && void save(trip.serverId)}>
              {busy ? '저장 중…' : '저장'}
            </button>
          }
        />
      );
    }
    if (photos > 0) meta.push(`사진 ${photos}장`);
    return (
      <TripRow
        key={trip.id}
        title={tripTitle(trip)}
        meta={meta.join(' · ')}
        onOpen={() => push({ name: 'notebook', tripId: trip.id })}
        action={
          limit == null ? (
            <button type="button" className="friend-action" aria-label={`${tripTitle(trip)} 삭제`} onClick={() => setDeleting(trip)}>
              삭제
            </button>
          ) : undefined
        }
      />
    );
  };

  const years = [...new Set(items.map((i) => i.trip.startDate?.slice(0, 4) ?? ''))];

  return (
    <>
      {limit != null ? (
        <ul className="trip-rows">{items.slice(0, limit).map(row)}</ul>
      ) : (
        years.map((y) => (
          <section key={y} className="notebook-year" aria-label={`${y}년 수첩`}>
            <h2>{y ? `${y}년` : '날짜 미정'}</h2>
            <ul className="trip-rows">{items.filter((i) => (i.trip.startDate?.slice(0, 4) ?? '') === y).map(row)}</ul>
          </section>
        ))
      )}
      {onMore && (
        <button type="button" className="btn-outline" onClick={onMore}>
          수첩 더보기
        </button>
      )}

      {deleting && (
        <ConfirmDialog
          title="여행을 삭제할까요?"
          message={`${deleting.destination?.city ?? '이'} 여행의 일정과 수첩(한 문장 · 그날의 기억)이 모두 삭제돼요.`}
          confirmLabel="삭제"
          danger
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            deleteTrip(deleting.id);
            // 목록에서도 바로 빼기 (서버는 수첩 · 사진까지 지운다)
            setBooks((b) => (b.state === 'ready' ? { ...b, notebooks: b.notebooks.filter((n) => `trip_${n.trip.id}` !== deleting.id) } : b));
            setDeleting(null);
            showToast('여행을 삭제했어요.');
          }}
        />
      )}
    </>
  );
}
