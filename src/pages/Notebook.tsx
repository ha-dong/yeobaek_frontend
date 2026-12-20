import { logError, RETRY_MESSAGE } from '../api/error';
import { ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteNotePhoto,
  fetchTripNotebook,
  notePhotoUrl,
  PHOTO_MAX,
  saveNoteVisits,
  SENTENCE_MAX,
  shrinkPhoto,
  TripNoteDTO,
  updateNoteSentence,
  uploadNotePhoto,
} from '../api/notes';
import { fromTripDTO } from '../api/trips';
import { DayTabStrip } from '../components/DayTabStrip';
import { SafeForm } from '../components/SafeForm';
import { ScreenShell } from '../components/ScreenShell';
import { BellButton, BottomNav, ConfirmDialog } from '../components/TripParts';
import { camera, chevronRight20, circleCheck15, clover, pencil, route as routeIcon } from '../components/icons';
import { useAppState } from '../lib/appState';
import { formatMDW, formatShort, ISODate, todayISO } from '../lib/dates';
import { destinationLabel } from '../lib/destinations';
import { Route, useNav } from '../lib/navigation';
import { sortActivities, Trip, useTrips } from '../lib/tripStore';
import { useMyNickname } from '../lib/useMyNickname';
import { withWhom } from '../utils/tripFormat';
import { KIND_LABEL } from './Map';
import { tripStatus, useNotebookStats } from './MyProfile';

type Load =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; trip: Trip; notes: TripNoteDTO[] };

/**
 * Mobile 21 Notebook Day · 날짜별 수첩 기록 (서버 GET /api/notes/trips/{tripId})
 *  - 오늘의 한 문장 · 그날의 기억(내가 올린 사진) · 하루의 동선 방문 기록 · 그날 함께한 모임
 *  - 수첩에 저장된(완료) 여행만 열린다. 채팅은 수첩에 저장하지 않는다
 */
