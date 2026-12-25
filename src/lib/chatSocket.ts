// //추가 (새 파일) [채팅] 웹소켓(STOMP) 연결 하나를 앱 전체가 같이 씀
//   로그인하면 App.tsx 의 ChatSocketScope 가 startChatSocket() → 로그아웃하면 끊음
//   서버가 보내는 소식은 전부 개인 함 /user/queue/events 로 옴 → 화면들은 onChatEvent 로 받아 씀
import { Client, IMessage } from '@stomp/stompjs'; // STOMP 규칙으로 웹소켓을 다루는 라이브러리 (자동 재연결 · 하트비트 포함)
import ajax from '../utils/ajax'; // 연결 직전에 토큰을 새로 받아 두려고 (만료됐으면 서버가 리프레시 쿠키로 새 토큰을 줌)
import { getAccessToken } from './session'; // localStorage 의 토큰 → CONNECT 머리글로 보냄
import type { ServerChatMessage } from '../api/chat'; // 서버 메시지 한 개 모양

/** 서버가 보내는 소식 한 건 (백엔드 ChatEventDTO 와 칸 이름이 같아야 값이 들어옴) */
export interface ChatEvent {
  type: 'MESSAGE' | 'ERROR' | 'EDIT' | 'STATUS'; // MESSAGE: 새 글 · 입장 안내 / ERROR: 내가 보낸 게 실패 / EDIT: 메세지 수정 / STATUS: 모임 상태 바뀜 (모임 마감 채팅 막기)
  togetherId: number; // 어느 모임 소식인지 → 지금 열린 대화방과 비교
  togetherTitle: string | null; // //추가 [채팅 알림] 모임 이름 (MESSAGE 일 때) → 대화방 밖 알림 배너 첫 줄 (ChatBanner)
  hostId?: number | null; // //추가 [입장 알림] 모임장 회원 번호 (MESSAGE 일 때) → 내가 모임장이면 입장 안내를 알림으로 (ChatBanner)
  chatMessage: ServerChatMessage | null; // MESSAGE 일 때 메시지 전체
  tempId: string | null; // 내가 보낼 때 붙인 임시 번호 → "전송 중" 말풍선과 짝 맞춤
  reason: string | null; // ERROR 일 때 이유 (ended · invalid · not_member …)
  error: string | null; // ERROR 일 때 화면 문구
  togetherStatus?: 'open' | 'close' | 'ended' | null; // 모임 마감 채팅 막기: STATUS 일 때 바뀐 모임 상태
}

type Listener<T> = (value: T) => void; // 소식을 받을 함수 모양
const eventListeners = new Set<Listener<ChatEvent>>(); // 소식을 기다리는 화면들 (대화방 · 나중에 🔔 · 인연 카드)
const connectionListeners = new Set<Listener<boolean>>(); // 연결 상태(켜짐/꺼짐)를 기다리는 화면들
let client: Client | null = null; // 연결 하나 (앱 전체 공용)
let connected = false; // 지금 연결돼 있는지

function socketUrl(): string { // ws://localhost:5173/api/ws → Vite 프록시(ws: true)가 서버 10000 으로 이어 줌
  // 배포에서는 화면(Vercel)과 서버(Render) 주소가 달라서 서버로 바로 연결 (예: wss://서버주소/api/ws)
  if (import.meta.env.VITE_CHAT_WS_URL) return import.meta.env.VITE_CHAT_WS_URL;
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws'; // 배포(https)면 암호화된 wss
  return `${scheme}://${window.location.host}/api/ws`;
}

function setConnected(value: boolean) { // 상태가 바뀔 때만 알림
  if (connected === value) return;
  connected = value;
  connectionListeners.forEach((listener) => listener(value)); // 대화방: 다시 연결되면 빠진 메시지 채우기
}

function dispatch(frame: IMessage) { // 서버 소식 → 기다리는 화면들에게 나눠 줌
  try {
    const event = JSON.parse(frame.body) as ChatEvent; // 글자 → 객체
    eventListeners.forEach((listener) => listener(event));
  } catch {
    /* 모양이 이상한 소식은 버림 */
  }
}

/** 연결 시작 (로그인 상태에서 한 번). 돌려주는 함수를 부르면 끊김 */
export function startChatSocket(): () => void {
  stopChatSocket(); // 혹시 남아 있던 연결은 정리 (계정을 바꿔 로그인한 경우)
  const c = new Client({
    brokerURL: socketUrl(), // 전화선 주소
    reconnectDelay: 5000, // 끊기면 5초마다 다시 연결
    heartbeatIncoming: 10000, // 서버 신호를 10초마다 기대 (안 오면 끊긴 걸로 봄)
    heartbeatOutgoing: 10000, // 나도 10초마다 신호
    beforeConnect: async () => { // 연결(재연결 포함) 직전마다
      try {
        await ajax.get('/auth/me'); // 토큰이 만료됐으면 서버가 새 토큰을 응답 머리글로 줌 → ajax.jsx 가 localStorage 갱신
      } catch {
        /* 서버가 꺼져 있으면 그냥 시도 → 실패하면 5초 뒤 다시 */
      }
      c.connectHeaders = { Authorization: `Bearer ${getAccessToken() ?? ''}` }; // 백엔드 StompAuthInterceptor 가 확인
    },
    onConnect: () => { // 연결 성공
      c.subscribe('/user/queue/events', dispatch); // 내 개인 함 (모든 모임 소식)
      c.subscribe('/user/queue/errors', dispatch); // 내가 보낸 것 실패 알림
      setConnected(true);
    },
    onWebSocketClose: () => setConnected(false), // 끊김 (와이파이 · 서버 재시작) → 라이브러리가 알아서 다시 연결
    onStompError: () => setConnected(false), // 서버가 거절 (토큰 문제 등)
  });
  client = c;
  c.activate(); // 연결 시작
  return stopChatSocket;
}

/** 연결 끊기 (로그아웃 · 화면 닫기) */
export function stopChatSocket() {
  const c = client;
  client = null;
  setConnected(false);
  void c?.deactivate(); // 재연결도 멈춤
}

/** 메시지 보내기. 연결이 없으면 false → 화면이 REST 로 대신 보냄 */
export function sendChat(togetherId: number, message: string, tempId: string): boolean {
  if (!client || !connected) return false;
  client.publish({ destination: `/app/together/${togetherId}/chat`, body: JSON.stringify({ message, tempId }) }); // → ChatStompController.send
  return true;
}

/** 서버 소식 받기. 돌려주는 함수를 부르면 그만 받음 */
export function onChatEvent(listener: Listener<ChatEvent>): () => void {
  eventListeners.add(listener);
  return () => {
    eventListeners.delete(listener);
  };
}

/** 연결 상태 받기 (true = 연결됨). 돌려주는 함수를 부르면 그만 받음 */
export function onChatConnection(listener: Listener<boolean>): () => void {
  connectionListeners.add(listener);
  return () => {
    connectionListeners.delete(listener);
  };
}

/** 지금 연결돼 있는지 */
export function isChatConnected(): boolean {
  return connected;
}
