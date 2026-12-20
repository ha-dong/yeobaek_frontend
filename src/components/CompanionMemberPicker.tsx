import { RETRY_MESSAGE } from '../api/error';
import { useEffect, useRef, useState } from 'react';
import { fetchFriends, FriendDTO, searchMembers } from '../api/friends';
import { Avatar } from './WorldParts';

/**
 * 동행으로 넣을 여백 회원 고르기 (여행 만들기 > 함께 가는 사람)
 *  - 검색 전에는 내 친구, 닉네임을 적으면 회원 검색 결과 (입력을 멈추고 0.3초 뒤)
 *  - 이미 넣은 회원은 '추가됨', 인원이 다 차면 추가 버튼이 잠긴다
 */
export function CompanionMemberPicker({
  addedIds,
  full,
  onAdd,
}: {
  addedIds: number[];
  full: boolean;
  onAdd: (member: FriendDTO) => void;
}) {
  const [keyword, setKeyword] = useState('');
  const [list, setList] = useState<FriendDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const trimmed = keyword.trim();

  useEffect(() => {
    const ticket = ++latest.current;
    setList(null);
    setError(null);
    const load = async () => {
      const result = trimmed ? await searchMembers(trimmed) : await fetchFriends();
      if (ticket !== latest.current) return; // 더 새 검색이 있으면 무시
      if (result.ok) setList(result.list);
      else setError(result.message ?? RETRY_MESSAGE);
    };
    const timer = window.setTimeout(() => void load(), trimmed ? 300 : 0);
    return () => {
      latest.current += 1;
      window.clearTimeout(timer);
    };
  }, [trimmed]);

  return (
    <div className="companion-picker">
      <input
        className="soft-input"
        type="search"
        value={keyword}
        maxLength={12}
        placeholder="닉네임으로 찾기"
        aria-label="닉네임으로 동행할 회원 찾기"
        onChange={(e) => setKeyword(e.target.value)}
      />
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
      {!error && list === null && (
        <p className="sheet-note" role="status">
          불러오는 중…
        </p>
      )}
      {list?.length === 0 && (
        <p className="sheet-note">{trimmed ? `'${trimmed}' 닉네임의 회원이 없어요.` : '아직 친구가 없어요. 닉네임으로 회원을 찾아 보세요.'}</p>
      )}
      {list && list.length > 0 && (
        <ul className="friend-list" aria-label={trimmed ? '회원 검색 결과' : '내 친구'}>
          {list.map((m) => {
            const nickname = m.alias || '여백 회원';
            const added = addedIds.includes(m.memberId);
            return (
              <li key={m.memberId} className="friend-row">
                <span className="friend-who">
                  <Avatar nickname={nickname} avatar={m.avatarUrl ?? 'initial'} size={36} />
                  <span>
                    <strong>{nickname}</strong>
                    <small>{!trimmed || m.state === 'friend' ? '친구' : '여백 회원'}</small>
                  </span>
                </span>
                {added ? (
                  <span className="friend-badge">추가됨</span>
                ) : (
                  <button type="button" className="friend-action is-primary" disabled={full} aria-label={`${nickname} 동행에 추가`} onClick={() => onAdd(m)}>
                    추가
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {full && <p className="sheet-note">인원이 다 찼어요. 더 넣으려면 먼저 인원을 줄여 주세요.</p>}
    </div>
  );
}
