import { PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchTogethers,
  fetchTogethersInBounds,
  fetchTogethersWithoutPlace,
  SERVER_PREFIX,
  toGathering,
  type ServerTogether,
} from '../api/together';
import { ScreenShell } from '../components/ScreenShell';
import { BellButton, BottomNav, BottomSheet } from '../components/TripParts';
import { clover, flag, locate, mapPin22, sliders, sparkles } from '../components/icons';
import { useAppState } from '../lib/appState';
import { formatMDW } from '../lib/dates';
import { Route, useNav } from '../lib/navigation';
import { getSessionUser } from '../lib/session';
import { tripDates, useTrips } from '../lib/tripStore';
import { Gathering, useWorld } from '../lib/worldStore';
import { matchesTastes, TASTES, tasteLabel } from '../lib/tastes'; // //추가 취향 검색 (모임 만들기와 같은 취향 목록) // //수정 tasteLabel 추가 → 디저트를 "후식" 으로 보여 줌
import {
  cityOf,
  DEFAULT_CENTER,
  isInKorea,
  MapView,
  searcherFor,
  type LatLng,
  type MapHandle,
  type MapMarker,
  type MapProviderId,
} from '../map';
import { Chatbot } from './Chatbot';

type Filter = 'all' | 'dining' | 'sightseeing';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'dining', label: '식사' },
  { key: 'sightseeing', label: '관광지' },
];

export const KIND_LABEL = { dining: '식사', sightseeing: '관광지' } as const;

/** 처음 보여 줄 확대 정도 (동네가 보이는 정도) */
const START_ZOOM = 14;
/** 지도를 멈춘 뒤 이만큼 기다렸다가 모임을 불러온다 (연속으로 움직일 때 요청을 몰아서) */
const IDLE_DEBOUNCE_MS = 300;
/** 서버가 한 번에 보여 주는 영역 한계 (위도 · 경도 차, 백엔드 TogetherService.MAX_SPAN_DEG 와 같게) */
const MAX_SPAN_DEG = 10;
/** 지도 중심이 이만큼(m) 넘게 움직였을 때만 지역 이름을 다시 찾는다 */
const AREA_REFRESH_M = 2_000;
/** //수정 마커 색: 종류(식사 · 관광지) → 참여 여부. 내가 들어간 모임 = 주황, 아직 안 들어간 모임 = 노랑 */
const JOINED_COLOR = '#d9632b';
const OPEN_COLOR = '#f5b800';
const ME_COLOR = '#16a34a';

type LoadState = 'idle' | 'loading' | 'error' | 'too-wide';
/** 모임 목록 슬라이드: 닫힘(손잡이만) · 일부 · 펼침 */
type PanelState = 'closed' | 'peek' | 'expanded';
/** 슬라이드 높이 애니메이션 시간 (css .conn-stage .gathering-panel transition 과 같게) */
const PANEL_MOTION_MS = 260;

interface View {
  provider: MapProviderId;
  center: LatLng;
  zoom: number;
}

/** 브라우저 위치 (실패하면 null). 위치는 이 화면에서만 쓰고 서버로 보내지 않는다 */
function currentPosition(timeoutMs = 8000): Promise<LatLng | null> {
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 5 * 60_000 },
    );
  });
}

