<<<<<<< HEAD
import { PointerEvent, useEffect, useRef, useState } from 'react';
import { ScreenShell } from '../components/ScreenShell';
import { BellButton, BottomNav } from '../components/TripParts';
import { RouteLegs, RouteModeChips, RouteSummary, useDayRoute } from '../components/DayRouteParts';
import { formatMDW } from '../lib/dates';
import { Route, useNav } from '../lib/navigation';
import { useRecommend } from '../hooks/useRecommend';
import { mapProviderOf, tripDates, useTrips } from '../lib/tripStore';
import { DEFAULT_CENTER, RouteMap } from '../map';

/**
 * Mobile 13 · 여행 일정 확인 — 오늘의 동선
 *  지도: 그날 장소를 고른 일정을 시간순으로 이은 실제 경로 (국내 = 카카오, 해외 = 구글 지도)
 *  아래 패널: 동선 요약 · 이동 수단 · 구간별 이동 → AI 추천
 */
export function Recommend({
  route,
}: {
  route: Extract<Route, { name: 'nearby' }>;
}) {
  const { back, canGoBack, reset, push, replace } = useNav();

  const n = useRecommend(route.tripId, route.day);
  const { editTrip } = useTrips();
  const dayRoute = useDayRoute(n.activities);
  const { mode, setMode, stops, result, skipped } = dayRoute;

  // 인연 화면과 같은 하단 패널 동작
  const [expanded, setExpanded] = useState(false);

  // 지도 마커에서 고른 일정
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const select = (id: string) => setSelectedId((cur) => (cur === id ? null : id));

  const drag = useRef<{
    y: number;
    moved: boolean;
  } | null>(null);

  // 날짜 선택 드롭다운 상태
  const [dateMenuOpen, setDateMenuOpen] = useState(false);

  // 여행 데이터가 없으면 일정 목록으로 이동
  useEffect(() => {
    if (!n.trip) {
      reset({ name: 'schedules' });
    }
  }, [n.trip, reset]);

  if (!n.trip) return null;

  const trip = n.trip;
  const city = trip.destination?.city ?? '여행지';
  const provider = mapProviderOf(trip);
  const domestic = trip.region === 'domestic';

  // 해당 여행의 전체 날짜 목록
  const dates = tripDates(trip);

  // 선택한 날짜로 지도 화면 전환
  const changeDay = (date: string) => {
    setDateMenuOpen(false);

    // 현재 날짜를 다시 선택하면 이동하지 않음
    if (date === route.day) return;

    // 다른 날짜로 변경하면 고른 일정 초기화
    setSelectedId(null);

    // 하단 패널도 기본 상태로 복귀
    setExpanded(false);

    // 같은 지도 화면에서 날짜만 변경
    replace({
      name: 'nearby',
      tripId: trip.id,
      day: date,
    });
  };

  // 장소를 고른 일정이 없을 때 지도 중심: 앞 날짜의 마지막 장소 → 여행지 기본 중심
  const prevDayLast = dates
    .slice(0, Math.max(0, dates.indexOf(route.day)))
    .reverse()
    .map((d) =>
      [...(trip.days[d]?.activities ?? [])]
        .sort((a, b) => b.time.localeCompare(a.time))
        .find((a) => a.location)?.location,
    )
    .find(Boolean);
  const emptyCenter = prevDayLast ?? trip.destination?.center ?? DEFAULT_CENTER[provider];

  // 인연 화면과 동일한 드래그 처리 방식
  const onGripDown = (
    e: PointerEvent<HTMLButtonElement>
  ) => {
    drag.current = {
      y: e.clientY,
      moved: false,
    };

    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onGripMove = (
    e: PointerEvent<HTMLButtonElement>
  ) => {
    const d = drag.current;

    if (!d || d.moved) return;

    const dy = e.clientY - d.y;

    if (Math.abs(dy) > 24) {
      d.moved = true;
      setExpanded(dy < 0);
    }
  };

  const onGripUp = () => {
    const d = drag.current;
    drag.current = null;

    // 드래그하지 않고 누른 경우 열기/닫기
    if (d && !d.moved) {
      setExpanded((v) => !v);
    }
  };

  const goToAIRecommend = () => {
    push({
      name: 'suggestions',
      tripId: trip.id,
      day: route.day,
    });
  };

  // 일정 편집(Mobile 10)에서 그날 장소를 고르게 한다
  const openEditor = () => {
    editTrip(trip.id);
    push({ name: 'itinerary', day: route.day });
  };

  return (
    <ScreenShell
      frame="Mobile 13 AI Nearby Recommendations"
      tone="brand"
      title="여행 일정 확인"
      subtitle="오늘의 여행 동선을 확인해 보세요"
      onBack={
        canGoBack
          ? back
          : () => reset({ name: 'schedules' })
      }
      trailing={<BellButton />}
      contentClassName="nearby-content"
      bottomNav={<BottomNav active="schedule" />}
    >
      {/* 인연 화면의 conn-stage와 같은 구성 */}
      <div
        className={`recommend-stage ${
          expanded ? 'is-expanded' : ''
        }`}
      >
        {/* 1. 전체 크기 지도 — 오늘의 동선 */}
        <RouteMap
          key={route.day}
          provider={provider}
          stops={stops}
          route={result}
          center={emptyCenter}
          selectedId={selectedId ?? undefined}
          onSelect={select}
          className="recommend-route-map"
        >
          {/* 지도 위 날짜 선택 위젯 */}
          <div className="recommend-location recommend-date-picker">
            <button
              type="button"
              className="recommend-date-trigger"
              aria-expanded={dateMenuOpen}
              aria-controls="recommend-date-options"
              onClick={() => setDateMenuOpen((prev) => !prev)}
            >
              <span className="recommend-date-info">
                <strong>
                  {city} · {formatMDW(route.day)}
                </strong>
                <small>오늘의 여행 동선</small>
              </span>

              <span className="recommend-date-arrow" aria-hidden="true">
                {dateMenuOpen ? '▲' : '▼'}
              </span>
            </button>

            {/* 날짜 선택 메뉴 */}
            {dateMenuOpen && (
              <div
                id="recommend-date-options"
                className="recommend-date-options"
                aria-label="여행 날짜 선택"
              >
                {dates.map((date, index) => (
                  <button
                    key={date}
                    type="button"
                    className={`recommend-date-option ${
                      date === route.day ? 'is-selected' : ''
                    }`}
                    aria-current={
                      date === route.day ? 'date' : undefined
                    }
                    onClick={() => changeDay(date)}
                  >
                    <span>
                      Day {index + 1} · {formatMDW(date)}
                    </span>

                    {date === route.day && (
                      <span aria-hidden="true">✓</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </RouteMap>

        {/* 2. 지도 위 슬라이드 패널 */}
        <section
          className="recommend-panel"
          aria-label="오늘의 동선 · AI 추천"
        >
          {/* 패널 손잡이 */}
          <button
            type="button"
            className="recommend-panel-grip-button"
            aria-expanded={expanded}
            aria-controls="recommend-panel-scroll"
            aria-label={
              expanded
                ? '동선 패널 접기'
                : '동선 패널 펼치기'
            }
            onPointerDown={onGripDown}
            onPointerMove={onGripMove}
            onPointerUp={onGripUp}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onClick={(e) => {
              // 키보드로 실행한 클릭도 지원
              if (e.detail === 0) {
                setExpanded((v) => !v);
              }
            }}
          >
            <span
              className="recommend-panel-grip"
              aria-hidden="true"
            />

            <span className="recommend-panel-count">
              {expanded
                ? '아래로 내려 지도 보기'
                : '위로 올려 동선 보기'}
            </span>
          </button>

          {/* 3. 패널 내부 스크롤 */}
          <div
            id="recommend-panel-scroll"
            className="recommend-panel-scroll"
            tabIndex={0}
            aria-label="오늘의 동선 · AI 추천 내용"
          >
            {/* 오늘의 동선 요약 (접힌 상태에서도 보이도록 맨 위) */}
            <section className="recommend-route" aria-labelledby="recommend-route-title">
              <div className="recommend-route-head">
                <h2 id="recommend-route-title">오늘의 동선</h2>
                {stops.length >= 2 && <RouteModeChips mode={mode} onChange={setMode} />}
              </div>
              {stops.length === 0 ? (
                <p className="route-hint">
                  {n.activities.length === 0 ? '아직 이 날의 일정이 없어요.' : '장소를 고른 일정이 없어 동선을 그릴 수 없어요.'}{' '}
                  <button type="button" className="link-button" onClick={openEditor}>
                    일정에서 장소 고르기
                  </button>
                </p>
              ) : (
                <RouteSummary stopCount={stops.length} route={dayRoute.route} mode={mode} domestic={domestic} skipped={skipped} />
              )}
              {expanded && result && result.legs.length > 0 && (
                <div className="recommend-route-legs">
                  <RouteLegs result={result} stops={stops} mode={mode} domestic={domestic} />
                </div>
              )}
            </section>

            {/* 4. AI 추천 위젯 */}
            <section className="nearby-ai-entry">
              <div className="nearby-ai-entry-heading">
                <span
                  className="nearby-ai-entry-icon"
                  aria-hidden="true"
                >
                  ✦
                </span>

                <h2>빈 여백을 AI가 채워줘요</h2>
              </div>

              <p className="nearby-ai-entry-description">
                오늘 일정의 빈 시간에 들를 만한
                근처 장소를 추천받아 보세요.
              </p>

              <button
                type="button"
                className="nearby-ai-entry-button"
                onClick={goToAIRecommend}
              >
                AI 추천받기
              </button>
            </section>
          </div>
        </section>
      </div>
    </ScreenShell>
  );
}
=======
import { PointerEvent, useEffect, useRef, useState } from 'react';
import { ScreenShell } from '../components/ScreenShell';
import { BellButton, BottomNav } from '../components/TripParts';
import { RouteLegs, RouteModeChips, RouteSummary, useDayRoute } from '../components/DayRouteParts';
import { formatMDW } from '../lib/dates';
import { Route, useNav } from '../lib/navigation';
import { useRecommend } from '../hooks/useRecommend';
import { mapProviderOf, tripDates, useTrips } from '../lib/tripStore';
import { DEFAULT_CENTER, RouteMap } from '../map';

/**
 * Mobile 13 · 여행 일정 확인 — 오늘의 동선
 *  지도: 그날 장소를 고른 일정을 시간순으로 이은 실제 경로 (국내 = 카카오, 해외 = 구글 지도)
 *  아래 패널: 동선 요약 · 이동 수단 · 구간별 이동 → AI 추천
 */
export function Recommend({
  route,
}: {
  route: Extract<Route, { name: 'nearby' }>;
}) {
  const { back, canGoBack, reset, push, replace } = useNav();

  const n = useRecommend(route.tripId, route.day);
  const { editTrip } = useTrips();
  const dayRoute = useDayRoute(n.activities);
  const { mode, setMode, stops, result, skipped } = dayRoute;

  // 인연 화면과 같은 하단 패널 동작
  const [expanded, setExpanded] = useState(false);

  // 지도 마커에서 고른 일정
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const select = (id: string) => setSelectedId((cur) => (cur === id ? null : id));

  const drag = useRef<{
    y: number;
    moved: boolean;
  } | null>(null);

  // 날짜 선택 드롭다운 상태
  const [dateMenuOpen, setDateMenuOpen] = useState(false);

  // 여행 데이터가 없으면 일정 목록으로 이동
  useEffect(() => {
    if (!n.trip) {
      reset({ name: 'schedules' });
    }
  }, [n.trip, reset]);

  if (!n.trip) return null;

  const trip = n.trip;
  const city = trip.destination?.city ?? '여행지';
  const provider = mapProviderOf(trip);
  const domestic = trip.region === 'domestic';

  // 해당 여행의 전체 날짜 목록
  const dates = tripDates(trip);

  // 선택한 날짜로 지도 화면 전환
  const changeDay = (date: string) => {
    setDateMenuOpen(false);

    // 현재 날짜를 다시 선택하면 이동하지 않음
    if (date === route.day) return;

    // 다른 날짜로 변경하면 고른 일정 초기화
    setSelectedId(null);

    // 하단 패널도 기본 상태로 복귀
    setExpanded(false);

    // 같은 지도 화면에서 날짜만 변경
    replace({
      name: 'nearby',
      tripId: trip.id,
      day: date,
    });
  };

  // 장소를 고른 일정이 없을 때 지도 중심: 앞 날짜의 마지막 장소 → 여행지 기본 중심
  const prevDayLast = dates
    .slice(0, Math.max(0, dates.indexOf(route.day)))
    .reverse()
    .map((d) =>
      [...(trip.days[d]?.activities ?? [])]
        .sort((a, b) => b.time.localeCompare(a.time))
        .find((a) => a.location)?.location,
    )
    .find(Boolean);
  const emptyCenter = prevDayLast ?? trip.destination?.center ?? DEFAULT_CENTER[provider];

  // 인연 화면과 동일한 드래그 처리 방식
  const onGripDown = (
    e: PointerEvent<HTMLButtonElement>
  ) => {
    drag.current = {
      y: e.clientY,
      moved: false,
    };

    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onGripMove = (
    e: PointerEvent<HTMLButtonElement>
  ) => {
    const d = drag.current;

    if (!d || d.moved) return;

    const dy = e.clientY - d.y;

    if (Math.abs(dy) > 24) {
      d.moved = true;
      setExpanded(dy < 0);
    }
  };

  const onGripUp = () => {
    const d = drag.current;
    drag.current = null;

    // 드래그하지 않고 누른 경우 열기/닫기
    if (d && !d.moved) {
      setExpanded((v) => !v);
    }
  };

  const goToAIRecommend = () => {
    push({
      name: 'suggestions',
      tripId: trip.id,
      day: route.day,
    });
  };

  // 일정 편집(Mobile 10)에서 그날 장소를 고르게 한다
  const openEditor = () => {
    editTrip(trip.id);
    push({ name: 'itinerary', day: route.day });
  };

  return (
    <ScreenShell
      frame="Mobile 13 AI Nearby Recommendations"
      tone="brand"
      title="여행 일정 확인"
      subtitle="오늘의 여행 동선을 확인해 보세요"
      onBack={
        canGoBack
          ? back
          : () => reset({ name: 'schedules' })
      }
      trailing={<BellButton />}
      contentClassName="nearby-content"
      bottomNav={<BottomNav active="schedule" />}
    >
      {/* 인연 화면의 conn-stage와 같은 구성 */}
      <div
        className={`recommend-stage ${
          expanded ? 'is-expanded' : ''
        }`}
      >
        {/* 1. 전체 크기 지도 — 오늘의 동선 */}
        <RouteMap
          key={route.day}
          provider={provider}
          stops={stops}
          route={result}
          center={emptyCenter}
          selectedId={selectedId ?? undefined}
          onSelect={select}
          className="recommend-route-map"
        >
          {/* 지도 위 날짜 선택 위젯 */}
          <div className="recommend-location recommend-date-picker">
            <button
              type="button"
              className="recommend-date-trigger"
              aria-expanded={dateMenuOpen}
              aria-controls="recommend-date-options"
              onClick={() => setDateMenuOpen((prev) => !prev)}
            >
              <span className="recommend-date-info">
                <strong>
                  {city} · {formatMDW(route.day)}
                </strong>
                <small>오늘의 여행 동선</small>
              </span>

              <span className="recommend-date-arrow" aria-hidden="true">
                {dateMenuOpen ? '▲' : '▼'}
              </span>
            </button>

            {/* 날짜 선택 메뉴 */}
            {dateMenuOpen && (
              <div
                id="recommend-date-options"
                className="recommend-date-options"
                aria-label="여행 날짜 선택"
              >
                {dates.map((date, index) => (
                  <button
                    key={date}
                    type="button"
                    className={`recommend-date-option ${
                      date === route.day ? 'is-selected' : ''
                    }`}
                    aria-current={
                      date === route.day ? 'date' : undefined
                    }
                    onClick={() => changeDay(date)}
                  >
                    <span>
                      Day {index + 1} · {formatMDW(date)}
                    </span>

                    {date === route.day && (
                      <span aria-hidden="true">✓</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </RouteMap>

        {/* 2. 지도 위 슬라이드 패널 */}
        <section
          className="recommend-panel"
          aria-label="오늘의 동선 · AI 추천"
        >
          {/* 패널 손잡이 */}
          <button
            type="button"
            className="recommend-panel-grip-button"
            aria-expanded={expanded}
            aria-controls="recommend-panel-scroll"
            aria-label={
              expanded
                ? '동선 패널 접기'
                : '동선 패널 펼치기'
            }
            onPointerDown={onGripDown}
            onPointerMove={onGripMove}
            onPointerUp={onGripUp}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onClick={(e) => {
              // 키보드로 실행한 클릭도 지원
              if (e.detail === 0) {
                setExpanded((v) => !v);
              }
            }}
          >
            <span
              className="recommend-panel-grip"
              aria-hidden="true"
            />

            <span className="recommend-panel-count">
              {expanded
                ? '아래로 내려 지도 보기'
                : '위로 올려 동선 보기'}
            </span>
          </button>

          {/* 3. 패널 내부 스크롤 */}
          <div
            id="recommend-panel-scroll"
            className="recommend-panel-scroll"
            tabIndex={0}
            aria-label="오늘의 동선 · AI 추천 내용"
          >
            {/* 오늘의 동선 요약 (접힌 상태에서도 보이도록 맨 위) */}
            <section className="recommend-route" aria-labelledby="recommend-route-title">
              <div className="recommend-route-head">
                <h2 id="recommend-route-title">오늘의 동선</h2>
                {stops.length >= 2 && <RouteModeChips mode={mode} onChange={setMode} />}
              </div>
              {stops.length === 0 ? (
                <p className="route-hint">
                  {n.activities.length === 0 ? '아직 이 날의 일정이 없어요.' : '장소를 고른 일정이 없어 동선을 그릴 수 없어요.'}{' '}
                  <button type="button" className="link-button" onClick={openEditor}>
                    일정에서 장소 고르기
                  </button>
                </p>
              ) : (
                <RouteSummary stopCount={stops.length} route={dayRoute.route} mode={mode} domestic={domestic} skipped={skipped} />
              )}
              {expanded && result && result.legs.length > 0 && (
                <div className="recommend-route-legs">
                  <RouteLegs result={result} stops={stops} mode={mode} domestic={domestic} />
                </div>
              )}
            </section>

            {/* 4. AI 추천 위젯 */}
            <section className="nearby-ai-entry">
              <div className="nearby-ai-entry-heading">
                <span
                  className="nearby-ai-entry-icon"
                  aria-hidden="true"
                >
                  ✦
                </span>

                <h2>빈 여백을 AI가 채워줘요</h2>
              </div>

              <p className="nearby-ai-entry-description">
                오늘 일정의 빈 시간에 들를 만한
                근처 장소를 추천받아 보세요.
              </p>

              <button
                type="button"
                className="nearby-ai-entry-button"
                onClick={goToAIRecommend}
              >
                AI 추천받기
              </button>
            </section>
          </div>
        </section>
      </div>
    </ScreenShell>
  );
}
>>>>>>> 7128e3ea7431b710e73b2723048336373e5f980a
