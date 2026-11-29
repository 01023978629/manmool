'use strict';
/* daejeon-areas.cjs — 대전 구별 현장 기록(scripts/post-areas.json) 규칙 한 곳 (2026-11-29)

   쓰는 곳: scripts/ensure-area-pages.mjs(검사), scripts/add-case.mjs(새 사례를 올릴 때 구 등록).
   규칙(짐작 금지): 대전 현장으로 적힌 실제 사례만, 글에 '대전 ○구' 가 적혔거나 그 구의 동이 적혔을 때만 구를 붙인다.
   동→구 표(DONG_GU)는 글에 구 글자가 없고 동만 있을 때 쓴다. 다른 글이 '대전 ○구 ○○동' 으로 이미 적은 동은 표에 없어도 그 구로 받는다
   (knownDongGu) — 그래서 새 동을 넣을 때 이 표를 고칠 필요는 글에 구 글자도 없고 그 동을 적은 다른 글도 없을 때뿐이다. */
const GU_KEYS = Object.freeze({ '중구': 'jung-gu', '서구': 'seo-gu', '유성구': 'yuseong-gu', '대덕구': 'daedeok-gu', '동구': 'dong-gu' });
const MIN_CASES = 3;
/* 글에 구 글자가 없고 동만 있을 때 받는 대전 동→구 표(이 저장소가 실제로 쓰는 동만 적는다 — 모르는 동은 구 글자가 있어야 받는다). */
const DONG_GU = Object.freeze({
  '관평동': '유성구', '노은동': '유성구', '교촌동': '유성구', '죽동': '유성구', '상대동': '유성구',
  '법동': '대덕구', '송촌동': '대덕구', '목상동': '대덕구',
  '문창동': '중구', '목동': '중구', '문화동': '중구', '오류동': '중구',
  '탄방동': '서구', '둔산동': '서구', '월평동': '서구', '복수동': '서구', '관저동': '서구',
  '용전동': '동구', '낭월동': '동구',
});
const OTHER_CITY = /세종|청주|공주|논산|부여|계룡|금산|옥천|보은|영동|천안|아산|충남|충북|충청/;
const GU_IN_TEXT = /대전\s*(동구|중구|서구|유성구|대덕구)(?![가-힣])/g;
const word = (w) => new RegExp(`(?:^|[^가-힣])${w}(?![가-힣])`);
const isCase = (a) => !!(a && a.caseSummary && Object.keys(a.caseSummary).length);
const publicText = (a) => {
  const place = a.place || {};
  const summary = a.caseSummary || {};
  return [a.title, a.excerpt, place.name, place.address, summary.site, summary.issue, summary.work, summary.result,
    ...(a.body || []).flatMap((s) => [s.h, s.p, s.imgCaption])].filter(Boolean).join('\n');
};

/** 동→구: DONG_GU 에, 글에 그 구가 글자로 적힌 등록 글의 동을 더한다. 서로 다른 구로 적힌 동은 conflicts 에. */
function knownDongGu(postAreas, bySlug) {
  const map = new Map(Object.entries(DONG_GU));
  const conflicts = [];
  for (const [slug, entry] of Object.entries(postAreas || {})) {
    const a = bySlug.get(slug);
    if (!a || !entry || typeof entry.dong !== 'string') continue;
    if (!word(entry.gu).test(publicText(a))) continue;
    if (map.has(entry.dong) && map.get(entry.dong) !== entry.gu) conflicts.push(`${entry.dong}: ${map.get(entry.dong)} · ${entry.gu}(${slug})`);
    else map.set(entry.dong, entry.gu);
  }
  return { map, conflicts };
}

/**
 * 새 사례 하나의 구 등록 {gu, dong?} — 등록하지 않을 글이면 {skip: 이유}, 고쳐야 할 글이면 {error: 이유}.
 * ensure-area-pages 의 ①·② 와 같은 규칙으로 판단한다.
 */
function areaFor(a, postAreas, bySlug) {
  if (!isCase(a)) return { skip: '사례 요약(caseSummary)이 없는 글 — 구별 기록에 넣지 않는다' };
  const text = publicText(a);
  const head = [a.title, (a.place || {}).name].filter(Boolean).join('\n');
  const written = [...new Set([...text.matchAll(GU_IN_TEXT)].map((m) => m[1]))];
  if (!/대전/.test(head) || OTHER_CITY.test(head)) {
    return written.length
      ? { error: `글에 '대전 ${written[0]}' 이 있는데 제목·장소가 대전 현장으로 적혀 있지 않다 — ensure-area-pages 가 막는다(제목·장소를 고치거나 EXCLUDED 에 이유를 적는다)` }
      : { skip: '대전 밖이거나 제목·장소에 대전이 없다 — 구별 기록에 넣지 않는다' };
  }
  if (written.length > 1) return { error: `글에 대전의 구가 둘 이상 적혀 있다(${written.join('·')}) — 한 현장은 한 구` };
  const { map } = knownDongGu(postAreas, bySlug);
  // 동: 장소 이름의 '○○동' 낱말, 없으면 제목에 적힌 아는 동(표·다른 글로 확인된 동만 — '이동' 같은 낱말을 동으로 읽지 않게).
  const isDong = (t) => /^[가-힣0-9]{1,6}동$/.test(t) && !Object.hasOwn(GU_KEYS, t) && word(t).test(text);
  const dong = String((a.place || {}).name || '').split(/\s+/).find(isDong)
    || String(a.title || '').split(/[\s｜|·,]+/).find((t) => isDong(t) && map.has(t));
  let gu = written[0];
  if (!gu && dong && map.has(dong)) gu = map.get(dong);
  if (!gu) return { skip: `글에 '대전 ○구' 도, 아는 동도 없다${dong ? `(${dong})` : ''} — 짐작하지 않는다. 넣으려면 글에 구를 적는다` };
  if (dong && map.has(dong) && map.get(dong) !== gu) return { error: `${dong} 은 대전 ${map.get(dong)} 인데 글에는 ${gu} 로 적혀 있다` };
  return dong ? { gu, dong } : { gu };
}

module.exports = { GU_KEYS, MIN_CASES, DONG_GU, OTHER_CITY, word, isCase, publicText, knownDongGu, areaFor };
