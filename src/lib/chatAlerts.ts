// //추가 (새 파일) [채팅 알림] 종(🔔) 시트에 보여 줄 "안 본 모임 대화" 목록
//   대화방 밖에서 새 메시지가 오면 ChatBanner 가 addChatAlert 로 적어 둠 → 종 시트 · 종 빨간 숫자가 이 목록을 봄
//   모임 하나에 한 줄 (카카오톡 채팅 목록처럼): 마지막 메시지 + 안 본 개수
//   그 대화방에 들어가면 clearChatAlerts 로 그 모임 줄을 지움
//   새로고침해도 남도록 브라우저 저장소(localStorage)에 회원별로 보관 (다른 계정으로 로그인하면 그 계정 것만 보임)
//   ※ 앱이 꺼져 있던 동안 온 메시지는 여기에 안 잡혀요 → 2단계(서버의 안 읽은 수)에서 채울 자리
//   //추가 [입장 알림] 모임장에게 "채팅방에 OO님이 들어오셨습니다." 줄도 같은 목록에 적음 (kind: 'join', 입장 한 번 = 한 줄)
//     → 종 시트의 "채팅방" 탭이 이 목록 전체를 보여 줌 (친구 신청은 "친구" 탭 → 서로 섞이지 않음)
import { useSyncExternalStore } from 'react';
import { getSessionUser } from './session'; // 지금 로그인한 회원 번호 → 저장 칸 이름

/** 종 시트의 모임 대화 알림 한 줄 */
export interface ChatAlert {
  kind?: 'message' | 'join'; // //추가 [입장 알림] message = 새 메시지(모임마다 한 줄) · join = 누가 들어옴(입장마다 한 줄). 예전에 저장된 줄은 값이 없음 → message 로 봄
  at?: number; // //추가 [입장 알림] 받은 순간 (Date.now()) → 메시지 줄 · 입장 줄을 최신순으로 섞어 정렬
  togetherId: number; // 서버 모임 번호 → 누르면 이 모임 대화방으로
  title: string; // 모임 이름 (첫 줄)
  sender: string; // 마지막 메시지 보낸 사람 (//추가 join 이면 들어온 사람)
  avatar?: string | null; // 보낸 사람 프로필 사진 주소 (없으면 닉네임 첫 글자 동그라미)
  text: string; // 마지막 메시지 내용
  time: string; // 마지막 메시지 시각 "19:05"
  messageId: number; // 마지막 메시지 번호 (같은 메시지가 두 번 오면 한 번만 셈)
  count: number; // 안 본 메시지 수 (빨간 숫자, //추가 join 이면 항상 1)
}

const kindOf = (a: ChatAlert) => a.kind ?? 'message'; // //추가 [입장 알림] 예전에 저장된 줄(kind 없음)은 메시지 줄
const MAX_ROWS = 40; // //추가 [입장 알림] 입장 줄까지 합쳐 최대 40줄 (오래된 것부터 버림)

const MAX_ROOMS = 20; // 최대 20개 모임까지 보관 (오래된 것부터 버림)
const storageKey = (memberId: number) => `yeobaek.chatAlerts.${memberId}`; // 회원별 저장 칸

let ownerId: number | null = null; // 지금 목록이 누구 것인지
let alerts: ChatAlert[] = []; // 최신 모임이 맨 앞
const listeners = new Set<() => void>(); // 목록이 바뀌면 다시 그릴 화면들 (종 버튼 · 종 시트)

function current(): ChatAlert[] { // 로그인한 회원이 바뀌었으면 그 회원의 저장 목록으로 바꿔 끼움
  const id = getSessionUser()?.id ?? null;
  if (id === ownerId) return alerts;
  ownerId = id;
  alerts = [];
  if (id != null) {
    try {
      const raw = window.localStorage.getItem(storageKey(id));
      const parsed = raw ? (JSON.parse(raw) as ChatAlert[]) : [];
      alerts = Array.isArray(parsed) ? parsed : [];
    } catch {
      alerts = []; // 저장 값이 깨졌으면 빈 목록
    }
  }
  return alerts;
}

function save(next: ChatAlert[]) { // 바꾼 목록 저장 + 화면들에 알림
  alerts = next;
  if (ownerId != null) {
    try {
      window.localStorage.setItem(storageKey(ownerId), JSON.stringify(next));
    } catch {
      /* 저장소를 쓸 수 없으면 이번 화면에서만 유지 */
    }
  }
  listeners.forEach((listener) => listener());
}

/** 새 메시지 알림 적기 (그 모임 줄이 있으면 개수 +1 하고 맨 위로) */
export function addChatAlert(alert: Omit<ChatAlert, 'count' | 'kind' | 'at'>) { // //수정 kind · at 은 여기서 채움
  const list = current();
  const isRoomRow = (a: ChatAlert) => kindOf(a) === 'message' && a.togetherId === alert.togetherId; // //추가 그 모임의 메시지 줄 (입장 줄은 건드리지 않음)
  const old = list.find(isRoomRow); // //수정 togetherId 만 비교 → 메시지 줄만 비교
  if (old && old.messageId >= alert.messageId) return; // 이미 센 메시지 (재연결로 다시 온 경우)
  const row: ChatAlert = { ...alert, kind: 'message', at: Date.now(), count: (old?.count ?? 0) + 1 }; // //수정 kind · at 추가
  const rooms = new Set<number>(); // //추가 메시지 줄은 모임 MAX_ROOMS 개까지
  const next = [row, ...list.filter((a) => !isRoomRow(a))].filter((a) => {
    if (kindOf(a) !== 'message') return true;
    rooms.add(a.togetherId);
    return rooms.size <= MAX_ROOMS;
  });
  save(next.slice(0, MAX_ROWS)); // //수정 [입장 알림] 입장 줄까지 합쳐 MAX_ROWS 줄까지
}

/** //추가 [입장 알림] 모임장에게 "채팅방에 OO님이 들어오셨습니다." 한 줄 적기 (입장 한 번 = 한 줄, 맨 위로) */
export function addJoinAlert(alert: Omit<ChatAlert, 'count' | 'kind' | 'at'>) {
  const list = current();
  if (list.some((a) => kindOf(a) === 'join' && a.messageId === alert.messageId)) return; // 이미 적은 입장 (재연결로 다시 온 경우)
  save([{ ...alert, kind: 'join' as const, at: Date.now(), count: 1 }, ...list].slice(0, MAX_ROWS));
}

/** 그 모임 알림 지우기 (대화방에 들어갔을 때) · //수정 [입장 알림] 메시지 줄 · 입장 줄 둘 다 */
export function clearChatAlerts(togetherId: number) {
  const list = current();
  if (!list.some((a) => a.togetherId === togetherId)) return; // 없으면 아무것도 안 함 (화면을 괜히 다시 그리지 않게)
  save(list.filter((a) => a.togetherId !== togetherId));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 화면에서 알림 목록 쓰기 (목록이 바뀌면 그 화면이 다시 그려짐) */
export function useChatAlerts(): ChatAlert[] {
  return useSyncExternalStore(subscribe, current);
}

/** //추가 [입장 알림] 종 빨간 숫자 · "채팅방" 탭 숫자에 쓰는 안 본 개수 (메시지 수 + 입장 줄 수) */
export function chatAlertCount(list: ChatAlert[]): number {
  return list.reduce((sum, a) => sum + a.count, 0);
}

/** //추가 [입장 알림] 입장 알림 문구 (배너 · 종 시트가 같이 씀) */
export function joinText(nickname: string): string {
  return `채팅방에 ${nickname}님이 들어오셨습니다.`;
}
