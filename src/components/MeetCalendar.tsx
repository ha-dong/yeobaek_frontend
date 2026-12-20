// 모임 날짜 달력: 모임 만들기 "모이는 시간" 의 날짜 고르기 (여행 만들기 달력과 같은 모양, 하루만 고름)
import { useState } from 'react';
import { fromISO, monthGrid, todayISO, weekday, WEEKDAY_LABELS } from '../lib/dates';
import { chevronLeft20, chevronRight20 } from './icons';

interface Props {
  value: string; // 고른 날짜 "2026-12-20" (안 골랐으면 '')
  tripDays: string[]; // 내 여행 날짜 → 옅은 바탕으로 표시 (고르는 건 아무 날이나)
  onPick: (iso: string) => void; // 날짜를 누르면
}

export function MeetCalendar({ value, tripDays, onPick }: Props) {
  const today = todayISO();
  const [view, setView] = useState(() => { // 처음 보여 줄 달: 고른 날짜 → 없으면 이번 달
    const base = fromISO(value || today);
    return { y: base.getFullYear(), m: base.getMonth() };
  });
  const weeks = monthGrid(view.y, view.m); // 일요일부터 시작하는 주 단위 칸 (여행 만들기와 같은 함수)
  const isThisMonth = view.y * 12 + view.m <= fromISO(today).getFullYear() * 12 + fromISO(today).getMonth(); // 지난달로는 못 감

  return (
    <section className="calendar meet-calendar" aria-label="모이는 날짜 달력">
      <div className="calendar-heading">
        <h2 aria-live="polite">
          {view.y}년 {view.m + 1}월
        </h2>
        <button type="button" className="icon-button" aria-label="이전 달" disabled={isThisMonth}
          onClick={() => setView((v) => (v.m === 0 ? { y: v.y - 1, m: 11 } : { y: v.y, m: v.m - 1 }))}>
          <img src={chevronLeft20} alt="" width={20} height={20} />
        </button>
        <button type="button" className="icon-button" aria-label="다음 달"
          onClick={() => setView((v) => (v.m === 11 ? { y: v.y + 1, m: 0 } : { y: v.y, m: v.m + 1 }))}>
          <img src={chevronRight20} alt="" width={20} height={20} />
        </button>
      </div>
      <div className="calendar-weekdays" aria-hidden="true">
        {WEEKDAY_LABELS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="calendar-grid" role="grid">
        {weeks.map((week, wi) => (
          <div className="calendar-week" role="row" key={wi}>
            {week.map((cell, ci) => {
              if (!cell.iso) return <span key={ci} className="calendar-day is-empty" role="gridcell" />;
              const iso = cell.iso;
              const picked = iso === value;
              const trip = tripDays.includes(iso); // 여행 날짜
              const d = fromISO(iso);
              return (
                <span role="gridcell" key={ci} className="calendar-cell">
                  <button
                    type="button"
                    className={`calendar-day ${picked ? 'is-edge' : ''} ${trip && !picked ? 'is-trip' : ''} ${iso === today ? 'is-today' : ''}`}
                    disabled={iso < today} // 지난 날은 고를 수 없음
                    aria-pressed={picked}
                    aria-label={`${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${weekday(iso)}요일${trip ? ', 여행 날짜' : ''}${iso === today ? ', 오늘' : ''}`}
                    onClick={() => onPick(iso)}
                  >
                    {cell.day}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      {tripDays.length > 0 && (
        <p className="meet-calendar-legend">
          <span className="meet-calendar-dot" aria-hidden="true" /> 내 여행 날짜
        </p>
      )}
    </section>
  );
}
