/**
 * Spring Boot TripAPIController(/api/trip) 호출 모음 + 화면 Trip ↔ 서버 TripDTO 변환
 *  여행: create · detail · list · update · delete
 *  일차: day/update (제목)
 *  일정: schedule/add · update · delete (장소는 place 로 보내면 서버가 tbl_place 에서 찾거나 새로 저장)
 * 자동 저장 순서는 lib/tripStore.tsx 가 정한다.
 */
import ajax from '../utils/ajax';
import { findByServerId, findCountryByName } from '../lib/destinations';
import type { Region } from '../lib/destinations';
import type { ISODate } from '../lib/dates';
import type { Activity, Companion, DayPlan, Trip, TripStatus } from '../lib/tripStore';
import type { Place } from '../map';

// ---------- 서버 모양 (백엔드 DTO 와 같다) ----------

export interface PlaceDTO {
  id?: number | null;
  googlePlaceId?: string | null;
  kakaoPlaceId?: string | null;
  placeName: string;
  placeAddress?: string | null;
  placeLat?: number | null;
  placeLng?: number | null;
}

export interface ScheduleDTO {
  id?: number;
  tripDayId: number;
  placeId?: number | null;
  place?: PlaceDTO | null;
  scheduleTitle: string;
  /** "2026-11-09T09:00:00" */
  scheduleStartTime?: string | null;
  scheduleMemo?: string | null;
  scheduleAiSource?: boolean;
}

export interface TripDayDTO {
  id: number;
  tripId?: number;
  tripDay: ISODate;
  tripDayTitle?: string | null;
  schedules?: ScheduleDTO[];
}

export interface TripCompanionDTO {
  id?: number;
  memberId?: number | null;
  companionName?: string | null;
  companionRelation?: string | null;
  companionStatus?: 'pending' | 'done' | 'reject' | null;
  companionIsMember?: boolean;
}

export interface TripDTO {
  id?: number;
  destinationId?: number | null;
  departureId?: number | null;
  tripCategory: Region;
  tripTitle?: string | null;
  tripStartDate?: ISODate | null;
  tripEndDate?: ISODate | null;
  tripStatus?: TripStatus;
  days?: TripDayDTO[];
  companions?: TripCompanionDTO[];
}

// ---------- 호출 ----------

export async function fetchTripList(): Promise<TripDTO[]> {
  const { data } = await ajax.get('/trip/list');
  return (data?.trips ?? []) as TripDTO[];
}

export async function fetchTrip(id: number): Promise<TripDTO> {
  const { data } = await ajax.get('/trip/detail', { params: { id } });
  return data.trip as TripDTO;
}

export async function createTrip(dto: TripDTO): Promise<TripDTO> {
  const { data } = await ajax.post('/trip/create', dto);
  return data.trip as TripDTO;
}

export async function updateTrip(dto: TripDTO): Promise<void> {
  await ajax.put('/trip/update', dto);
}

export async function deleteTrip(id: number): Promise<void> {
  await ajax.delete('/trip/delete', { params: { id } });
}

export async function updateDay(id: number, title: string): Promise<void> {
  await ajax.put('/trip/day/update', { id, tripDayTitle: title });
}

export async function addSchedule(dto: ScheduleDTO): Promise<ScheduleDTO> {
  const { data } = await ajax.post('/trip/schedule/add', dto);
  return data.schedule as ScheduleDTO;
}

export async function updateSchedule(dto: ScheduleDTO): Promise<void> {
  await ajax.put('/trip/schedule/update', dto);
}

export async function deleteSchedule(id: number): Promise<void> {
  await ajax.delete('/trip/schedule/delete', { params: { id } });
}

// ---------- 변환 ----------

/** 서버가 제목을 비워 두면 '일본 여행' 처럼 채운다 → 화면에서는 '일본, 우리의 5일' 처럼 다시 만들도록 비운다 */
function screenTitle(dto: TripDTO, destinationName?: string): string | undefined {
  const t = dto.tripTitle?.trim();
  if (!t || (destinationName && t === `${destinationName} 여행`)) return undefined;
  return t;
}

export function toPlaceDTO(p: Place): PlaceDTO {
  return {
    id: p.id ?? null,
    googlePlaceId: p.provider === 'google' ? p.providerPlaceId ?? null : null,
    kakaoPlaceId: p.provider === 'kakao' ? p.providerPlaceId ?? null : null,
    placeName: p.name,
    placeAddress: p.address || null,
    placeLat: p.lat,
    placeLng: p.lng,
  };
}

