import { CATEGORY_LABEL, PostDTO, postPhotoUrl, postTime } from '../api/posts';
import { useNav } from '../lib/navigation';

/** 자유게시판 글 한 줄 (홈 미리보기 · 글 목록에서 같이 쓴다) */
export function PostCard({ post }: { post: PostDTO }) {
  const { push } = useNav();
  const cover = post.photoIds[0];
  return (
    <button type="button" className="post-card" onClick={() => push({ name: 'post', id: post.id })}>
      <span className="post-card-body">
        <span className={`chip chip-mini ${post.postCategory === 'place' ? 'chip-solid' : 'chip-soft'}`}>
          {CATEGORY_LABEL[post.postCategory]}
        </span>
        <strong>{post.postTitle}</strong>
        <span className="post-card-text">{post.postContent}</span>
        {post.place && <span className="post-card-place">📍 {post.place.placeName}</span>}
        <small>
          {post.memberAlias} · {postTime(post.createdDatetime)} · 좋아요 {post.likeCount} · 댓글 {post.commentCount}
        </small>
      </span>
      {cover != null && (
        <span className="post-card-cover">
          <img src={postPhotoUrl(cover)} alt="" loading="lazy" />
          {post.photoCount > 1 && <small aria-label={`사진 ${post.photoCount}장`}>{post.photoCount}</small>}
        </span>
      )}
    </button>
  );
}
