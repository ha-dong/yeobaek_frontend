// //추가 (새 파일) [채팅 알림] 그 대화방을 보고 있지 않을 때 새 메시지를 화면 위쪽 배너로 알려 줌 (카카오톡 알림처럼)
//   첫 줄: 모임 이름 / 둘째 줄: 보낸 사람 + 보낸 내용
//   누르면 그 모임 대화방으로 이동, 4초 뒤 저절로 사라짐, 새 메시지가 또 오면 최신 것으로 바뀜
//   App.tsx 의 WorldScope 안에서 로그인한 동안만 그려짐 (웹소켓 소식은 lib/chatSocket.ts 의 onChatEvent 로 받음)
//   //추가 [종 알림] 배너를 띄울 때 종(🔔) 시트용 알림도 같이 적어 둠 (lib/chatAlerts.ts) → 배너가 사라진 뒤에도 종에서 다시 볼 수 있음
//   //추가 [종 알림] "대화방 열기" 를 useOpenChat 으로 빼서 종 시트(components/ChatAlertList.tsx)도 같이 씀
//   //추가 [입장 알림] 내가 모임장인 모임에 누가 들어오면 "채팅방에 OO님이 들어오셨습니다." 배너 + 종 시트 "채팅방" 탭에 한 줄
//   //수정 [입장 알림] 메시지 배너 모양: 첫 줄 "모임 이름 · 보낸 사람" / 둘째 줄 "보낸 내용"
import { RETRY_MESSAGE } from '../api/error';
import { useCallback, useEffect, useRef, useState } from 'react'; // //수정 useCallback 추가 (useOpenChat)
import { fetchTogether, SERVER_PREFIX, toGathering } from '../api/together'; // 모임 정보가 아직 없을 때 받아 오기 · 'srv-' 번호 규칙
import { useAppState } from '../lib/appState'; // 실패 안내 토스트
import { chatTime } from '../api/chat'; // //추가 [종 알림] 메시지 시각 "19:05" (말풍선과 같은 방법)
import { addChatAlert, addJoinAlert, clearChatAlerts, joinText } from '../lib/chatAlerts'; // //추가 [종 알림] 종 시트용 알림 적기 · 지우기
import { onChatEvent } from '../lib/chatSocket'; // 서버가 개인 함으로 보낸 소식
import { useNav } from '../lib/navigation'; // 지금 어느 화면인지 · 대화방으로 이동
import { getSessionUser } from '../lib/session'; // 내 회원 번호 → 내가 보낸 글은 알리지 않음
import { useWorld } from '../lib/worldStore'; // 모임 목록 (이름 · 참여 여부)
import { Avatar } from './WorldParts'; // //수정 모임 아이콘(users) → 보낸 사람 프로필 동그라미 (사진 없으면 닉네임 첫 글자)

/** 배너 한 장 */
interface Banner {
  kind: 'message' | 'join'; // //추가 [입장 알림] message = 새 메시지 / join = 누가 들어옴 (모임장에게만)
  key: number; // 메시지 번호 → 새 메시지면 배너를 새로 그려서 등장 효과 · 4초 타이머가 다시 시작
  togetherId: number; // 어느 모임 (누르면 이 모임 대화방으로)
  title: string; // 첫 줄: 모임 이름
  sender: string; // 둘째 줄 앞: 보낸 사람 닉네임
  avatar: string | null; // //추가 보낸 사람 프로필 사진 주소 (없으면 null → 첫 글자)
  text: string; // 둘째 줄 뒤: 보낸 내용 (길면 … 으로 줄임)
}

const SHOW_MS = 4000; // 배너가 떠 있는 시간 (4초)

const chatRouteId = (togetherId: number) => `${SERVER_PREFIX}${togetherId}`; // 서버 모임 3번 → 화면 주소 'srv-3'

/** //추가 [종 알림] 모임 대화방 바로 열기 (배너 · 종 시트가 같이 씀). 전에는 ChatBanner 안의 open 함수였음 */
export function useOpenChat(): (togetherId: number) => Promise<void> {
  const { route, push } = useNav();
  const world = useWorld();
  const { showToast } = useAppState();
  return useCallback(
    async (togetherId: number) => {
      const id = chatRouteId(togetherId);
      if (route.name === 'chat' && route.id === id) return; // 이미 그 대화방이면 그대로
      if (!world.getGathering(id) || !world.isJoined(id)) { // 아직 모임 정보를 안 받았으면 (예: 새로고침 직후 홈 화면) 서버에서 받아 둠 → 대화방이 "모임 없음" 으로 튕기지 않게
        const r = await fetchTogether(togetherId); // GET /api/together/{번호}
        if (!r.ok) {
          showToast(r.message ?? RETRY_MESSAGE, 'error');
          return;
        }
        const myId = getSessionUser()?.id ?? null;
        world.putServerGathering(toGathering(r.together, myId, r.members), r.members.some((x) => x.memberId === myId)); // 상세 화면(GatheringDetail)과 같은 방법
      }
      push({ name: 'chat', id }); // 대화방으로 바로 (뒤로 가기 = 보던 화면)
    },
    [route, push, world, showToast],
  );
}

