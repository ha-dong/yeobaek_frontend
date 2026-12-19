import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchSharedTrip, fetchSharedTrips, leaveSharedTrip, notifySharedTripsChanged } from '../api/tripShare';
import { fromTripDTO, TripDTO } from '../api/trips';
import { DayTabStrip } from '../components/DayTabStrip';
import { ScreenShell } from '../components/ScreenShell';
import { BellButton, BottomNav, ConfirmDialog } from '../components/TripParts';
import { RailList } from '../components/WorldParts';
import { useAppState } from '../lib/appState';
import { formatMDW, formatShort } from '../lib/dates';
import { destinationLabel, useDestinations } from '../lib/destinations';
import { Route, useNav } from '../lib/navigation';
import { sortActivities, tripDates, tripTitle } from '../lib/tripStore';
import { resolveProvider, RouteMap } from '../map';
import { DestinationThumb, tripDateRange } from '../utils/tripFormat';

/** 함께하는 여행 — 초대를 수락한 다른 회원의 일정 (보기 전용, 고치는 것은 만든 회원만) */
export function SharedTrip({ route }: { route: Extract<Route, { name: 'sharedTrip' }> }) {
  const { back, canGoBack, reset, replace } = useNav();
  const { showToast } = useAppState();
  const { loaded } = useDestinations(); // 여행지 이름 · 사진은 목적지 목록을 받은 뒤에 붙는다
  const [dto, setDto] = useState<TripDTO | null>(null);
  const [owner, setOwner] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all([fetchSharedTrip(route.tripId), fetchSharedTrips()]).then(([detail, list]) => {
      if (!alive) return;
      if (detail.ok) setDto(detail.value);
      else setError(detail.message);
      if (list.ok) setOwner(list.value.find((t) => t.tripId === route.tripId)?.ownerAlias ?? '');
    });
    return () => {
      alive = false;
    };
  }, [route.tripId]);

  const trip = useMemo(() => (dto ? fromTripDTO(dto) : null), [dto, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const dates = trip ? tripDates(trip) : [];
  const day = route.day && dates.includes(route.day) ? route.day : dates[0];
  const list = useMemo(() => (trip && day ? sortActivities(trip.days[day]?.activities ?? []) : []), [trip, day]);
  const stops = useMemo(
    () => list.flatMap((a) => (a.location ? [{ id: a.id, title: a.place, position: { lat: a.location.lat, lng: a.location.lng } }] : [])),
    [list],
  );

  useEffect(() => {
    tabsRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [day]);

  const goBack = () => (canGoBack ? back() : reset({ name: 'schedules' }));

  const leave = async () => {
    setLeaving(false);
    setBusy(true);
    const r = await leaveSharedTrip(route.tripId);
    setBusy(false);
    if (!r.ok) {
      showToast(r.message, 'error');
      return;
    }
    showToast('함께하는 여행에서 나왔어요.');
    notifySharedTripsChanged();
    reset({ name: 'schedules' });
  };

  return (
    <ScreenShell
      frame="Shared Trip"
      tone="brand"
      title={trip ? tripTitle(trip) : '함께하는 여행'}
      subtitle={trip ? `${tripDateRange(trip, '–')} · ${destinationLabel(trip.destination)} · ${1 + trip.companions.length}명` : undefined}
      onBack={goBack}
      trailing={<BellButton />}
      contentClassName="dayplan-content"
      bottomNav={<BottomNav active="schedule" />}
    >
      {error && (
        <p className="profile-load-error" role="alert">
          {error}
        </p>
      )}
      {!error && !trip && (
        <p className="member-loading" role="status">
          일정을 불러오는 중이에요…
        </p>
      )}
      {trip && day && (
        <>
          <DestinationThumb destination={trip.destination} className="dayplan-hero" />
          <p className="shared-people">
            <strong>{owner ? `${owner}님의 여행` : '함께하는 여행'}</strong>
            <span>함께하는 사람: {trip.companions.map((c) => c.name).join(', ')}</span>
          </p>

          <DayTabStrip label="여행 일자" listRef={tabsRef}>
            {dates.map((d, i) => (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={d === day}
                aria-controls="shared-panel"
                className={`day-tab ${d === day ? 'is-active' : ''}`}
                onClick={() => replace({ ...route, day: d })}
              >
                <strong>Day {i + 1}</strong>
                <span>{formatShort(d)}</span>
              </button>
            ))}
          </DayTabStrip>

          <section id="shared-panel" role="tabpanel" className="day-panel" aria-label={`${formatMDW(day)} 일정`}>
            <div>
              <h2 className="dayplan-title">{trip.days[day]?.title || `Day ${dates.indexOf(day) + 1} 일정`}</h2>
              <p className="dayplan-sub">{formatMDW(day)}</p>
            </div>
            {list.length === 0 ? (
              <p className="empty-day">아직 이 날의 일정이 없어요.</p>
            ) : (
              <RailList
                items={list.map((a) => ({
                  id: a.id,
                  time: a.time,
                  title: a.place,
                  sub: a.memo,
                  photoQuery: a.location
                    ? { googlePlaceId: a.location.provider === 'google' ? a.location.providerPlaceId : null, name: a.place, lat: a.location.lat, lng: a.location.lng }
                    : undefined,
                }))}
              />
            )}
          </section>

          {stops.length > 0 && <RouteMap key={day} provider={resolveProvider({ at: stops[0].position })} stops={stops} className="shared-map" />}

          <p className="footnote center">일정은 여행을 만든 회원만 고칠 수 있어요.</p>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setLeaving(true)}>
            함께하는 여행에서 나가기
          </button>
        </>
      )}

      {leaving && (
        <ConfirmDialog
          title="이 여행에서 나갈까요?"
          message="일정이 더 이상 보이지 않아요. 다시 보려면 여행을 만든 회원이 초대해야 해요."
          confirmLabel="나가기"
          danger
          onCancel={() => setLeaving(false)}
          onConfirm={() => void leave()}
        />
      )}
    </ScreenShell>
  );
}
