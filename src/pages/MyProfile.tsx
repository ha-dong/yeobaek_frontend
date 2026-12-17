import { useCallback, useEffect, useState } from 'react';
import { fetchNotebooks, NotebookDTO, saveTripNotebook } from '../api/notes';
import { fromTripDTO } from '../api/trips';
import { destinationLabel } from '../lib/destinations';
import { ScreenShell } from '../components/ScreenShell';
import { logout } from '../api/auth';
import { useServerProfile } from '../lib/useServerProfile';
import { BellButton, BottomNav, ConfirmDialog } from '../components/TripParts';
import { ProfileInfoLines, toVisibility } from '../components/ProfileInfo';
import { Avatar } from '../components/WorldParts';
import { bookOpen, chevronRight20, palette, pencil, settingsGear, shieldCheck, sliders, users } from '../components/icons';
import { todayISO } from '../lib/dates';
import { useAppState } from '../lib/appState';
import { useNav } from '../lib/navigation';
import { Trip, tripDates, tripTitle, useTrips } from '../lib/tripStore';
import { useWorld } from '../lib/worldStore';
import { DestinationThumb, tripDateRange } from '../utils/tripFormat';

/** 여행 상태 — 끝난 날짜 기준 */
export function tripStatus(trip: Trip): string {
  const today = todayISO();
  if (!trip.startDate || !trip.endDate) return '날짜 미정';
  if (trip.endDate < today) return '여행 완료';
  if (trip.startDate <= today) return '여행 중';
  return '여행 예정';
}

/** 수첩 통계: 여행 기간에 참여한 모임 · 만난 인연 (채팅은 수첩에 저장하지 않는다) */
export function useNotebookStats() {
  const world = useWorld();
  return (trip: Trip) => {
    const dates = tripDates(trip);
    const inTrip = world.gatherings.filter((g) => (world.isJoined(g.id) || g.mine) && dates.includes(g.date));
    const people = new Set(inTrip.flatMap((g) => g.members.map((m) => m.nickname)));
    return { days: dates.length, people: people.size, gatherings: inTrip };
  };
}

type Books =
  | { state: 'loading' }
  | { state: 'ready'; notebooks: NotebookDTO[]; pending: Trip[] }
  | { state: 'error'; message: string };

/**
 * 수첩 목록 (서버 GET /api/notes/trips)
 *  - 자동 저장을 켠 회원이면 서버가 끝난 여행을 그 자리에서 수첩에 담아 준다
 *  - 끈 회원이면 끝난 여행이 pending 으로 와서 "수첩에 저장하기" 카드로 보여 준다
 */
