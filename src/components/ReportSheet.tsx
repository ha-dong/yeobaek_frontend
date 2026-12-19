import { useState } from 'react';
import { REPORT_CONTENT_MAX, REPORT_REASONS, ReportReason, reportPostTarget } from '../api/posts';
import { useAppState } from '../lib/appState';
import { BottomSheet } from './TripParts';

/** 자유게시판 글 · 댓글 신고 창 */
export function ReportSheet({ target, onClose }: { target: { type: 'post' | 'comment'; id: number }; onClose: () => void }) {
  const { showToast } = useAppState();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!reason) {
      setError('신고 이유를 골라 주세요.');
      return;
    }
    if (reason === 'other' && !content.trim()) {
      setError('어떤 점이 문제인지 적어 주세요.');
      return;
    }
    setBusy(true);
    const r = await reportPostTarget(target, { reportReason: reason, reportContent: content.trim() });
    setBusy(false);
    if (!r.ok && r.reason !== 'duplicate') {
      setError(r.message);
      return;
    }
    showToast(r.ok ? '신고를 접수했어요. 관리자가 확인할게요.' : r.message);
    onClose();
  };

  return (
    <BottomSheet
      title={target.type === 'post' ? '글 신고하기' : '댓글 신고하기'}
      onClose={onClose}
      footer={
        <div className="sheet-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            취소
          </button>
          <button type="button" className="btn-primary btn-danger" disabled={busy} onClick={() => void submit()}>
            {busy ? '보내는 중…' : '신고하기'}
          </button>
        </div>
      }
    >
      <div className="post-form">
        <div className="chip-row" role="group" aria-label="신고 이유">
          {REPORT_REASONS.map((r) => (
            <button
              key={r.key}
              type="button"
              className={`chip ${r.key === reason ? 'chip-solid' : ''}`}
              aria-pressed={r.key === reason}
              onClick={() => {
                setReason(r.key);
                setError(null);
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
        <textarea
          className="soft-input"
          rows={3}
          value={content}
          maxLength={REPORT_CONTENT_MAX}
          aria-label="자세한 내용"
          placeholder={reason === 'other' ? '어떤 점이 문제인지 적어 주세요' : '자세한 내용 (선택)'}
          onChange={(e) => setContent(e.target.value)}
        />
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
        <p className="footnote">누가 신고했는지는 글쓴이에게 알리지 않아요.</p>
      </div>
    </BottomSheet>
  );
}
