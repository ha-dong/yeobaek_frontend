import { useEffect, useRef, useState } from 'react';

const TICK_MS = 30;
/** 긴 글도 이 시간 안에 다 나오도록 한 번에 여러 글자씩 보여 준다 */
const MAX_MS = 5000;

/**
 * 글이 타이핑되는 것처럼 앞에서부터 나타난다.
 * 화면 읽기 프로그램에는 처음부터 전체 글을 주고, '동작 줄이기'를 켠 기기에서는 바로 다 보여 준다.
 */
export function TypedText({ text, onTick, onDone }: { text: string; onTick?: () => void; onDone: () => void }) {
  const [count, setCount] = useState(0);
  const tick = useRef(onTick);
  const done = useRef(onDone);
  tick.current = onTick;
  done.current = onDone;
  const chars = Array.from(text); // 이모지가 반으로 나뉘지 않게

  useEffect(() => {
    const total = Array.from(text).length;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      done.current();
      return;
    }
    const step = Math.max(1, Math.ceil(total / (MAX_MS / TICK_MS)));
    let shown = 0;
    const timer = window.setInterval(() => {
      shown = Math.min(total, shown + step);
      setCount(shown);
      if (shown >= total) {
        window.clearInterval(timer);
        done.current();
      }
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [text]);

  useEffect(() => {
    tick.current?.();
  }, [count]);

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="typed-text">
        {chars.slice(0, count).join('')}
      </span>
    </>
  );
}