/** 두 지점 사이 거리 (m, 대략) */
function distanceM(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const providerFor = (at: LatLng): MapProviderId => (isInKorea(at) ? 'kakao' : 'google');

/**
 * Mobile 16 Connections · 지금의 인연
 *  - 지도는 내 위치에서 시작 (위치를 못 받으면 여행지 → 서울)
 *  - 지도를 멈출 때마다 보이는 영역 안의 모임을 서버에서 받아 장소에 마커로 찍는다 (다른 지역도 옮겨 보면 보인다)
 *  - 장소를 지도에서 고르지 않은 모임은 목록 아래 '장소 미정' 묶음으로 따로 보여 준다
 *  - 한국 = 카카오 지도, 해외 = 구글 지도. 다른 쪽 지역으로 옮기면 지도 바꾸기 버튼을 띄운다
 */
export function MapPage({ route }: { route: Extract<Route, { name: 'connections' }> }) {
  const { push, replace } = useNav();
  const { showToast } = useAppState();
  const { trips } = useTrips();
  const { isJoined, memberCount, putServerGatherings } = useWorld();
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  // //수정 "참여한 모임만 보기" 스위치 → 취향 검색 (참여 중인 모임은 목록 위에 따로 고정돼 있어서 필요 없어짐)
  //  //수정 고른 취향 중 하나라도 겹치는 모임이 아래 목록 · 지도에 보임 (전에는 2개 이상)
  const [tasteFilter, setTasteFilter] = useState<string[]>([]);
  const toggleTasteFilter = (t: string) =>
    setTasteFilter((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  // 지도 위에 얹힌 모임 목록: 닫힘(손잡이만) → 일부(카드 한두 개) → 펼침(목록 위주). 처음엔 지도만 보이게 닫힘
  const [panel, setPanel] = useState<PanelState>('closed');
  const expanded = panel === 'expanded';
  const drag = useRef<{ y: number; moved: boolean } | null>(null);

  // 지도 상태
  const [view, setView] = useState<View | null>(null); // null = 내 위치를 찾는 중
  const [handle, setHandle] = useState<MapHandle | null>(null);
  const [me, setMe] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState(false);
  const [mismatch, setMismatch] = useState(false); // 지금 지도로 그릴 수 없는 지역을 보고 있음
  const [area, setArea] = useState<string | null>(null);
  const areaAt = useRef<LatLng | null>(null);

  // 모임
  const [inView, setInView] = useState<Gathering[]>([]);
  const [noPlaceRaw, setNoPlaceRaw] = useState<ServerTogether[]>([]);
  const [joinedRaw, setJoinedRaw] = useState<ServerTogether[]>([]); // //추가 내가 참여 중인 모임 (지도 영역과 상관없이 목록 위에 고정)
  const [load, setLoad] = useState<LoadState>('idle');
  const ticket = useRef(0);
  const myId = useMemo(() => getSessionUser()?.id ?? null, []);
  const noPlace = useMemo(() => noPlaceRaw.map((t) => toGathering(t, myId)), [noPlaceRaw, myId]);

  // 도우미 창이 열린 상태도 화면 기록에 남겨 새로고침·뒤로 가기 후에도 유지
  const assistantOpen = Boolean(route.assistant);
  const setAssistant = (open: boolean) => replace({ name: 'connections', assistant: open || undefined });

  // 1. 시작 위치: 내 위치 → 여행지 → 서울
  useEffect(() => {
    let alive = true;
    currentPosition().then((pos) => {
      if (!alive) return;
      const fallback = trips[0]?.destination?.center ?? DEFAULT_CENTER.kakao;
      const center = pos ?? fallback;
      setMe(pos);
      setView({ provider: providerFor(center), center, zoom: START_ZOOM });
      if (!pos) showToast('현재 위치를 쓸 수 없어 기본 위치에서 시작해요. 지도를 옮겨 모임을 찾아보세요.');
    });
    return () => {
      alive = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 2. 받은 모임을 저장소에도 넣는다 (상세 · 대화 화면이 같은 모임을 찾을 수 있게, 참여 중 표시도 서버 값으로)
  const lastMapList = useRef<ServerTogether[]>([]);
  const noPlaceRef = useRef<ServerTogether[]>([]);
  const joinedRef = useRef<ServerTogether[]>([]); // //추가 참여 중인 모임 (지도를 옮겨도 저장소에서 빠지지 않게)
  const store = useCallback(
    (mapList: ServerTogether[]) => {
      lastMapList.current = mapList;
      setInView(mapList.map((t) => toGathering(t, myId)));
      // //수정 참여 중인 모임도 같이 넣음. 같은 모임이 겹치면 한 번만 (지도 목록 쪽이 좌표가 있어서 먼저)
      const seen = new Set<number>();
      const all = [...mapList, ...noPlaceRef.current, ...joinedRef.current].filter((t) => !seen.has(t.id) && !!seen.add(t.id));
      putServerGatherings(
        all.map((t) => toGathering(t, myId)),
        all.filter((t) => t.joined).map((t) => `${SERVER_PREFIX}${t.id}`),
      );
    },
    [myId, putServerGatherings],
  );
  const storeRef = useRef(store);
  storeRef.current = store;

  // 3. 장소 미정 모임 (지도와 상관없이 한 번)
  useEffect(() => {
    fetchTogethersWithoutPlace().then((r) => {
      if (!r.ok) return;
      noPlaceRef.current = r.list;
      setNoPlaceRaw(r.list);
      storeRef.current(lastMapList.current);
    });
  }, []);

  // //추가 3-1. 참여 중인 모임 (지도와 상관없이 한 번) → 목록 맨 위 '참여 중인 모임' 에 고정
  //  지금은 백엔드를 바꾸지 않으려고 전체 목록(GET /api/together, 모임마다 joined 표시가 옴)에서 내가 참여한 것만 고른다.
  //  모임이 아주 많아지면 백엔드에 '내가 참여한 모임만' 주는 주소를 만들어 이 한 줄만 바꾸면 된다.
  useEffect(() => {
    fetchTogethers().then((r) => {
      if (!r.ok) return;
      const now = Date.now();
      const mine = r.list.filter((t) => t.joined && t.togetherStatus !== 'ended' && !(Date.parse(t.togetherEndDate) < now)); // 끝난 모임 · 끝 시간이 지난 모임 제외
      joinedRef.current = mine;
      setJoinedRaw(mine);
      storeRef.current(lastMapList.current);
    });
  }, []);

  // 4. 지도가 멈출 때마다: 보이는 영역의 모임 불러오기 · 지도 종류 확인 · 지역 이름
  const refresh = useCallback(
    (h: MapHandle) => {
      const bounds = h.getBounds();
      if (!bounds) return;
      const center = h.getCenter();
      setMismatch(h.provider === 'kakao' ? !isInKorea(center) : isInKorea(center));

      if (!areaAt.current || distanceM(areaAt.current, center) > AREA_REFRESH_M) {
        areaAt.current = center;
        searcherFor(h.provider)
          .reverseGeocode(center)
          .then((p) => {
            const name = cityOf(p?.address);
            if (name) setArea(name);
          })
          .catch(() => undefined);
      }

      if (bounds.ne.lat - bounds.sw.lat > MAX_SPAN_DEG || bounds.ne.lng - bounds.sw.lng > MAX_SPAN_DEG) {
        ticket.current++;
        setLoad('too-wide');
        storeRef.current([]);
        return;
      }
      const mine = ++ticket.current;
      setLoad('loading');
      fetchTogethersInBounds(bounds).then((r) => {
        if (mine !== ticket.current) return; // 그사이 지도를 또 움직였으면 버린다
        if (!r.ok) {
          setLoad('error');
          return;
        }
        setLoad('idle');
        storeRef.current(r.list);
      });
    },
    [],
  );

  useEffect(() => {
    if (!handle) return undefined;
    let timer: number | undefined;
    const off = handle.onIdle(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => refresh(handle), IDLE_DEBOUNCE_MS);
    });
    refresh(handle); // 처음 그려진 영역
    return () => {
      window.clearTimeout(timer);
      off();
    };
  }, [handle, refresh]);

  const switchProvider = () => {
    if (!handle) return;
    const center = handle.getCenter();
    const zoom = handle.getZoom();
    setHandle(null);
    setMismatch(false);
    setView({ provider: handle.provider === 'kakao' ? 'google' : 'kakao', center, zoom });
  };

  const locateMe = () => {
    if (locating) return;
    setLocating(true);
    currentPosition().then((pos) => {
      setLocating(false);
      if (!pos) {
        showToast('현재 위치를 찾지 못했어요. 위치 권한을 확인해 주세요.', 'error');
        return;
      }
      setMe(pos);
      if (handle && handle.provider !== providerFor(pos)) {
        // 내 위치가 지금 지도로 그릴 수 없는 곳이면 지도를 바꿔서 연다
        setHandle(null);
        setView({ provider: providerFor(pos), center: pos, zoom: START_ZOOM });
      } else {
        handle?.setCenter(pos, START_ZOOM);
      }
    });
  };

  // 필터 · 마커는 목록이 바뀔 때만 다시 만든다 (지도 마커를 매번 새로 그리지 않게)
  // //추가 참여 중인 모임: 위에 고정. 좌표는 지도 목록에 같은 모임이 있으면 거기서 가져온다 (전체 목록에는 좌표가 없음)
  const joinedList = useMemo(() => {
    const at = new Map(inView.filter((g) => g.position).map((g) => [g.id, g.position!]));
    return joinedRaw
      .map((t) => toGathering(t, myId))
      .map((g) => (g.position ? g : { ...g, position: at.get(g.id) }))
      .filter((g) => isJoined(g.id) && (filter === 'all' || g.kind === filter));
  }, [joinedRaw, inView, myId, filter, isJoined]);
  // //수정 아래(스크롤) 목록에서는 참여 중인 모임을 뺀다 → 위 · 아래에 같은 모임이 두 번 나오지 않게
  //  //수정 '참여한 모임만 보기' → 취향 검색: 고른 취향 중 하나라도 겹치는 모임만 (참여 중인 모임은 그대로 위에 고정)
  const list = useMemo(
    () => inView.filter((g) => (filter === 'all' || g.kind === filter) && !isJoined(g.id) && matchesTastes(g.tastes, tasteFilter)),
    [inView, filter, tasteFilter, isJoined],
  );
  const placeless = useMemo(
    () => noPlace.filter((g) => (filter === 'all' || g.kind === filter) && !isJoined(g.id) && matchesTastes(g.tastes, tasteFilter)),
    [noPlace, filter, tasteFilter, isJoined],
  );

  const open = (g: Gathering) => push({ name: 'gathering', id: g.id });
  // 마커를 누르면: 슬라이드가 닫혀 있으면 올리고, 그 모임 카드를 보여 준다
  const select = useCallback((id: string) => {
    setSelected(id);
    setPanel((p) => (p === 'closed' ? 'peek' : p));
    // 슬라이드가 올라오는 애니메이션(0.25초) 뒤에 카드 위치로 스크롤
    window.setTimeout(() => {
      document.getElementById(`gcard-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, PANEL_MOTION_MS);
  }, []);

  // //수정 참여 중인 모임(주황) + 지도의 다른 모임(노랑). 두 목록은 겹치지 않아서 마커도 한 번씩만
  const markers = useMemo<MapMarker[]>(() => {
    const toMarker = (g: Gathering, joined: boolean): MapMarker => ({
      id: g.id,
      position: g.position!,
      text: `${g.title.length > 10 ? `${g.title.slice(0, 10)}…` : g.title} · ${memberCount(g)}/${g.maxPeople}`,
      title: `${KIND_LABEL[g.kind]} 모임${joined ? ' · 참여 중' : ''} · ${g.title}`,
      color: joined ? JOINED_COLOR : OPEN_COLOR,
      selected: selected === g.id,
      dimmed: g.status === 'close',
      onClick: () => select(g.id),
    });
    return [
      ...joinedList.filter((g) => g.position).map((g) => toMarker(g, true)),
      ...list.filter((g) => g.position).map((g) => toMarker(g, false)),
      ...(me ? [{ id: 'me', position: me, title: '내 위치', color: ME_COLOR }] : []),
    ];
  }, [joinedList, list, me, selected, memberCount, select]);

  // 손잡이: 위로 밀면 한 단계 올리고, 아래로 밀면 한 단계 내린다. 그냥 누르면 닫힘 ↔ 일부, 펼침 → 일부
  const onGripDown = (e: PointerEvent<HTMLButtonElement>) => {
    drag.current = { y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onGripMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.moved) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 24) {
      d.moved = true;
      setPanel((p) => (dy < 0 ? (p === 'closed' ? 'peek' : 'expanded') : p === 'expanded' ? 'peek' : 'closed'));
    }
  };
  const onGripUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) togglePanel();
  };
  const togglePanel = () => setPanel((p) => (p === 'peek' ? 'closed' : 'peek'));

  const tripDay = (g: Gathering) => dayIndexOf(g, trips[0] ? tripDates(trips[0]) : []);
  const loadText =
    load === 'loading'
      ? '모임을 찾는 중…'
      : load === 'error'
        ? '모임을 불러오지 못했어요. 지도를 조금 움직여 다시 시도해 주세요.'
        : load === 'too-wide'
          ? '지도를 조금 더 확대하면 모임이 보여요.'
          : null;

  return (
    <ScreenShell
      frame="Mobile 16 Connections"
      tone="brand"
      title="인연"
      subtitle="여백이 겹치는 사람들과 잠깐 함께"
      noBackSlot
      trailing={<BellButton />}
      contentClassName="connections-content"
      bottomNav={<BottomNav active="connections" />}
    >
      <div className="section-row conn-location">
        <span className="guidance-title">
          <img src={mapPin22} alt="" width={18} height={18} />
          <strong>{area ? `${area} · 지도에 보이는 모임` : '지도에 보이는 모임'}</strong>
        </span>
        {/* //수정 필터 버튼 → 취향 검색. 취향을 고른 동안에는 고른 개수를 작은 숫자로 표시 */}
        <button
          type="button"
          className="icon-button taste-filter-button"
          onClick={() => setSheet(true)}
          aria-label={tasteFilter.length ? `취향 검색 · ${tasteFilter.length}개 고름` : '취향 검색'}
        >
          <img src={sliders} alt="" width={20} height={20} />
          {tasteFilter.length > 0 && <span className="taste-filter-badge" aria-hidden="true">{tasteFilter.length}</span>}
        </button>
      </div>

      <div className={`conn-stage is-${panel}${expanded ? ' is-expanded' : ''}`}>
        {view ? (
          <MapView
            provider={view.provider}
            center={view.center}
            zoom={view.zoom}
            markers={markers}
            onMapClick={() => {
              // 지도 빈 곳을 누르면 고른 모임을 풀고, 일부만 올라온 슬라이드는 다시 내린다
              setSelected(null);
              setPanel((p) => (p === 'peek' ? 'closed' : p));
            }}
            onReady={setHandle}
            className="conn-map is-full"
          >
            {/* 지도 위에 떠 있는 필터 (지도 앱처럼) */}
            <div className="conn-filter-float">
              <div className="chip-row" role="tablist" aria-label="모임 종류">
                {FILTERS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    role="tab"
                    aria-selected={filter === f.key}
                    className={`chip ${filter === f.key ? 'chip-solid' : ''}`}
                    onClick={() => setFilter(f.key)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button type="button" className="chip chip-outline" onClick={() => push({ name: 'gatheringNew' })}>
                + 모임 만들기
              </button>
            </div>

            {(loadText || mismatch) && (
              <div className="conn-map-notice" role="status">
                {mismatch ? (
                  <button type="button" className="conn-map-switch" onClick={switchProvider}>
                    {view.provider === 'kakao' ? '이 지역은 구글 지도로 보기' : '카카오 지도로 보기'}
                  </button>
                ) : (
                  <span>{loadText}</span>
                )}
              </div>
            )}

            <button type="button" className="conn-locate-fab" onClick={locateMe} disabled={locating} aria-label="내 위치로 이동">
              <img src={locate} alt="" width={22} height={22} />
            </button>
            <button
              type="button"
              className="map-fab"
              onClick={() => setAssistant(true)}
              aria-label="여백 도우미(AI 챗봇 데모) 열기"
              aria-haspopup="dialog"
            >
              <img src={sparkles} alt="" width={24} height={24} />
            </button>
          </MapView>
        ) : (
          <div className="map-view conn-map is-full">
            <div className="map-view-status is-loading" role="status">
              내 위치를 찾는 중…
            </div>
          </div>
        )}

        <section className="gathering-panel" aria-label="모임 목록">
          <button
            type="button"
            className="panel-grip-button"
            aria-expanded={panel !== 'closed'}
            aria-label={panel === 'closed' ? '모임 목록 열기' : panel === 'peek' ? '모임 목록 닫기' : '모임 목록 줄이기'}
            onPointerDown={onGripDown}
            onPointerMove={onGripMove}
            onPointerUp={onGripUp}
            onPointerCancel={() => (drag.current = null)}
            onClick={(e) => {
              // 키보드(Enter · Space)로 누른 경우
              if (e.detail === 0) togglePanel();
            }}
          >
            <span className="panel-grip" aria-hidden="true" />
            <span className="panel-count">
              참여 중 {joinedList.length}개 · 지도의 모임 {list.length}개 · 장소 미정 {placeless.length}개 ·{' '}
              {expanded ? '아래로 내려 지도 보기' : '위로 올려 목록 보기'}
            </span>
          </button>
          {/* //추가 참여 중인 모임: 목록 맨 위에 고정 (아래 목록과 따로 스크롤되지 않음). 많으면 카드 2개 높이까지만 쓰고 그 안에서만 스크롤 */}
          <div className="conn-joined">
            <h3 className="conn-group-title">참여 중인 모임</h3>
            {joinedList.length === 0 ? (
              <p className="conn-group-note">아직 참여 중인 모임이 없어요.</p>
            ) : (
              <div className="conn-joined-list" tabIndex={0} aria-label={`참여 중인 모임 ${joinedList.length}개`}>
                {joinedList.map((g) => (
                  <GatheringCard
                    key={g.id}
                    g={g}
                    count={memberCount(g)}
                    joined
                    active={selected === g.id}
                    tripDay={tripDay(g)}
                    onOpen={() => open(g)}
                  />
                ))}
              </div>
            )}
          </div>
          <div
            className="gathering-scroll"
            tabIndex={0}
            aria-label={`지도의 모임 ${list.length}개, 장소 미정 모임 ${placeless.length}개 · 세로로 스크롤`}
          >
            <h3 className="conn-group-title">지도에서 보이는 모임</h3>
            {list.length === 0 && (
              <p className="empty-day">
                {tasteFilter.length > 0 && load !== 'too-wide'
                  ? '고른 취향과 맞는 모임이 이 지역에는 없어요. 취향을 바꾸거나 지도를 옮겨 보세요.' // //수정 취향 검색 결과가 없을 때
                  : load === 'too-wide'
                    ? '지도를 확대하면 모임이 보여요.'
                    : '이 지역에는 조건에 맞는 모임이 없어요. 지도를 옮겨 보세요.'}
              </p>
            )}
            {list.map((g) => (
              <GatheringCard
                key={g.id}
                g={g}
                count={memberCount(g)}
                joined={isJoined(g.id)}
                active={selected === g.id}
                tripDay={tripDay(g)}
                onOpen={() => open(g)}
              />
            ))}

            {placeless.length > 0 && (
              <>
                <h3 className="conn-group-title">장소 미정 모임</h3>
                <p className="conn-group-note">모임장이 지도에서 장소를 고르지 않아 지도에는 보이지 않아요.</p>
                {placeless.map((g) => (
                  <GatheringCard
                    key={g.id}
                    g={g}
                    count={memberCount(g)}
                    joined={isJoined(g.id)}
                    active={selected === g.id}
                    tripDay={tripDay(g)}
                    onOpen={() => open(g)}
                  />
                ))}
              </>
            )}
            <p className="footnote conn-footnote">지도에는 모임 장소만 표시해요. 내 위치는 이 화면에서만 쓰고 저장하거나 공개하지 않아요.</p>
          </div>
        </section>
      </div>

      {assistantOpen && <Chatbot onClose={() => setAssistant(false)} />}

      {sheet && (
        // //수정 "모임 보기 설정 · 참여한 모임만 보기" → 취향 검색 (모임 만들기의 취향 고르기와 같은 칸 모양)
        <BottomSheet title="취향으로 모임 찾기" placement="center" onClose={() => setSheet(false)}>{/* 화면 가운데 */}
          <div className="taste-filter-head">
            <span className="taste-filter-count">
              고른 취향 <b>{tasteFilter.length}</b>개
            </span>
            {tasteFilter.length > 0 && (
              <button type="button" className="link-button" onClick={() => setTasteFilter([])}>
                모두 지우기
              </button>
            )}
          </div>
          <div className="purpose-chips taste-filter-chips" role="group" aria-label="찾을 여행 취향">
            {TASTES.map((t) => {
              const on = tasteFilter.includes(t);
              return (
                <button key={t} type="button" aria-pressed={on} className={`purpose-chip ${on ? 'is-on' : ''}`} onClick={() => toggleTasteFilter(t)}>
                  {tasteLabel(t)}{/* //수정 t → tasteLabel(t) : 디저트는 "후식" 으로 보임 (찾는 값은 t 그대로) */}
                </button>
              );
            })}
          </div>
          <p className="sheet-note">
            {/* //수정 "2개 이상 겹치는 모임" → "하나라도 겹치는 모임" 안내 */}
            {tasteFilter.length > 0
              ? '고른 취향 중 하나라도 있는 모임이 보여요.'
              : '취향을 고르면 그중 하나라도 있는 모임이 보여요. 참여 중인 모임은 그대로 위에 보여요.'}
          </p>
        </BottomSheet>
      )}
    </ScreenShell>
  );
}

function dayIndexOf(g: Gathering, dates: string[]): number {
  return dates.indexOf(g.date);
}

function GatheringCard({
  g,
  count,
  joined,
  active,
  tripDay,
  onOpen,
}: {
  g: Gathering;
  count: number;
  joined: boolean;
  active: boolean;
  tripDay: number;
  onOpen: () => void;
}) {
  const names = g.members.map((m) => m.nickname);
  return (
    <button type="button" id={`gcard-${g.id}`} className={`gathering-card ${active ? 'is-active' : ''}`} onClick={onOpen}>
      <span className="gathering-tags">
        <img src={flag} alt="" width={17} height={17} />
        <img src={clover} alt="" width={18} height={18} />
        <span className="chip">
          {KIND_LABEL[g.kind]} · {g.distance}
        </span>
        <span className="gathering-count">
          {count} / {g.maxPeople}명
        </span>
        {joined && <span className="chip chip-solid chip-mini">참여 중</span>}
        {g.status === 'close' && <span className="sample-badge">모집 마감</span>}
        {g.mine && <span className="sample-badge">내 모임</span>}
      </span>
      <strong className="gathering-title">{g.title}</strong>
      <span className="gathering-lines">
        {formatMDW(g.date)} {g.start}–{g.end} · {tripDay >= 0 ? `내 여행 Day ${tripDay + 1}` : '내 여행 기간 밖'}
        <br />
        {g.place} · {g.placeDetail}
        <br />
        {names.length ? names.join('·') : '아직 참여자가 없어요'}
      </span>
    </button>
  );
}
