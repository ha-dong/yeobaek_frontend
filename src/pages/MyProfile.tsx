import { useEffect, useRef, useState } from 'react';
import { GatheringShelf } from '../components/GatheringShelf';
import { NotebookShelf } from '../components/NotebookShelf';
import { ScreenShell } from '../components/ScreenShell';
import { logout } from '../api/auth';
import { useServerProfile } from '../lib/useServerProfile';
import { BellButton, BottomNav, ConfirmDialog } from '../components/TripParts';
import { ProfileInfoLines, toVisibility } from '../components/ProfileInfo';
import { Avatar } from '../components/WorldParts';
import { bookOpen, chevronRight20, palette, pencil, settingsGear, shieldCheck, sliders, users, usersGroup } from '../components/icons';
import { todayISO } from '../lib/dates';
import { Route, useNav } from '../lib/navigation';
import { Trip, tripDates } from '../lib/tripStore';
import { useWorld } from '../lib/worldStore';
import { orderTastes, tasteLabel } from '../lib/tastes'; // 취향 통일: 정해진 순서 · 보이는 이름

/** 프로필에서 미리 보여 줄 수첩 수 (나머지는 수첩 모아보기) */
const NOTEBOOK_PREVIEW = 2;
/** 프로필에서 미리 보여 줄 모임 수 (나머지는 모임 모아보기) */
const GATHERING_PREVIEW = 2;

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

/** Mobile 20 Profile · 나의 수첩 */
export function MyProfile({ route }: { route: Extract<Route, { name: 'profile' }> }) {
  const { push, reset } = useNav();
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
  const notebookRef = useRef<HTMLDivElement>(null);

  // 일정의 "지난 여행 더보기"로 들어오면 수첩 자리로 바로 내려간다
  useEffect(() => {
    if (route.section === 'notebook') notebookRef.current?.scrollIntoView({ block: 'start' });
  }, [route.section]);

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
          {orderTastes(profile.tastes).slice(0, 4).map((t) => ( // 취향 통일: 13개 순서대로
            <span key={t} className="chip chip-soft">
              {tasteLabel(t)}
            </span>
          ))}
          {profile.tastes.length === 0 && <span className="taste-empty">취향을 골라 보세요</span>}
        </span>
        <span className="taste-keywords">{orderTastes(profile.keywords).map(tasteLabel).join(' / ') || '키워드 없음'}{/* 취향 통일: 여유 / 즉흥 … */}</span>
      </button>

      <div className="section-row notebook-head" ref={notebookRef}>
        <h2 className="guidance-title">
          <img src={bookOpen} alt="" width={24} height={24} />
          수첩
        </h2>
      </div>
      <NotebookShelf limit={NOTEBOOK_PREVIEW} onMore={() => push({ name: 'notebooks' })} />

      <div className="section-row notebook-head">
        <h2 className="guidance-title">
          <img src={usersGroup} alt="" width={24} height={24} />
          모임
        </h2>
      </div>
      <GatheringShelf limit={GATHERING_PREVIEW} onMore={() => push({ name: 'gatherings' })} />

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
    </ScreenShell>
  );
}
