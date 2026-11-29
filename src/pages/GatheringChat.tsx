import { SafeForm } from '../components/SafeForm';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { ScreenShell } from '../components/ScreenShell';
import { BellButton, BottomNav, BottomSheet, ConfirmDialog } from '../components/TripParts';
import { chevronUp, plusBrand, send, usersGroup } from '../components/icons'; // chevronUp = 명단 펼침 화살표, usersGroup = 사람 아이콘
import { Avatar } from '../components/WorldParts'; // 동그란 프로필 그림 → 명단 칸마다 (모임 글 보기 "함께하는 사람" 과 같은 부품)
import { useAppState } from '../lib/appState';
import { fromISO, weekday } from '../lib/dates';
import { Route, useNav } from '../lib/navigation';
<<<<<<< HEAD
import { getSessionUser } from '../lib/session'; // 내 회원 번호 → 명단에서 "나" 표시 (원래 [채팅] 주석 안에 있던 줄을 밖으로 꺼냄)
import { fetchTogether, leaveTogether } from '../api/together'; // fetchTogether = 명단을 펼 때 GET /api/together/{번호} 로 최신 참여자 받기. leaveTogether = "모임 나가기" 를 서버에도 알림
// [채팅 시작] 켤 때 아래 줄의 // 를 지우세요 (getSessionUser 는 위에서 이미 가져옴)
// import { fetchChatMessages, sendChatMessage, toChatMessage } from '../api/chat'; // 서버 대화 읽기 · 보내기 · 화면 모양으로 바꾸기 (api/chat.ts)
// [채팅 끝]
=======
>>>>>>> 310fce8c98f6129c0c6e0713a13175008f9671fc
import { ChatMessage, Gathering, useWorld } from '../lib/worldStore';

