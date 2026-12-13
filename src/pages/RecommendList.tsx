import { ReactNode, useEffect, useState } from 'react';
import { ScreenShell } from '../components/ScreenShell';
import { BellButton, BottomNav } from '../components/TripParts';
import { sparkles, thumbsDown, thumbsUpWhite } from '../components/icons';
import { KIND_LABEL, pickKey, RecommendPick } from '../api/recommend';
import { useAppState } from '../lib/appState';
import { Route, useNav } from '../lib/navigation';
import { formatDuration } from '../lib/nearby';
import { MAX_COUNT, useGapRecommend } from '../hooks/useRecommend';
<<<<<<< HEAD
import { photoCredit, usePlacePhoto } from '../hooks/usePlacePhoto';
=======
>>>>>>> 7128e3ea7431b710e73b2723048336373e5f980a

/**
 * Mobile 14 AI Suggestions · 여백에 맞는 장소
 *  그날 가장 긴 빈 시간에 들를 곳을 서버(POST /api/recommend/gap)에 물어본다.
 *  서버: 카카오(국내) · 구글(해외)로 근처 장소 검색 → 거리 · 시간 점수 → Gemini 가 3곳을 고르고 이유를 쓴다.
 */
export function RecommendList({ route }: { route: Extract<Route, { name: 'suggestions' }> }) {
  const { back, canGoBack, reset } = useNav();
  const { showToast } = useAppState();
  const n = useGapRecommend(route.tripId, route.day);
  const [asking, setAsking] = useState<string | null>(null);

  useEffect(() => {
    if (!n.trip) reset({ name: 'schedules' });
  }, [n.trip, reset]);

  if (!n.trip) return null;

  const shell = (children: ReactNode) => (
    <ScreenShell
      frame="Mobile 14 AI Suggestions"
      tone="brand"
      title="여백에 맞는 장소"
      onBack={canGoBack ? back : () => reset({ name: 'schedules' })}
      trailing={<BellButton />}
      contentClassName="nearby-content"
      bottomNav={<BottomNav active="schedule" />}
    >
      {children}
    </ScreenShell>
  );

  // 추천받을 빈 시간이 없을 때
  if (n.target === 'none' || n.target === 'saving') {
    return shell(
      <div className="empty-day">
        {n.target === 'saving' ? (
          <>
            일정을 저장하고 있어요.
            <br />
            잠시 후 다시 시도해 주세요.
            <br />
            <button type="button" className="link-button" onClick={n.retry}>
              다시 시도
            </button>
          </>
        ) : (
          <>
            추천할 빈 시간이 없어요.
            <br />
            일정 사이에 1시간 30분 이상 비어 있고,
            <br />
            앞뒤 일정 중 한 곳에 장소가 있어야 해요.
          </>
        )}
      </div>,
    );
  }

  const { before, after } = n.target;
  const gapMinutes = n.state.status === 'done' ? minutesBetween(n.state.result.gapStart, n.state.result.gapEnd) : n.target.minutes;
  const result = n.state.status === 'done' ? n.state.result : null;

  return shell(
    <>
      <section className="gap-tile" aria-label="남은 여백">
        <img src={sparkles} alt="" width={22} height={22} />
        <div>
          <strong>남은 여백 {formatDuration(gapMinutes)}</strong>
          <span>
            {before.place} 이후 · {after.time} {after.place} 일정은 유지해요
          </span>
        </div>
      </section>

      <section className="rec-summary">
        <div className="section-row">
          <div>
            <h2>
              추천 {n.visible.length}개 / 최대 {MAX_COUNT}개
            </h2>
            <p>동선 · 남은 시간에 맞춰 3개 추천 · 원할 때 2개 더 보기</p>
          </div>
          <span className="chip chip-soft">AI 추천</span>
        </div>
      </section>

      {n.state.status === 'loading' && (
        <div className="empty-day" role="status">
          근처 장소를 찾고 AI가 고르는 중이에요…
        </div>
      )}

      {n.state.status === 'error' && (
        <div className="empty-day" role="alert">
          {n.state.message}
          <br />
          <button type="button" className="link-button" onClick={n.retry}>
            다시 시도
          </button>
        </div>
      )}

      {result && result.picks.length === 0 && (
        <div className="empty-day">{result.message ?? '근처에서 이 시간에 들를 만한 곳을 찾지 못했어요.'}</div>
      )}

      {result && result.picks.length > 0 && n.visible.length === 0 && (
        <div className="empty-day">
          추천할 장소를 모두 확인했어요.
          <br />
          <button type="button" className="link-button" onClick={n.restore}>
            숨긴 추천 다시 보기
          </button>
        </div>
      )}

      {n.visible.map((p) => {
        const id = pickKey(p);
        return (
          <div key={id} className="sugg-group">
            <SuggestionCard place={p} onLike={() => n.like(p)} onDislike={() => setAsking(id)} asking={asking === id} />
            {asking === id && (
              <section className="ask-card" role="dialog" aria-labelledby={`ask-${id}`}>
                <h3 id={`ask-${id}`}>다른 장소로 추천할까요?</h3>
                <p>
                  예: 이 카드만 다른 장소로 바꿔요.
                  <br />
                  아니오: 현재 추천을 유지해요.
                  <br />
                  일정에는 추가하지 않아요.
                </p>
                <div className="vote-row">
                  <button
                    type="button"
                    className="btn-vote is-like"
                    onClick={() => {
                      setAsking(null);
                      n.dislike(p);
                    }}
                  >
                    예
                  </button>
                  <button
                    type="button"
                    className="btn-vote"
                    onClick={() => {
                      setAsking(null);
                      showToast('현재 추천을 그대로 둘게요.');
                    }}
                  >
                    아니오
                  </button>
                </div>
              </section>
            )}
          </div>
        );
      })}

      {result && n.canExpand && (
        <button type="button" className="btn-outline" onClick={n.expand}>
          2개 더 보기
        </button>
      )}

      <p className="footnote">
        이동 시간은 직선 거리로 어림한 예상이에요. 좋아요는 일정에 추가하고 싫어요는 추가하지 않아요. 방문 전 운영시간과 예약
        조건을 확인해 주세요.
        {result && !result.aiUsed && ' 지금은 AI 연결이 안 돼 거리와 시간 기준으로 골랐어요.'}
        {result?.provider && ` 장소 정보: ${result.provider === 'kakao' ? '카카오' : 'Google'}`}
      </p>
    </>,
  );
}