export function Notebook({ route }: { route: Extract<Route, { name: 'notebook' }> }) {
  const { back, canGoBack, reset, replace, push } = useNav();
  const me = useMyNickname();
  const { showToast } = useAppState();
  const { getTrip } = useTrips();
  const stats = useNotebookStats();
  const local = getTrip(route.tripId);
  const serverId = local?.serverId ?? Number(route.tripId.replace(/^trip_/, ''));

  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [editing, setEditing] = useState(false);
  const [sentence, setSentence] = useState('');
  const [savingSentence, setSavingSentence] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [viewing, setViewing] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const reload = useCallback(async () => {
    if (!Number.isFinite(serverId)) {
      logError('수첩', `여행 번호가 올바르지 않음: ${route.tripId}`);
      setLoad({ state: 'error', message: RETRY_MESSAGE });
      return;
    }
    const r = await fetchTripNotebook(serverId);
    if (!r.ok) {
      setLoad({ state: 'error', message: r.message ?? RETRY_MESSAGE });
      return;
    }
    setLoad({ state: 'ready', trip: fromTripDTO(r.trip), notes: r.notes });
  }, [serverId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const notes = load.state === 'ready' ? load.notes : [];
  const dates = notes.map((n) => n.tripDay.slice(0, 10) as ISODate);
  const day = route.day && dates.includes(route.day) ? route.day : dates[0];
  const note = notes.find((n) => n.tripDay.slice(0, 10) === day);

  useEffect(() => {
    setEditing(false);
    setViewing(null);
  }, [day]);

  const onBack = canGoBack ? back : () => reset({ name: 'profile' });

  if (load.state !== 'ready' || !day || !note) {
    return (
      <ScreenShell
        frame="Mobile 21 Notebook Day"
        tone="brand"
        title="수첩"
        onBack={onBack}
        trailing={<BellButton />}
        contentClassName="notebook-content"
        bottomNav={<BottomNav active="profile" />}
      >
        {load.state === 'loading' && <p className="empty-day">수첩을 펼치는 중이에요…</p>}
        {load.state === 'error' && (
          <p className="profile-load-error" role="alert">
            {load.message}{' '}
            <button type="button" className="link-button" onClick={() => void reload()}>
              다시 불러오기
            </button>
          </p>
        )}
        {load.state === 'ready' && <p className="empty-day">이 여행에는 수첩 기록이 없어요.</p>}
      </ScreenShell>
    );
  }

  const trip = load.trip;
  const city = trip.destination?.city ?? '여행';
  const plan = trip.days[day] ?? { title: '', activities: [] };
  const list = sortActivities(plan.activities);
  const visited = new Set(note.visitedScheduleIds);
  const visitedCount = list.filter((a) => a.serverId != null && visited.has(a.serverId)).length;
  const s = stats(local ?? trip);
  const met = s.gatherings.filter((g) => g.date === day);
  const idx = dates.indexOf(day);
  const nextDay = dates[idx + 1];
  const nextPlan = nextDay ? trip.days[nextDay] : undefined;
  const nextNote = notes[idx + 1];
  const photoLeft = PHOTO_MAX - note.photoIds.length;

  const selectDay = (d: ISODate) => replace({ ...route, day: d });

  // 화면의 수첩 칸 한 개 고치기
  const setNote = (id: number, fn: (n: TripNoteDTO) => TripNoteDTO) =>
    setLoad((l) => (l.state === 'ready' ? { ...l, notes: l.notes.map((n) => (n.id === id ? fn(n) : n)) } : l));

  const saveSentence = async () => {
    setSavingSentence(true);
    const r = await updateNoteSentence(note.id, sentence);
    setSavingSentence(false);
    if (!r.ok) {
      showToast(r.message ?? RETRY_MESSAGE, 'error');
      return;
    }
    setNote(note.id, (n) => ({ ...n, noteSentence: r.note.noteSentence }));
    setEditing(false);
    showToast(r.note.noteSentence ? '오늘의 한 문장을 수첩에 남겼어요.' : '오늘의 한 문장을 지웠어요.');
  };

  // 방문 체크: 화면을 먼저 바꾸고, 서버가 실패하면 되돌린다
  const toggleVisit = async (scheduleId: number) => {
    const before = note.visitedScheduleIds;
    const next = visited.has(scheduleId) ? before.filter((x) => x !== scheduleId) : [...before, scheduleId];
    setNote(note.id, (n) => ({ ...n, visitedScheduleIds: next }));
    const r = await saveNoteVisits(note.id, next);
    if (!r.ok) {
      setNote(note.id, (n) => ({ ...n, visitedScheduleIds: before }));
      showToast(r.message ?? RETRY_MESSAGE, 'error');
    }
  };

  // 그날의 기억: 고른 사진을 줄여서 한 장씩 올린다 (하루 10장까지)
  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    if (files.length === 0) return;
    const picked = files.slice(0, Math.max(0, photoLeft));
    if (picked.length < files.length) showToast(`그날의 기억은 하루에 ${PHOTO_MAX}장까지 남길 수 있어요.`);
    const noteId = note.id;
    setUploading(picked.length);
    for (const file of picked) {
      try {
        const r = await uploadNotePhoto(noteId, await shrinkPhoto(file));
        if (!r.ok) {
          showToast(r.message ?? RETRY_MESSAGE, 'error');
          break;
        }
        setNote(noteId, (n) => ({ ...n, photoIds: [...n.photoIds, r.photoId] }));
      } catch (error) {
        logError('사진 읽기', error);
        showToast('사진을 읽지 못했어요. 다른 사진을 골라 주세요.', 'error');
      }
      setUploading((u) => Math.max(0, u - 1));
    }
    setUploading(0);
  };

  const removePhoto = async (fileId: number) => {
    setConfirmDelete(null);
    const r = await deleteNotePhoto(fileId);
    if (!r.ok) {
      showToast(r.message ?? RETRY_MESSAGE, 'error');
      return;
    }
    setViewing(null);
    setNote(note.id, (n) => ({ ...n, photoIds: n.photoIds.filter((x) => x !== fileId) }));
    showToast('사진을 지웠어요.');
  };

  return (
    <ScreenShell
      frame="Mobile 21 Notebook Day"
      tone="brand"
      title={`수첩 · ${city}`}
      subtitle={`${tripStatus(trip)} · ${formatShort(todayISO())}에 다시 펼친 기록`}
      onBack={onBack}
      trailing={<BellButton />}
      contentClassName="notebook-content"
      bottomNav={<BottomNav active="profile" />}
    >
      <DayTabStrip label="수첩 기록 날짜">
        {dates.map((d, i) => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={d === day}
            className={`day-tab ${d === day ? 'is-active' : ''}`}
            onClick={() => selectDay(d)}
          >
            <strong>기록 {i + 1}</strong>
            <span>{formatShort(d)}</span>
          </button>
        ))}
      </DayTabStrip>

      <div>
        <h2 className="notebook-title">
          {formatMDW(day)}, {note.noteTitle}
        </h2>
        <p className="dayplan-sub">
          {destinationLabel(trip.destination)} · {withWhom(trip, me)}
        </p>
      </div>

      <section className="diary-card" aria-labelledby="diary-title">
        <div className="section-row">
          <h3 id="diary-title">오늘의 한 문장</h3>
          {!editing && (
            <button
              type="button"
              className="icon-button"
              aria-label="오늘의 한 문장 쓰기"
              onClick={() => {
                setSentence(note.noteSentence ?? '');
                setEditing(true);
              }}
            >
              <img src={pencil} alt="" width={16} height={16} />
            </button>
          )}
        </div>
        {editing ? (
          <SafeForm
            onSubmit={(e) => {
              e.preventDefault();
              if (!savingSentence) void saveSentence();
            }}
          >
            <label className="sr-only" htmlFor="diary-input">
              오늘의 한 문장
            </label>
            <textarea
              id="diary-input"
              className="soft-input"
              rows={3}
              maxLength={SENTENCE_MAX}
              value={sentence}
              onChange={(e) => setSentence(e.target.value)}
              autoFocus
            />
            <div className="activity-editor-actions">
              <button type="button" className="btn-small btn-small-ghost" onClick={() => setEditing(false)}>
                취소
              </button>
              <button type="submit" className="btn-small" disabled={savingSentence}>
                {savingSentence ? '저장 중…' : '저장'}
              </button>
            </div>
          </SafeForm>
        ) : (
          <p>{note.noteSentence || '아직 남긴 문장이 없어요. 연필을 눌러 이 날을 한 문장으로 적어 보세요.'}</p>
        )}
      </section>

      <section className="memory-card" aria-labelledby="memory-title">
        <div className="section-row">
          <h3 id="memory-title">그날의 기억</h3>
          <span className="memory-count">
            {note.photoIds.length}/{PHOTO_MAX}
          </span>
        </div>
        <ul className="memory-grid">
          {note.photoIds.map((id, i) => (
            <li key={id}>
              <button type="button" className="memory-thumb" onClick={() => setViewing(id)} aria-label={`그날의 기억 ${i + 1}번째 사진 크게 보기`}>
                <img src={notePhotoUrl(id)} alt="" loading="lazy" />
              </button>
            </li>
          ))}
          {Array.from({ length: uploading }, (_, i) => (
            <li key={`up-${i}`}>
              <span className="memory-thumb memory-uploading" aria-label="사진 올리는 중" />
            </li>
          ))}
          {photoLeft > uploading && (
            <li>
              <button type="button" className="memory-add" onClick={() => fileRef.current?.click()} disabled={uploading > 0} aria-label="그날의 기억 사진 추가">
                <img src={camera} alt="" width={22} height={22} />
                <small>사진 추가</small>
              </button>
            </li>
          )}
        </ul>
        {note.photoIds.length === 0 && uploading === 0 && <p className="memory-empty">아직 남긴 기억이 없어요. ＋를 눌러 그날 찍은 사진을 올려 보세요.</p>}
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => void onPick(e)} />
      </section>

      <section className="visit-card" aria-labelledby="visit-title">
        <h3 id="visit-title">하루의 동선 · 방문 기록</h3>
        {list.length === 0 ? (
          <p className="compare-empty">이 날은 일정이 없었어요.</p>
        ) : (
          <ul>
            {list.map((a) => {
              const on = a.serverId != null && visited.has(a.serverId);
              const location = a.location;
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    className={`visit-row ${on ? 'is-on' : ''}`}
                    onClick={() => a.serverId != null && void toggleVisit(a.serverId)}
                  >
                    <span className="visit-time">{a.time}</span>
                    <img src={circleCheck15} alt="" width={15} height={15} />
                    <span>{a.place}</span>
                  </button>
                  {on && location && (
                    <button
                      type="button"
                      className="visit-share"
                      aria-label={`${a.place} 게시판에 공유하기`}
                      onClick={() => push({ name: 'postEdit', category: 'place', place: location })}
                    >
                      공유하기
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="visit-hint">
          눌러서 다녀온 곳을 체크해요 · {visitedCount}/{list.length}곳 방문
          <br />
          체크한 곳은 '여행자들의 이야기'에 공유할 수 있어요.
        </p>
      </section>

      <section aria-labelledby="met-title">
        <h3 id="met-title" className="guidance-title met-title">
          <img src={clover} alt="" width={20} height={20} />
          인연으로 함께하는 경험
        </h3>
        {met.length === 0 ? (
          <p className="compare-empty">
            이 날 참여한 모임이 없어요.{' '}
            <button type="button" className="link-button" onClick={() => push({ name: 'connections' })}>
              인연 둘러보기
            </button>
          </p>
        ) : (
          <div className="met-grid">
            {met.flatMap((g) =>
              g.members.slice(0, 2).map((m) => (
                <div key={`${g.id}-${m.nickname}`} className="met-card">
                  <strong>{m.nickname}</strong>
                  <span>
                    {m.role ?? '함께한 여행자'} · {KIND_LABEL[g.kind]} 모임
                  </span>
                  <small>
                    {formatShort(g.date)} {g.start} · {g.title}
                  </small>
                </div>
              )),
            )}
          </div>
        )}
      </section>

      {nextDay && (
        <button type="button" className="link-card" onClick={() => selectDay(nextDay)}>
          <img src={routeIcon} alt="" width={20} height={20} />
          <span>
            <strong>
              Day {idx + 2} · {formatMDW(nextDay)} {nextNote?.noteTitle ?? ''}
            </strong>
            <small>
              {nextPlan && nextPlan.activities.length
                ? sortActivities(nextPlan.activities)
                    .slice(0, 3)
                    .map((a) => a.place)
                    .join(' → ')
                : '아직 기록이 없어요'}
            </small>
          </span>
          <img src={chevronRight20} alt="" width={20} height={20} />
        </button>
      )}

      {viewing != null && (
        <div className="memory-viewer" role="dialog" aria-modal="true" aria-label="그날의 기억 사진" onClick={() => setViewing(null)}>
          <img src={notePhotoUrl(viewing)} alt="" onClick={(e) => e.stopPropagation()} />
          <div className="memory-viewer-actions" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="btn-small btn-small-ghost" onClick={() => setConfirmDelete(viewing)}>
              지우기
            </button>
            <button type="button" className="btn-small" onClick={() => setViewing(null)}>
              닫기
            </button>
          </div>
        </div>
      )}

      {confirmDelete != null && (
        <ConfirmDialog
          title="이 사진을 지울까요?"
          message="지운 사진은 되돌릴 수 없어요."
          confirmLabel="지우기"
          danger
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => void removePhoto(confirmDelete)}
        />
      )}
    </ScreenShell>
  );
}
