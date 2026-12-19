/**
 * 자유게시판 서버 호출 → 백엔드 PostAPIController · PostReactionAPIController (/api/posts)
 *
 *  - fetchPosts       글 목록 (20개씩)              GET    /api/posts?category=&sort=&before=&size=
 *  - fetchPost        글 하나                      GET    /api/posts/{postId}
 *  - savePost         글 쓰기 · 고치기              POST   /api/posts · PUT /api/posts/{postId}
 *  - deletePost       글 지우기                    DELETE /api/posts/{postId}
 *  - uploadPostPhoto  사진 한 장 올리기             POST   /api/posts/{postId}/photos
 *  - deletePostPhoto  사진 지우기                  DELETE /api/posts/photos/{fileId}
 *  - setPostLike      좋아요 · 취소                 PUT · DELETE /api/posts/{postId}/like
 *  - fetchComments    댓글 목록 (오래된 순, 50개씩)   GET    /api/posts/{postId}/comments?after=
 *  - writeComment     댓글 쓰기                     POST   /api/posts/{postId}/comments
 *  - updateComment    댓글 고치기                   PUT    /api/posts/comments/{commentId}
 *  - deleteComment    댓글 지우기                   DELETE /api/posts/comments/{commentId}
 *  - reportPostTarget 글 · 댓글 신고                POST   /api/posts/{postId}/reports · /api/posts/comments/{commentId}/reports
 *
 * 장소를 붙일 때는 먼저 api/places 의 savePlace 로 번호(placeId)를 받는다.
 */
import ajax from '../utils/ajax';
import { errorReason } from './error';
import type { RecommendKind } from './recommend';
import type { PlaceDTO } from './trips';

export type PostCategory = 'talk' | 'place';
export type PostSort = 'latest' | 'popular';

export const CATEGORY_LABEL: Record<PostCategory, string> = { talk: '잡담', place: '장소 추천' };

/** 서버 PostService 의 제한과 같게 */
export const TITLE_MAX = 60;
export const CONTENT_MAX = 2000;
export const PHOTO_MAX = 5;
export const COMMENT_MAX = 500;
export const REPORT_CONTENT_MAX = 300;

export type ReportReason = 'spam' | 'abuse' | 'sexual' | 'privacy' | 'fake' | 'other';
export const REPORT_REASONS: { key: ReportReason; label: string }[] = [
  { key: 'spam', label: '광고 · 도배' },
  { key: 'abuse', label: '욕설 · 비방' },
  { key: 'sexual', label: '음란 · 불쾌한 내용' },
  { key: 'privacy', label: '개인정보 노출' },
  { key: 'fake', label: '거짓 정보' },
  { key: 'other', label: '기타' },
];

export interface PostDTO {
  id: number;
  memberId: number;
  memberAlias: string;
  avatarUrl: string | null;
  postCategory: PostCategory;
  postTitle: string;
  /** 목록에서는 앞 120자만 */
  postContent: string;
  placeId: number | null;
  placeKind: RecommendKind | null;
  place: PlaceDTO | null;
  /** 목록에서는 첫 장만 */
  photoIds: number[];
  photoCount: number;
  likeCount: number;
  commentCount: number;
  /** 내가 좋아요를 눌렀는지 */
  liked: boolean;
  createdDatetime: string;
  updatedDatetime: string;
}

export interface PostCommentDTO {
  id: number;
  postId: number;
  memberId: number;
  memberAlias: string;
  avatarUrl: string | null;
  commentContent: string;
  createdDatetime: string;
}

export interface PostInput {
  postCategory: PostCategory;
  postTitle: string;
  postContent: string;
  placeId: number | null;
  placeKind: RecommendKind | null;
}

type Fail = { ok: false; reason: string; message: string };
const fail = (error: unknown): Fail => {
  const e = errorReason(error);
  return { ok: false, reason: e.reason, message: e.message ?? '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.' };
};

export const postPhotoUrl = (fileId: number) => `/api/files/${fileId}`;

export async function fetchPosts(q: {
  category?: PostCategory;
  sort?: PostSort;
  before?: number;
  size?: number;
}): Promise<{ ok: true; posts: PostDTO[]; nextBefore: number | null } | Fail> {
  try {
    const { data } = await ajax.get('/posts', { params: q });
    const d = data as { posts: PostDTO[]; nextBefore: number | null };
    return { ok: true, posts: d.posts, nextBefore: d.nextBefore };
  } catch (error) {
    return fail(error);
  }
}