function minutesBetween(a: string, b: string): number {
  return Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
}

function SuggestionCard({
  place,
  onLike,
  onDislike,
  asking,
}: {
  place: RecommendPick;
  onLike: () => void;
  onDislike: () => void;
  asking: boolean;
}) {
  const id = pickKey(place);
  const name = place.place.placeName;
<<<<<<< HEAD
  const real = usePlacePhoto({
    googlePlaceId: place.place.googlePlaceId,
    name,
    lat: place.place.placeLat,
    lng: place.place.placeLng,
  });
  const credit = photoCredit(real.photo);
=======
>>>>>>> 7128e3ea7431b710e73b2723048336373e5f980a
  const tags = [
    KIND_LABEL[place.kind],
    place.rating != null ? `★ ${place.rating.toFixed(1)}${place.reviewCount ? ` (${place.reviewCount})` : ''}` : null,
    place.openConfirmed ? '영업 중 확인' : null,
    place.detourM < 300 ? '가는 길' : `${(place.detourM / 1000).toFixed(1)}km 더 이동`,
  ].filter(Boolean);
  return (
    <article className={`sugg-card ${asking ? 'is-asking' : ''}`} aria-labelledby={`sugg-${id}`}>
      <div className="sugg-main">
<<<<<<< HEAD
        <div className="sugg-photo-wrap" ref={real.ref}>
          {real.photo ? (
            <img src={real.photo.url} alt={name} width={94} height={100} loading="lazy" />
          ) : (
            <span className="sugg-photo-empty" aria-hidden="true">
              {real.loading ? '' : KIND_LABEL[place.kind]}
            </span>
          )}
          {credit && <small className="photo-credit">{credit}</small>}
        </div>
=======
        <span className="sugg-photo-empty" aria-hidden="true">
          {KIND_LABEL[place.kind]}
        </span>
>>>>>>> 7128e3ea7431b710e73b2723048336373e5f980a
        <div>
          <h3 id={`sugg-${id}`}>{name}</h3>
          <strong>
            이동 예상 {place.moveInMin}분 · 체류 {place.stayMinutes}분 · 여유 {place.slackMin}분
          </strong>
          <span>{tags.join(' · ')}</span>
        </div>
      </div>
      <p>
        {place.ai && <span className="chip chip-soft">AI</span>} {place.reason}
      </p>
      <div className="vote-row">
        <button type="button" className="btn-vote is-like" onClick={onLike} aria-label={`${name} 좋아요 — 일정에 추가`}>
          <img src={thumbsUpWhite} alt="" width={16} height={16} />
          좋아요
        </button>
        <button type="button" className="btn-vote" onClick={onDislike} aria-expanded={asking} aria-label={`${name} 싫어요`}>
          <img src={thumbsDown} alt="" width={16} height={16} />
          싫어요
        </button>
      </div>
    </article>
  );
}
