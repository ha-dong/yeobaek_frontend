import { logError, RETRY_MESSAGE } from '../../api/error';
import { KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { hasKey } from '../core/config';
import { getSearcher } from '../core/engines';
import type { LatLng, MapProviderId, Place } from '../core/types';

const MIN_QUERY = 2;
const DEBOUNCE_MS = 300;

export interface PlaceSearchBoxProps {
  id: string;
  /** 검색할 공급자 (국내 여행 = kakao, 해외 = google) */
  provider: MapProviderId;
  /** 입력칸 글자 */
  value: string;
  /** 고른 장소 (글자를 고치면 사라진다) */
  location?: Place;
  /** 글자를 바꾸면 location 없이, 목록에서 고르면 location 과 함께 부른다 */
  onChange: (text: string, location?: Place) => void;
  /** 이 근처 결과를 먼저 (예: 같은 날 이전 일정의 위치) */
  near?: LatLng;
  /** 이 나라(ISO alpha-2) 안의 결과만 */
  country?: string;
  autoFocus?: boolean;
  placeholder?: string;
  maxLength?: number;
  invalid?: boolean;
  describedBy?: string;
  required?: boolean;
}

/**
 * 장소 이름으로 검색해서 고르는 입력칸.
 * 검색 결과를 고르지 않고 글자만 써도 된다 ('휴식' 같은 활동). 그런 일정은 동선에서 빠진다.
 */
export function PlaceSearchBox({
  id,
  provider,
  value,
  location,
  onChange,
  near,
  country,
  autoFocus,
  placeholder = '장소를 검색해 주세요',
  maxLength = 40,
  invalid,
  describedBy,
  required,
}: PlaceSearchBoxProps) {
  const listId = useId();
  const searchable = hasKey(provider);
  const [focused, setFocused] = useState(false);
  const [results, setResults] = useState<Place[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const ticket = useRef(0);
  const query = value.trim();
  // 방금 고른 장소의 이름이면 다시 검색하지 않는다
  const picked = Boolean(location && location.name.slice(0, maxLength) === value);

  useEffect(() => {
    if (!searchable || !focused || picked || query.length < MIN_QUERY) {
      ticket.current += 1;
      setResults(null);
      setError(null);
      return undefined;
    }
    const mine = ++ticket.current;
    const timer = window.setTimeout(() => {
      getSearcher(provider)
        .search(query, near, { country })
        .then((list) => {
          if (mine !== ticket.current) return;
          setResults(list);
          setError(null);
          setActive(-1);
        })
        .catch((e) => {
          if (mine !== ticket.current) return;
          logError('장소 검색', e);
          setResults(null);
          setError(`${RETRY_MESSAGE} 이름만 입력해도 저장할 수 있어요.`);
        });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
    // near 는 검색 기준만 바꾸므로 글자가 바뀔 때만 다시 찾는다
  }, [searchable, focused, picked, query, provider, country]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = focused && results !== null;

  const choose = (p: Place) => {
    onChange(p.name.slice(0, maxLength), p);
    setResults(null);
    setActive(-1);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open || !results?.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault(); // 폼 제출 대신 장소 고르기
      choose(results[active]);
    } else if (e.key === 'Escape') {
      setResults(null);
    }
  };

  return (
    <div className="place-search">
      <input
        id={id}
        placeholder={searchable ? placeholder : '장소 / 활동 이름'}
        value={value}
        maxLength={maxLength}
        autoComplete="off"
        autoFocus={autoFocus}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={onKeyDown}
      />
      {location && picked && (
        <span className="place-search-picked">
          <span aria-hidden="true">📍</span> {location.address || '위치 저장됨'}
        </span>
      )}
      {focused && error && <span className="place-search-error">{error}</span>}
      {open && results && (
        <ul id={listId} className="place-search-list" role="listbox" aria-label="장소 검색 결과">
          {results.length === 0 && <li className="place-search-empty">'{query}' 검색 결과가 없어요. 이름 그대로 저장할 수도 있어요.</li>}
          {results.map((p, i) => (
            <li
              key={`${p.providerPlaceId ?? i}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={`place-search-option ${i === active ? 'is-active' : ''}`}
              // 입력칸 blur 보다 먼저 고르기 (click 은 blur 뒤라 목록이 먼저 닫힌다)
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
            >
              <strong>{p.name}</strong>
              <span>{p.address}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
