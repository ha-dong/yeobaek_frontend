import { useCallback, useEffect, useRef, useState } from 'react';
import { COMMENT_MAX, deleteComment, fetchComments, PostCommentDTO, postTime, updateComment, writeComment } from '../api/posts';
import { useAppState } from '../lib/appState';
import { useNav } from '../lib/navigation';
import { getSessionUser } from '../lib/session';
import { pencil, trash } from './icons';
import { ReportSheet } from './ReportSheet';
import { ConfirmDialog } from './TripParts';
import { Avatar } from './WorldParts';

/** 번호 순으로 합친다 (방금 쓴 댓글이 "더 보기"로 다시 와도 한 번만 보이게) */
const merge = (a: PostCommentDTO[], b: PostCommentDTO[]) =>
  [...new Map([...a, ...b].map((c) => [c.id, c])).values()].sort((x, y) => x.id - y.id);

/** 자유게시판 글의 댓글 목록과 쓰기 칸 (오래된 순, 50개씩) */
export function PostComments({ postId, initialCount }: { postId: number; initialCount: number }) {
  const { push } = useNav();
  const { showToast } = useAppState();
  const myId = getSessionUser()?.id;
  const [comments, setComments] = useState<PostCommentDTO[]>([]);
  const [count, setCount] = useState(initialCount);
  const [nextAfter, setNextAfter] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [editing, setEditing] = useState<{ id: number; text: string } | null>(null); // 고치는 중인 내 댓글
  const [reporting, setReporting] = useState<number | null>(null);
  const alive = useRef(true);

  const load = useCallback(
    async (after?: number) => {
      setLoading(true);
      setError(null);
      const r = await fetchComments(postId, after);
      if (!alive.current) return;
      setLoading(false);
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setComments((l) => merge(l, r.comments));
      setNextAfter(r.nextAfter);
    },
    [postId],
  );

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  const submit = async () => {
    const content = text.trim();
    if (!content || busy) return;
    setBusy(true);
    const r = await writeComment(postId, content);
    setBusy(false);
    if (!r.ok) {
      showToast(r.message, 'error');
      return;
    }
    setText('');
    setComments((l) => merge(l, [r.comment]));
    setCount((n) => n + 1);
  };

  const saveEdit = async () => {
    const content = editing?.text.trim();
    if (!editing || !content || busy) return;
    setBusy(true);
    const r = await updateComment(editing.id, content);
    setBusy(false);
    if (!r.ok) {
      showToast(r.message, 'error');
      return;
    }
    setComments((l) => merge(l, [r.comment]));
    setEditing(null);
  };

  const remove = async (id: number) => {
    setDeleting(null);
    const r = await deleteComment(id);
    if (!r.ok) {
      showToast(r.message, 'error');
      return;
    }
    setComments((l) => l.filter((c) => c.id !== id));
    setCount((n) => Math.max(0, n - 1));
    showToast('댓글을 지웠어요.');
  };

  return (
    <section className="post-comments" aria-labelledby="post-comments-title">
      <h3 id="post-comments-title" className="section-title">
        댓글 {count}
      </h3>

      {comments.length > 0 && (
        <ul className="post-comment-list">
          {comments.map((c) => (
            <li key={c.id}>
              <button type="button" className="post-author" onClick={() => push({ name: 'member', memberId: c.memberId })}>
                <Avatar nickname={c.memberAlias} avatar={c.avatarUrl ?? 'initial'} size={28} />
                <span>
                  <strong>{c.memberAlias}</strong>
                  <small>{postTime(c.createdDatetime)}</small>
                </span>
              </button>
              {c.memberId !== myId ? (
                <button type="button" className="post-comment-action" aria-label={`${c.memberAlias} 님 댓글 신고하기`} onClick={() => setReporting(c.id)}>
                  신고
                </button>
              ) : (
                editing?.id !== c.id && (
                  <span className="post-comment-icons">
                    <button type="button" className="icon-button" disabled={busy} aria-label="내 댓글 고치기" title="고치기" onClick={() => setEditing({ id: c.id, text: c.commentContent })}>
                      <img src={pencil} alt="" width={16} height={16} />
                    </button>
                    <button type="button" className="icon-button" aria-label="내 댓글 지우기" title="지우기" onClick={() => setDeleting(c.id)}>
                      <img src={trash} alt="" width={16} height={16} />
                    </button>
                  </span>
                )
              )}
              {editing?.id === c.id ? (
                <div className="post-comment-form post-comment-edit">
                  <textarea
                    className="soft-input"
                    rows={2}
                    autoFocus
                    value={editing.text}
                    maxLength={COMMENT_MAX}
                    aria-label="댓글 고치기"
                    onChange={(e) => setEditing({ id: c.id, text: e.target.value })}
                  />
                  <span className="post-comment-icons">
                    <button type="button" className="btn-small btn-small-ghost" disabled={busy} onClick={() => setEditing(null)}>
                      취소
                    </button>
                    <button type="button" className="btn-small" disabled={busy || !editing.text.trim()} onClick={() => void saveEdit()}>
                      저장
                    </button>
                  </span>
                </div>
              ) : (
                <p>{c.commentContent}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      {loading && <p className="empty-day">댓글을 불러오는 중이에요…</p>}
      {error && (
        <p className="profile-load-error" role="alert">
          {error}{' '}
          <button type="button" className="link-button" onClick={() => void load(nextAfter ?? undefined)}>
            다시 불러오기
          </button>
        </p>
      )}
      {!loading && !error && comments.length === 0 && <p className="empty-day">아직 댓글이 없어요. 첫 댓글을 남겨 보세요.</p>}
      {!loading && !error && nextAfter != null && (
        <button type="button" className="btn-secondary" onClick={() => void load(nextAfter)}>
          댓글 더 보기
        </button>
      )}

      <div className="post-comment-form post-comment-write">
        <input
          type="text"
          className="soft-input"
          value={text}
          maxLength={COMMENT_MAX}
          aria-label="댓글 쓰기"
          placeholder="댓글을 남겨 보세요"
          onChange={(e) => setText(e.target.value)}
        />
        <button type="button" className="btn-small" disabled={busy || !text.trim()} onClick={() => void submit()}>
          {busy ? '올리는 중…' : '남기기'}
        </button>
      </div>

      {deleting != null && (
        <ConfirmDialog
          title="이 댓글을 지울까요?"
          message="지운 댓글은 되돌릴 수 없어요."
          confirmLabel="지우기"
          danger
          onCancel={() => setDeleting(null)}
          onConfirm={() => void remove(deleting)}
        />
      )}
      {reporting != null && <ReportSheet target={{ type: 'comment', id: reporting }} onClose={() => setReporting(null)} />}
    </section>
  );
}
