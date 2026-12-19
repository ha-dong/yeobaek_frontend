import { useCallback, useEffect, useState } from 'react';
import { fetchSharedTrips, SharedTripDTO, useSharedTripsChanged } from '../api/tripShare';
import { ScreenShell } from '../components/ScreenShell';
import { destinationLabel, findByServerId, useDestinations } from '../lib/destinations';
import { BellButton, BottomNav } from '../components/TripParts';
import { plusBrand, plusCircle28 } from '../components/icons';
import { TripRow } from '../components/TripRow';
import { todayISO } from '../lib/dates';
import { useNav } from '../lib/navigation';
import { Trip, tripTitle, useTrips } from '../lib/tripStore';
import { useMyNickname } from '../lib/useMyNickname';
import { DestinationThumb, tripDateRange, tripPeopleLine } from '../utils/tripFormat';

/** 일정 화면에서 보여 줄 지난 여행 수 (나머지는 프로필의 수첩) */
const PAST_PREVIEW = 3;

/** Mobile 11 My Schedules · 나의 여행 */
export function ScheduleList() {
  const { push } = useNav();
  const { trips, draft, startNewTrip } = useTrips();
  const unsaved = draft && !trips.some((t) => t.id === draft.id) ? draft : null;

  const today = todayISO();
  const isPast = (t: Trip) => Boolean(t.endDate && t.endDate < today);
  const upcoming = trips.filter((t) => !isPast(t));
  const past = trips.filter(isPast).sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''));
  // 수첩에 저장된(완료) 여행은 일정을 고칠 수 없어서 수첩으로 연다
  const open = (t: Trip) => push(t.status === 'finish' ? { name: 'notebook', tripId: t.id } : { name: 'dayPlan', tripId: t.id });

  const newTrip = () => {
    startNewTrip({ fresh: !unsaved });
    push({ name: 'newTrip' });
  };

  return (
    <ScreenShell
      frame="Mobile 11 My Schedules"
      tone="brand"
      title="나의 일정"
      noBackSlot
      trailing={<BellButton />}
      contentClassName="schedules-content"
      bottomNav={<BottomNav active="schedule" />}
    >
      <div className="section-row">
        <h2 className="page-heading">떠날 날을 기다리며</h2>
        <button type="button" className="icon-button icon-28" onClick={newTrip} aria-label="새 여행 일정 만들기">
          <img src={plusCircle28} alt="" width={28} height={28} />
        </button>
      </div>

      {unsaved && (
        <button type="button" className="draft-banner" onClick={() => push({ name: unsaved.startDate ? 'itinerary' : 'newTrip' })}>
          작성 중인 여행이 있어요 · 이어서 작성하기
        </button>
      )}

      {upcoming.length === 0 && !unsaved && (
        <p className="empty-day">
          {past.length > 0 ? '다가오는 여행이 없어요. 다음 여행을 계획해 보세요.' : '아직 저장한 여행이 없어요. 아래 버튼으로 첫 여행을 만들어 보세요.'}
        </p>
      )}

      <ul className="schedule-list">
        {upcoming.map((trip) => (
          <li key={trip.id}>
            <ScheduleCard trip={trip} onOpen={() => open(trip)} />
          </li>
        ))}
      </ul>

      <button type="button" className="btn-outline btn-icon" onClick={newTrip}>
        <img src={plusBrand} alt="" width={22} height={22} />새 여행 일정 만들기
      </button>

      <SharedTrips today={today} />

      {past.length > 0 && (
        <section className="past-trips" aria-labelledby="past-trips-title">
          <div className="section-row">
            <h2 id="past-trips-title" className="page-heading">
              지난 여행
            </h2>
            <button type="button" className="link-button" onClick={() => push({ name: 'profile', section: 'notebook' })}>
              더보기 ›
            </button>
          </div>
          <ul className="trip-rows">
            {past.slice(0, PAST_PREVIEW).map((t) => (
              <TripRow key={t.id} title={tripTitle(t)} meta={`${destinationLabel(t.destination)} · ${tripDateRange(t, '–')}`} onOpen={() => open(t)} />
            ))}
          </ul>
        </section>
      )}
    </ScreenShell>
  );
}

/** 함께하는 여행 — 동행 초대를 수락한 다른 회원의 여행 (없거나 불러오지 못하면 아무것도 보이지 않는다) */
function SharedTrips({ today }: { today: string }) {
  const { push } = useNav();
  useDestinations(); // 여행지 사진이 늦게 와도 다시 그린다
  const [list, setList] = useState<SharedTripDTO[]>([]);

  const load = useCallback(async () => {
    const r = await fetchSharedTrips();
    if (r.ok) setList(r.value);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useSharedTripsChanged(load);

  const date = (d: string) => d.replace(/-/g, '.');
  const upcoming = list.filter((t) => t.tripEndDate >= today);
  const past = list.filter((t) => t.tripEndDate < today).reverse();

  if (list.length === 0) return null;
  return (
    <section className="shared-trips" aria-labelledby="shared-trips-title">
      <h2 id="shared-trips-title" className="page-heading">
        함께하는 여행
      </h2>
      <ul className="schedule-list">
        {upcoming.map((t) => {
          const dest = findByServerId(t.destinationId) ?? null;
          return (
            <li key={t.tripId}>
              <button type="button" className="schedule-card" onClick={() => push({ name: 'sharedTrip', tripId: t.tripId })}>
                <DestinationThumb destination={dest} className="schedule-photo" />
                <span className="schedule-chips">
                  <span className="chip chip-soft">{t.ownerAlias}님의 여행</span>
                  <span className="schedule-place">{destinationLabel(dest)}</span>
                </span>
                <strong className="schedule-title">{t.tripTitle || '여행'}</strong>
                <span className="schedule-meta">
                  {date(t.tripStartDate)} – {date(t.tripEndDate).slice(5)} · {t.peopleCount}명
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {past.length > 0 && (
        <ul className="trip-rows" aria-label="지난 함께하는 여행">
          {past.map((t) => (
            <TripRow
              key={t.tripId}
              title={t.tripTitle || '여행'}
              meta={`${t.ownerAlias}님의 여행 · ${date(t.tripStartDate)}–${date(t.tripEndDate).slice(5)}`}
              onOpen={() => push({ name: 'sharedTrip', tripId: t.tripId })}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function ScheduleCard({ trip, onOpen }: { trip: Trip; onOpen: () => void }) {
  const me = useMyNickname();
  const dest = trip.destination;
  const count = Object.values(trip.days).reduce((n, d) => n + d.activities.length, 0);
  return (
    <button type="button" className="schedule-card" onClick={onOpen} aria-label={`${tripTitle(trip)} ${trip.status === 'finish' ? '수첩' : '일정'} 보기`}>
      <DestinationThumb destination={dest} className="schedule-photo" />
      <span className="schedule-chips">
        <span className="chip chip-solid">{trip.region === 'domestic' ? '국내' : '해외'} · {trip.status === 'finish' ? '수첩에 저장됨' : '저장 완료'}</span>
        <span className="schedule-place">{destinationLabel(dest)}</span>
      </span>
      <strong className="schedule-title">{tripTitle(trip)}</strong>
      <span className="schedule-meta">{tripDateRange(trip)}</span>
      <span className="schedule-sub">
        {tripPeopleLine(trip, me)} · 일정 {count}개
      </span>
    </button>
  );
}
