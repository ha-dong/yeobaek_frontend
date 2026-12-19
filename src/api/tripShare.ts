/**
 * Spring Boot TripShareAPIController 호출 모음 — 동행 초대 · 함께하는 여행 (초대받은 회원 쪽)
 *  초대는 여행을 만든 회원이 동행에 여백 회원을 넣고 저장하면 생긴다 (api/trips.ts 의 companions)
 */
import { useEffect } from 'react';
import ajax from '../utils/ajax';
import type { ISODate } from '../lib/dates';
import { errorReason } from './error';
import type { TripDTO } from './trips';

/** 백엔드 SharedTripDTO 와 같은 모양 */
export interface SharedTripDTO {
  tripId: number;
  tripTitle: string | null;
  destinationId: number | null;
  tripStartDate: ISODate;
  tripEndDate: ISODate;
  ownerId: number;
  ownerAlias: string;
  ownerAvatarUrl: string | null;
  peopleCount: number;
}

type Fail = { ok: false; message: string };

async function call<T>(request: () => Promise<{ data: any }>, pick: (data: any) => T): Promise<{ ok: true; value: T } | Fail> {
  try {
    const { data } = await request();
    return { ok: true, value: pick(data) };
  } catch (error) {
    return { ok: false, message: errorReason(error).message ?? '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.' };
  }
}

const trips = (data: any) => (data?.trips ?? []) as SharedTripDTO[];
const none = () => undefined;

/** GET /api/trip/invites — 받은 초대 (끝난 여행 제외) */
export const fetchTripInvites = () => call(() => ajax.get('/trip/invites'), trips);

/** POST /api/trip/invites/{tripId}/accept — 초대 수락 */
export const acceptTripInvite = (tripId: number) => call(() => ajax.post(`/trip/invites/${tripId}/accept`), none);

/** DELETE /api/trip/invites/{tripId} — 초대 거절 */
export const rejectTripInvite = (tripId: number) => call(() => ajax.delete(`/trip/invites/${tripId}`), none);

/** GET /api/trip/shared — 함께하는 여행 (수락한 여행) */
export const fetchSharedTrips = () => call(() => ajax.get('/trip/shared'), trips);

/** GET /api/trip/shared/{tripId} — 함께하는 여행의 일정 (보기 전용) */
export const fetchSharedTrip = (tripId: number) => call(() => ajax.get(`/trip/shared/${tripId}`), (d) => d.trip as TripDTO);

/** DELETE /api/trip/shared/{tripId} — 함께하는 여행에서 나가기 */
export const leaveSharedTrip = (tripId: number) => call(() => ajax.delete(`/trip/shared/${tripId}`), none);

/** 초대를 수락 · 거절하거나 나가면 종 알림 숫자와 일정 목록이 다시 불러온다 */
const CHANGED = 'yeobaek:shared-trips-changed';
export const notifySharedTripsChanged = () => window.dispatchEvent(new Event(CHANGED));
export function useSharedTripsChanged(reload: () => void) {
  useEffect(() => {
    window.addEventListener(CHANGED, reload);
    return () => window.removeEventListener(CHANGED, reload);
  }, [reload]);
}