export function fromPlaceDTO(p: PlaceDTO | null | undefined): Place | undefined {
  if (!p || p.placeLat == null || p.placeLng == null) return undefined;
  const provider = p.googlePlaceId ? 'google' : p.kakaoPlaceId ? 'kakao' : undefined;
  return {
    id: p.id ?? undefined,
    provider,
    providerPlaceId: p.googlePlaceId ?? p.kakaoPlaceId ?? undefined,
    name: p.placeName,
    address: p.placeAddress ?? '',
    lat: p.placeLat,
    lng: p.placeLng,
  };
}

export function toScheduleDTO(a: Activity, tripDayId: number, date: ISODate): ScheduleDTO {
  return {
    id: a.serverId,
    tripDayId,
    placeId: a.location?.id ?? null,
    place: a.location ? toPlaceDTO(a.location) : null,
    scheduleTitle: a.place.trim() || a.location?.name || '일정',
    scheduleStartTime: /^\d{2}:\d{2}$/.test(a.time) ? `${date}T${a.time}:00` : null,
    scheduleMemo: a.memo.trim() || null,
    scheduleAiSource: a.source === 'ai',
  };
}

export function fromScheduleDTO(s: ScheduleDTO): Activity {
  return {
    id: `act_${s.id}`,
    serverId: s.id,
    time: s.scheduleStartTime ? s.scheduleStartTime.slice(11, 16) : '',
    place: s.scheduleTitle ?? '',
    memo: s.scheduleMemo ?? '',
    source: s.scheduleAiSource ? 'ai' : undefined,
    location: fromPlaceDTO(s.place),
  };
}

function toCompanionDTO(c: Companion): TripCompanionDTO {
  return { memberId: c.memberId ?? null, companionName: c.name.trim() || null, companionRelation: c.relation };
}

function fromCompanionDTO(c: TripCompanionDTO): Companion {
  return {
    id: `comp_${c.id ?? Math.random().toString(36).slice(2, 8)}`,
    memberId: c.memberId ?? undefined,
    name: c.companionName ?? '',
    relation: c.companionRelation ?? '선택 안 함',
    status: c.companionStatus ?? undefined,
  };
}

/** 여행 정보 (일차 · 일정은 따로 저장하므로 빼고 보낸다) */
export function toTripDTO(t: Trip): TripDTO {
  return {
    id: t.serverId,
    destinationId: t.destination?.serverId ?? null,
    departureId: findCountryByName(t.departureCountry)?.serverId ?? null,
    tripCategory: t.region,
    tripTitle: t.title?.trim() || null,
    tripStartDate: t.startDate,
    tripEndDate: t.endDate,
    tripStatus: t.status,
    companions: t.companions.map(toCompanionDTO),
  };
}

/** 일차 목록 → 날짜별 일차 id · 일정 */
export function fromDays(days: TripDayDTO[] | undefined): { days: Record<ISODate, DayPlan>; dayIds: Record<ISODate, number> } {
  const out: Record<ISODate, DayPlan> = {};
  const dayIds: Record<ISODate, number> = {};
  for (const d of days ?? []) {
    const date = String(d.tripDay).slice(0, 10);
    dayIds[date] = d.id;
    out[date] = { title: d.tripDayTitle ?? '', activities: (d.schedules ?? []).map(fromScheduleDTO) };
  }
  return { days: out, dayIds };
}

export function fromTripDTO(dto: TripDTO, now = Date.now()): Trip {
  const destination = findByServerId(dto.destinationId) ?? null;
  const { days, dayIds } = fromDays(dto.days);
  const status = dto.tripStatus ?? 'write';
  return {
    id: `trip_${dto.id}`,
    serverId: dto.id,
    status,
    region: dto.tripCategory ?? destination?.region ?? 'overseas',
    destination,
    startDate: dto.tripStartDate ? String(dto.tripStartDate).slice(0, 10) : null,
    endDate: dto.tripEndDate ? String(dto.tripEndDate).slice(0, 10) : null,
    departureCountry: findByServerId(dto.departureId)?.city ?? '대한민국',
    companions: (dto.companions ?? []).map(fromCompanionDTO),
    days,
    dayIds,
    title: screenTitle(dto, destination?.city),
    createdAt: now,
    updatedAt: now,
    savedAt: status === 'write' ? undefined : now,
  };
}
