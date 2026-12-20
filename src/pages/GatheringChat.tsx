import { logError, RETRY_MESSAGE, userMessage } from '../api/error';
import { SafeForm } from '../components/SafeForm';
import { ChangeEvent, FormEvent, PointerEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react'; // //수정 useCallback 추가 (메시지 합치기 함수를 한 번만 만듦) · PointerEvent, ReactNode: 메세지 수정용
import { ScreenShell } from '../components/ScreenShell';
import { BellButton, BottomNav, BottomSheet, ConfirmDialog } from '../components/TripParts';
import { chevronRight, menuLines, plusBrand, search, send } from '../components/icons'; // //수정 bookOpen, check → users, chevronRight (참여자 버튼 아이콘)
import { Avatar } from '../components/WorldParts'; // //추가 참여자 프로필 동그라미 (사진 없으면 닉네임 첫 글자)
import { useAppState } from '../lib/appState';
import { fromISO, weekday } from '../lib/dates';
import { Route, useNav } from '../lib/navigation';
import { fetchTogether, leaveTogether, toGathering } from '../api/together'; // //수정 fetchTogether · toGathering 추가 (참여자 창을 열 때 명단 새로 받기) // //추가 대화방 메뉴의 "모임 나가기" 를 서버에도 알림 → 인원 -1 (전에는 화면 메모리에서만 나갔음)
// [채팅 시작] 켤 때 아래 2줄의 // 를 지우세요
import { editChatMessage, fetchChatMessages, sendChatMessage, sendChatPhoto, ServerChatMessage, toChatMessage } from '../api/chat'; // 채팅 사진 추가: sendChatPhoto · // 서버 대화 읽기 · 보내기(연결 끊겼을 때) · 화면 모양으로 바꾸기 (api/chat.ts) · editChatMessage: 메세지 수정
import { isChatConnected, onChatConnection, onChatEvent, sendChat } from '../lib/chatSocket'; // //추가 웹소켓: 연결 상태 · 소식 받기 · 보내기
import { shrinkPhoto } from '../api/notes'; // 채팅 사진 추가
import { getSessionUser } from '../lib/session'; // 내 회원 번호 → 내가 보낸 말(오른쪽 말풍선)인지 구분
// [채팅 끝]
import { ChatMessage, Gathering, useWorld } from '../lib/worldStore';

const LONG_PRESS_MS = 500; // 메세지 수정: 0.5초 이상 누르면 "내용 수정" 메뉴
const PRESS_MOVE_PX = 10; // 누르는 중 10px 넘게 움직이면(스크롤) 취소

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
  // 메세지 수정
  const inputRef = useRef<HTMLInputElement>(null); // 수정 시작 시 입력칸에 커서
  const [menuFor, setMenuFor] = useState<string | null>(null); // "내용 수정" 메뉴가 열린 말풍선 번호
  const [editing, setEditing] = useState<ChatMessage | null>(null); // 수정 중인 메세지 (null 이면 보통 보내기)
  const [saving, setSaving] = useState(false); // 수정 저장 중 (중복 저장 방지)
  const draftRef = useRef(''); // 수정 전에 입력칸에 쓰던 글 (수정 끝나면 되돌림)
  const photoRef = useRef<HTMLInputElement>(null); // 채팅 사진 추가: 숨긴 사진 고르기 칸
  const [viewing, setViewing] = useState<string | null>(null); // 채팅 사진 추가: 크게 보는 사진
  const joined = g ? world.isJoined(g.id) || g.mine : false;
  // [채팅 시작] //수정 3초 폴링 → 웹소켓(STOMP) 실시간. 처음 열 때 · 다시 연결됐을 때만 REST 로 지난 대화를 받음
  const [serverMessages, setServerMessages] = useState<ChatMessage[]>([]); // 서버에서 받은 대화 (내가 들어온 시각 이후의 것만 옴)
  const [pending, setPending] = useState<ChatMessage[]>([]); // //추가 "전송 중" 임시 말풍선 (서버가 MESSAGE 를 돌려주면 진짜로 바뀜)
  const [online, setOnline] = useState(isChatConnected()); // //추가 웹소켓 연결 상태 → 끊기면 입력칸 위에 "연결 중…"
  const lastId = useRef(0); // 마지막으로 받은 메시지 번호 → 다시 연결됐을 때 이 번호 뒤의 것만 받음 (?after=)
  const pendingRef = useRef<ChatMessage[]>([]); // //추가 연결이 끊겼을 때 · 실패했을 때 임시 말풍선 글 확인용
  const myId = getSessionUser()?.id ?? null; // 내 회원 번호 → toChatMessage 에서 '__me' 구분
  const serverId = g?.serverId; // 서버 모임 번호 (예시 모임이면 undefined → 서버 호출 안 함)
  const { putServerGathering, updateProfile } = world;
  const profileRef = useRef(world.profile); // 내 프로필 최신값 (참여자 명단과 비교용)
  useEffect(() => {
    profileRef.current = world.profile;
  }, [world.profile]);

  // 참여자 명단 새로 받기 → 바뀐 닉네임 · 프로필 사진 바로 반영 (내 프로필도 서버 값으로 맞춤)
  const refreshPeople = useCallback(() => {
    if (!serverId) return;
    void fetchTogether(serverId).then((r) => {
      if (!r.ok) return;
      putServerGathering(toGathering(r.together, myId, r.members), r.members.some((m) => m.memberId === myId));
      const mine = r.members.find((m) => m.memberId === myId);
      const avatar = mine?.avatarUrl ?? 'initial';
      if (mine && (mine.memberAlias !== profileRef.current.nickname || avatar !== profileRef.current.avatar)) {
        updateProfile({ nickname: mine.memberAlias, avatar }); // 다른 기기에서 바꾼 내 프로필
      }
    });
  }, [serverId, myId, putServerGathering, updateProfile]);

  // 대화방에 들어올 때 · 참여자 창을 열 때 명단 새로 받기, 창이 열려 있는 동안은 3초마다
  useEffect(() => {
    refreshPeople();
    if (!people) return;
    const timer = window.setInterval(refreshPeople, 3000);
    return () => window.clearInterval(timer);
  }, [people, refreshPeople]);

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

  // 메세지 수정 시 기존 메세지 덮어쓰기 후 수정 메세지 나옴 (같은 번호 말풍선만 교체)
  const applyEdit = useCallback(
    (edited: ServerChatMessage) => {
      const next = toChatMessage(edited, myId);
      setServerMessages((prev) => (prev.some((m) => m.id === next.id) ? prev.map((m) => (m.id === next.id ? next : m)) : prev));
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
      if (event.type === 'EDIT' && event.chatMessage) applyEdit(event.chatMessage); // 메세지 수정 → 바로 반영
      if (event.type === 'STATUS') refreshPeople(); // 모임 마감 채팅 막기: 모임장이 끝냈거나 시간이 지남 → 모임 정보 새로 받기 (ended 면 입력칸 잠김)
      if (event.type === 'ERROR') { // 내가 보낸 게 실패 (끝난 모임 · 300자 초과 …)
        const failed = pendingRef.current.find((m) => m.id === event.tempId); // 실패한 말풍선의 글
        if (failed) setText((t) => t || failed.text); // 입력칸이 비어 있으면 글을 되돌려 줌 → 다시 보내기 쉽게
        logError('메시지 보내기', { reason: event.reason, message: event.error }); // 자세한 내용은 console 에만
        showToast(userMessage(event.reason, event.error), 'error'); // 끝난 모임 · 300자 초과 같은 안내만 서버 문구 그대로
        if (event.reason === 'ended') refreshPeople(); // 모임 마감 채팅 막기: 화면이 끝난 걸 몰랐으면 지금 맞춤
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
        logError('채팅', '메시지를 보내는 중에 웹소켓 연결이 끊김');
        showToast(RETRY_MESSAGE, 'error');
      }
    });

    return () => { // 화면을 나가면 소식 받기 멈춤 (연결 자체는 앱 전체가 계속 씀)
      stop = true;
      offEvent();
      offConnection();
    };
  }, [serverId, joined, mergeMessages, applyEdit, showToast, refreshPeople]); // 모임 마감 채팅 막기: refreshPeople 추가
  const messages = serverId ? [...serverMessages, ...pending] : g ? world.messagesOf(g.id) : []; // //수정 서버 모임 = 서버 대화 + 전송 중 말풍선, 예시 모임 = 기존 메모리 대화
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
  const ended = g.status === 'ended'; // 모임 마감 채팅 막기: 끝난 모임이면 모임장 · 참여자 모두 입력 불가
  // //추가 참여자 창 목록: 나 + 다른 참여자, 모임장이 맨 앞
  const participants = [
    { key: 'me', memberId: undefined as number | undefined, nickname: me, avatar: world.profile.avatar, host: !!g.mine, joinedAt: g.myJoinedAt },
    // //수정 memberId 추가 → 누르면 회원 번호로 프로필 열기. key 도 순서 대신 회원 번호로 (예시 모임은 번호가 없어 순서)
    ...g.members.map((m, i) => ({ key: m.memberId != null ? `id${m.memberId}` : `m${i}`, memberId: m.memberId, nickname: m.nickname, avatar: m.avatar ?? 'initial', host: m.role === '모임장', joinedAt: m.joinedAt })), // //수정 상대가 올린 프로필 사진 (없으면 첫 글자)
  ].sort((a, b) => Number(b.host) - Number(a.host));

  // 메세지 수정 시작: 입력칸에 원래 내용
  const startEdit = (m: ChatMessage) => {
    setMenuFor(null);
    if (!editing) draftRef.current = text;
    setEditing(m);
    setText(m.text);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };
  // 메세지 수정 끝 (완료 · 취소)
  const stopEdit = () => {
    setEditing(null);
    setText(draftRef.current);
    draftRef.current = '';
  };

  // 채팅 사진 추가: 사진 한 장 골라 보내기 (줄인 뒤 전송 중 말풍선 → 서버 응답으로 교체)
  const sendPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // 같은 사진을 다시 골라도 되게
    if (!file || !g?.serverId || ended) return;
    if (!file.type.startsWith('image/')) {
      showToast('사진 파일만 보낼 수 있어요.', 'error');
      return;
    }
    let photo: Blob;
    try {
      photo = await shrinkPhoto(file); // 긴 변 1600px jpg → 서버 5MB 제한 안으로
    } catch {
      showToast('사진을 읽지 못했어요. 다른 사진을 골라 주세요.', 'error');
      return;
    }
    const tempId = `p-${Date.now()}`;
    const preview = URL.createObjectURL(photo);
    setPending((prev) => [...prev, { id: tempId, author: '__me', text: '사진', image: preview, time: '전송 중' }]);
    const r = await sendChatPhoto(g.serverId, photo);
    setPending((prev) => prev.filter((m) => m.id !== tempId));
    URL.revokeObjectURL(preview);
    if (r.ok) mergeMessages([r.message]); // 웹소켓으로 또 와도 같은 번호라 한 번만
    else showToast(r.message ?? '사진을 보내지 못했어요.', 'error');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ended) return; // 모임 마감 채팅 막기: 끝난 모임은 보내기 · 수정 안 함
    const v = text.trim();
    if (!v) return;
    // 메세지 수정 중이면 새로 보내지 않고 수정 저장
    if (editing && g.serverId) {
      if (v === editing.text) { // 바뀐 게 없으면 저장 안 함
        stopEdit();
        return;
      }
      if (saving) return;
      setSaving(true);
      void editChatMessage(g.serverId, Number(editing.id), v).then((r) => {
        setSaving(false);
        if (!r.ok) { // 실패하면 수정 상태 유지
          showToast(r.message ?? RETRY_MESSAGE, 'error');
          return;
        }
        applyEdit(r.message); // 기존 메세지 덮어쓰기 후 수정 메세지 나옴
        stopEdit();
      });
      return;
    }
    // [채팅 시작] 켤 때 아래 줄들의 // 를 지우세요
    if (g.serverId) { // 서버 모임이면 서버에 저장
      const tempId = `t-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; // //추가 임시 말풍선 번호 → 서버가 같은 번호를 돌려주면 짝 맞춤
      if (sendChat(g.serverId, v, tempId)) { // //수정 웹소켓으로 보냄 → ChatStompController → 참여자 전원에게 0초 배달
        setPending((prev) => [...prev, { id: tempId, author: '__me', text: v, time: '전송 중' }]); // 서버 답이 올 때까지 "전송 중"
      } else { // 연결이 끊겨 있으면 REST 로 대신 (예전 방식)
        void sendChatMessage(g.serverId, v).then((r) => { // POST /api/together/{번호}/chat/messages → 저장 + 다른 참여자에게도 웹소켓 배달
          if (r.ok) mergeMessages([r.message]); // //수정 다시 읽기(tick) 대신 받은 메시지를 바로 붙임
          else showToast(r.message ?? RETRY_MESSAGE, 'error'); // 끝난 모임 · 300자 초과 등은 서버 문구 그대로
        });
      }
      setText(''); // 입력칸 비우기
      return; // 아래 메모리 저장(예시 모임용)은 하지 않음
    }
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
      trailing={
        <>
          {/* 대화방 메뉴 (신고 / 나가기) → 알림 아이콘 왼쪽 */}
          <button type="button" className="nav-more" aria-label="대화방 메뉴" aria-haspopup="dialog" onClick={() => setMenu(true)}>
            <img src={menuLines} alt="" width={21} height={21} />
          </button>
          <BellButton placement="center" />{/* 알림 창 화면 가운데 */}
        </>
      }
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
          setPeople(true); // 열리면 위 useEffect 가 명단을 새로 받음
        }}
      >
        <img src={search} alt="" width={20} height={20} />{/* 돋보기 아이콘 */}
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
                {/* //수정 다른 참여자는 눌러서 회원 프로필로 (회원 번호가 있으면 번호로, 예시 모임은 닉네임으로) */}
                {p.key === 'me' ? (
                  <div className="people-head">
                    <Avatar nickname={p.nickname} avatar={p.avatar} size={28} />
                    <strong>{p.nickname} (나)</strong>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="people-head people-head-link"
                    onClick={() => {
                      setPeople(false);
                      push({ name: 'member', memberId: p.memberId, nickname: p.nickname, gatheringId: g.id });
                    }}
                    aria-label={`${p.nickname} 프로필 보기`}
                  >
                    <Avatar nickname={p.nickname} avatar={p.avatar} size={28} />
                    <strong>{p.nickname}</strong>
                  </button>
                )}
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
          // //수정 닉네임 → 회원 번호(memberId)로 프로필 열기 (예시 대화는 번호가 없어 닉네임으로)
          <Bubble
            key={m.id}
            m={m}
            me={me}
            onAuthor={(a) => push({ name: 'member', memberId: a.memberId, nickname: a.author, gatheringId: g.id })}
            // 메세지 수정: 서버에 저장된 내 메세지만 길게 누르기 가능 (전송 중 · 입장 안내 · 끝난 모임 제외)
            onLongPress={serverId && g.status !== 'ended' && m.author === '__me' && !m.image && /^\d+$/.test(m.id) ? (x) => setMenuFor(x.id) : undefined} // 채팅 사진 추가: 사진은 수정 메뉴 없음
            onPhoto={setViewing} // 채팅 사진 추가: 누르면 크게 보기
            menu={
              menuFor === m.id ? (
                <>
                  <div className="bubble-menu-backdrop" onClick={() => setMenuFor(null)} />{/* 바깥 누르면 닫기 */}
                  <div className="bubble-menu" role="menu" aria-label="내 메시지 메뉴">
                    <button type="button" role="menuitem" autoFocus onClick={() => startEdit(m)} onKeyDown={(e) => e.key === 'Escape' && setMenuFor(null)}>
                      내용 수정
                    </button>
                  </div>
                </>
              ) : null
            }
          />
        ))}
      </ol>

      {/* //추가 웹소켓이 끊겨 있으면 알림 (다시 연결되면 사라지고 빠진 메시지를 채움). 보내기는 REST 로 계속 됨 */}
      {serverId && !online && (
        <p className="chat-date" role="status">
          실시간 연결 중… 새 메시지가 늦게 보일 수 있어요
        </p>
      )}

      {/* 메세지 수정 중 안내 (× = 취소) */}
      {editing && !ended && ( // 모임 마감 채팅 막기: 끝나면 수정 중 줄도 숨김
        <div className="chat-editing" role="status">
          <span>메시지 수정 중</span>
          <button type="button" aria-label="수정 취소" onClick={stopEdit}>
            ×
          </button>
        </div>
      )}

      {/* 모임 마감 채팅 막기: 끝난 모임 안내 (입력칸 바로 위) */}
      {ended && (
        <p className="chat-closed" role="status">
          모임이 마감 되었습니다. 채팅이 불가 합니다.
        </p>
      )}

      <SafeForm className="chat-input" onSubmit={submit}>
        {/* 채팅 사진 추가: 안내만 띄우던 버튼 → 사진 고르기 */}
        <button type="button" className="icon-button" aria-label="사진 보내기" disabled={!!editing || ended} onClick={() => (serverId ? photoRef.current?.click() : showToast('사진은 서버 모임에서만 보낼 수 있어요.'))}>
          <img src={plusBrand} alt="" width={20} height={20} />
        </button>
        <input ref={photoRef} type="file" accept="image/*" hidden onChange={(e) => void sendPhoto(e)} />{/* 채팅 사진 추가: 한 번에 1장 */}
        <label className="sr-only" htmlFor="chat-text">
          메시지
        </label>
        <input id="chat-text" ref={inputRef} value={ended ? '' : text} maxLength={300} placeholder={ended ? '채팅이 불가 합니다' : '메시지를 입력해 주세요'} disabled={ended} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && editing && stopEdit()} />{/* Esc = 수정 취소 · 모임 마감 채팅 막기: 끝나면 입력칸 잠금 */}
        <button type="submit" className="chat-send" aria-label={editing ? '수정 완료' : '보내기'} disabled={ended || !text.trim() || saving}>{/* 수정 중이면 "수정 완료" */}
          <img src={send} alt="" width={36} height={36} />
        </button>
      </SafeForm>

      {menu && (
        <BottomSheet title="대화방 메뉴" placement="center" onClose={() => setMenu(false)}>{/* 화면 가운데 */}
          <div className="sheet-actions sheet-actions-stack">
            {/* 모임 나가기 (모임장은 나갈 수 없음) */}
            <button
              type="button"
              className="btn-secondary"
              disabled={!!g.mine}
              onClick={() => {
                setMenu(false);
                setLeaving(true);
              }}
            >
              모임 나가기
            </button>
            {g.mine && <p className="footnote">모임장은 나갈 수 없어요. 모임을 '완료'로 바꿔 주세요.</p>}
          </div>
        </BottomSheet>
      )}

      {leaving && (
        <ConfirmDialog
          title="모임에서 나갈까요?"
          message="대화방에서 나가요. 나중에 다시 참여할 수 있어요."
          confirmLabel="나가기"
          danger
          placement="center" // 대화방 메뉴와 같은 가운데 위치
          onCancel={() => setLeaving(false)}
          onConfirm={async () => { // //수정 async: 서버 답을 기다렸다가 나감
            setLeaving(false);
            if (g.serverId) { // //추가 서버 모임이면 서버에서도 나가기 → DELETE /api/together/{번호}/join (인원 -1)
              const r = await leaveTogether(g.serverId);
              if (!r.ok) { // //추가 실패(모임장 · 서버 꺼짐 등)면 나가지 않고 이유만 보여 줌
                showToast(r.message ?? RETRY_MESSAGE, 'error');
                return;
              }
            }
            world.leave(g.id); // 화면 저장소에서도 참여 기록 지우기 → 상세 화면 버튼이 "모임 대화 들어가기" 로 돌아감
            showToast('모임에서 나왔어요.');
            reset({ name: 'connections' });
          }}
        />
      )}

      {/* 채팅 사진 추가: 사진 크게 보기 (수첩 사진 보기와 같은 모양) */}
      {viewing && (
        <div className="memory-viewer" role="dialog" aria-modal="true" aria-label="채팅 사진" onClick={() => setViewing(null)}>
          <img src={viewing} alt="" onClick={(e) => e.stopPropagation()} />
          <div className="memory-viewer-actions" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="btn-small" onClick={() => setViewing(null)}>
              닫기
            </button>
          </div>
        </div>
      )}
    </ScreenShell>
  );
}

// //수정 onAuthor 에 닉네임 대신 메시지 전체를 넘김 → 부르는 쪽이 m.memberId(회원 번호)로 프로필을 열 수 있음
// onLongPress · menu: 메세지 수정 (수첩 화면에서는 안 씀)
export function Bubble({ m, me, onAuthor, onLongPress, menu, onPhoto }: { m: ChatMessage; me: string; onAuthor?: (m: ChatMessage) => void; onLongPress?: (m: ChatMessage) => void; menu?: ReactNode; onPhoto?: (url: string) => void }) { // 채팅 사진 추가: onPhoto
  const mine = m.author === '__me';
  // 메세지 수정: 0.5초 이상 누르면 메뉴 (일찍 떼거나 움직이면 취소)
  const timer = useRef<number | null>(null);
  const startAt = useRef({ x: 0, y: 0 });
  const cancelPress = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => cancelPress, []);
  const press = onLongPress
    ? {
        onPointerDown: (e: PointerEvent) => {
          startAt.current = { x: e.clientX, y: e.clientY };
          cancelPress();
          timer.current = window.setTimeout(() => {
            timer.current = null;
            onLongPress(m);
          }, LONG_PRESS_MS);
        },
        onPointerMove: (e: PointerEvent) => {
          if (Math.hypot(e.clientX - startAt.current.x, e.clientY - startAt.current.y) > PRESS_MOVE_PX) cancelPress();
        },
        onPointerUp: cancelPress,
        onPointerLeave: cancelPress,
        onPointerCancel: cancelPress,
        onContextMenu: (e: { preventDefault: () => void }) => { // 브라우저 기본 메뉴 대신 수정 메뉴 (PC 오른쪽 클릭)
          e.preventDefault();
          cancelPress();
          onLongPress(m);
        },
      }
    : {};
  // [채팅 시작] 켤 때 아래 줄의 // 를 지우세요
  if (m.author === '__notice') return <li className="chat-date">{m.text}</li>; // "OO님이 들어왔어요." 안내는 말풍선 대신 가운데 작은 글씨
  // [채팅 끝]
  return (
    <li className={`bubble-row ${mine ? 'is-mine' : ''}`}>
      {!mine && onAuthor ? (
        <button type="button" className="bubble-author bubble-author-link" onClick={() => onAuthor(m)} aria-label={`${m.author} 프로필 보기`}>
          {m.author}
          {m.role ? ` · ${m.role}` : ''}
        </button>
      ) : (
        <span className="bubble-author">
          {mine ? me : m.author}
          {m.role ? ` · ${m.role}` : ''}
        </span>
      )}
      {m.image ? ( // 채팅 사진 추가: 사진 메세지는 글 대신 사진
        <button type="button" className="bubble-photo" onClick={() => onPhoto?.(m.image as string)} disabled={!onPhoto} aria-label="사진 크게 보기">
          <img src={m.image} alt="보낸 사진" loading="lazy" />
        </button>
      ) : (
      <p
        className={`bubble ${onLongPress ? 'is-pressable' : ''}`}
        {...press}
        tabIndex={onLongPress ? 0 : undefined}
        onKeyDown={onLongPress ? (e) => e.key === 'Enter' && onLongPress(m) : undefined}
        aria-label={onLongPress ? `내 메시지: ${m.text}${m.edited ? ' (수정)' : ''}. 길게 누르면 수정할 수 있어요` : undefined}
      >
        {m.text}
        {m.edited && <span className="bubble-edited"> (수정)</span>}{/* 수정된 메세지 표시 */}
      </p>
      )}
      {menu}{/* "내용 수정" 메뉴 */}
      <span className="bubble-time">{m.time}</span>
    </li>
  );
}
