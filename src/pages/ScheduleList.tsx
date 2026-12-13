<<<<<<< HEAD
import { ScreenShell } from '../components/ScreenShell';
import { destinationLabel } from '../lib/destinations';
import { BellButton, BottomNav } from '../components/TripParts';
import { plusBrand, plusCircle28 } from '../components/icons';
import { useNav } from '../lib/navigation';
import { Trip, tripTitle, useTrips } from '../lib/tripStore';
import { DestinationThumb, tripDateRange, tripPeopleLine } from '../utils/tripFormat';

/** Mobile 11 My Schedules · 나의 여행 */
export function ScheduleList() {
  const { push } = useNav();
  const { trips, draft, startNewTrip } = useTrips();
  const unsaved = draft && !trips.some((t) => t.id === draft.id) ? draft : null;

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

      {trips.length === 0 && !unsaved && (
        <p className="empty-day">아직 저장한 여행이 없어요. 아래 버튼으로 첫 여행을 만들어 보세요.</p>
      )}

      <ul className="schedule-list">
        {trips.map((trip) => (
          <li key={trip.id}>
            <ScheduleCard trip={trip} onOpen={() => push({ name: 'dayPlan', tripId: trip.id })} />
          </li>
        ))}
      </ul>

      <button type="button" className="btn-outline btn-icon" onClick={newTrip}>
        <img src={plusBrand} alt="" width={22} height={22} />새 여행 일정 만들기
      </button>
    </ScreenShell>
  );
}

function ScheduleCard({ trip, onOpen }: { trip: Trip; onOpen: () => void }) {
  const dest = trip.destination;
  const count = Object.values(trip.days).reduce((n, d) => n + d.activities.length, 0);
  return (
    <button type="button" className="schedule-card" onClick={onOpen} aria-label={`${tripTitle(trip)} 일정 보기`}>
      <DestinationThumb destination={dest} className="schedule-photo" />
      <span className="schedule-chips">
        <span className="chip chip-solid">{trip.region === 'domestic' ? '국내' : '해외'} · 저장 완료</span>
        <span className="schedule-place">{destinationLabel(dest)}</span>
      </span>
      <strong className="schedule-title">{tripTitle(trip)}</strong>
      <span className="schedule-meta">{tripDateRange(trip)}</span>
      <span className="schedule-sub">
        {tripPeopleLine(trip)} · 일정 {count}개
      </span>
    </button>
  );
}
=======
import { ScreenShell } from '../components/ScreenShell';
import { destinationLabel } from '../lib/destinations';
import { BellButton, BottomNav } from '../components/TripParts';
import { plusBrand, plusCircle28 } from '../components/icons';
import { useNav } from '../lib/navigation';
import { Trip, tripTitle, useTrips } from '../lib/tripStore';
import { DestinationThumb, tripDateRange, tripPeopleLine } from '../utils/tripFormat';

/** Mobile 11 My Schedules · 나의 여행 */
export function ScheduleList() {
  const { push } = useNav();
  const { trips, draft, startNewTrip } = useTrips();
  const unsaved = draft && !trips.some((t) => t.id === draft.id) ? draft : null;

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

      {trips.length === 0 && !unsaved && (
        <p className="empty-day">아직 저장한 여행이 없어요. 아래 버튼으로 첫 여행을 만들어 보세요.</p>
      )}

      <ul className="schedule-list">
        {trips.map((trip) => (
          <li key={trip.id}>
            <ScheduleCard trip={trip} onOpen={() => push({ name: 'dayPlan', tripId: trip.id })} />
          </li>
        ))}
      </ul>

      <button type="button" className="btn-outline btn-icon" onClick={newTrip}>
        <img src={plusBrand} alt="" width={22} height={22} />새 여행 일정 만들기
      </button>
    </ScreenShell>
  );
}

function ScheduleCard({ trip, onOpen }: { trip: Trip; onOpen: () => void }) {
  const dest = trip.destination;
  const count = Object.values(trip.days).reduce((n, d) => n + d.activities.length, 0);
  return (
    <button type="button" className="schedule-card" onClick={onOpen} aria-label={`${tripTitle(trip)} 일정 보기`}>
      <DestinationThumb destination={dest} className="schedule-photo" />
      <span className="schedule-chips">
        <span className="chip chip-solid">{trip.region === 'domestic' ? '국내' : '해외'} · 저장 완료</span>
        <span className="schedule-place">{destinationLabel(dest)}</span>
      </span>
      <strong className="schedule-title">{tripTitle(trip)}</strong>
      <span className="schedule-meta">{tripDateRange(trip)}</span>
      <span className="schedule-sub">
        {tripPeopleLine(trip)} · 일정 {count}개
      </span>
    </button>
  );
}
>>>>>>> 7128e3ea7431b710e73b2723048336373e5f980a
