import { ReactNode } from 'react';
import { chevronRight20 } from './icons';

/** 사진 없이 제목 · 한 줄 정보만 보여 주는 작은 여행 카드 (지난 여행 · 수첩). action 은 카드 오른쪽의 따로 누르는 버튼 */
export function TripRow({ title, meta, onOpen, action }: { title: string; meta: string; onOpen?: () => void; action?: ReactNode }) {
  const text = (
    <span className="trip-row-text">
      <strong>{title}</strong>
      <small>{meta}</small>
    </span>
  );
  return (
    <li className="trip-row">
      {onOpen ? (
        <button type="button" className="trip-row-open" onClick={onOpen}>
          {text}
          {!action && <img src={chevronRight20} alt="" width={20} height={20} />}
        </button>
      ) : (
        <span className="trip-row-open">{text}</span>
      )}
      {action}
    </li>
  );
}
