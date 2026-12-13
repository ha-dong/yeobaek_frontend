import { SafeForm } from '../components/SafeForm';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react'; // //수정 useCallback 추가 (메시지 합치기 함수를 한 번만 만듦)
import { ScreenShell } from '../components/ScreenShell';
import { BellButton, BottomNav, BottomSheet, ConfirmDialog } from '../components/TripParts';
import { chevronRight, plusBrand, send, users } from '../components/icons'; // //수정 bookOpen, check → users, chevronRight (참여자 버튼 아이콘)
import { Avatar } from '../components/WorldParts'; // //추가 참여자 프로필 동그라미 (사진 없으면 닉네임 첫 글자)
import { useAppState } from '../lib/appState';
import { fromISO, weekday } from '../lib/dates';
import { Route, useNav } from '../lib/navigation';
import { leaveTogether } from '../api/together'; // //추가 대화방 메뉴의 "모임 나가기" 를 서버에도 알림 → 인원 -1 (전에는 화면 메모리에서만 나갔음)
// [채팅 시작] 켤 때 아래 2줄의 // 를 지우세요
<<<<<<< HEAD
// import { fetchChatMessages, sendChatMessage, toChatMessage } from '../api/chat'; // 서버 대화 읽기 · 보내기 · 화면 모양으로 바꾸기 (api/chat.ts)
// import { getSessionUser } from '../lib/session'; // 내 회원 번호 → 내가 보낸 말(오른쪽 말풍선)인지 구분
=======
import { fetchChatMessages, sendChatMessage, ServerChatMessage, toChatMessage } from '../api/chat'; // 서버 대화 읽기 · 보내기(연결 끊겼을 때) · 화면 모양으로 바꾸기 (api/chat.ts)
import { isChatConnected, onChatConnection, onChatEvent, sendChat } from '../lib/chatSocket'; // //추가 웹소켓: 연결 상태 · 소식 받기 · 보내기
import { getSessionUser } from '../lib/session'; // 내 회원 번호 → 내가 보낸 말(오른쪽 말풍선)인지 구분
>>>>>>> 7128e3ea7431b710e73b2723048336373e5f980a
// [채팅 끝]
import { ChatMessage, Gathering, useWorld } from '../lib/worldStore';

