import { ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';
import { fetchFriendRequestCount } from '../api/friends';
import { fetchTripInvites, useSharedTripsChanged } from '../api/tripShare';
import { getSessionUser } from '../lib/session';
import { FriendRequestSheet, useFriendsChanged } from './FriendParts';
import { chatAlertCount, useChatAlerts } from '../lib/chatAlerts'; // //추가 [종 알림] 안 본 모임 대화 수 → 종 빨간 숫자에 더함 · //수정 [입장 알림] 입장 알림까지 세는 함수
import { Route, useNav } from '../lib/navigation';
import { bell, board, calendarDays, clover, houseWhite, userRound } from './icons';

// ---------------------------------------------------------------------------
// 하단 탭 바 (Figma "Bottom navigation")
// ---------------------------------------------------------------------------

type TabKey = 'home' | 'schedule' | 'connections' | 'board' | 'profile';

/** 탭마다 루트 화면 (탭을 누르면 그 화면부터 기록을 새로 시작) */
const TAB_ROOT: Record<TabKey, Route['name']> = {
  home: 'home',
  schedule: 'schedules',
  connections: 'connections',
  board: 'posts',
  profile: 'profile',
};

/** 하단 네비: 일정 · 인연 · 홈(가운데, 진한 색) · 게시판 · 프로필 */
export function BottomNav({ active }: { active: TabKey }) {
  const { reset, route } = useNav();

  const tabs: { key: TabKey; label: string; icon: string }[] = [
    { key: 'schedule', label: '일정', icon: calendarDays },
    { key: 'connections', label: '인연', icon: clover },
    { key: 'home', label: '홈', icon: houseWhite },
    { key: 'board', label: '게시판', icon: board },
    { key: 'profile', label: '프로필', icon: userRound },
  ];

  const select = (key: TabKey) => {
    const root = TAB_ROOT[key];
    if (route.name === root) return;
    reset({ name: root } as Route);
  };

  return (
    <nav className="bottom-nav" aria-label="주요 메뉴">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          className={`bottom-tab ${t.key === 'home' ? 'is-home' : ''} ${active === t.key ? 'is-active' : ''}`}
          aria-current={active === t.key ? 'page' : undefined}
          onClick={() => select(t.key)}
        >
          <img src={t.icon} alt="" width={24} height={24} />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}

/**
 * 상단 알림(종) 버튼 — 안 본 모임 대화 · 받은 일정 초대 · 친구 신청 수를 보여 주고, 누르면 알림 시트를 연다
 * 로그인 전이면 요청하지 않는다.
 */
export function BellButton({ placement = 'bottom' }: { placement?: 'bottom' | 'center' } = {}) { // placement: 알림 창 위치 (center = 화면 가운데)
  const [friendCount, setCount] = useState(0); // //수정 count → friendCount (받은 친구 신청 수)
  const chatCount = chatAlertCount(useChatAlerts()); // //추가 [종 알림] 안 본 모임 대화 메시지 수 (모든 모임 합계) · //수정 [입장 알림] 입장 알림 포함
  const [inviteCount, setInviteCount] = useState(0); // 받은 동행 초대 수
  const count = friendCount + chatCount + inviteCount; // //추가 [종 알림] 종 빨간 숫자 = 친구 신청 + 일정 초대 + 안 본 모임 대화
  const [open, setOpen] = useState(false);
  const loggedIn = Boolean(getSessionUser());

  const load = useCallback(async () => {
    if (loggedIn) setCount(await fetchFriendRequestCount());
  }, [loggedIn]);

  useEffect(() => {
    void load();
  }, [load]);
  useFriendsChanged(load);

  const loadInvites = useCallback(async () => {
    if (!loggedIn) return;
    const r = await fetchTripInvites();
    if (r.ok) setInviteCount(r.value.length);
  }, [loggedIn]);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);
  useSharedTripsChanged(loadInvites);

  return (
    <>
      <button
        type="button"
        className="nav-more bell-button"
        aria-label={count > 0 ? `알림 ${count}개 (채팅방 ${chatCount} · 일정 초대 ${inviteCount} · 친구 신청 ${friendCount})` : '알림'} // //수정 모임 대화 수도 읽어 줌
        onClick={() => {
          setOpen(true);
          // 이 화면을 연 뒤에 온 초대 · 신청도 보이게 다시 센다
          void load();
          void loadInvites();
        }}
      >
        <img src={bell} alt="" width={21} height={21} />
        {count > 0 && (
          <span className="bell-badge" aria-hidden="true">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>
      {open && <FriendRequestSheet onClose={() => setOpen(false)} friendCount={friendCount} inviteCount={inviteCount} />} {/* //수정 [알림 분리] 초대 탭 숫자 */}
    </>
  );
}

// ---------------------------------------------------------------------------
// 바텀 시트 & 확인 대화상자 (Figma에 없는 보조 UI — 입력·확인용으로 추가)
// ---------------------------------------------------------------------------

export function BottomSheet({
  title,
  onClose,
  children,
  footer,
  placement = 'bottom',
  size = 'auto',
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** bottom: 아래에서 올라오는 시트 · center: 화면 가운데 대화상자 */
  placement?: 'bottom' | 'center';
  /** auto: 내용만큼 · tall: 화면 위쪽까지 끌어올린 큰 시트 (지도 등) */
  size?: 'auto' | 'tall';
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = panelRef.current?.querySelector<HTMLElement>(
      'input, select, textarea, button:not([data-sheet-close])',
    );
    (first ?? panelRef.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={`sheet-backdrop ${placement === 'center' ? 'is-center' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet ${placement === 'center' ? 'is-center' : ''} ${size === 'tall' ? 'is-tall' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={panelRef} tabIndex={-1}>
        <div className="sheet-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="닫기" data-sheet-close>
            ×
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel = '취소',
  danger,
  onConfirm,
  onCancel,
  placement = 'bottom',
}: {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  placement?: 'bottom' | 'center'; // 창 위치 (center = 화면 가운데)
}) {
  return (
    <BottomSheet
      title={title}
      placement={placement}
      onClose={onCancel}
      footer={
        <div className="sheet-actions">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="button" className={`btn-primary ${danger ? 'btn-danger' : ''}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      }
    >
      <p className="sheet-message">{message}</p>
    </BottomSheet>
  );
}