export function ChatBanner() {
  const { route } = useNav(); // //수정 push 는 useOpenChat 이 씀
  const world = useWorld();
  const openChat = useOpenChat(); // //추가 [종 알림] 대화방 열기 (종 시트와 같은 함수)
  const [banner, setBanner] = useState<Banner | null>(null); // 지금 보이는 배너 (없으면 null)
  const routeRef = useRef(route); // 소식이 왔을 때 "지금 화면" 을 보려고 (구독은 한 번만 하므로 최신 값을 ref 로)
  const worldRef = useRef(world); // 같은 이유로 최신 모임 목록
  routeRef.current = route;
  worldRef.current = world;

  useEffect( // 로그인한 동안 소식 받기 (돌려받은 함수 = 화면이 사라질 때 그만 받기)
    () =>
      onChatEvent((event) => {
        const m = event.chatMessage;
        if (event.type !== 'MESSAGE' || !m) return; // //수정 [입장 알림] 사람이 보낸 글(TEXT) + 입장 안내(NOTICE) 둘 다 봄
        const myId = getSessionUser()?.id;
        if (m.senderId === myId) return; // 내가 보낸 글은 알리지 않음 (다른 기기에서 보낸 것 포함) · 내가 들어온 안내도 알리지 않음
        const isJoin = m.messageType === 'NOTICE'; // //추가 [입장 알림] "OO님이 들어왔어요." 안내
        if (isJoin && (myId == null || event.hostId !== myId)) return; // //추가 [입장 알림] 입장 안내는 모임장에게만
        if (!isJoin && m.messageType !== 'TEXT') return; // 그 밖의 종류는 무시
        const r = routeRef.current;
        if (r.name === 'chat' && r.id === chatRouteId(event.togetherId)) return; // 바로 그 대화방을 보고 있으면 말풍선(안내 줄)으로 충분
        const title = event.togetherTitle ?? worldRef.current.getGathering(chatRouteId(event.togetherId))?.title ?? '모임 대화'; // 서버가 준 이름 → 없으면 화면에 있는 이름 → 그것도 없으면 기본 문구
        const avatar = m.senderAvatarUrl ?? null; // //추가 보낸 사람 프로필 사진 (백엔드 ChatMapper.xml sender_avatar_url) · 입장이면 들어온 사람 사진
        const text = isJoin ? joinText(m.senderAlias) : m.message; // //추가 [입장 알림] "채팅방에 OO님이 들어오셨습니다."
        setBanner({ kind: isJoin ? 'join' : 'message', key: m.id, togetherId: event.togetherId, title, sender: m.senderAlias, avatar, text }); // //수정 avatar · kind 추가
        const row = { togetherId: event.togetherId, title, sender: m.senderAlias, avatar, text, time: chatTime(m), messageId: m.id };
        if (isJoin) addJoinAlert(row); // //추가 [입장 알림] 종 시트 "채팅방" 탭에 입장 한 줄
        else addChatAlert(row); // //추가 [종 알림] 종 시트에도 적어 둠 (그 모임 줄 개수 +1)
      }),
    [],
  );

  useEffect(() => { // //추가 [종 알림] 대화방에 들어가면(배너 · 종 · 인연 어디로 들어가든) 그 모임 알림을 지움
    if (route.name === 'chat' && route.id.startsWith(SERVER_PREFIX)) clearChatAlerts(Number(route.id.slice(SERVER_PREFIX.length)));
  }, [route]);

  useEffect(() => { // 배너가 뜨면 4초 뒤에 치움 (새 배너가 오면 타이머를 다시 시작)
    if (!banner) return;
    const timer = window.setTimeout(() => setBanner(null), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [banner]);

  const open = (b: Banner) => { // 배너를 누르면 그 모임 대화방으로
    setBanner(null);
    void openChat(b.togetherId); // //수정 대화방 여는 코드를 useOpenChat 으로 옮김 (종 시트와 같이 씀)
  };

  if (!banner) return null;
  if (route.name === 'chat' && route.id === chatRouteId(banner.togetherId)) return null; // 배너가 떠 있는 동안 그 대화방에 들어갔으면 숨김

  return (
    <div className="chat-banner-host" role="status" aria-live="polite">
      <div key={banner.key} className="chat-banner">
        <button type="button" className="chat-banner-open" onClick={() => open(banner)} aria-label={`${banner.title} 대화방 열기`}>
          <Avatar nickname={banner.sender} avatar={banner.avatar ?? 'initial'} size={40} /> {/* //수정 모양 아이콘 → 보낸 사람 프로필 */}
          <span className="chat-banner-body">
            {banner.kind === 'join' ? ( // //추가 [입장 알림] 첫 줄 모임 이름 / 둘째 줄 "채팅방에 OO님이 들어오셨습니다."
              <>
                <strong className="chat-banner-title">{banner.title}</strong>
                <span className="chat-banner-text">{banner.text}</span>
              </>
            ) : ( // //수정 [메시지 알림] 첫 줄 "모임 이름 · 보낸 사람" / 둘째 줄 보낸 내용
              <>
                <span className="chat-banner-title">
                  {banner.title} · <b>{banner.sender}</b>
                </span>
                <span className="chat-banner-text">{banner.text}</span>
              </>
            )}
          </span>
        </button>
        <button type="button" className="chat-banner-close" onClick={() => setBanner(null)} aria-label="알림 닫기">
          ×
        </button>
      </div>
    </div>
  );
}
