/**
 * 수첩 (일정 쪽) 서버 호출 → 백엔드 TripNoteAPIController (/api/notes)
 *
 *  - fetchNotebooks      수첩 목록 (저장된 여행 + 저장을 기다리는 여행)   GET    /api/notes/trips
 *  - fetchTripNotebook   수첩 한 권 (여행 · 일정 + 날짜별 기록)          GET    /api/notes/trips/{tripId}
 *  - saveTripNotebook    "수첩에 저장하기" (자동 저장을 끈 회원)          POST   /api/notes/trips/{tripId}
 *  - updateNoteSentence  오늘의 한 문장                                PATCH  /api/notes/days/{noteId}
 *  - saveNoteVisits      방문 기록 (다녀온 일정 번호 목록)              PUT    /api/notes/days/{noteId}/visits
 *  - uploadNotePhoto     그날의 기억 사진 올리기                        POST   /api/notes/days/{noteId}/photos
 *  - deleteNotePhoto     그날의 기억 사진 지우기                        DELETE /api/notes/photos/{fileId}
 *
 * 여행이 끝나면 서버가 날짜마다 수첩 칸(noteId)을 만든다. 자동 저장(설정)을 끄면 목록의 pending 에 남는다.
 */
import ajax from '../utils/ajax';
import { errorReason } from './error';
import type { TripDTO } from './trips';

export interface TripNoteDTO {
  id: number;
  tripId: number;
  tripDayId: number;
  tripDay: string; // "2026-11-09"
  memberId: number;
  noteTitle: string;
  noteSentence: string | null;
  visitedScheduleIds: number[];
  photoIds: number[];
}

export interface NotebookDTO {
  trip: TripDTO;
  dayCount: number;
  sentenceCount: number;
  photoCount: number;
}

/** 한 문장 최대 글자 수 · 하루 사진 수 (서버 TripNoteService 와 같게) */
export const SENTENCE_MAX = 120;
export const PHOTO_MAX = 10;

type Fail = { ok: false; reason: string; message: string | null };
const fail = (error: unknown): Fail => {
  const e = errorReason(error);
  return { ok: false, reason: e.reason, message: e.message };
};

/** 사진 주소 (내 수첩 사진만 열림 — 로그인 쿠키로 확인) */
export const notePhotoUrl = (fileId: number) => `/api/notes/photos/${fileId}`;

export async function fetchNotebooks(): Promise<{ ok: true; notebooks: NotebookDTO[]; pending: TripDTO[] } | Fail> {
  try {
    const { data } = await ajax.get('/notes/trips');
    const d = data as { notebooks?: NotebookDTO[]; pending?: TripDTO[] };
    return { ok: true, notebooks: d.notebooks ?? [], pending: d.pending ?? [] };
  } catch (error) {
    return fail(error);
  }
}

export async function fetchTripNotebook(tripId: number): Promise<{ ok: true; trip: TripDTO; notes: TripNoteDTO[] } | Fail> {
  try {
    const { data } = await ajax.get(`/notes/trips/${tripId}`);
    const d = data as { trip: TripDTO; notes?: TripNoteDTO[] };
    return { ok: true, trip: d.trip, notes: d.notes ?? [] };
  } catch (error) {
    return fail(error); // 409 not_finished: 아직 수첩에 저장하지 않은 여행
  }
}

export async function saveTripNotebook(tripId: number): Promise<{ ok: true; trip: TripDTO } | Fail> {
  try {
    const { data } = await ajax.post(`/notes/trips/${tripId}`);
    return { ok: true, trip: (data as { trip: TripDTO }).trip };
  } catch (error) {
    return fail(error); // 409 not_ended · not_saved
  }
}

export async function updateNoteSentence(noteId: number, noteSentence: string): Promise<{ ok: true; note: TripNoteDTO } | Fail> {
  try {
    const { data } = await ajax.patch(`/notes/days/${noteId}`, { noteSentence });
    return { ok: true, note: (data as { note: TripNoteDTO }).note };
  } catch (error) {
    return fail(error);
  }
}

export async function saveNoteVisits(noteId: number, scheduleIds: number[]): Promise<{ ok: true; ids: number[] } | Fail> {
  try {
    const { data } = await ajax.put(`/notes/days/${noteId}/visits`, { scheduleIds });
    return { ok: true, ids: (data as { visitedScheduleIds: number[] }).visitedScheduleIds };
  } catch (error) {
    return fail(error);
  }
}

export async function uploadNotePhoto(noteId: number, photo: Blob): Promise<{ ok: true; photoId: number } | Fail> {
  const form = new FormData();
  form.append('photo', photo, 'memory.jpg');
  try {
    const { data } = await ajax.post(`/notes/days/${noteId}/photos`, form);
    return { ok: true, photoId: (data as { photoId: number }).photoId };
  } catch (error) {
    return fail(error); // 400 too_many: 하루 10장 넘음
  }
}

export async function deleteNotePhoto(fileId: number): Promise<{ ok: true } | Fail> {
  try {
    await ajax.delete(`/notes/photos/${fileId}`);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/** 휴대폰 사진은 크다 → 긴 변 1600px JPEG 로 줄여서 올린다 (서버 한도 5MB) */
export function shrinkPhoto(file: File, maxSide = 1600): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('decode'));
    };
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode'))), 'image/jpeg', 0.85);
    };
    img.src = url;
  });
}
