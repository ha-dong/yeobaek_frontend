/**
 * 주소에서 도시 이름 뽑기 (일차 제목 "Day 2 · 후쿠오카 → 교토" 용, 어림 규칙)
 *  - 카카오: "서울 종로구 ..." · "제주특별자치도 제주시 ..." · "강원특별자치도 강릉시 ..."
 *  - 구글(ko): "일본 〒810-0001 후쿠오카현 후쿠오카시 주오구 ..." · "일본 도쿄도 신주쿠구 ..."
 *  - 못 찾으면 null
 */
const COUNTRY_WORDS = new Set([
  '대한민국', '한국', '일본', '중국', '대만', '베트남', '태국', '프랑스', '미국', '영국', '독일', '이탈리아', '스페인', '싱가포르', '필리핀', '말레이시아', '인도네시아', '홍콩', '마카오',
  'Japan', 'Korea', 'South', 'China', 'Taiwan', 'Vietnam', 'Thailand', 'France', 'USA', 'United', 'States',
]);
const METRO = new Set(['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종']);

export function cityOf(address: string | null | undefined): string | null {
  if (!address) return null;
  const tokens = address
    .split(/[\s,]+/)
    .filter((t) => t && !/^[\d〒-]/.test(t) && !COUNTRY_WORDS.has(t));
  if (tokens.length === 0) return null;
  for (const t of tokens) {
    if (/(특별시|광역시)$/.test(t)) return t.replace(/(특별시|광역시)$/, '');
    if (t.length > 1 && /(시|市)$/.test(t)) return t.replace(/(시|市)$/, '');
  }
  const first = tokens[0];
  if (METRO.has(first)) return first;
  // 도쿄도 · 교토부 · 오사카부 · 홋카이도 처럼 시가 없으면 첫 행정구역 이름
  if (first.length > 2 && /(도|都|부|府|현|県)$/.test(first)) return first.slice(0, -1);
  return /[가-힣]/.test(first) ? first : null;
}

/** 순서대로 들른 도시 (연달아 같은 도시는 한 번만) — ['후쿠오카', '교토'] */
export function citiesOnTheWay(addresses: (string | null | undefined)[]): string[] {
  const out: string[] = [];
  for (const a of addresses) {
    const c = cityOf(a);
    if (c && out[out.length - 1] !== c) out.push(c);
  }
  return out;
}
