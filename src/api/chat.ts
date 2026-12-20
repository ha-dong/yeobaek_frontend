// [채팅] //추가 (새 파일) 모임 대화 서버 호출 — GatheringChat.tsx 가 씀 → 백엔드 ChatApiController 와 연결
import ajax from '../utils/ajax'; // 토큰(출입증)을 붙여 /api 로 보내는 axios → 서버가 "누가 보냈는지" 앎
import { errorReason } from './error'; // 실패 답에서 { reason, message } 꺼내기 → 화면 안내 문구
import type { ChatMessage } from '../lib/worldStore'; // 화면 대화 한 줄 모양 → Bubble 이 그대로 그림

export interface ServerChatMessage { // 서버가 보내는 메시지 한 개 (백엔드 ChatMessageDTO 와 칸 이름이 같아야 값이 들어옴)
  id: number; // 메시지 번호 → 다음에 ?after= 로 "이 뒤의 것만" 받을 때 사용
  chatId: number; // 채팅방 번호
  senderId: number; // 보낸 사람 번호 → 내 번호와 같으면 내 말풍선
  senderAlias: string; // 보낸 사람 닉네임 → 말풍선 위 이름
  senderAvatarUrl?: string | null; // //추가 [알림] 보낸 사람 프로필 사진 (/api/files/번호), 없으면 null → 배너 · 종 시트 동그라미
  senderRole: 'host' | 'member' | null; // 모임장이면 "· 모임장" 표시, 나간 사람이면 null
  message: string; // 내용
  messageType: 'TEXT' | 'NOTICE' | 'IMAGE'; // NOTICE = "OO님이 들어왔어요." 안내 · IMAGE = 사진 // 채팅 사진 추가
  imageUrl?: string | null; // 채팅 사진 추가: 사진 메세지면 사진 주소, 아니면 null
  createdDatetime: string; // 보낸 시각 "2026-12-01T19:05:00" (시간대 표시 없음, 예전 서버용)
  createdAt?: string; // //추가 [④-1] 보낸 시각 + 시간대 "2026-12-01T19:05:00+09:00" (백엔드 ChatMessageDTO.getCreatedAt) → 말풍선 옆 "19:05"
  updatedAt?: string | null; // 메세지 수정 시각 (수정 안 했으면 null)
}

// //추가 [④-1] 말풍선 시각을 어느 시간대로 보여 줄지. 지금은 한국 시간 고정 → 5단계에서 휴대폰 시간대로 바꿀 자리
const CHAT_TIME_ZONE = 'Asia/Seoul';

/** //추가 "2026-12-01T19:05:00+09:00" → "19:05" (CHAT_TIME_ZONE 기준) */
export function chatTime(m: Pick<ServerChatMessage, 'createdAt' | 'createdDatetime'>): string {
  const iso = m.createdAt ?? `${m.createdDatetime}+09:00`; // createdAt 이 없는 예전 서버면 한국 시각으로 보고 +09:00 을 붙임
  const d = new Date(iso); // 시간대 표시가 있어서 정확한 순간으로 읽힘
  if (Number.isNaN(d.getTime())) return m.createdDatetime.slice(11, 16); // 읽을 수 없는 값이면 예전처럼 글자 자르기
  const parts = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: CHAT_TIME_ZONE }).formatToParts(d); // 브라우저 내장 시간대 변환
  const pick = (type: string) => parts.find((x) => x.type === type)?.value ?? '00'; // 시 · 분 조각 꺼내기
  return `${pick('hour')}:${pick('minute')}`;
}

type Fail = { ok: false; reason: string; message: string | null }; // 실패 모양 (api/together.ts 와 같음)
const fail = (error: unknown): Fail => { // 오류 → Fail 모양으로
  const e = errorReason(error); // network(서버 꺼짐) · not_member(참여 안 함) · ended(끝난 모임) …
  return { ok: false, reason: e.reason, message: e.message };
};

/** 메시지 읽기: after 번호 뒤의 것만 (처음엔 0 → 내가 들어온 뒤의 대화 전부) */
export async function fetchChatMessages(togetherId: number, after: number): Promise<{ ok: true; list: ServerChatMessage[] } | Fail> {
  try {
    const { data } = await ajax.get(`/together/${togetherId}/chat/messages`, { params: { after } }); // GET …?after=12 → ChatService.getMessages
    return { ok: true, list: data as ServerChatMessage[] }; // 오래된 것 → 최신 순서
  } catch (error) {
    return fail(error); // 403 not_member: 참여 안 한 사람
  }
}

/** 메시지 보내기 → 저장된 메시지 (닉네임 · 시각 포함) · //수정 평소엔 웹소켓(lib/chatSocket.ts sendChat)으로 보내고, 연결이 끊겼을 때만 이 REST 길을 씀 */
export async function sendChatMessage(togetherId: number, message: string): Promise<{ ok: true; message: ServerChatMessage } | Fail> {
  try {
    const { data } = await ajax.post(`/together/${togetherId}/chat/messages`, { message }); // POST → ChatService.send → tbl_chat_message
    return { ok: true, message: data as ServerChatMessage };
  } catch (error) {
    return fail(error); // 409 ended: 끝난 모임, 400: 빈 글 · 300자 초과
  }
}

/** 채팅 사진 추가: 사진 한 장 보내기 → 저장된 사진 메세지 (다른 참여자에게는 웹소켓으로) */
export async function sendChatPhoto(togetherId: number, photo: Blob): Promise<{ ok: true; message: ServerChatMessage } | Fail> {
  const form = new FormData();
  form.append('file', photo, 'chat-photo.jpg');
  try {
    const { data } = await ajax.post(`/together/${togetherId}/chat/photos`, form);
    return { ok: true, message: data as ServerChatMessage };
  } catch (error) {
    return fail(error); // 409 끝난 모임 · 400 사진 아님/5MB 초과
  }
}

/** 메세지 수정 → 수정된 메세지 (다른 참여자에게는 웹소켓 EDIT 로 전달) */
export async function editChatMessage(togetherId: number, messageId: number, message: string): Promise<{ ok: true; message: ServerChatMessage } | Fail> {
  try {
    const { data } = await ajax.patch(`/together/${togetherId}/chat/messages/${messageId}`, { message }); // PATCH → ChatService.edit
    return { ok: true, message: data as ServerChatMessage };
  } catch (error) {
    return fail(error); // 403 남의 메세지 · 409 끝난 모임 · 400 빈 글/300자 초과
  }
}

/** 서버 메시지 → 화면 대화 한 줄 (Bubble 이 쓰는 ChatMessage 모양) */
export function toChatMessage(m: ServerChatMessage, myId: number | null): ChatMessage {
  return {
    id: String(m.id), // 화면 id 는 글자라서 숫자를 글자로
    author: m.messageType === 'NOTICE' ? '__notice' : m.senderId === myId ? '__me' : m.senderAlias, // 안내 · 나 · 다른 사람 구분 → Bubble 모양이 달라짐
    memberId: m.senderId, // //추가 보낸 사람 회원 번호 → 이름을 누르면 GET /api/profile/{번호} 로 진짜 프로필
    role: m.senderRole === 'host' ? '모임장' : undefined, // 모임장이면 이름 옆 "· 모임장"
    text: m.message, // 내용
    time: chatTime(m), // //수정 글자 자르기(slice) → chatTime: 시간대를 지정해서 "19:05" 만들기
    edited: Boolean(m.updatedAt), // 메세지 수정 여부
    image: m.imageUrl ?? undefined, // 채팅 사진 추가
  };
}
