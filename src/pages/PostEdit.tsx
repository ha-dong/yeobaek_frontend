import { logError, RETRY_MESSAGE } from '../api/error';
import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { shrinkPhoto } from '../api/notes';
import { savePlace } from '../api/places';
import {
  CATEGORY_LABEL,
  CONTENT_MAX,
  deletePostPhoto,
  fetchPost,
  PHOTO_MAX,
  PostCategory,
  postPhotoUrl,
  savePost,
  TITLE_MAX,
  uploadPostPhoto,
} from '../api/posts';
import { KIND_LABEL, RecommendKind } from '../api/recommend';
import { fromPlaceDTO } from '../api/trips';
import { ScreenShell } from '../components/ScreenShell';
import { BottomNav, BottomSheet, ConfirmDialog } from '../components/TripParts';
import { camera, chevronRight18, mapPin } from '../components/icons';
import { useAppState } from '../lib/appState';
import { Route, useNav } from '../lib/navigation';
import { getSessionUser } from '../lib/session';
import { currentPosition, DEFAULT_CENTER, isInKorea, lastPosition, MapView, PlacePicker, resolveProvider, type Place } from '../map';

interface NewPhoto {
  key: number;
  blob: Blob;
  url: string;
}

const CATEGORIES: PostCategory[] = ['place', 'talk'];
const KINDS = Object.keys(KIND_LABEL) as RecommendKind[];

/**
 * 자유게시판 글쓰기 · 고치기 (route.id 가 있으면 고치기)
 *  - 장소와 사진은 선택. 장소를 붙이면 종류도 고른다 (AI 추천에서 쓸 값)
 *  - 저장 순서: 장소 → 글 → 지운 사진 → 새 사진
 */
