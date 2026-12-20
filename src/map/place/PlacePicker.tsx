import { useEffect, useRef, useState } from 'react';
import { MapView } from '../core/MapView';
import { hasKey } from '../core/config';
import { getSearcher } from '../core/engines';
import { startAtMe } from '../core/position';
import type { LatLng, MapHandle, MapMarker, MapProviderId, Place } from '../core/types';
import { PlaceSearchBox } from './PlaceSearchBox';

export interface PlacePickerProps {
  /** 국내 여행 = kakao, 해외 = google */
  provider: MapProviderId;
  /** 여행 나라 코드 (ISO alpha-2) — 이 나라 안의 장소만 검색 */
  country?: string;
  /** 처음 지도 중심 (고른 장소가 있으면 그곳) */
  center: LatLng;
  /** 이미 고른 장소 */
  initial?: Place;
  /** 같은 날 다른 일정 (번호 마커로 흐리게 보여 준다) */
  others?: { id: string; position: LatLng; label: string; title: string }[];
  /** false 면 지도 중심과 상관없이 전국에서 찾는다 (갈 지역이 정해지지 않은 게시판 글쓰기) */
  searchNearby?: boolean;
  /** true 면 고른 장소가 없을 때 회원이 있는 위치로 지도를 옮긴다 (위치를 못 받으면 center 그대로) */
  fromMe?: boolean;
  onPick: (place: Place) => void;
  onCancel: () => void;
}

/**
 * 지도에서 장소 고르기 — 지도 위 검색창으로 찾거나, 지도를 눌러 그 자리 주소로 고른다.
 * 시트 틀은 화면 쪽에서 BottomSheet size="tall" 로 감싼다 (지도가 남은 높이를 모두 쓴다).
 */
export function PlacePicker({ provider, country, center, initial, others = [], searchNearby = true, fromMe = false, onPick, onCancel }: PlacePickerProps) {
  const [start] = useState(center); // 열려 있는 동안 center 가 바뀌어도 회원이 옮긴 지도를 되돌리지 않는다
  const [chosen, setChosen] = useState<Place | undefined>(initial);
  const [text, setText] = useState(initial?.name ?? '');
  const [busy, setBusy] = useState(false);
  const mapRef = useRef<MapHandle | null>(null);
  const ticket = useRef(0);
  useEffect(() => () => void (mapRef.current = null), []); // 닫은 뒤 늦게 온 위치로 지도를 건드리지 않게
  // 검색 기준은 처음 중심 (지도를 옮겨도 그 지역 안에서 찾는다), 고른 곳이 있으면 그 주변
  const near = searchNearby ? chosen ?? center : undefined;

  const choose = (p: Place, move = true) => {
    setChosen(p);
    setText(p.name.slice(0, 40));
    if (move) mapRef.current?.setCenter({ lat: p.lat, lng: p.lng }, 16);
  };

  const onMapClick = (at: LatLng) => {
    const mine = ++ticket.current;
    setBusy(true);
    const fallback: Place = { provider, name: '선택한 위치', address: '', lat: at.lat, lng: at.lng };
    getSearcher(provider)
      .reverseGeocode(at)
      .then((p) => mine === ticket.current && choose(p ?? fallback, false))
      .catch(() => mine === ticket.current && choose(fallback, false))
      .finally(() => {
        if (mine === ticket.current) setBusy(false);
      });
  };

  const markers: MapMarker[] = [
    ...others.map((o) => ({ id: `o-${o.id}`, position: o.position, label: o.label, title: o.title, color: 'muted' as const })),
    ...(chosen
      ? [{ id: 'chosen', position: { lat: chosen.lat, lng: chosen.lng }, title: chosen.name, color: 'accent' as const, selected: true }]
      : []),
  ];

  if (!hasKey(provider)) {
    return <p className="place-picker-error">지도 키가 설정되지 않아 장소를 고를 수 없어요. (.env.local 확인)</p>;
  }

  return (
    <div className="place-picker">
      <div className="place-picker-stage">
        <MapView
          provider={provider}
          center={initial ? { lat: initial.lat, lng: initial.lng } : start}
          zoom={initial ? 16 : 13}
          markers={markers}
          onMapClick={onMapClick}
          onReady={(m) => {
            mapRef.current = m;
            // 시트가 올라오는 애니메이션 뒤 크기가 정해지므로 한 번 더 그린다 (카카오는 안 하면 회색 영역이 남음)
            window.setTimeout(() => m.relayout(), 250);
            if (fromMe && !initial) void startAtMe(m, 14, () => mapRef.current === m);
          }}
          className="place-picker-map"
        />
        <div className="place-picker-search">
          <PlaceSearchBox
            id="place-picker-search"
            provider={provider}
            country={country}
            value={text}
            location={chosen && chosen.name.slice(0, 40) === text ? chosen : undefined}
            near={near}
            placeholder="🔍 장소 이름으로 검색"
            autoFocus
            onChange={(t, picked) => {
              setText(t);
              if (picked) choose(picked);
            }}
          />
        </div>
      </div>

      <div className="place-picker-chosen" aria-live="polite">
        {busy ? (
          <span>주소를 찾는 중…</span>
        ) : chosen ? (
          <>
            <strong>{chosen.name}</strong>
            {chosen.address && chosen.address !== chosen.name && <span>{chosen.address}</span>}
          </>
        ) : (
          <span>검색하거나 지도를 눌러 장소를 골라 주세요.</span>
        )}
      </div>
      <div className="sheet-actions">
        <button type="button" className="btn-secondary" onClick={onCancel}>
          취소
        </button>
        <button type="button" className="btn-primary" disabled={!chosen || busy} onClick={() => chosen && onPick(chosen)}>
          이 장소로 선택
        </button>
      </div>
    </div>
  );
}