export function longDate(iso: string): string {
  const d = fromISO(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${weekday(iso)}요일`;
}

// //추가 "2026-11-30T20:29:19" → "11.30 20:29 들어옴" (참여자 창의 들어온 시간)
function joinedTime(iso?: string): string {
  if (!iso) return '들어온 시간 정보 없음'; // 예시 모임은 시간이 없음
  return `${iso.slice(5, 10).replace('-', '.')} ${iso.slice(11, 16)} 들어옴`;
}

export function memberLine(g: Gathering, me: string, includeMe: boolean): string {
  const names = [...g.members.map((m) => m.nickname)];
  if (includeMe) names.splice(g.mine ? 0 : Math.min(2, names.length), 0, me);
  return `${names.join(' · ')} / ${names.length}명`;
}

/** Mobile 19 Group Chat · 수첩에 저장되는 대화 */
export function GatheringChat({ route }: { route: Extract<Route, { name: 'chat' }> }) {
  const { back, canGoBack, reset, replace, push } = useNav();
  const { showToast } = useAppState();
  const world = useWorld();
  const g = world.getGathering(route.id);
  const [text, setText] = useState('');
  const [menu, setMenu] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [people, setPeople] = useState(false); // //추가 참여자 창 열림 여부
  const [peopleTop, setPeopleTop] = useState(0); // //추가 참여자 모달 위치 (버튼 바로 아래, 화면 틀 기준 px)
  const peopleBtnRef = useRef<HTMLButtonElement>(null); // //추가 "참여자 확인해요" 버튼 → 모달 위치 계산용
  const listRef = useRef<HTMLOListElement>(null); // //수정 endRef → listRef: 대화 목록 상자 자체를 맨 아래로 스크롤
  const joined = g ? world.isJoined(g.id) || g.mine : false;
<<<<<<< HEAD
  const messages = g ? world.messagesOf(g.id) : [];
  // [채팅 시작] 켤 때 바로 위 줄(const messages = …)을 지우고, 아래 줄들의 // 를 지우세요
  // const [serverMessages, setServerMessages] = useState<ChatMessage[]>([]); // 서버에서 받은 대화 (내가 들어온 시각 이후의 것만 옴)
  // const [tick, setTick] = useState(0); // 메시지를 보낸 직후 바로 다시 읽으려고 바꾸는 숫자 → 아래 useEffect 를 다시 돌림
  // const lastId = useRef(0); // 마지막으로 받은 메시지 번호 → 다음에는 이 번호 뒤의 것만 받음 (?after=)
  // const myId = getSessionUser()?.id ?? null; // 내 회원 번호 → toChatMessage 에서 '__me' 구분
  // const serverId = g?.serverId; // 서버 모임 번호 (예시 모임이면 undefined → 서버 호출 안 함)
  // useEffect(() => { // 대화방에 있는 동안 3초마다 새 메시지 확인 (폴링 = 주기적으로 물어보기)
  //   if (!serverId || !joined) return; // 서버 모임이고 참여 중일 때만
  //   let stop = false; // 화면을 나가면 true → 늦게 도착한 답은 버림
  //   const load = async () => { // 새 메시지 받기
  //     const r = await fetchChatMessages(serverId, lastId.current); // GET /api/together/{번호}/chat/messages?after=마지막번호 → ChatApiController
  //     if (stop || !r.ok || r.list.length === 0) return; // 나갔거나 · 실패했거나 · 새 것이 없으면 끝
  //     lastId.current = Math.max(lastId.current, r.list[r.list.length - 1].id); // 마지막 번호 갱신 → 다음 요청은 그 뒤만
  //     setServerMessages((prev) => { // 이미 받은 번호는 빼고 뒤에 붙임 (두 번 받아도 한 번만 보임)
  //       const seen = new Set(prev.map((m) => m.id));
  //       return [...prev, ...r.list.map((m) => toChatMessage(m, myId)).filter((m) => !seen.has(m.id))];
  //     });
  //   };
  //   void load(); // 들어오자마자 한 번
  //   const timer = window.setInterval(load, 3000); // 그 뒤 3초마다
  //   return () => { // 화면을 나가면 멈춤 (안 멈추면 다른 화면에서도 계속 서버를 부름)
  //     stop = true;
  //     window.clearInterval(timer);
  //   };
  // }, [serverId, joined, myId, tick]); // tick 이 바뀌면(보낸 직후) 바로 다시 읽음
  // const messages = serverId ? serverMessages : g ? world.messagesOf(g.id) : []; // 서버 모임 = 서버 대화, 예시 모임 = 기존 메모리 대화
=======
  // [채팅 시작] //수정 3초 폴링 → 웹소켓(STOMP) 실시간. 처음 열 때 · 다시 연결됐을 때만 REST 로 지난 대화를 받음
  const [serverMessages, setServerMessages] = useState<ChatMessage[]>([]); // 서버에서 받은 대화 (내가 들어온 시각 이후의 것만 옴)
  const [pending, setPending] = useState<ChatMessage[]>([]); // //추가 "전송 중" 임시 말풍선 (서버가 MESSAGE 를 돌려주면 진짜로 바뀜)
  const [online, setOnline] = useState(isChatConnected()); // //추가 웹소켓 연결 상태 → 끊기면 입력칸 위에 "연결 중…"
  const lastId = useRef(0); // 마지막으로 받은 메시지 번호 → 다시 연결됐을 때 이 번호 뒤의 것만 받음 (?after=)
  const pendingRef = useRef<ChatMessage[]>([]); // //추가 연결이 끊겼을 때 · 실패했을 때 임시 말풍선 글 확인용
  const myId = getSessionUser()?.id ?? null; // 내 회원 번호 → toChatMessage 에서 '__me' 구분
  const serverId = g?.serverId; // 서버 모임 번호 (예시 모임이면 undefined → 서버 호출 안 함)

  useEffect(() => {
    pendingRef.current = pending; // //추가 최신 임시 말풍선 목록 기억
  }, [pending]);

  // //추가 받은 메시지를 목록에 합치기: 같은 번호는 한 번만, 번호 순서대로 (REST 와 웹소켓이 겹쳐 와도 안전)
  const mergeMessages = useCallback(
    (incoming: ServerChatMessage[]) => {
      if (incoming.length === 0) return;
      lastId.current = Math.max(lastId.current, ...incoming.map((m) => m.id)); // 마지막 번호 갱신
      setServerMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const added = incoming.map((m) => toChatMessage(m, myId)).filter((m) => !seen.has(m.id));
        if (added.length === 0) return prev;
        return [...prev, ...added].sort((a, b) => Number(a.id) - Number(b.id)); // 늦게 온 옛 메시지도 제자리에
      });
    },
    [myId],
  );

  useEffect(() => { // //수정 대화방에 있는 동안: 처음 한 번 REST + 그 뒤엔 웹소켓 소식 받기
    if (!serverId || !joined) return; // 서버 모임이고 참여 중일 때만
    let stop = false; // 화면을 나가면 true → 늦게 도착한 답은 버림
    const load = async () => { // 지난 대화 받기 (처음 · 다시 연결됐을 때 빠진 것 채우기)
      const r = await fetchChatMessages(serverId, lastId.current); // GET /api/together/{번호}/chat/messages?after=마지막번호 → ChatApiController
      if (stop || !r.ok) return; // 나갔거나 · 실패했으면 끝
      mergeMessages(r.list);
    };
    void load(); // 들어오자마자 한 번

    const offEvent = onChatEvent((event) => { // //추가 서버가 개인 함으로 보낸 소식
      if (event.togetherId !== serverId) return; // 다른 모임 소식은 여기선 무시 (2단계에서 안 읽은 수로 씀)
      if (event.tempId) setPending((prev) => prev.filter((m) => m.id !== event.tempId)); // 내 임시 말풍선 치우기 (성공 · 실패 모두)
      if (event.type === 'MESSAGE' && event.chatMessage) mergeMessages([event.chatMessage]); // 새 글 · 입장 안내 → 바로 표시
      if (event.type === 'ERROR') { // 내가 보낸 게 실패 (끝난 모임 · 300자 초과 …)
        const failed = pendingRef.current.find((m) => m.id === event.tempId); // 실패한 말풍선의 글
        if (failed) setText((t) => t || failed.text); // 입력칸이 비어 있으면 글을 되돌려 줌 → 다시 보내기 쉽게
        showToast(event.error ?? '메시지를 보내지 못했어요.', 'error'); // 서버 문구 그대로
      }
    });

    const offConnection = onChatConnection((on) => { // //추가 연결 상태가 바뀌면
      setOnline(on);
      if (on) {
        void load(); // 다시 연결됨 → 끊긴 동안 빠진 메시지 채우기
        return;
      }
      if (pendingRef.current.length > 0) { // 끊김 + 전송 중이던 말풍선이 있으면
        setPending([]); // 치우고 (저장됐으면 다시 연결될 때 load 로 나타남)
        showToast('연결이 끊겼어요. 보낸 메시지가 안 보이면 다시 보내 주세요.', 'error');
      }
    });

    return () => { // 화면을 나가면 소식 받기 멈춤 (연결 자체는 앱 전체가 계속 씀)
      stop = true;
      offEvent();
      offConnection();
    };
  }, [serverId, joined, mergeMessages, showToast]);
  const messages = serverId ? [...serverMessages, ...pending] : g ? world.messagesOf(g.id) : []; // //수정 서버 모임 = 서버 대화 + 전송 중 말풍선, 예시 모임 = 기존 메모리 대화
>>>>>>> 7128e3ea7431b710e73b2723048336373e5f980a
  // [채팅 끝]

  useEffect(() => {
    if (!g) reset({ name: 'connections' });
    else if (!joined) replace({ name: 'gathering', id: g.id });
  }, [g, joined, reset, replace]);

  // //추가 참여자 모달이 열려 있으면 Esc 로 닫기
  useEffect(() => {
    if (!people) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPeople(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [people]);

  // //수정 새 메시지가 생기면(들어올 때 포함) 대화 목록을 자동으로 맨 아래로 스크롤
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length]);

  if (!g || !joined) return null;
  const me = world.profile.nickname;
  const autosave = world.profile.privacy.autosave;
  // //추가 참여자 창 목록: 나 + 다른 참여자, 모임장이 맨 앞
  const participants = [
    { key: 'me', nickname: me, avatar: world.profile.avatar, host: !!g.mine, joinedAt: g.myJoinedAt },
    ...g.members.map((m, i) => ({ key: `m${i}`, nickname: m.nickname, avatar: m.avatar ?? 'initial', host: m.role === '모임장', joinedAt: m.joinedAt })), // //수정 상대가 올린 프로필 사진 (없으면 첫 글자)
  ].sort((a, b) => Number(b.host) - Number(a.host));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    // [채팅 시작] 켤 때 아래 줄들의 // 를 지우세요
<<<<<<< HEAD
    // if (g.serverId) { // 서버 모임이면 서버에 저장
    //   void sendChatMessage(g.serverId, v).then((r) => { // POST /api/together/{번호}/chat/messages → tbl_chat_message 에 한 줄
    //     if (r.ok) setTick((t) => t + 1); // 저장되면 바로 다시 읽기 → 내 말이 목록에 나타남 (다른 사람은 3초 안에 봄)
    //     else showToast(r.message ?? '메시지를 보내지 못했어요.', 'error'); // 끝난 모임 · 300자 초과 등은 서버 문구 그대로
    //   });
    //   setText(''); // 입력칸 비우기
    //   return; // 아래 메모리 저장(예시 모임용)은 하지 않음
    // }
=======
    if (g.serverId) { // 서버 모임이면 서버에 저장
      const tempId = `t-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; // //추가 임시 말풍선 번호 → 서버가 같은 번호를 돌려주면 짝 맞춤
      if (sendChat(g.serverId, v, tempId)) { // //수정 웹소켓으로 보냄 → ChatStompController → 참여자 전원에게 0초 배달
        setPending((prev) => [...prev, { id: tempId, author: '__me', text: v, time: '전송 중' }]); // 서버 답이 올 때까지 "전송 중"
      } else { // 연결이 끊겨 있으면 REST 로 대신 (예전 방식)
        void sendChatMessage(g.serverId, v).then((r) => { // POST /api/together/{번호}/chat/messages → 저장 + 다른 참여자에게도 웹소켓 배달
          if (r.ok) mergeMessages([r.message]); // //수정 다시 읽기(tick) 대신 받은 메시지를 바로 붙임
          else showToast(r.message ?? '메시지를 보내지 못했어요.', 'error'); // 끝난 모임 · 300자 초과 등은 서버 문구 그대로
        });
      }
      setText(''); // 입력칸 비우기
      return; // 아래 메모리 저장(예시 모임용)은 하지 않음
    }
>>>>>>> 7128e3ea7431b710e73b2723048336373e5f980a
    // [채팅 끝]
    world.sendMessage(g.id, v);
    setText('');
  };

  return (
    <ScreenShell
      frame="Mobile 19 Group Chat"
      tone="brand"
      title={g.title}
      subtitle={memberLine(g, me, true)}
      onBack={canGoBack ? back : () => replace({ name: 'gathering', id: g.id })}
      trailing={<BellButton />}
      contentClassName="chat-content"
      bottomNav={<BottomNav active="connections" />}
    >
      {/* //수정 날짜 · 현지 시간을 오른쪽 위 알림(종) 아이콘 바로 아래로 */}
      <p className="chat-date chat-date-top">{longDate(g.date)} · 현지 시간</p>

      <section className="chat-info">
        <strong>
          {g.date.slice(5).replace('-', '.')} {g.start}–{g.end} · {g.place}
        </strong>
        <span>
          {g.meetNote} · {world.memberCount(g)} / {g.maxPeople}명 참여
        </span>
      </section>


      {/* //수정 수첩 저장 스위치 → 참여자 확인 버튼 (수첩 자동 저장은 설정 화면에서 켜고 끔) */}
      <button
        type="button"
        className="save-toggle"
        ref={peopleBtnRef}
        aria-haspopup="dialog"
        aria-expanded={people}
        onClick={() => {
          // //수정 모달을 버튼 바로 아래에 띄움 (화면 틀 .screen 기준 위치 계산)
          const btn = peopleBtnRef.current;
          const screen = btn?.closest('.screen');
          if (btn && screen) setPeopleTop(btn.getBoundingClientRect().bottom - screen.getBoundingClientRect().top + 8);
          setPeople(true);
        }}
      >
        <img src={users} alt="" width={20} height={20} />
        <span>참여자 확인해요</span>
        <img className="people-chev" src={chevronRight} alt="" width={17} height={17} />
      </button>

      {/* //수정 참여자 명단을 모달로 — 버튼 바로 아래에 겹쳐 띄워서 대화 목록이 밀려 내려가지 않음 (바깥 · Esc · × 로 닫기) */}
      {people && <div className="people-backdrop" onClick={() => setPeople(false)} />}
      {people && (
        <section className="people-panel people-modal" role="dialog" aria-modal="true" aria-label="참여자 명단" style={{ top: peopleTop }}>
          <div className="people-modal-head">
            <p className="people-title">참여자 {participants.length}명</p>
            <button type="button" className="people-close" aria-label="닫기" onClick={() => setPeople(false)}>
              ×
            </button>
          </div>
          <ul className="people-grid">
            {participants.map((p) => (
              <li key={p.key} className="people-card">
                {/* //수정 프로필 + 이름을 한 줄로 → 그 아래 모임장 → 시간 */}
                <div className="people-head">
                  <Avatar nickname={p.nickname} avatar={p.avatar} size={28} />
                  <strong>
                    {p.nickname}
                    {p.key === 'me' ? ' (나)' : ''}
                  </strong>
                </div>
                {/* //수정 모임장이 아니면 '참여자' 로 표시 */}
                <span className={`people-badge ${p.host ? '' : 'is-member'}`}>{p.host ? '모임장' : '참여자'}</span>
                <span className="people-time">{joinedTime(p.joinedAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ol className="chat-list" aria-label="대화 내용" aria-live="polite" ref={listRef}>
        {messages.map((m) => (
          <Bubble key={m.id} m={m} me={me} onAuthor={(nickname) => push({ name: 'member', nickname, gatheringId: g.id })} />
        ))}
      </ol>

      {/* //추가 웹소켓이 끊겨 있으면 알림 (다시 연결되면 사라지고 빠진 메시지를 채움). 보내기는 REST 로 계속 됨 */}
      {serverId && !online && (
        <p className="chat-date" role="status">
          실시간 연결 중… 새 메시지가 늦게 보일 수 있어요
        </p>
      )}

      <SafeForm className="chat-input" onSubmit={submit}>
        <button type="button" className="icon-button" aria-label="사진·파일 첨부" onClick={() => showToast('첨부 기능은 서버 연결 후 제공돼요.')}>
          <img src={plusBrand} alt="" width={20} height={20} />
        </button>
        <label className="sr-only" htmlFor="chat-text">
          메시지
        </label>
        <input id="chat-text" value={text} maxLength={300} placeholder="메시지를 입력해 주세요" onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="chat-send" aria-label="보내기" disabled={!text.trim()}>
          <img src={send} alt="" width={36} height={36} />
        </button>
      </SafeForm>

      <div className="chat-foot">
        <span>{autosave ? '여행 후 다시 볼 수 있어요' : '수첩에 저장하지 않는 중'}</span>{/* //수정 '수첩 저장 중 · 여행 후에도 다시 읽어요' → '여행 후 다시 볼 수 있어요' */}
        <button type="button" className="link-button" onClick={() => setMenu(true)}>
          신고 / 나가기
        </button>
      </div>
      <p className="footnote">데모: 서버가 없어서 내가 보낸 메시지는 이 브라우저에만 저장되고 다른 참여자에게 전달되지 않아요.</p>

      {menu && (
        <BottomSheet title="대화방 메뉴" onClose={() => setMenu(false)}>
          <div className="sheet-actions sheet-actions-stack">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setMenu(false);
                showToast('신고 기능은 서버 연결 후 제공돼요. 지금은 접수되지 않아요.');
              }}
            >
              신고하기 (연결 필요)
            </button>
            {!g.mine && (
              <button
                type="button"
                className="btn-text btn-text-danger"
                onClick={() => {
                  setMenu(false);
                  setLeaving(true);
                }}
              >
                모임 나가기
              </button>
            )}
          </div>
        </BottomSheet>
      )}

      {leaving && (
        <ConfirmDialog
          title="모임에서 나갈까요?"
          message="대화방에서 나가요. 나중에 다시 참여할 수 있어요."
          confirmLabel="나가기"
          danger
          onCancel={() => setLeaving(false)}
          onConfirm={async () => { // //수정 async: 서버 답을 기다렸다가 나감
            setLeaving(false);
            if (g.serverId) { // //추가 서버 모임이면 서버에서도 나가기 → DELETE /api/together/{번호}/join (인원 -1)
              const r = await leaveTogether(g.serverId);
              if (!r.ok) { // //추가 실패(모임장 · 서버 꺼짐 등)면 나가지 않고 이유만 보여 줌
                showToast(r.message ?? '모임에서 나가지 못했어요.', 'error');
                return;
              }
            }
            world.leave(g.id); // 화면 저장소에서도 참여 기록 지우기 → 상세 화면 버튼이 "모임 대화 들어가기" 로 돌아감
            showToast('모임에서 나왔어요.');
            reset({ name: 'connections' });
          }}
        />
      )}
    </ScreenShell>
  );
}

export function Bubble({ m, me, onAuthor }: { m: ChatMessage; me: string; onAuthor?: (nickname: string) => void }) {
  const mine = m.author === '__me';
  // [채팅 시작] 켤 때 아래 줄의 // 를 지우세요
<<<<<<< HEAD
  // if (m.author === '__notice') return <li className="chat-date">{m.text}</li>; // "OO님이 들어왔어요." 안내는 말풍선 대신 가운데 작은 글씨
=======
  if (m.author === '__notice') return <li className="chat-date">{m.text}</li>; // "OO님이 들어왔어요." 안내는 말풍선 대신 가운데 작은 글씨
>>>>>>> 7128e3ea7431b710e73b2723048336373e5f980a
  // [채팅 끝]
  return (
    <li className={`bubble-row ${mine ? 'is-mine' : ''}`}>
      {!mine && onAuthor ? (
        <button type="button" className="bubble-author bubble-author-link" onClick={() => onAuthor(m.author)} aria-label={`${m.author} 프로필 보기`}>
          {m.author}
          {m.role ? ` · ${m.role}` : ''}
        </button>
      ) : (
        <span className="bubble-author">
          {mine ? me : m.author}
          {m.role ? ` · ${m.role}` : ''}
        </span>
      )}
      <p className="bubble">{m.text}</p>
      <span className="bubble-time">{m.time}</span>
    </li>
  );
}
