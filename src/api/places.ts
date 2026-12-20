/**
 * 장소 저장 · 조회 (모임 장소용) — 백엔드 PlaceAPIController
 *   POST /api/places          장소 저장 (같은 구글/카카오 장소면 기존 번호) → 저장된 장소
 *   GET  /api/places?ids=1,2  번호들로 장소 조회 (지도에 핀 찍기)
 * 서버 모양(PlaceDTO)과 화면 모양(Place) 변환은 일정과 같은 toPlaceDTO / fromPlaceDTO 를 쓴다.
 */
import ajax from '../utils/ajax';
import type { Place } from '../map';
import { errorReason } from './error';
import { fromPlaceDTO, toPlaceDTO, type PlaceDTO } from './trips';

export type SavedPlace = Place & { id: number };

const toSaved = (dto: PlaceDTO): SavedPlace | null => {
  const p = fromPlaceDTO(dto);
  return p && p.id != null ? { ...p, id: p.id } : null;
};

/** 저장 → 우리 DB 번호(id)가 붙어서 돌아온다 */
export async function savePlace(
  place: Place,
): Promise<{ ok: true; place: SavedPlace } | { ok: false; message: string | null }> {
  try {
    const { data } = await ajax.post('/places', { ...toPlaceDTO(place), id: null });
    const saved = toSaved(data as PlaceDTO);
    return saved ? { ok: true, place: saved } : { ok: false, message: null };
  } catch (error) {
    return { ok: false, message: errorReason(error).message };
  }
}

/** 번호들로 좌표 조회. 실패하면 핀 없이 지도만 보이게 빈 목록 */
export async function fetchPlaces(ids: number[]): Promise<SavedPlace[]> {
  if (!ids.length) return [];
  try {
    const { data } = await ajax.get('/places', { params: { ids: ids.join(',') } });
    return (data as PlaceDTO[]).map(toSaved).filter((p): p is SavedPlace => p !== null);
  } catch (error) {
    errorReason(error); // console 에 남기기
    return [];
  }
}