export function PostEdit({ route }: { route: Extract<Route, { name: 'postEdit' }> }) {
  const { back, canGoBack, reset, replace } = useNav();
  const { showToast } = useAppState();
  const postId = route.id;

  const [loading, setLoading] = useState(postId != null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [category, setCategory] = useState<PostCategory>(route.category ?? 'place');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [region, setRegion] = useState<'kakao' | 'google'>(
    route.place ? route.place.provider ?? resolveProvider({ at: route.place }) : 'kakao',
  );
  const [place, setPlace] = useState<Place | undefined>(route.place);
  const [pinned, setPinned] = useState(false); // 검색이 아니라 지도를 눌러 고른 위치 (이름을 직접 적는다)
  const [picking, setPicking] = useState(false); // 지도 시트가 열렸는지
  const [pickRegion, setPickRegion] = useState(region); // 지도 시트에서 보고 있는 지역 (고르기 전까지는 글에 반영하지 않음)
  const [kind, setKind] = useState<RecommendKind | null>(null);
  const [oldPhotos, setOldPhotos] = useState<number[]>([]);
  const [removed, setRemoved] = useState<number[]>([]);
  const [newPhotos, setNewPhotos] = useState<NewPhoto[]>([]);
  const [touched, setTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoKey = useRef(0);
  const urls = useRef<string[]>([]);

  // 미리보기 주소 정리
  useEffect(
    () => () => {
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  useEffect(() => {
    if (postId == null) return undefined;
    let alive = true;
    void fetchPost(postId).then((r) => {
      if (!alive) return;
      setLoading(false);
      if (!r.ok) {
        setLoadError(r.message);
        return;
      }
      if (r.post.memberId !== getSessionUser()?.id) {
        setLoadError('내가 쓴 글만 고칠 수 있어요.');
        return;
      }
      const p = fromPlaceDTO(r.post.place);
      setCategory(r.post.postCategory);
      setTitle(r.post.postTitle);
      setContent(r.post.postContent);
      setPlace(p);
      setKind(r.post.placeKind);
      if (p) setRegion(p.provider ?? resolveProvider({ at: p }));
      setOldPhotos(r.post.photoIds);
    });
    return () => {
      alive = false;
    };
  }, [postId]);

  /** 사용자가 고친 값. 나갈 때 한 번 더 물어보려고 표시해 둔다 */
  const edit = (fn: () => void) => {
    setTouched(true);
    fn();
  };

  const errors = {
    title: title.trim() ? null : '제목을 적어 주세요.',
    content: content.trim() ? null : '내용을 적어 주세요.',
    place: place && !place.name.trim() ? '장소 이름을 적어 주세요.' : null,
    kind: place && !kind ? '어떤 곳인지 골라 주세요.' : null,
  };
  const show = (key: keyof typeof errors) => (submitted ? errors[key] : null);
  const photoCount = oldPhotos.length + newPhotos.length;

  const placeMarkers = useMemo(
    () => (place ? [{ id: 'post-place', position: { lat: place.lat, lng: place.lng }, color: 'accent' as const, selected: true }] : []),
    [place?.lat, place?.lng], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const regionTouched = useRef(false); // 지도 시트에서 국내 · 해외를 직접 골랐는지
  const openPicker = () => {
    regionTouched.current = false;
    setPickRegion(region);
    setPicking(true);
    if (place) return;
    // 회원이 해외에 있으면 해외 지도로 연다 (카카오 지도는 한국만 그릴 수 있다)
    void currentPosition().then((me) => {
      if (me && !isInKorea(me) && !regionTouched.current) setPickRegion('google');
    });
  };
  /** 지도 시작 위치: 지금 보는 지역(국내 · 해외)에 회원이 있으면 그 위치, 아니면 기본 위치 */
  const here = lastPosition();
  const inRegion = !here || isInKorea(here) === (pickRegion === 'kakao');

  const choosePlace = (p: Place) => {
    const byMap = p.id == null && !p.providerPlaceId; // 지도를 눌러 고르면 주소만 있고 이름이 없다
    edit(() => {
      if (p !== place) setKind(null);
      setRegion(pickRegion);
      setPinned(byMap);
      setPlace(byMap && p !== place ? { ...p, name: '', address: p.address || '지도에서 고른 위치' } : p);
    });
    setPicking(false);
  };

  const leave = () => (canGoBack ? back() : reset({ name: 'posts' }));

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    const picked = files.slice(0, PHOTO_MAX - photoCount);
    if (picked.length < files.length) showToast(`사진은 ${PHOTO_MAX}장까지 올릴 수 있어요.`);
    for (const file of picked) {
      try {
        const blob = await shrinkPhoto(file);
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        photoKey.current += 1;
        const photo = { key: photoKey.current, blob, url };
        edit(() => setNewPhotos((l) => (l.length + oldPhotos.length < PHOTO_MAX ? [...l, photo] : l)));
      } catch (error) {
        logError('사진 읽기', error);
        showToast('사진을 읽지 못했어요. 다른 사진을 골라 주세요.', 'error');
      }
    }
  };

  const submit = async () => {
    if (busy) return;
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) {
      showToast('입력하지 않은 항목이 있어요. 표시된 부분을 확인해 주세요.', 'error');
      return;
    }
    setBusy(true);

    let placeId: number | null = null;
    if (place) {
      const saved = place.id != null ? { ok: true as const, place: { id: place.id } } : await savePlace({ ...place, name: place.name.trim() });
      if (!saved.ok) {
        setBusy(false);
        showToast(saved.message ?? RETRY_MESSAGE, 'error');
        return;
      }
      placeId = saved.place.id;
    }

    const r = await savePost({ postCategory: category, postTitle: title.trim(), postContent: content.trim(), placeId, placeKind: place ? kind : null }, postId);
    if (!r.ok) {
      setBusy(false);
      showToast(r.message, 'error');
      return;
    }

    // 글은 이미 저장됐으니 사진이 실패해도 글 화면으로 가고, 실패한 장수만 알린다
    let failed = 0;
    for (const id of removed) if (!(await deletePostPhoto(id)).ok) failed += 1;
    for (const p of newPhotos) if (!(await uploadPostPhoto(r.post.id, p.blob)).ok) failed += 1;
    setBusy(false);
    if (failed > 0) showToast(`글은 저장했지만 사진 ${failed}장을 처리하지 못했어요. 글 고치기에서 다시 시도해 주세요.`, 'error');
    else showToast(postId ? '글을 고쳤어요.' : '이야기를 올렸어요.', 'success');

    // 고치기는 원래 글 화면으로 돌아가고, 새 글은 글쓰기 화면 자리에 방금 쓴 글을 연다
    if (postId && canGoBack) back();
    else replace({ name: 'post', id: r.post.id });
  };

  return (
    <ScreenShell
      frame="Board Edit"
      tone="brand"
      title={postId ? '글 고치기' : '글쓰기'}
      onBack={() => (busy ? undefined : touched ? setConfirmLeave(true) : leave())}
      contentClassName="post-content"
      bottomNav={<BottomNav active="board" />}
    >
      {loading && <p className="empty-day">글을 불러오는 중이에요…</p>}
      {loadError && (
        <p className="profile-load-error" role="alert">
          {loadError}
        </p>
      )}
      {!loading && !loadError && (
        // 모두가 보는 글이라 Enter 로 실수로 올라가지 않게 form 을 쓰지 않고 버튼으로만 저장한다
        <div className="post-form">
          <div className="chip-row" role="group" aria-label="글 분류">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                className={`chip ${c === category ? 'chip-solid' : ''}`}
                aria-pressed={c === category}
                onClick={() => edit(() => setCategory(c))}
              >
                {CATEGORY_LABEL[c]}
              </button>
            ))}
          </div>

          <label className="form-block">
            <span className="form-title">제목</span>
            <input
              className="soft-input"
              value={title}
              maxLength={TITLE_MAX}
              placeholder={category === 'place' ? '예) 경주에서 제일 좋았던 한옥 카페' : '제목을 적어 주세요'}
              aria-invalid={Boolean(show('title')) || undefined}
              onChange={(e) => edit(() => setTitle(e.target.value))}
            />
            {show('title') && <span className="inline-error">{show('title')}</span>}
          </label>

          <label className="form-block">
            <span className="form-title">내용</span>
            {/* data-value: 같은 글을 뒤에 숨겨 두고 그 높이만큼 칸이 커진다 (css .auto-grow) */}
            <span className="auto-grow" data-value={content}>
              <textarea
                className="soft-input"
                value={content}
                maxLength={CONTENT_MAX}
                placeholder={category === 'place' ? '어떤 점이 인상 깊었는지 들려주세요' : '여행 이야기를 자유롭게 적어 주세요'}
                aria-invalid={Boolean(show('content')) || undefined}
                onChange={(e) => edit(() => setContent(e.target.value))}
              />
            </span>
            <span className="form-help post-count">
              {content.length}/{CONTENT_MAX}
            </span>
            {show('content') && <span className="inline-error">{show('content')}</span>}
          </label>

          <div className="form-block">
            <span className="form-title" id="post-place-title">
              장소 (선택)
            </span>
            {place ? (
              <div className="place-card">
                <MapView
                  key={`${place.lat},${place.lng}`}
                  provider={region}
                  center={{ lat: place.lat, lng: place.lng }}
                  zoom={16}
                  markers={placeMarkers}
                  className="place-card-map"
                >
                  <button type="button" className="place-card-cover" onClick={openPicker} aria-label={`장소 ${place.name} 바꾸기`} />
                </MapView>
                <button type="button" className="place-card-info" onClick={openPicker} aria-describedby="post-place-title">
                  <span className="place-card-text">
                    <strong>{place.name || '이름 없는 위치'}</strong>
                    <small>{place.address}</small>
                  </span>
                  <span className="place-card-change">
                    바꾸기
                    <img src={chevronRight18} alt="" width={18} height={18} />
                  </span>
                </button>
              </div>
            ) : (
              <button type="button" className="place-empty" onClick={openPicker} aria-describedby="post-place-title">
                <img src={mapPin} alt="" width={22} height={22} />
                <span>
                  <strong>지도에서 장소 찾기</strong>
                  <small>이름으로 검색하거나 지도를 눌러 골라요</small>
                </span>
                <img src={chevronRight18} alt="" width={18} height={18} />
              </button>
            )}
            {place && (
              <button
                type="button"
                className="post-place-remove"
                onClick={() =>
                  edit(() => {
                    setPlace(undefined);
                    setKind(null);
                    setPinned(false);
                  })
                }
              >
                장소 빼기
              </button>
            )}
            {place && pinned && (
              <input
                className="soft-input"
                value={place.name}
                maxLength={40}
                placeholder="장소 이름을 적어 주세요"
                aria-label="장소 이름"
                aria-invalid={Boolean(show('place')) || undefined}
                onChange={(e) => edit(() => setPlace({ ...place, name: e.target.value }))}
              />
            )}
            {show('place') && <span className="inline-error">{show('place')}</span>}
            {place && (
              <div className="chip-row" role="group" aria-label="장소 종류">
                {KINDS.map((k) => (
                  <button key={k} type="button" className={`chip ${k === kind ? 'chip-solid' : ''}`} aria-pressed={k === kind} onClick={() => edit(() => setKind(k))}>
                    {k === 'other' ? '기타' : KIND_LABEL[k]}
                  </button>
                ))}
              </div>
            )}
            {show('kind') && <span className="inline-error">{show('kind')}</span>}
          </div>

          <div className="form-block">
            <span className="form-title">
              사진 (선택) {photoCount}/{PHOTO_MAX}
            </span>
            <div className="photo-row">
              {photoCount < PHOTO_MAX && (
                <button type="button" className="photo-add" onClick={() => fileRef.current?.click()} aria-label="사진 추가">
                  <img src={camera} alt="" width={22} height={22} />
                  <small>사진 추가</small>
                </button>
              )}
              {oldPhotos.map((id, i) => (
                <span key={id} className="photo-thumb">
                  <img src={postPhotoUrl(id)} alt="" />
                  <button
                    type="button"
                    aria-label={`올린 사진 ${i + 1} 빼기`}
                    onClick={() =>
                      edit(() => {
                        setOldPhotos((l) => l.filter((x) => x !== id));
                        setRemoved((l) => [...l, id]);
                      })
                    }
                  >
                    ×
                  </button>
                </span>
              ))}
              {newPhotos.map((p, i) => (
                <span key={p.key} className="photo-thumb">
                  <img src={p.url} alt="" />
                  <button type="button" aria-label={`새 사진 ${i + 1} 빼기`} onClick={() => setNewPhotos((l) => l.filter((x) => x.key !== p.key))}>
                    ×
                  </button>
                </span>
              ))}
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => void onPick(e)} />
          </div>

          <button type="button" className="btn-primary" disabled={busy} onClick={() => void submit()}>
            {busy ? '저장하는 중…' : postId ? '고친 내용 저장' : '올리기'}
          </button>
          <p className="footnote center">올린 글은 여백 회원 모두가 볼 수 있어요.</p>
        </div>
      )}

      {picking && (
        <BottomSheet title="장소 고르기" size="tall" onClose={() => setPicking(false)}>
          <div className="chip-row" role="group" aria-label="장소 검색 지역">
            {(['kakao', 'google'] as const).map((p) => (
              <button key={p} type="button" className={`chip ${p === pickRegion ? 'chip-solid' : ''}`} aria-pressed={p === pickRegion} onClick={() => {
                regionTouched.current = true;
                setPickRegion(p);
              }}>
                {p === 'kakao' ? '국내' : '해외'}
              </button>
            ))}
          </div>
          <PlacePicker
            key={pickRegion}
            provider={pickRegion}
            center={here && inRegion ? here : DEFAULT_CENTER[pickRegion]}
            fromMe={inRegion}
            initial={pickRegion === region ? place : undefined}
            searchNearby={false}
            onCancel={() => setPicking(false)}
            onPick={choosePlace}
          />
        </BottomSheet>
      )}

      {confirmLeave && (
        <ConfirmDialog
          title="글쓰기를 그만둘까요?"
          message="지금까지 적은 내용은 저장되지 않아요."
          confirmLabel="나가기"
          cancelLabel="계속 쓰기"
          onCancel={() => setConfirmLeave(false)}
          onConfirm={() => {
            setConfirmLeave(false);
            leave();
          }}
        />
      )}
    </ScreenShell>
  );
}