export function longDate(iso: string): string {
  const d = fromISO(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${weekday(iso)}요일`;
}

export function memberLine(g: Gathering, me: string, includeMe: boolean): string {
  const names = [...g.members.map((m) => m.nickname)];
  if (includeMe) names.splice(g.mine ? 0 : Math.min(2, names.length), 0, me);
  return `${names.join(' · ')} / ${names.length}명`;
}

interface RosterPerson { // 명단 한 칸에 필요한 것만 모은 양식
  key: string; // React 가 칸을 구분하는 이름표 (서버 모임 = 참여 기록 번호)
  nickname: string; // 굵은 글씨로 보일 닉네임
  label: string; // 아래 작은 글씨 (예: "모임장 · 10:25 참여", "나 · 10:40 참여")
  me: boolean; // 나면 true → 눌러도 프로필로 안 감
  host: boolean; // 모임장이면 true → 진한 동그라미
}

function localRoster(g: Gathering, me: string): RosterPerson[] { // 서버가 없는 예시 모임 · 서버 실패 때 쓰는 명단 (화면 메모장에 있는 사람으로 만듦)
  const others = g.members.map((m, i) => ({ key: `m-${i}`, nickname: m.nickname, label: m.role ?? '참여자', me: false, host: m.role === '모임장' })); // 나를 뺀 참여자들 (메모장 순서 그대로)
  const mine = { key: 'me', nickname: me, label: g.mine ? '모임장 · 나' : '나', me: true, host: Boolean(g.mine) }; // 나
  return g.mine ? [mine, ...others] : [...others, mine]; // 내가 만든 모임이면 내가 1번(맨 먼저 들어옴), 아니면 내가 마지막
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
  const [peopleOpen, setPeopleOpen] = useState(false); // 명단을 펼쳤는지 → 화살표 방향 · 명단 보이기
  const [roster, setRoster] = useState<RosterPerson[] | null>(null); // 받아 온 명단. null = 아직 불러오는 중 → "명단을 불러오는 중…"
  const endRef = useRef<HTMLDivElement>(null);
  const joined = g ? world.isJoined(g.id) || g.mine : false;
  const messages = g ? world.messagesOf(g.id) : [];

  useEffect(() => {
    if (!g) reset({ name: 'connections' });
    else if (!joined) replace({ name: 'gathering', id: g.id });
  }, [g, joined, reset, replace]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  if (!g || !joined) return null;
  const me = world.profile.nickname;
  const autosave = world.profile.privacy.autosave;

  const togglePeople = async () => { // "모임 참여자들 볼 수 있어요" 를 누르면
    if (peopleOpen) { // 이미 펼쳐져 있으면
      setPeopleOpen(false); // 접기만 하고 끝
      return;
    }
    setPeopleOpen(true); // 펼치기
    if (!g.serverId) { // 예시 모임(서버 번호 없음)이면
      setRoster(localRoster(g, me)); // 메모장 명단으로 바로
      return;
    }
    setRoster(null); // "불러오는 중…" 보이기 (옛 명단이 잠깐 보이지 않게 지움)
    const r = await fetchTogether(g.serverId); // GET /api/together/{번호} → members 가 들어온 순서(order by tm.id)로 옴
    if (!r.ok) { // 서버가 꺼져 있거나 실패하면
      setRoster(localRoster(g, me)); // 메모장 명단이라도 보여 줌
      showToast(r.message ?? '참여자 명단을 불러오지 못했어요.', 'error');
      return;
    }
    const myId = getSessionUser()?.id ?? null; // 내 회원 번호 → 어느 칸이 나인지
    setRoster( // 서버 참여자 → 명단 칸 모양 (순서는 서버가 준 그대로 = 들어온 순서)
      r.members.map((m) => {
        const isMe = m.memberId === myId; // 이 사람이 나인가
        const host = m.togetherRole === 'host'; // 모임장인가
        const time = m.createdDatetime?.slice(11, 16); // "2026-11-29T10:25:13" → "10:25"
        const role = host ? (isMe ? '모임장 · 나' : '모임장') : isMe ? '나' : ''; // 역할 글자 (일반 참여자는 비움)
        return {
          key: String(m.id), // 참여 기록 번호 → 겹치지 않는 이름표
          nickname: isMe ? me : m.memberAlias, // 나는 프로필 설정을 따름 (닉네임 비공개면 '여행자')
          label: [role, time ? `${time} 참여` : ''].filter(Boolean).join(' · ') || '참여자', // 빈 것은 빼고 " · " 로 이음
          me: isMe,
          host,
        };
      }),
    );
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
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
      <section className="chat-info">
        <strong>
          {g.date.slice(5).replace('-', '.')} {g.start}–{g.end} · {g.place}
        </strong>
        <span>
          {g.meetNote} · {world.memberCount(g)} / {g.maxPeople}명 참여
        </span>
      </section>

      {/* "대화는 수첩에 저장돼요" 스위치 → 참여자 명단 (수첩 자동 저장은 설정 화면에 그대로 있음) */}
      <section className={`roster ${peopleOpen ? 'is-open' : ''}`}>
        <button type="button" className="roster-toggle" aria-expanded={peopleOpen} aria-controls="roster-list" onClick={() => void togglePeople()}>
          <img src={usersGroup} alt="" width={20} height={20} /> {/* 사람 아이콘 (책 아이콘 자리) */}
          <span>모임 참여자들 볼 수 있어요</span>
          <small>{world.memberCount(g)}명</small> {/* 지금 인원 → 펴기 전에도 몇 명인지 보임 */}
          <img className="roster-chevron" src={chevronUp} alt="" width={16} height={16} /> {/* 접힘 ⌄ / 펼침 ⌃ (CSS 로 돌림) */}
        </button>
        {peopleOpen && !roster && <p className="roster-note">명단을 불러오는 중…</p>} {/* 서버 답을 기다리는 동안 */}
        {peopleOpen && roster && ( // 받았으면 명단
          <ol id="roster-list" className="roster-grid" aria-label="참여자 명단 · 들어온 순서"> {/* CSS grid 로 두 칸씩: O O / O O */}
            {roster.map((p) => {
              const inner = ( // 칸 안의 모양 (동그라미 + 닉네임 + 작은 글씨)
                <>
                  <Avatar nickname={p.nickname} size={32} solid={p.host} /> {/* 모임장은 진한 동그라미 */}
                  <span>
                    <strong>{p.nickname}</strong>
                    <small>{p.label}</small>
                  </span>
                </>
              );
              return (
                <li key={p.key}>
                  {p.me ? ( // 나는 그냥 칸
                    <div className="roster-person">{inner}</div>
                  ) : ( // 다른 사람은 버튼 → 누르면 프로필 (말풍선 이름을 누를 때와 같은 이동)
                    <button type="button" className="roster-person" onClick={() => push({ name: 'member', nickname: p.nickname, gatheringId: g.id })} aria-label={`${p.nickname} 프로필 보기`}>
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <p className="chat-date">{longDate(g.date)} · 현지 시간</p>

      <ol className="chat-list" aria-label="대화 내용" aria-live="polite">
        {messages.map((m) => (
          <Bubble key={m.id} m={m} me={me} onAuthor={(nickname) => push({ name: 'member', nickname, gatheringId: g.id })} />
        ))}
      </ol>
      <div ref={endRef} />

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
        <span>{autosave ? '수첩 저장 중 · 여행 후에도 다시 읽어요' : '수첩에 저장하지 않는 중'}</span>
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
<<<<<<< HEAD
          onConfirm={async () => { // async: 서버 답을 기다렸다가 나감
            setLeaving(false);
            if (g.serverId) { // 서버 모임이면 서버에서도 나가기 → DELETE /api/together/{번호}/join (인원 -1)
              const r = await leaveTogether(g.serverId);
              if (!r.ok) { // 실패(모임장 · 서버 꺼짐 등)면 나가지 않고 이유만 보여 줌
                showToast(r.message ?? '모임에서 나가지 못했어요.', 'error');
                return;
              }
            }
            world.leave(g.id); // 화면 저장소에서도 참여 기록 지우기 → 상세 화면 버튼이 "모임 대화 들어가기" 로 돌아감
=======
          onConfirm={() => {
            world.leave(g.id);
            setLeaving(false);
>>>>>>> 310fce8c98f6129c0c6e0713a13175008f9671fc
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
