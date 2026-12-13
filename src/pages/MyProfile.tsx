<<<<<<< HEAD
import { useState } from 'react';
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

/** 수첩 통계: 날짜별 기록 · 만난 인연 · 저장된 대화 */
export function useNotebookStats() {
  const world = useWorld();
  return (trip: Trip) => {
    const dates = tripDates(trip);
    const inTrip = world.gatherings.filter((g) => (world.isJoined(g.id) || g.mine) && dates.includes(g.date));
    const people = new Set(inTrip.flatMap((g) => g.members.map((m) => m.nickname)));
    const chats = world.profile.privacy.autosave
      ? inTrip.filter((g) => !world.archiveDeleted.includes(g.id) && world.messagesOf(g.id).length > 0)
      : [];
    return { days: dates.length, people: people.size, chats: chats.length, gatherings: inTrip, chatGatherings: chats };
  };
}

/** Mobile 20 Profile · 나의 수첩 */
export function MyProfile() {
  const { push, reset } = useNav();
  const { trips, deleteTrip } = useTrips();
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
        함께 나눈 대화를 그대로 간직해요.
      </p>

      {trips.length === 0 && <p className="empty-day">저장한 여행이 생기면 여기에 수첩이 만들어져요.</p>}

      {trips.map((trip) => {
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
                <dd>{s.days}일</dd>
              </div>
              <div>
                <dt>만난 인연</dt>
                <dd>{s.people}명</dd>
              </div>
              <div>
                <dt>저장된 대화</dt>
                <dd>{s.chats}개</dd>
              </div>
            </dl>
            <button type="button" className="row-link" onClick={() => push({ name: 'notebook', tripId: trip.id })}>
              수첩 펼치기 · 저장된 대화 보기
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
            공개 범위·대화 보관 설정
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
          message={`${deleting.destination?.city ?? '이'} 여행과 작성한 일정이 모두 삭제돼요.`}
          confirmLabel="삭제"
          danger
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            deleteTrip(deleting.id);
            setDeleting(null);
            showToast('여행을 삭제했어요.');
          }}
        />
      )}
    </ScreenShell>
  );
}
=======
import { useState } from 'react';
import { destinationLabel } from '../lib/destinations';
import { ScreenShell } from '../components/ScreenShell';
import { logout } from '../api/auth';
import { useServerProfile } from '../lib/useServerProfile';
import { BellButton, BottomNav, ConfirmDialog } from '../components/TripParts';
import { ProfileInfoLines, toVisibility } from '../components/ProfileInfo';
import { Avatar } from '../components/WorldParts';
import { bookOpen, chevronRight20, palette, pencil, settingsGear, shieldCheck, sliders, users } from '../components/icons';
import { todayISO } from '../lib/dates';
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

/** 수첩 통계: 날짜별 기록 · 만난 인연 · 저장된 대화 */
export function useNotebookStats() {
  const world = useWorld();
  return (trip: Trip) => {
    const dates = tripDates(trip);
    const inTrip = world.gatherings.filter((g) => (world.isJoined(g.id) || g.mine) && dates.includes(g.date));
    const people = new Set(inTrip.flatMap((g) => g.members.map((m) => m.nickname)));
    const chats = world.profile.privacy.autosave
      ? inTrip.filter((g) => !world.archiveDeleted.includes(g.id) && world.messagesOf(g.id).length > 0)
      : [];
    return { days: dates.length, people: people.size, chats: chats.length, gatherings: inTrip, chatGatherings: chats };
  };
}

/** Mobile 20 Profile · 나의 수첩 */
export function MyProfile() {
  const { push, reset } = useNav();
  const { trips } = useTrips();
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
        함께 나눈 대화를 그대로 간직해요.
      </p>

      {trips.length === 0 && <p className="empty-day">저장한 여행이 생기면 여기에 수첩이 만들어져요.</p>}

      {trips.map((trip) => {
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
                <dd>{s.days}일</dd>
              </div>
              <div>
                <dt>만난 인연</dt>
                <dd>{s.people}명</dd>
              </div>
              <div>
                <dt>저장된 대화</dt>
                <dd>{s.chats}개</dd>
              </div>
            </dl>
            <button type="button" className="row-link" onClick={() => push({ name: 'notebook', tripId: trip.id })}>
              수첩 펼치기 · 저장된 대화 보기
              <img src={chevronRight20} alt="" width={20} height={20} />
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
            공개 범위·대화 보관 설정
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
    </ScreenShell>
  );
}
>>>>>>> 7128e3ea7431b710e73b2723048336373e5f980a