function useNotebooks() {
  const { markFinished } = useTrips();
  const [books, setBooks] = useState<Books>({ state: 'loading' });

  const load = useCallback(async () => {
    const r = await fetchNotebooks();
    if (!r.ok) {
      setBooks({ state: 'error', message: r.message ?? '수첩을 불러오지 못했어요.' });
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

/** Mobile 20 Profile · 나의 수첩 */
export function MyProfile() {
  const { push, reset } = useNav();
  const { deleteTrip, getTrip } = useTrips();
  const { showToast } = useAppState();
  const [deleting, setDeleting] = useState<Trip | null>(null);
  const { profile } = useWorld();
  // 프로필 탭을 열 때마다 서버에 저장된 값을 다시 받아 온다
  const { loading, error, reload } = useServerProfile();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const doLogout = async () => {
    setLoggingOut(true);
    // 백엔드 토큰 쿠키 삭제 + localStorage(token, yeobaek.member) 정리
    await logout();
    setLoggingOut(false);
    setConfirmLogout(false);
    reset({ name: 'login' });
  };
  const stats = useNotebookStats();
  const today = todayISO().replace(/-/g, '.');
  const { books, reload: reloadBooks, setBooks } = useNotebooks();
  const [saving, setSaving] = useState<number | null>(null);

  // 수동 저장: "수첩에 저장하기"
  const saveToNotebook = async (serverId: number) => {
    setSaving(serverId);
    const r = await saveTripNotebook(serverId);
    setSaving(null);
    if (!r.ok) {
      showToast(r.message ?? '수첩에 저장하지 못했어요.', 'error');
      return;
    }
    showToast('수첩에 저장했어요. 그날의 기억을 남겨 보세요.');
    await reloadBooks();
  };

  return (
    <ScreenShell
      frame="Mobile 20 Profile"
      tone="brand"
      title="프로필"
      noBackSlot
      trailing={<BellButton />}
      contentClassName="profile-content"
      bottomNav={<BottomNav active="profile" />}
    >
      {error && (
        <p className="profile-load-error" role="alert">
          {error}{' '}
          <button type="button" className="link-button" onClick={() => void reload()}>
            다시 불러오기
          </button>
        </p>
      )}

      <section className="profile-head" aria-busy={loading || undefined}>
        <Avatar nickname={profile.nickname} avatar={profile.avatar} size={70} />
        <div>
          <h2>{profile.nickname}</h2>
          <ProfileInfoLines
            nameVisibility={toVisibility(profile.privacy.name)}
            name={profile.realName}
            phoneVisibility={toVisibility(profile.privacy.contact)}
            phone={profile.phone}
            bio={profile.intro}
            emptyBio="소개를 적어 보세요"
            mine
          />
        </div>
        <button type="button" className="icon-button" onClick={() => push({ name: 'profileEdit' })} aria-label="프로필 수정">
          <img src={pencil} alt="" width={19} height={19} />
        </button>
      </section>

      <button type="button" className="taste-card" onClick={() => push({ name: 'settings' })} aria-label="나의 여행 취향 — 설정으로 이동">
        <strong>나의 여행 취향</strong>
        <span className="tag-row">
          {profile.tastes.slice(0, 4).map((t) => (
            <span key={t} className="chip chip-soft">
              {t}
            </span>
          ))}
          {profile.tastes.length === 0 && <span className="taste-empty">취향을 골라 보세요</span>}
        </span>
        <span className="taste-keywords">{profile.keywords.join(' / ') || '키워드 없음'}</span>
      </button>

      <div className="section-row notebook-head">
        <h2 className="guidance-title">
          <img src={bookOpen} alt="" width={24} height={24} />
          수첩
        </h2>
        <span>{today} 기준</span>
      </div>
      <p className="notebook-lead">
        날짜별 일정, 잠깐 만난 사람,
        <br />
        그날의 기억을 그대로 간직해요.
      </p>

      {books.state === 'loading' && <p className="empty-day">수첩을 불러오는 중이에요…</p>}
      {books.state === 'error' && (
        <p className="profile-load-error" role="alert">
          {books.message}{' '}
          <button type="button" className="link-button" onClick={() => void reloadBooks()}>
            다시 불러오기
          </button>
        </p>
      )}

      {/* 자동 저장을 끈 회원: 끝났지만 아직 수첩에 담지 않은 여행 */}
      {books.state === 'ready' &&
        books.pending.map((trip) => (
          <article key={trip.id} className="notebook-card notebook-pending">
            <span className="chip chip-soft">{destinationLabel(trip.destination)} / 여행 완료</span>
            <h3>{tripTitle(trip)}</h3>
            <p className="notebook-meta">{tripDateRange(trip, '–')} · 여행이 끝났어요</p>
            <button
              type="button"
              className="btn-primary"
              disabled={saving === trip.serverId}
              onClick={() => trip.serverId != null && void saveToNotebook(trip.serverId)}
            >
              {saving === trip.serverId ? '저장하는 중…' : '수첩에 저장하기'}
            </button>
          </article>
        ))}

      {books.state === 'ready' && books.notebooks.length === 0 && books.pending.length === 0 && (
        <p className="empty-day">여행이 끝나면 여기에 수첩이 만들어져요.</p>
      )}

      {books.state === 'ready' &&
        books.notebooks.map((book) => {
          const trip = getTrip(`trip_${book.trip.id}`) ?? fromTripDTO(book.trip);
          const s = stats(trip);
          return (
            <article key={trip.id} className="notebook-card">
              <DestinationThumb destination={trip.destination} className="notebook-photo" />
              <span className="chip chip-soft">
                {destinationLabel(trip.destination)} / {tripStatus(trip)}
              </span>
              <h3>{tripTitle(trip)}</h3>
              <p className="notebook-meta">
                {tripDateRange(trip, '–')} · {s.days ? `${s.days - 1}박 ${s.days}일` : ''} · {1 + trip.companions.length}명
              </p>
              <dl className="notebook-stats">
                <div>
                  <dt>날짜별 기록</dt>
                  <dd>{book.dayCount}일</dd>
                </div>
                <div>
                  <dt>만난 인연</dt>
                  <dd>{s.people}명</dd>
                </div>
                <div>
                  <dt>그날의 기억</dt>
                  <dd>{book.photoCount}장</dd>
                </div>
              </dl>
              <button type="button" className="row-link" onClick={() => push({ name: 'notebook', tripId: trip.id })}>
                수첩 펼치기
                <img src={chevronRight20} alt="" width={20} height={20} />
              </button>
              <button
                type="button"
                className="btn-small btn-small-ghost"
                onClick={() => setDeleting(trip)}
                aria-label={`${trip.destination?.city ?? '여행'} 삭제`}
              >
                삭제
              </button>
            </article>
          );
        })}

      <section className="settings-group" aria-labelledby="settings-group-title">
        <h2 id="settings-group-title" className="guidance-title settings-group-title">
          <img src={settingsGear} alt="" width={22} height={22} />
          세부 설정
        </h2>
        <nav className="settings-links" aria-label="세부 설정">
          <button type="button" className="row-link" onClick={() => push({ name: 'friends' })}>
            <img src={users} alt="" width={22} height={22} />
            친구 목록
            <img src={chevronRight20} alt="" width={20} height={20} />
          </button>
          <button type="button" className="row-link" onClick={() => push({ name: 'settings' })}>
            <img src={sliders} alt="" width={22} height={22} />
            여행 취향 설정
            <img src={chevronRight20} alt="" width={20} height={20} />
          </button>
          <button type="button" className="row-link" onClick={() => push({ name: 'settings', section: 'privacy' })}>
            <img src={shieldCheck} alt="" width={22} height={22} />
            공개 범위·수첩 저장 설정
            <img src={chevronRight20} alt="" width={20} height={20} />
          </button>
          <button type="button" className="row-link" onClick={() => push({ name: 'settings', section: 'color' })}>
            <img src={palette} alt="" width={22} height={22} />
            컬러 조합 선택
            <img src={chevronRight20} alt="" width={20} height={20} />
          </button>
        </nav>
      </section>

      <button type="button" className="btn-logout" onClick={() => setConfirmLogout(true)}>
        로그아웃
      </button>

      {confirmLogout && (
        <ConfirmDialog
          title="로그아웃할까요?"
          message="다시 이용하려면 로그인해야 해요."
          confirmLabel={loggingOut ? '로그아웃 중…' : '로그아웃'}
          danger
          onCancel={() => setConfirmLogout(false)}
          onConfirm={() => {
            if (!loggingOut) void doLogout();
          }}
        />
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
    </ScreenShell>
  );
}
