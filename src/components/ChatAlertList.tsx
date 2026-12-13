// //추가 (새 파일) [종 알림] 종(🔔) 시트의 모임 대화 알림 목록
//   //수정 [알림 분리] 종 시트의 "채팅방" 탭 내용 전체 (친구 신청은 "친구" 탭 → 서로 섞이지 않음)
//   메시지 줄 = 모임 하나: "모임 이름 · 보낸 사람" · 시각 / 마지막 내용 · 안 본 개수(빨간 숫자)
//   //추가 [입장 알림] 입장 줄 = 입장 한 번 (모임장에게만): 모임 이름 · 시각 / "채팅방에 OO님이 들어오셨습니다."
//   누르면 시트를 닫고 그 모임 대화방으로 바로 들어감 → 들어가면 그 모임 줄들은 사라짐 (ChatBanner 가 지움)
import { ChatAlert, useChatAlerts } from '../lib/chatAlerts'; // 안 본 모임 대화 목록 · //추가 ChatAlert 모양
import { useOpenChat } from './ChatBanner'; // 대화방 바로 열기 (배너와 같은 함수)
import { Avatar } from './WorldParts'; // 보낸 사람(입장이면 들어온 사람) 프로필 동그라미 (사진 없으면 닉네임 첫 글자)

const rowKey = (a: ChatAlert) => (a.kind === 'join' ? `j-${a.messageId}` : `m-${a.togetherId}`); // //추가 [입장 알림] 메시지 줄은 모임마다 하나, 입장 줄은 입장마다 하나

export function ChatAlertList({ onOpen, emptyText }: { onOpen: () => void; emptyText: string }) { // onOpen = 시트 닫기 · //추가 emptyText = 알림이 없을 때 문구
  const alerts = useChatAlerts();
  const openChat = useOpenChat();
  if (alerts.length === 0) return <p className="empty-day">{emptyText}</p>; // //수정 null → 빈 문구 (탭 안에서 혼자 보이므로)

  const sorted = [...alerts].sort((x, y) => (y.at ?? 0) - (x.at ?? 0)); // //추가 [입장 알림] 메시지 줄 · 입장 줄을 최신순으로 섞음

  return (
    <ul className="friend-list chat-alert-list"> {/* //수정 "모임 대화" 제목 → 탭 이름이 대신함 */}
      {sorted.map((a) => {
        const isJoin = a.kind === 'join';
        return (
          <li key={rowKey(a)} className="friend-row">
            <button
              type="button"
              className="friend-who chat-alert-row"
              onClick={() => {
                onOpen(); // 시트 닫기
                void openChat(a.togetherId); // 그 모임 대화방으로 바로
              }}
              aria-label={isJoin ? `${a.title}, ${a.text} 대화방 열기` : `${a.title} 대화방 열기, ${a.sender}님 메시지, 안 본 메시지 ${a.count}개`}
            >
              <Avatar nickname={a.sender} avatar={a.avatar ?? 'initial'} size={40} />
              <span className="chat-alert-body">
                <span className="chat-alert-top">
                  {isJoin ? (
                    <strong>{a.title}</strong> // //추가 [입장 알림] 첫 줄: 모임 이름
                  ) : (
                    <strong>
                      {a.title} · <b>{a.sender}</b> {/* //수정 [메시지 알림] 첫 줄: 모임 이름 · 보낸 사람 */}
                    </strong>
                  )}
                  <small>{a.time}</small>
                </span>
                <span className="chat-alert-bottom">
                  <span className="chat-alert-text">{a.text}</span> {/* //수정 둘째 줄: 내용만 (보낸 사람은 첫 줄로) · 입장이면 "채팅방에 OO님이 들어오셨습니다." */}
                  {isJoin ? (
                    <span className="chat-alert-join">입장</span> // //추가 [입장 알림] 입장 표시
                  ) : (
                    <span className="chat-alert-count">{a.count > 99 ? '99+' : a.count}</span>
                  )}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
