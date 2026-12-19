import { getSessionUser } from './session';
import { useWorld } from './worldStore';

/**
 * 화면에 보여 줄 내 이름 = 닉네임. 실명은 프로필 화면에서만 보여 준다.
 * 프로필에서 닉네임을 바꾸면 바로 반영되도록 worldStore 값을 먼저 쓰고, 받기 전에는 로그인 때 받은 닉네임을 쓴다.
 */
export function useMyNickname(): string {
  const { profile } = useWorld();
  return profile.nickname || getSessionUser()?.alias || '나';
}
