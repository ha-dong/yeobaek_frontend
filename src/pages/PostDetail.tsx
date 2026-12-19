import { useCallback, useEffect, useMemo, useState } from 'react';
import { CATEGORY_LABEL, deletePost, fetchPost, PostDTO, postPhotoUrl, postTime, setPostLike } from '../api/posts';
import { KIND_LABEL } from '../api/recommend';
import { fromPlaceDTO } from '../api/trips';
import { PostComments } from '../components/PostComments';
import { ReportSheet } from '../components/ReportSheet';
import { ScreenShell } from '../components/ScreenShell';
import { BottomNav, ConfirmDialog } from '../components/TripParts';
import { Avatar } from '../components/WorldParts';
import { heart, heartWhite } from '../components/icons';
import { useAppState } from '../lib/appState';
import { Route, useNav } from '../lib/navigation';
import { getSessionUser } from '../lib/session';
import { MapView, resolveProvider, type MapMarker } from '../map';

/** 자유게시판 글 하나 — 좋아요 · 댓글. 오른쪽 위 더보기에서 내 글은 고치거나 지우고, 남의 글은 신고한다 */
export function PostDetail({ route }: { route: Extract<Route, { name: 'post' }> }) {
  const { push, back, canGoBack, reset } = useNav();
  const { showToast } = useAppState();
  const [post, setPost] = useState<PostDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [liking, setLiking] = useState(false);
  const [reporting, setReporting] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const r = await fetchPost(route.id);
    if (r.ok) setPost(r.post);
    else setError(r.message);
  }, [route.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const goBack = () => (canGoBack ? back() : reset({ name: 'posts' }));
  const mine = post != null && post.memberId === getSessionUser()?.id;

  const place = useMemo(() => fromPlaceDTO(post?.place), [post]);
  const provider = place ? place.provider ?? resolveProvider({ at: place }) : 'kakao';
  const markers = useMemo<MapMarker[]>(
    () => (place ? [{ id: 'post', position: { lat: place.lat, lng: place.lng }, title: place.name, selected: true }] : []),
    [place],
  );

  const toggleLike = async () => {
    if (!post || liking) return;
    setLiking(true);
    const r = await setPostLike(post.id, !post.liked);
    setLiking(false);
    if (!r.ok) {
      showToast(r.message, 'error');
      return;
    }
    setPost((p) => p && { ...p, liked: r.liked, likeCount: r.likeCount });
  };

  const remove = async () => {
    setConfirmDelete(false);
    setDeleting(true);
    const r = await deletePost(route.id);
    setDeleting(false);
    if (!r.ok) {
      showToast(r.message, 'error');
      return;
    }
    showToast('글을 지웠어요.');
    goBack();
  };

  return (
    <ScreenShell
      frame="Board Post"
      tone="brand"
      title={post ? CATEGORY_LABEL[post.postCategory] : '이야기'}
      onBack={goBack}
      menu={
        !post || deleting
          ? undefined
          : mine
          ? [
              { label: '고치기', onSelect: () => push({ name: 'postEdit', id: route.id }) },
              { label: '지우기', onSelect: () => setConfirmDelete(true) },
            ]
          : [{ label: '신고하기', onSelect: () => setReporting(true) }]
      }
      contentClassName="post-content"
      bottomNav={<BottomNav active="board" />}
    >
      {!post && !error && <p className="empty-day">이야기를 불러오는 중이에요…</p>}
      {error && (
        <p className="profile-load-error" role="alert">
          {error}{' '}
          <button type="button" className="link-button" onClick={() => void load()}>
            다시 불러오기
          </button>
        </p>
      )}
      {post && (
        <article className="post-article">
          <h2>{post.postTitle}</h2>
          <button type="button" className="post-author" onClick={() => push({ name: 'member', memberId: post.memberId })}>
            <Avatar nickname={post.memberAlias} avatar={post.avatarUrl ?? 'initial'} size={36} />
            <span>
              <strong>{post.memberAlias}</strong>
              <small>
                {postTime(post.createdDatetime)}
                {post.updatedDatetime !== post.createdDatetime && ' · 고침'}
              </small>
            </span>
          </button>

          <p className="post-text">{post.postContent}</p>

          {post.photoIds.length > 0 && (
            <ul className="memory-grid">
              {post.photoIds.map((id, i) => (
                <li key={id}>
                  <button type="button" className="memory-thumb" onClick={() => setViewing(id)} aria-label={`${i + 1}번째 사진 크게 보기`}>
                    <img src={postPhotoUrl(id)} alt="" loading="lazy" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {place && (
            <section className="place-card" aria-label="글에 붙인 장소">
              <MapView provider={provider} center={{ lat: place.lat, lng: place.lng }} zoom={16} markers={markers} className="place-card-map">
                <span className="place-card-cover post-map-cover" aria-hidden="true" />
              </MapView>
              <div className="place-card-info post-place-info">
                <span className="place-card-text">
                  <strong>{place.name}</strong>
                  <small>{place.address}</small>
                </span>
                {post.placeKind && <span className="chip chip-soft">{KIND_LABEL[post.placeKind]}</span>}
              </div>
            </section>
          )}

          <button
            type="button"
            className={`post-like ${post.liked ? 'is-on' : ''}`}
            aria-pressed={post.liked}
            disabled={liking}
            onClick={() => void toggleLike()}
          >
            <img src={post.liked ? heartWhite : heart} alt="" width={18} height={18} />
            좋아요 {post.likeCount}
          </button>

          <PostComments postId={post.id} initialCount={post.commentCount} />
        </article>
      )}

      {reporting && <ReportSheet target={{ type: 'post', id: route.id }} onClose={() => setReporting(false)} />}

      {viewing != null && (
        <div className="memory-viewer" role="dialog" aria-modal="true" aria-label="글 사진" onClick={() => setViewing(null)}>
          <img src={postPhotoUrl(viewing)} alt="" onClick={(e) => e.stopPropagation()} />
          <div className="memory-viewer-actions">
            <button type="button" className="btn-small" onClick={() => setViewing(null)}>
              닫기
            </button>
          </div>
        </div>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="이 글을 지울까요?"
          message="글과 사진, 댓글이 모두 지워지고 되돌릴 수 없어요."
          confirmLabel="지우기"
          danger
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => void remove()}
        />
      )}
    </ScreenShell>
  );
}