export async function fetchPost(postId: number): Promise<{ ok: true; post: PostDTO } | Fail> {
  try {
    const { data } = await ajax.get(`/posts/${postId}`);
    return { ok: true, post: (data as { post: PostDTO }).post };
  } catch (error) {
    return fail(error);
  }
}

/** postId 가 있으면 고치기, 없으면 새 글 */
export async function savePost(input: PostInput, postId?: number): Promise<{ ok: true; post: PostDTO } | Fail> {
  try {
    const { data } = postId ? await ajax.put(`/posts/${postId}`, input) : await ajax.post('/posts', input);
    return { ok: true, post: (data as { post: PostDTO }).post };
  } catch (error) {
    return fail(error);
  }
}

export async function deletePost(postId: number): Promise<{ ok: true } | Fail> {
  try {
    await ajax.delete(`/posts/${postId}`);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function uploadPostPhoto(postId: number, photo: Blob): Promise<{ ok: true; photoId: number } | Fail> {
  const form = new FormData();
  form.append('photo', photo, 'post.jpg');
  try {
    const { data } = await ajax.post(`/posts/${postId}/photos`, form);
    return { ok: true, photoId: (data as { photoId: number }).photoId };
  } catch (error) {
    return fail(error);
  }
}

export async function deletePostPhoto(fileId: number): Promise<{ ok: true } | Fail> {
  try {
    await ajax.delete(`/posts/photos/${fileId}`);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function setPostLike(postId: number, like: boolean): Promise<{ ok: true; liked: boolean; likeCount: number } | Fail> {
  try {
    const { data } = like ? await ajax.put(`/posts/${postId}/like`) : await ajax.delete(`/posts/${postId}/like`);
    const d = data as { liked: boolean; likeCount: number };
    return { ok: true, liked: d.liked, likeCount: d.likeCount };
  } catch (error) {
    return fail(error);
  }
}

export async function fetchComments(
  postId: number,
  after?: number,
): Promise<{ ok: true; comments: PostCommentDTO[]; nextAfter: number | null } | Fail> {
  try {
    const { data } = await ajax.get(`/posts/${postId}/comments`, { params: { after } });
    const d = data as { comments: PostCommentDTO[]; nextAfter: number | null };
    return { ok: true, comments: d.comments, nextAfter: d.nextAfter };
  } catch (error) {
    return fail(error);
  }
}

export async function writeComment(postId: number, commentContent: string): Promise<{ ok: true; comment: PostCommentDTO } | Fail> {
  try {
    const { data } = await ajax.post(`/posts/${postId}/comments`, { commentContent });
    return { ok: true, comment: (data as { comment: PostCommentDTO }).comment };
  } catch (error) {
    return fail(error);
  }
}

export async function updateComment(commentId: number, commentContent: string): Promise<{ ok: true; comment: PostCommentDTO } | Fail> {
  try {
    const { data } = await ajax.put(`/posts/comments/${commentId}`, { commentContent });
    return { ok: true, comment: (data as { comment: PostCommentDTO }).comment };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteComment(commentId: number): Promise<{ ok: true } | Fail> {
  try {
    await ajax.delete(`/posts/comments/${commentId}`);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/** 이미 신고한 대상이면 reason 이 'duplicate' */
export async function reportPostTarget(
  target: { type: 'post' | 'comment'; id: number },
  body: { reportReason: ReportReason; reportContent: string },
): Promise<{ ok: true } | Fail> {
  try {
    await ajax.post(target.type === 'post' ? `/posts/${target.id}/reports` : `/posts/comments/${target.id}/reports`, body);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/** "방금 전 · 5분 전 · 3시간 전 · 2일 전", 일주일이 넘으면 날짜 */
export function postTime(iso: string): string {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return '방금 전';
  if (min < 60) return `${min}분 전`;
  if (min < 60 * 24) return `${Math.floor(min / 60)}시간 전`;
  if (min < 60 * 24 * 7) return `${Math.floor(min / (60 * 24))}일 전`;
  return iso.slice(0, 10).replace(/-/g, '.');
}
