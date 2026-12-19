import { useCallback, useEffect, useRef, useState } from 'react';
import { CATEGORY_LABEL, fetchPosts, PostCategory, PostDTO, PostSort } from '../api/posts';
import { PostCard } from '../components/PostCard';
import { ScreenShell } from '../components/ScreenShell';
import { BellButton, BottomNav } from '../components/TripParts';
import { plusWhite } from '../components/icons';
import { Route, useNav } from '../lib/navigation';

const TABS: { key: PostCategory | undefined; label: string }[] = [
  { key: undefined, label: '전체' },
  { key: 'place', label: CATEGORY_LABEL.place },
  { key: 'talk', label: CATEGORY_LABEL.talk },
];

const SORTS: { key: PostSort; label: string }[] = [
  { key: 'latest', label: '최신순' },
  { key: 'popular', label: '인기순' },
];

/** 자유게시판 목록 · 여행자들의 이야기 (최신순 · 인기순, 20개씩 더 보기) */
export function PostList({ route }: { route: Extract<Route, { name: 'posts' }> }) {
  const { push, replace, back, canGoBack } = useNav();
  const { category, sort = 'latest' } = route;
  const [posts, setPosts] = useState<PostDTO[]>([]);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const ticket = useRef(0); // 탭을 빨리 바꿔도 마지막에 고른 탭의 결과만 쓴다

  const load = useCallback(
    async (before?: number) => {
      const mine = ++ticket.current;
      setLoading(true);
      setError(null);
      if (before == null) {
        setPosts([]);
        setNextBefore(null);
      }
      const r = await fetchPosts({ category, sort, before });
      if (mine !== ticket.current) return;
      setLoading(false);
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setPosts((p) => (before == null ? r.posts : [...p, ...r.posts.filter((n) => !p.some((x) => x.id === n.id))]));
      setNextBefore(r.nextBefore);
    },
    [category, sort],
  );

  useEffect(() => {
    void load();
    return () => {
      ticket.current += 1;
    };
  }, [load]);

  return (
    <ScreenShell
      frame="Board List"
      tone="brand"
      title="여행자들의 이야기"
      subtitle="다녀온 곳과 여행 이야기를 나눠요"
      onBack={canGoBack ? back : undefined}
      noBackSlot={!canGoBack}
      trailing={<BellButton />}
      contentClassName="post-content"
      bottomNav={<BottomNav active="board" />}
    >
      <div className="chip-row" role="group" aria-label="글 분류">
        {TABS.map((t) => (
          <button
            key={t.label}
            type="button"
            className={`chip ${t.key === category ? 'chip-solid' : ''}`}
            aria-pressed={t.key === category}
            onClick={() => replace({ name: 'posts', category: t.key, sort })}
          >
            {t.label}
          </button>
        ))}
      </div>

      <button type="button" className="btn-primary btn-icon" onClick={() => push({ name: 'postEdit', category })}>
        <img src={plusWhite} alt="" width={22} height={22} />
        글쓰기
      </button>

      <div className="post-sort" role="group" aria-label="정렬">
        {SORTS.map((s) => (
          <button key={s.key} type="button" aria-pressed={s.key === sort} onClick={() => replace({ name: 'posts', category, sort: s.key })}>
            {s.label}
          </button>
        ))}
      </div>

      {posts.length > 0 && (
        <div className="post-list">
          {posts.map((p) => (
            <PostCard key={p.id} post={p} />
          ))}
        </div>
      )}
      {loading && <p className="empty-day">이야기를 불러오는 중이에요…</p>}
      {error && (
        <p className="profile-load-error" role="alert">
          {error}{' '}
          <button type="button" className="link-button" onClick={() => void load(nextBefore ?? undefined)}>
            다시 불러오기
          </button>
        </p>
      )}
      {!loading && !error && posts.length === 0 && <p className="empty-day">아직 올라온 글이 없어요. 첫 이야기를 남겨 보세요.</p>}
      {!loading && !error && nextBefore != null && (
        <button type="button" className="btn-secondary" onClick={() => void load(nextBefore)}>
          더 보기
        </button>
      )}
    </ScreenShell>
  );
}
