import { RETRY_MESSAGE } from '../api/error';
import { SafeForm } from '../components/SafeForm';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { TypedText } from '../components/TypedText';
import { BottomSheet, ConfirmDialog } from '../components/TripParts';
import { send, sparkles } from '../components/icons';
import { askAssistant, AssistantLink } from '../api/assistant';
import { fetchTogether, SERVER_PREFIX, toGathering } from '../api/together';
import { answer, ASK_TRIP, QUICK_QUESTIONS } from '../lib/assistant';
import { formatShort, todayISO } from '../lib/dates';
import { useAppState } from '../lib/appState';
import { Route, useNav } from '../lib/navigation';
import { newId, Trip, tripTitle, useTrips } from '../lib/tripStore';
import { getSessionUser } from '../lib/session';
import { AssistantAction, AssistantMessage, useWorld } from '../lib/worldStore';

function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** '경주 여행 12.25–12.26' */
function tripLabel(t: Trip) {
  return `${tripTitle(t)} ${formatShort(t.startDate as string)}–${formatShort(t.endDate as string)}`;
}

/** 버튼에 넣을 제목 (길면 자른다) */
function short(title: string | null) {
  const t = title?.trim() || '여행';
  return t.length > 14 ? `${t.slice(0, 14)}…` : t;
}

/** AI 가 고른 화면 → 버튼. 근처 추천은 기준 여행이 있어야 열 수 있다 */
function linkAction(link: AssistantLink, trip: Trip | undefined): AssistantAction[] {
  if (link === 'gatheringNew') return [{ label: '모임 만들기', route: { name: 'gatheringNew' } }];
  if (link === 'schedules') return [{ label: '나의 일정', route: { name: 'schedules' } }];
  if (link === 'privacy') return [{ label: '공개 범위 설정', route: { name: 'settings', section: 'privacy' } }];
  if (link === 'notebooks') return [{ label: '수첩 모아보기', route: { name: 'notebooks' } }];
  if (link === 'posts') return [{ label: '자유게시판', route: { name: 'posts' } }];
  if (link === 'friends') return [{ label: '친구 목록', route: { name: 'friends' } }];
  if (link === 'profileEdit') return [{ label: '프로필 고치기', route: { name: 'profileEdit' } }];
  return trip?.startDate ? [{ label: '근처 추천 보기', route: { name: 'nearby', tripId: trip.id, day: trip.startDate } }] : [];
}

/**
 * Mobile 16 지도 왼쪽 아래 ✦ 버튼 → "여백 도우미" 대화창
 * Figma에는 버튼만 있고 대화창 디자인이 없어, 기존 바텀 시트·말풍선 스타일로 만들었습니다.
 * 답은 서버의 AI가 만들고(api/assistant.ts), AI를 쓸 수 없으면 정해진 답(lib/assistant.ts)을 보여 줍니다.
 * 여행이 여러 개라 기준을 알 수 없으면 어느 여행인지 골라 달라고 되묻습니다.
 */
