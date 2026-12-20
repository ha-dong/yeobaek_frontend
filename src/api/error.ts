/** 오류가 나면 화면에 보여 주는 문구. 자세한 내용은 console 에만 남긴다 */
export const RETRY_MESSAGE = '잠시 후 다시 시도해 주세요.';

/**
 * 고장이 아니라 "이렇게 해 주세요" 안내인 reason.
 * 그대로 다시 시도해도 또 막히므로 서버가 보낸 문구를 화면에 보여 준다. 여기에 없는 오류는 모두 RETRY_MESSAGE 로 바뀐다.
 */
const GUIDE_REASONS = new Set([
  'invalid', 'too_large', 'too_many', 'too_wide', 'same_as_before', // 입력한 값을 고쳐야 함
  'duplicate', 'not_verified', 'no_session', 'cooldown', 'daily_limit', // 계정 · 횟수 제한
  'full', 'not_open', 'ended', 'already_joined', 'host_cannot_leave', // 모임
  'self', 'already_friend', 'already_requested', 'own_request', // 친구
  'finished', 'not_ended', 'trip_not_found', // 여행 · 수첩
]);

/** 화면에 보여 줄 문구 고르기: 안내면 서버 문구, 오류면 다시 시도 문구 */
export function userMessage(reason: string | null | undefined, message: string | null | undefined): string {
  return reason && message && GUIDE_REASONS.has(reason) ? message : RETRY_MESSAGE;
}

/** 오류 내용을 console 에만 남긴다 */
export function logError(where: string, detail?: unknown) {
  console.error(`[여백 오류] ${where}`, detail ?? '');
}

/**
 * 백엔드 오류 응답 { reason, message } 에서 reason 과 화면 문구를 꺼낸다. 응답이 없으면(서버 꺼짐 등) 'network'.
 * 원래 오류는 console 에 남긴다. 보낸 값(비밀번호 · 토큰)이 들어 있는 error.config 는 통째로 남기지 않는다.
 */
export function errorReason(error: unknown): { status: number | null; reason: string; message: string } {
  const e = error as {
    message?: string;
    config?: { method?: string; url?: string };
    response?: { status?: number; data?: { reason?: string; message?: string } };
  } | null;
  const res = e?.response;
  const status = res?.status ?? null;
  const reason = res ? res.data?.reason || 'error' : 'network';
  const where = e?.config?.url ? `${(e.config.method ?? 'get').toUpperCase()} ${e.config.url}` : '요청';
  if (res || e?.config) logError(where, { status, reason, message: res?.data?.message || e?.message });
  else logError(where, error); // 서버 요청이 아닌 코드 오류
  return { status, reason, message: (status ?? 0) >= 500 ? RETRY_MESSAGE : userMessage(reason, res?.data?.message) };
}
