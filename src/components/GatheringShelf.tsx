import { RETRY_MESSAGE } from '../api/error';
import { useCallback, useEffect, useState } from 'react';
import { fetchTogethers, ServerTogether, toGathering } from '../api/together';
import { todayISO } from '../lib/dates';
import { useNav } from '../lib/navigation';
import { getSessionUser } from '../lib/session';
import { Gathering, useWorld } from '../lib/worldStore';
import { TripRow } from './TripRow';

type Item = { g: Gathering; ended: boolean; startAt: string };
type Load = { state: 'loading' } | { state: 'ready'; items: Item[] } | { state: 'error'; message: string };

/** 지금 시각 "2026-12-20T18:30" (서버가 보내는 한국 시각 글자와 비교한다) */
function nowText() {
  const d = new Date();
  return `${todayISO()}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 서버 목록에서 내가 참여한(만든 것 포함) 모임만: 진행 중인 모임은 가까운 순, 끝난 모임은 최근 순 */
function myGatherings(list: ServerTogether[]): Item[] {
  const myId = getSessionUser()?.id ?? null;
  const now = nowText();
  const items = list
    .filter((t) => t.joined || (myId !== null && t.memberId === myId))
    .map((t) => ({
      g: toGathering(t, myId),
      ended: t.togetherStatus === 'ended' || (t.togetherEndDate ?? '').slice(0, 16) < now,
      startAt: t.togetherStartDate ?? '',
    }));
  return [
    ...items.filter((i) => !i.ended).sort((a, b) => a.startAt.localeCompare(b.startAt)),
    ...items.filter((i) => i.ended).sort((a, b) => b.startAt.localeCompare(a.startAt)),
  ];
}

/**
 * 내가 참여한 모임 카드 목록 (수첩 목록 NotebookShelf 와 같은 모양)
 *  - 프로필: limit 만큼만 보여 주고 더보기 (onMore)
 *  - 모임 모아보기: limit 없이 참여 중인 모임 + 지난 모임을 연도별로 모두
 */
export function GatheringShelf({ limit, onMore }: { limit?: number; onMore?: () => void }) {
  const { push } = useNav();
  const { putServerGathering } = useWorld();
  const [data, setData] = useState<Load>({ state: 'loading' });

  const load = useCallback(async () => {
    const r = await fetchTogethers();
    setData(r.ok ? { state: 'ready', items: myGatherings(r.list) } : { state: 'error', message: r.message ?? RETRY_MESSAGE });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (data.state === 'loading') return <p className="empty-day">모임을 불러오는 중이에요…</p>;
  if (data.state === 'error') {
    return (
      <p className="profile-load-error" role="alert">
        {data.message}{' '}
        <button type="button" className="link-button" onClick={() => void load()}>
          다시 불러오기
        </button>
      </p>
    );
  }
  const { items } = data;
  if (items.length === 0) return <p className="empty-day">모임에 참여하면 여기에 모여요.</p>;

  const open = (g: Gathering) => {
    putServerGathering(g, true); // 상세 화면은 저장소에 있는 모임만 열 수 있다 (들어가면 서버 값으로 다시 맞춘다)
    push({ name: 'gathering', id: g.id });
  };

  const row = ({ g, ended }: Item) => {
    const meta = [`${g.date.replace(/-/g, '.')} ${g.start}`, g.place];
    if (g.mine) meta.unshift('모임장');
    // 프로필에서는 진행 중인 모임과 지난 모임이 섞여 보이므로 상태를 적는다
    if (limit != null) meta.unshift(ended ? '완료' : '참여 중');
    return <TripRow key={g.id} title={g.title} meta={meta.join(' · ')} onOpen={() => open(g)} />;
  };

  if (limit != null) {
    return (
      <>
        <ul className="trip-rows">{items.slice(0, limit).map(row)}</ul>
        {onMore && (
          <button type="button" className="btn-outline" onClick={onMore}>
            모임 더보기
          </button>
        )}
      </>
    );
  }

  const active = items.filter((i) => !i.ended);
  const past = items.filter((i) => i.ended);
  const years = [...new Set(past.map((i) => i.g.date.slice(0, 4)))];
  return (
    <>
      {active.length > 0 && (
        <section className="notebook-year" aria-label="참여 중인 모임">
          <h2>참여 중</h2>
          <ul className="trip-rows">{active.map(row)}</ul>
        </section>
      )}
      {years.map((y) => (
        <section key={y} className="notebook-year" aria-label={`${y}년 지난 모임`}>
          <h2>{y}년 지난 모임</h2>
          <ul className="trip-rows">{past.filter((i) => i.g.date.startsWith(y)).map(row)}</ul>
        </section>
      ))}
    </>
  );
}
