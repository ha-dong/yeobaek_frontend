/**
 * Spring Boot AssistantAPIController(/api/assistant) — 여백 도우미(인연 화면 챗봇)
 *  화면 → Spring → 파이썬 AI 서버(yeoback_AI) → Gemini. 질문에 필요한 정보는 Spring 이 DB 에서 찾아 보낸다
 */
import ajax from '../utils/ajax';
import type { ISODate } from '../lib/dates';
import { errorReason } from './error';

/** 답 아래에 보여 줄 화면 버튼 */
export type AssistantLink = 'gatheringNew' | 'schedules' | 'nearby' | 'privacy' | 'notebooks' | 'posts' | 'friends' | 'profileEdit';

export interface AssistantTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AssistantAnswer {
  /** false 면 AI 를 쓰지 못한 것이라 정해진 답(lib/assistant.ts)을 보여 준다 */
  aiUsed: boolean;
  text: string | null;
  /** 비어 있지 않으면 어느 여행을 기준으로 볼지 골라 달라는 질문이다 */
  trips: { tripId: number; title: string | null; startDate: ISODate; endDate: ISODate }[];
  gatherings: { togetherId: number; title: string }[];
  /** 수첩을 볼 수 있는 지난 여행 */
  notes: { tripId: number; title: string | null }[];
  /** 자유게시판 글 */
  posts: { postId: number; title: string }[];
  links: AssistantLink[];
}

/** POST /api/assistant — 실패하면 reason: daily_limit(오늘 횟수를 다 씀) · trip_not_found(고른 여행이 없어짐) 등 */
export async function askAssistant(body: {
  question: string;
  tripId: number | null;
  history: AssistantTurn[];
}): Promise<{ ok: true; answer: AssistantAnswer } | { ok: false; reason: string; message: string | null }> {
  try {
    const { data } = await ajax.post('/assistant', body);
    return { ok: true, answer: data as AssistantAnswer };
  } catch (error) {
    const e = errorReason(error);
    return { ok: false, reason: e.reason, message: e.message };
  }
}