export function Chatbot({ onClose }: { onClose: () => void }) {
  const { push } = useNav();
  const { showToast } = useAppState();
  const world = useWorld();
  const { trips, draft } = useTrips();
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  /** 지금 타이핑되듯 나오는 답 (대화창을 다시 열면 이미 나온 답은 그대로 보여 준다) */
  const [typedId, setTypedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const log = world.assistantLog;
  const nickname = world.profile.nickname;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [log.length, typing, typedId]);

  useEffect(
    () => {
      alive.current = true;
      return () => {
        alive.current = false;
      };
    },
    [],
  );

  // 기준으로 고를 수 있는 여행 = 아직 끝나지 않은, 서버에 저장된 내 여행 (작성 중인 여행도 포함, 서버와 같은 기준)
  const today = todayISO();
  const choices = [...trips, ...(draft ? [draft] : [])]
    .filter((t) => t.serverId != null && t.startDate && t.endDate && t.endDate >= today)
    .sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''));
  const chosen = choices.find((t) => t.serverId === world.assistantTripId);

  const say = (m: Omit<AssistantMessage, 'id' | 'time' | 'from'>) => {
    const id = newId('ai');
    setTypedId(id);
    world.addAssistant([{ id, from: 'bot', time: nowTime(), ...m }]);
  };

  /** 글이 길어지면 따라 내려간다. 회원이 위로 올려 읽는 중이면 그대로 둔다 */
  const follow = () => {
    const end = endRef.current;
    let box = end?.parentElement ?? null;
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    if (end && box && end.getBoundingClientRect().top - box.getBoundingClientRect().bottom < 60) end.scrollIntoView({ block: 'end' });
  };
  const tripChoice = (question: string | null) => ({
    question,
    trips: choices.map((t) => ({ tripId: t.serverId as number, label: tripLabel(t) })),
  });

  /** tripId: 기준 여행. shown: 내 말풍선에 보일 글 (여행을 고른 뒤 앞 질문을 다시 보낼 때는 여행 이름) */
  const ask = async (question: string, tripId = chosen?.serverId ?? null, shown = question) => {
    const q = question.trim();
    if (!q || typing) return;
    const history = log.slice(-6).map((m) => ({ role: m.from === 'me' ? ('user' as const) : ('assistant' as const), text: m.text }));
    world.addAssistant([{ id: newId('ai'), from: 'me', text: shown.trim(), time: nowTime() }]);
    setText('');
    setTypedId(null); // 앞의 답이 나오는 중이면 바로 다 보여 준다
    setTyping(true);
    const r = await askAssistant({ question: q, tripId, history });
    if (alive.current) setTyping(false);

    if (r.ok && r.answer.aiUsed && r.answer.text) {
      const a = r.answer;
      if (a.trips.length > 0) {
        say({
          text: a.text ?? ASK_TRIP,
          tripChoice: {
            question: q,
            trips: a.trips.map((t) => ({ tripId: t.tripId, label: `${t.title || '여행'} ${formatShort(t.startDate)}–${formatShort(t.endDate)}` })),
          },
        });
        return;
      }
      const base = choices.find((t) => t.serverId === tripId) ?? (choices.length === 1 ? choices[0] : undefined);
      const actions: AssistantAction[] = [
        ...a.gatherings.map((g) => ({ label: `${short(g.title)} 보기`, route: { name: 'gathering', id: `${SERVER_PREFIX}${g.togetherId}` } })),
        ...a.notes.map((n) => ({ label: `${short(n.title)} 수첩`, route: { name: 'notebook', tripId: `trip_${n.tripId}` } })),
        ...a.posts.map((p) => ({ label: `글 · ${short(p.title)}`, route: { name: 'post', id: p.postId } })),
        ...a.links.flatMap((l) => linkAction(l, base)),
      ];
      say({ text: a.text ?? '', actions });
      return;
    }

    if (!r.ok && r.reason === 'trip_not_found') {
      world.setAssistantTrip(null);
      say({ text: r.message ?? ASK_TRIP, tripChoice: choices.length > 0 ? tripChoice(q) : undefined });
      return;
    }

    // AI 를 쓸 수 없으면 정해진 답
    const trip = choices.find((t) => t.serverId === tripId) ?? (choices.length === 1 ? choices[0] : undefined);
    const reply = answer(q, {
      gatherings: world.gatherings,
      isJoined: world.isJoined,
      memberCount: world.memberCount,
      trip,
      tripUnclear: !trip && choices.length > 1,
      nickname,
    });
    const limit = !r.ok && r.reason === 'daily_limit' ? `${r.message}\n정해진 답으로 알려 드릴게요.\n\n` : '';
    say({ text: limit + reply.text, actions: reply.actions, basic: true, tripChoice: reply.needTrip ? tripChoice(q) : undefined });
  };

  /** 여행을 고르면 기억해 두고, 앞에서 한 질문이 있으면 이어서 답한다 */
  const chooseTrip = (tripId: number, label: string, question: string | null) => {
    if (typing) return;
    world.setAssistantTrip(tripId);
    if (question) {
      void ask(question, tripId, label);
      return;
    }
    world.addAssistant([{ id: newId('ai'), from: 'me', text: label, time: nowTime() }]);
    say({ text: '좋아요. 이제 이 여행을 기준으로 답할게요.' });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(text);
  };

  const go = async (route: Route) => {
    // 지도에서 아직 받지 않은 모임이면 먼저 받아 둔다 (저장소에 없으면 상세 화면이 열리지 않는다)
    if (route.name === 'gathering' && !world.getGathering(route.id)) {
      const myId = getSessionUser()?.id ?? null;
      const r = await fetchTogether(Number(route.id.slice(SERVER_PREFIX.length)));
      if (!alive.current) return;
      if (!r.ok) {
        showToast(RETRY_MESSAGE);
        return;
      }
      world.putServerGathering(toGathering(r.together, myId, r.members), r.members.some((m) => m.memberId === myId));
    }
    onClose();
    push(route);
  };

  return (
    <BottomSheet
      title="여백 도우미"
      onClose={onClose}
      footer={
        <SafeForm className="chat-input assistant-input" onSubmit={submit}>
          <label className="sr-only" htmlFor="assistant-text">
            도우미에게 질문
          </label>
          <input
            id="assistant-text"
            value={text}
            maxLength={200}
            placeholder="예) 오늘 저녁 같이 먹을 모임 있어?"
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="chat-send" aria-label="질문 보내기" disabled={!text.trim() || typing}>
            <img src={send} alt="" width={36} height={36} />
          </button>
        </SafeForm>
      }
    >
      <p className="assistant-notice">
        <img src={sparkles} alt="" width={16} height={16} />
        <span>
          <strong>AI 도우미 · 답이 틀릴 수 있어요</strong>
          질문과, 답하는 데 필요한 내 정보(일정·수첩 글·취향·받은 초대)와 모임·게시글을 Google AI에 보내요. 연락처 같은 개인정보는 적지 마세요.
        </span>
      </p>

      {choices.length > 1 && chosen && (
        <p className="assistant-trip">
          <span>
            기준 여행 <strong>{tripLabel(chosen)}</strong>
          </span>
          <button type="button" className="link-button" disabled={typing} onClick={() => say({ text: ASK_TRIP, tripChoice: tripChoice(null) })}>
            바꾸기
          </button>
        </p>
      )}

      <ol className="chat-list assistant-list" aria-label="도우미 대화" aria-live="polite">
        {log.length === 0 && (
          <li className="bubble-row">
            <span className="bubble-author">여백 도우미</span>
            <p className="bubble">
              {`안녕하세요, ${nickname}님! 모임 찾기, 내 일정과 지난 여행 수첩, 게시판 글까지 궁금한 걸 물어보세요.`}
            </p>
          </li>
        )}
        {log.map((m) => (
          <li key={m.id} className={`bubble-row ${m.from === 'me' ? 'is-mine' : ''}`}>
            <span className="bubble-author">{m.from === 'me' ? nickname : '여백 도우미'}</span>
            {m.id === typedId ? (
              <p className="bubble" onClick={() => setTypedId(null)}>
                <TypedText text={m.text} onTick={follow} onDone={() => setTypedId(null)} />
              </p>
            ) : (
              <p className="bubble">{m.text}</p>
            )}
            {m.id !== typedId && m.actions && m.actions.length > 0 && (
              <div className="assistant-actions">
                {m.actions.map((a) => (
                  <button key={`${a.label}-${JSON.stringify(a.route)}`} type="button" className="chip chip-solid" onClick={() => void go(a.route as Route)}>
                    {a.label} ›
                  </button>
                ))}
              </div>
            )}
            {m.id !== typedId && m.tripChoice && (
              <div className="assistant-actions" role="group" aria-label="기준 여행 고르기">
                {m.tripChoice.trips.map((t) => (
                  <button
                    key={t.tripId}
                    type="button"
                    className="choice-chip"
                    disabled={typing}
                    onClick={() => chooseTrip(t.tripId, t.label, m.tripChoice?.question ?? null)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}
            <span className="bubble-time">
              {m.time}
              {m.basic && ' · 정해진 답 (AI 연결 안 됨)'}
            </span>
          </li>
        ))}
        {typing && (
          <li className="bubble-row">
            <span className="bubble-author">여백 도우미</span>
            <p className="bubble assistant-typing" aria-label="답변을 만드는 중">
              <span />
              <span />
              <span />
            </p>
          </li>
        )}
      </ol>
      <div ref={endRef} />

      <div className="assistant-quick" role="group" aria-label="추천 질문">
        {QUICK_QUESTIONS.map((qq) => (
          <button key={qq} type="button" className="choice-chip" onClick={() => void ask(qq)} disabled={typing}>
            {qq}
          </button>
        ))}
      </div>

      {log.length > 0 && (
        <button type="button" className="link-button link-center-brand" onClick={() => setConfirmClear(true)}>
          대화 지우기
        </button>
      )}

      {confirmClear && (
        <ConfirmDialog
          title="도우미 대화를 지울까요?"
          message="이 기기에 저장된 도우미 대화가 모두 지워져요."
          confirmLabel="지우기"
          danger
          onCancel={() => setConfirmClear(false)}
          onConfirm={() => {
            world.clearAssistant();
            setConfirmClear(false);
          }}
        />
      )}
    </BottomSheet>
  );
}
