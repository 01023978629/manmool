'use strict';
/* case-checks.cjs — 공개 글(data/site.json insights) 내용 규칙을 한 곳에 (2026-11-29, 사례 올리기 가볍게)

   왜: 사례 한 건을 올릴 때마다 묶음별 검사(tests/recent-cases-*.test.cjs 13개)의 고정값·정규식을 25군데 고쳐야 했다.
   규칙은 대부분 같았다 — 동·호수·전화·주소·좌표·협력사 이름이 없고, 사진에 EXIF 가 없고, 관련 글이 살아 있고…
   이제 규칙은 여기 한 벌이고, 모든 공개 글에 똑같이 적용한다.

   쓰는 곳
     tests/published-posts.test.cjs — 모든 공개 글(+ 생성물)을 이 규칙으로 본다.
     scripts/add-case.mjs          — 사례 작성 폴더의 초안을 올리기 전에 같은 규칙으로 본다(하나라도 걸리면 아무것도 쓰지 않는다).

   글 하나에만 해당하는 대표 지시(예: '이 글에는 우수관을 쓰지 않는다')와 옛 글의 예외는 scripts/post-rules.json 에 있다.
     exempt: { 규칙 id: { slug: '이유' } } — 그 글은 그 규칙을 건너뛴다. 검사는 예외가 정말 필요한지(그 글이 지금 걸리는지)도 본다.
     rules:  [ { id, why, slugs, forbid|require|absent|onlyAs|hidden|section … } ] — 글별 추가 규칙.
   협력사·작업자 이름 같은 낱말은 글자로 두지 않고 scripts/lib/hidden-terms.cjs(sha256)로 대조한다. */
const crypto = require('node:crypto');
const hidden = require('./hidden-terms.cjs');

const BUSINESS_PHONE = '010-2397-8629';
const LEAK_CATEGORIES = Object.freeze(['방수·설비', '누수탐지·수리']);
const PHOTO_MAX_BYTES = 480000;
const PHOTO_MAX_LONG_SIDE = 1600;
const VARIANT_WIDTHS = Object.freeze([480, 960]);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
/* 같은 Buffer 를 여러 번 보는 검사(변이 시험)가 264MB 를 거듭 해시하지 않게 Buffer 별로 기억한다. */
const bufferSha = new WeakMap();
const fileSha = (data) => { if (!bufferSha.has(data)) bufferSha.set(data, sha256(data)); return bufferSha.get(data); };
/** 글 객체 그대로(키 순서 포함)의 sha256 — 예전 묶음 검사의 entryHash 와 같은 계산. */
const entryHash = (entry) => sha256(JSON.stringify(entry));
const isPublished = (a) => !!a && typeof a === 'object' && a.published !== false;
const isCase = (a) => !!(a && a.caseSummary && typeof a.caseSummary === 'object' && Object.keys(a.caseSummary).length);
const validDay = (value) => DAY_RE.test(String(value || '')) && !Number.isNaN(Date.parse(String(value) + 'T00:00:00Z'));

/** scripts/prerender-posts.py article_service() 와 같은 규칙(검사가 생성기를 따로 확인하려고 일부러 베낀다). */
function serviceOf(a) {
  if (Object.hasOwn(a, 'service')) return a.service === 'leak' ? 'leak' : 'interior';
  return LEAK_CATEGORIES.includes(a.category) ? 'leak' : 'interior';
}
/** scripts/prerender-posts.py case_group() 와 같은 규칙. */
function caseGroup(a) {
  if (serviceOf(a) === 'leak') return 'leak';
  const category = String(a.category || '');
  return ['견적', '계약', '보증', '관리', '브랜드', '가이드'].some((w) => category.includes(w)) ? 'info' : 'interior';
}
/** 생성기와 같은 목록 순서: 날짜 내림차순, 같은 날짜는 site.json 순서. */
function sortedPublished(insights) {
  return insights.filter(isPublished).map((a, i) => [a, i])
    .sort((x, y) => (String(y[0].date || '') > String(x[0].date || '') ? 1 : String(y[0].date || '') < String(x[0].date || '') ? -1 : x[1] - y[1]))
    .map(([a]) => a);
}
/** 대표 사례(blog.html FEATURED) — 생성기 순서에서 사례 요약이 있고 정보 글이 아닌 첫 글. */
function featuredSlug(insights) {
  const hit = sortedPublished(insights).find((a) => isCase(a) && caseGroup(a) !== 'info');
  return hit ? hit.slug : null;
}
/** 글들의 최신 수정일(없으면 작업일) — sitemap lastmod 규칙. */
function latestDay(items) {
  return items.map((a) => String(a.updated || a.date || '')).filter(validDay).sort().at(-1) || null;
}
/** 날짜 자리: 이 날짜보다 오래된 첫 글 앞(같은 날짜 글들 뒤). 목록에 오래된 글이 없으면 맨 끝. */
function insertIndex(list, date, dateOf = (x) => x.date) {
  const k = list.findIndex((x) => String(dateOf(x) || '') < String(date || ''));
  return k < 0 ? list.length : k;
}

/** 글이 쓰는 사진·영상 파일(쿼리 뗀 경로, 처음 나온 순서, 중복 없음). */
function mediaFiles(entry) {
  const files = [entry.image, ...(Array.isArray(entry.body) ? entry.body : []).flatMap((b) => [b && b.img, b && b.video, b && b.videoPoster])]
    .filter((f) => typeof f === 'string' && f).map((f) => f.split('?')[0]);
  return [...new Set(files)];
}
/** 사진·영상 파일 내용 지문 — 파일 이름과 sha256 목록의 sha256. 없는 파일은 null 로 넣는다. */
function photosHash(entry, readBytes) {
  return sha256(JSON.stringify(mediaFiles(entry).map((f) => { const b = readBytes(f); return [f, b ? fileSha(b) : null]; })));
}

/* ── 글자 규칙 ───────────────────────────────────────────────────────────────
   글 객체 전체(JSON) 에서 업체 대표번호만 뺀 글자를 본다. scope 'all' = 모든 공개 글, 'case' = 사례 요약이 있는 실제 사례.
   예전 묶음 검사 정규식에서 왔다. 낱말이 흔해서 정직한 문장까지 걸던 것('분리하자'의 '하자', '범위도'의 '위도', '…으로 6천만원'의 '로 6',
   'https://' 의 's:/')은 걸리지 않게 다듬었다. 단정·완료 같은 문장 규칙은 글마다 달라 scripts/post-rules.json 의 글별 규칙으로 옮겼다. */
const TEXT_RULES = Object.freeze([
  { id: 'privacy.unit', scope: 'all', why: '동·호수·라인 번호', re: /\d+\s*동\s*\d+\s*호|\d+\s*동(?![가-힣])|(?<![\d제])(?<!제\s)\d+\s*호(?![가-힣])|\d\s*라인/, example: '101동 1203호' },
  { id: 'privacy.floor', scope: 'all', why: '층수(세대를 좁힌다)', re: /\d+\s*층/, example: '15층' },
  { id: 'privacy.road', scope: 'all', why: '도로명·지번 주소', re: /[가-힣]\d{1,3}(?:로|길)(?![가-힣])|(?<!으)(?:로|길)\s*\d+|번길|\d+\s*번지/, example: '계룡로 123번길' },
  { id: 'privacy.path', scope: 'all', why: '내 PC 경로·드라이브 id', re: /sourcePath|sourceFile|driveId|file:\/\/|(?<![A-Za-z0-9])[A-Za-z]:[\\/]|[\\/]Users[\\/]/, example: 'C:\\Users\\me\\photo.jpg' },
  { id: 'privacy.coords', scope: 'all', why: '위치 좌표', re: /GPS|좌표|(?<![가-힣])위도|(?<![가-힣])경도|\d{1,3}\.\d{4,}/, example: '36.35041, 127.38455' },
  { id: 'privacy.phone', scope: 'all', why: '업체 대표번호(010-2397-8629) 말고 전화번호', re: /01[016789][- .]?\d{3,4}[- .]?\d{4}|(?<!\d)\d{2,3}-\d{3,4}-\d{4}(?!\d)/, example: '010-1234-5678' },
  { id: 'privacy.email', scope: 'all', why: '전자우편 주소', re: /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/, example: 'someone@example.com' },
  { id: 'copy.claims', scope: 'all', why: '과장 표현(최저가·100%·평생 보증…)', re: /100%|평생 보증|최저가|무조건|업계 1위|완벽/, example: '최저가 보장' },
  { id: 'case.money', scope: 'case', why: '사례 글의 금액', re: /\d[\d,.]*\s*(?:천|만|억)\s*원|\d{1,3}(?:,\d{3})+\s*원|\d+\s*원(?![가-힣])|₩|평당/, example: '350만 원' },
  { id: 'case.customer', scope: 'case', why: '고객 이름·호칭', re: /고객님|사장님|사모님|[가-힣]{2,3}\s?씨(?![가-힣])/, example: '김철수 씨' },
  { id: 'case.estimate', scope: 'case', why: '견적·발주·예산', re: /견적번호|견적서|발주|예산/, example: '견적서 기준' },
]);
const textOf = (entry) => JSON.stringify(entry).split(BUSINESS_PHONE).join('');
/* hidden-terms 의 모든 묶음을 한 번에 — 글자 수별로 한 번씩만 훑는다(묶음마다 따로 훑으면 느리다). 같은 글자는 한 번만 본다.
   찾는 낱말·결과 꼴은 hidden.findHidden(text) 와 같다(scripts/lib/hidden-terms.cjs). */
function hiddenMatcher(groups) {
  const byLength = new Map();
  for (const [group, entries] of Object.entries(groups)) for (const [length, hash] of entries) {
    if (!byLength.has(length)) byLength.set(length, new Map());
    if (!byLength.get(length).has(hash)) byLength.get(length).set(hash, group);
  }
  const memo = new Map();
  return (text) => {
    if (memo.has(text)) return memo.get(text);
    const chars = Array.from(String(text));
    let hit = null;
    for (const [length, hashes] of byLength) {
      for (let i = 0; !hit && i + length <= chars.length; i += 1) {
        const group = hashes.get(sha256(chars.slice(i, i + length).join('')));
        if (group) hit = { group, length, index: i };
      }
      if (hit) break;
    }
    if (memo.size > 2000) memo.clear();
    memo.set(text, hit);
    return hit;
  };
}
const findHiddenAll = hiddenMatcher(hidden.GROUPS);

/* ── JPEG ──────────────────────────────────────────────────────────────── */
/** 마커를 따라 APP·COM·크기를 읽는다(외부 라이브러리 없이). 같은 Buffer 는 한 번만 읽는다. */
const jpegCache = new WeakMap();
function inspectJpeg(data) {
  if (Buffer.isBuffer(data) && jpegCache.has(data)) return jpegCache.get(data);
  const info = readJpeg(data);
  if (Buffer.isBuffer(data)) jpegCache.set(data, info);
  return info;
}
function readJpeg(data) {
  const info = { ok: false, apps: [], comment: false, width: 0, height: 0, exif: false, xmp: false };
  if (!Buffer.isBuffer(data) || data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) return info;
  let i = 2;
  while (i < data.length) {
    if (data[i++] !== 0xff) return info;
    while (data[i] === 0xff) i++;
    const marker = data[i++];
    if (marker === 0xda || marker === 0xd9) { info.ok = info.width > 0; break; }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (i + 2 > data.length) return info;
    const len = data.readUInt16BE(i);
    if (len < 2 || i + len > data.length) return info;
    if (marker >= 0xe0 && marker <= 0xef) info.apps.push(marker - 0xe0);
    if (marker === 0xfe) info.comment = true;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) { info.height = data.readUInt16BE(i + 3); info.width = data.readUInt16BE(i + 5); }
    i += len;
  }
  info.exif = data.indexOf(Buffer.from('Exif\0\0')) >= 0;
  info.xmp = data.indexOf(Buffer.from('http://ns.adobe.com/xap/')) >= 0;
  return info;
}
const variantPath = (file, width) => file.replace('assets/cases/', 'assets/cases/resized/').replace(/\.jpe?g$/i, `-${width}w.jpg`);

/** 공개 사진 한 장의 규칙 위반 [{rule, detail}] — 원본(variant=false) 또는 축소본. */
function photoViolations(file, data, { variant = false } = {}) {
  const out = [];
  const add = (rule, detail) => out.push({ rule, detail: `${file}: ${detail}` });
  const jpg = inspectJpeg(data);
  if (!jpg.ok) { add('photo.jpeg', 'JPEG 로 읽히지 않는다'); return out; }
  if (jpg.exif || jpg.xmp || jpg.apps.includes(1)) add('photo.metadata', 'EXIF/XMP(APP1) 가 남아 있다 — 위치·기기 정보가 새어 나갈 수 있다');
  const others = jpg.apps.filter((n) => n !== 0 && n !== 1);
  if (others.length) add('photo.app0Only', `APP0(JFIF) 말고 다른 머리(APP${[...new Set(others)].join(',APP')})가 있다 — ICC·C2PA·IPTC 같은 덧붙은 정보`);
  if (jpg.comment) add('photo.comment', 'JPEG 주석(COM)이 있다');
  if (!variant && data.length > PHOTO_MAX_BYTES) add('photo.size', `${data.length}바이트 — 공개 사진은 ${PHOTO_MAX_BYTES}바이트 이하`);
  if (!variant && Math.max(jpg.width, jpg.height) > PHOTO_MAX_LONG_SIDE) add('photo.longSide', `긴 변 ${Math.max(jpg.width, jpg.height)}px — ${PHOTO_MAX_LONG_SIDE}px 이하`);
  return out;
}

/* ── 글 하나 ───────────────────────────────────────────────────────────── */
const viol = (rule, slug, detail) => ({ rule, slug, detail });

function structureViolations(a) {
  const out = [];
  const slug = String(a && a.slug || '(slug 없음)');
  const bad = (detail) => out.push(viol('entry.structure', slug, detail));
  if (!a || typeof a !== 'object' || Array.isArray(a)) { bad('글이 객체가 아니다'); return out; }
  if (typeof a.slug !== 'string' || !SLUG_RE.test(a.slug)) bad('slug 는 영문 소문자·숫자·하이픈만');
  if (!validDay(a.date)) bad('date 는 YYYY-MM-DD');
  if (Object.hasOwn(a, 'updated') && (!validDay(a.updated) || String(a.updated) < String(a.date))) bad('updated 는 YYYY-MM-DD 이고 date 보다 이르면 안 된다');
  for (const key of ['title', 'category', 'excerpt']) if (typeof a[key] !== 'string' || !a[key].trim()) bad(`${key} 가 비었다`);
  if (!Array.isArray(a.body) || !a.body.length || !a.body.every((b) => b && typeof b.h === 'string' && b.h.trim() && typeof b.p === 'string')) bad('body 는 {h, p} 문단 목록');
  if (Object.hasOwn(a, 'service') && !['leak', 'interior'].includes(a.service)) bad('service 는 leak 또는 interior');
  if (Object.hasOwn(a, 'published') && typeof a.published !== 'boolean') bad('published 는 true/false');
  if (Object.hasOwn(a, 'relatedSlugs') && !(Array.isArray(a.relatedSlugs) && a.relatedSlugs.every((s) => typeof s === 'string'))) bad('relatedSlugs 는 slug 목록');
  if (Object.hasOwn(a, 'caseSummary') && !(isCase(a) && ['site', 'issue', 'work', 'result'].every((k) => typeof a.caseSummary[k] === 'string' && a.caseSummary[k].trim()))) bad('caseSummary 는 site·issue·work·result 를 모두 채운다');
  if (Object.hasOwn(a, 'consultation') && !(a.consultation && ['photos', 'scope'].every((k) => typeof a.consultation[k] === 'string' && a.consultation[k].trim()))) bad('consultation 은 photos·scope 를 모두 채운다');
  return out;
}

/**
 * 글 하나의 공통 규칙 위반(예외 거르기 전).
 * ctx = { published: Map<slug, 글>(이 글 포함 공개 글 전부), redirects: Set<옛 slug>, readBytes(rel) → Buffer|null, variants: true|false }
 */
function entryViolations(a, ctx) {
  const out = structureViolations(a);
  if (out.length && !(a && typeof a.slug === 'string')) return out;
  const slug = a.slug;
  const text = textOf(a);
  for (const rule of TEXT_RULES) {
    if (rule.scope === 'case' && !isCase(a)) continue;
    const m = text.match(rule.re);
    if (m) out.push(viol(rule.id, slug, `${rule.why} — "${m[0]}"`));
  }
  const hit = findHiddenAll(text);
  if (hit) out.push(viol('privacy.hidden', slug, hidden.describeHidden(hit)));

  const dated = slug.match(/-(\d{8})$/);
  if (dated && dated[1] !== String(a.date || '').replaceAll('-', '')) out.push(viol('slug.date', slug, `slug 끝 날짜 ${dated[1]} 와 date ${a.date} 가 다르다`));
  const body = Array.isArray(a.body) ? a.body : [];
  const figures = body.filter((b) => b && b.img);
  for (const [, n] of String(a.excerpt || '').matchAll(/사진\s*(\d+)\s*장/g)) {
    if (Number(n) !== figures.length) out.push(viol('excerpt.photoCount', slug, `소개글은 '사진 ${n}장' 인데 본문 사진은 ${figures.length}장`));
  }
  for (const b of figures) {
    if (!(typeof b.imgAlt === 'string' && b.imgAlt.trim() && typeof b.imgCaption === 'string' && b.imgCaption.trim())) out.push(viol('figure.text', slug, `${b.img}: 사진 설명(imgAlt)·캡션(imgCaption)이 다 있지 않다`));
  }
  for (const b of body) {
    for (const [, n] of String((b && b.h) || '' ).concat(' ', String((b && b.p) || '')).matchAll(/(\d+)번 사진/g)) {
      if (Number(n) < 1 || Number(n) > figures.length) out.push(viol('figure.refs', slug, `'${n}번 사진' — 사진은 ${figures.length}장`));
    }
  }
  if (a.image) {
    if (!(typeof a.imageAlt === 'string' && a.imageAlt.trim())) out.push(viol('cover.alt', slug, '표지 사진 설명(imageAlt)이 없다'));
    if (!figures.some((b) => b.img === a.image)) out.push(viol('cover.inBody', slug, `표지(${a.image})가 본문 사진 가운데 하나가 아니다`));
  } else if (serviceOf(a) === 'leak') {
    out.push(viol('leak.cover', slug, '누수 글은 누수 쪽 카드에 쓸 표지 사진(image)이 있어야 한다'));
  }
  for (const b of body) {
    if (!/알아 두면 좋은 점/.test(String((b && b.h) || ''))) continue;
    if (b.img || !String(b.p || '').startsWith('아래는 이 현장에서 확인한 내용이 아니라, ') || !/일반적으로 정리한 것입니다/.test(String(b.p || ''))) {
      out.push(viol('guide.disclaimer', slug, `'${b.h}' — 일반 안내 문단은 사진 없이 '아래는 이 현장에서 확인한 내용이 아니라, …일반적으로 정리한 것입니다' 로 밝힌다`));
    }
  }
  const related = Array.isArray(a.relatedSlugs) ? a.relatedSlugs : [];
  if (new Set(related).size !== related.length) out.push(viol('related.valid', slug, 'relatedSlugs 에 같은 글이 두 번 있다'));
  for (const r of related) {
    const b = ctx.published.get(r);
    if (r === slug) out.push(viol('related.valid', slug, '관련 글이 자기 자신이다'));
    else if (ctx.redirects && ctx.redirects.has(r)) out.push(viol('related.valid', slug, `관련 글 ${r} 은 내린 글의 옛 주소다(scripts/post-redirects.json) — 대신 올린 글을 걸어라`));
    else if (!b) out.push(viol('related.valid', slug, `관련 글 ${r} 이 공개 글이 아니다`));
    else if (serviceOf(b) !== serviceOf(a)) out.push(viol('related.valid', slug, `관련 글 ${r} 은 다른 서비스(${serviceOf(b)})다`));
  }

  for (const file of mediaFiles(a)) {
    const data = ctx.readBytes(file);
    if (!data) { out.push(viol('media.exists', slug, `${file} 파일이 없다`)); continue; }
    if (!/\.jpe?g$/i.test(file)) continue;
    for (const v of photoViolations(file, data)) out.push(viol(v.rule, slug, v.detail));
    if (ctx.variants !== false && file.startsWith('assets/cases/')) {
      const original = inspectJpeg(data);
      for (const width of VARIANT_WIDTHS) {
        const rel = variantPath(file, width);
        const small = ctx.readBytes(rel);
        if (!small) { out.push(viol('photo.variants', slug, `${rel} 축소본이 없다`)); continue; }
        const info = inspectJpeg(small);
        if (!info.ok || info.width > Math.min(width, original.width || width) || small.length >= data.length) out.push(viol('photo.variants', slug, `${rel}: 폭 ${info.width}px·${small.length}바이트 — 목표 폭 이하이고 원본보다 작아야 한다`));
        for (const v of photoViolations(rel, small, { variant: true })) out.push(viol(v.rule, slug, v.detail));
      }
    }
  }
  return out;
}

/* ── 글별 규칙(scripts/post-rules.json rules) ───────────────────────────── */
/** 'caseSummary.result' · 'body[-1].p' · 'figures[-2].imgAlt' · 'text' 같은 경로. figures = 사진 있는 문단, text = 글 JSON. */
function resolvePath(a, spec) {
  let cur = { ...a, figures: (a.body || []).filter((b) => b && b.img), text: JSON.stringify(a) };
  for (const part of String(spec).split('.')) {
    const m = part.match(/^([A-Za-z]+)(?:\[(-?\d+)\])?$/);
    if (!m || cur == null) return undefined;
    cur = cur[m[1]];
    if (m[2] !== undefined) cur = Array.isArray(cur) ? cur.at(Number(m[2])) : undefined;
  }
  return cur;
}
const RELATED_BLOCK = /<div class="post-related">[\s\S]*?<\/div>\s*<\/div>/;
function stripRendered(textValue, strip, a) {
  let s = String(textValue || '');
  if (strip.includes('related')) s = s.replace(RELATED_BLOCK, '');
  if (strip.includes('script')) s = s.replace(/<script\b[\s\S]*?<\/script>/g, '');
  if (strip.includes('nav')) s = s.replace(/<nav\b[\s\S]*?<\/nav>/g, '');
  if (strip.includes('category') && a.category) s = s.split(a.category).join('');
  return s;
}
/**
 * 글 하나에 걸린 글별 규칙 위반. rendered = { page, leakCard, listCard, rssItem, leakIndex, areaCard } (없으면 그 대상은 건너뛴다 — 올리기 전 초안).
 * 대상 'entry' = 글 JSON 전체, 'own' = 분류(category) 칸을 뺀 글 JSON.
 */
function postRuleViolations(a, rules, rendered = null) {
  const out = [];
  for (const rule of (rules && Array.isArray(rules.rules) ? rules.rules : [])) {
    if (!Array.isArray(rule.slugs) || !rule.slugs.includes(a.slug)) continue;
    const bad = (detail) => out.push(viol(`rule:${rule.id}`, a.slug, `${rule.why || rule.id} — ${detail}`));
    if (rule.forbid) {
      const re = new RegExp(rule.forbid, rule.flags || '');
      for (const target of rule.in || ['entry']) {
        let value;
        if (target === 'entry') value = JSON.stringify(a);
        else if (target === 'own') { const { category, ...rest } = a; value = JSON.stringify(rest); }
        else if (rendered && Object.hasOwn(rendered, target)) value = stripRendered(rendered[target], rule.strip || ['related'], a);
        else continue;
        const m = String(value ?? '').match(re);
        if (m) bad(`${target} 에 "${m[0]}"`);
      }
    }
    for (const req of rule.require || []) {
      const value = resolvePath(a, req.path);
      if (typeof value !== 'string' || !new RegExp(req.match, req.flags || '').test(value)) bad(`${req.path} 가 /${req.match}/ 와 맞지 않는다`);
    }
    for (const field of rule.absent || []) if (Object.hasOwn(a, field)) bad(`${field} 칸이 없어야 한다`);
    for (const [word, phrase] of rule.onlyAs || []) {
      const text = JSON.stringify(a);
      const count = (s) => text.split(s).length - 1;
      if (count(word) !== count(phrase)) bad(`"${word}" 는 늘 "${phrase}" 로만 쓴다(${count(word)}번 중 ${count(phrase)}번)`);
    }
    if (rule.hidden && rule.hidden.length) {
      const hit = hidden.findHidden(JSON.stringify(a), ...rule.hidden);
      if (hit) bad(hidden.describeHidden(hit));
    }
    if (rule.section) {
      const s = (a.body || []).find((b) => new RegExp(rule.section.heading).test(String(b.h || '')));
      if (!s) bad(`'${rule.section.heading}' 문단이 없다`);
      else {
        if (rule.section.noImage && s.img) bad(`'${rule.section.heading}' 문단에 사진이 없어야 한다`);
        for (const m of rule.section.match || []) if (!new RegExp(m).test(String(s.p || ''))) bad(`'${rule.section.heading}' 문단이 /${m}/ 와 맞지 않는다`);
      }
    }
  }
  return out;
}

/** 예외(post-rules.json exempt)를 거른다. used = 실제로 쓴 예외 'rule|slug'. */
function applyExemptions(violations, rules) {
  const exempt = (rules && rules.exempt) || {};
  const used = new Set();
  const kept = [];
  for (const v of violations) {
    const reason = exempt[v.rule] && exempt[v.rule][v.slug];
    if (typeof reason === 'string' && reason.trim()) used.add(`${v.rule}|${v.slug}`);
    else kept.push(v);
  }
  return { kept, used };
}

/* ── 누수 쪽(leak.html #cases) 카드 ──────────────────────────────────────── */
/**
 * 카드가 붙을 글 slug 순서 — scripts/prerender-posts.py leak_card_plan() 과 같은 규칙.
 * 모든 공개 누수 글에 카드 한 장(cards.noCard 의 옛 글만 빼고). 옛 카드는 cards.order 순서 그대로,
 * 그 밖의 글은 생성기 목록 순서(날짜 내림차순)로 하나씩 '이 날짜보다 오래된 첫 카드 앞'에 끼운다.
 */
function leakCardPlan(insights, cards) {
  const sorted = sortedPublished(insights);
  const by = new Map(sorted.map((a) => [a.slug, a]));
  const noCard = (cards && cards.noCard) || {};
  const legacy = ((cards && cards.order) || []).filter((s) => by.has(s) && serviceOf(by.get(s)) === 'leak');
  const plan = legacy.map((s) => by.get(s));
  const legacySet = new Set(legacy);
  for (const a of sorted) {
    if (serviceOf(a) !== 'leak' || legacySet.has(a.slug) || Object.hasOwn(noCard, a.slug)) continue;
    plan.splice(insertIndex(plan, a.date), 0, a);
  }
  return plan.map((a) => a.slug);
}

/* ── 홈(index.html #realWork) '최근 현장 기록' 카드 ───────────────────────── */
const HOME_LATEST_COUNT = 3;
const HOME_CASE_IMAGE_RE = /^assets\/cases\/[A-Za-z0-9._-]+\.jpg$/;
/**
 * 홈 카드가 붙을 글 slug 순서 — scripts/prerender-posts.py home_latest_plan() 과 같은 규칙.
 * 생성기 목록 순서(날짜 내림차순)로 훑어, 사례 요약이 있는 인테리어 현장 기록 가운데
 * 대표 사진이 assets/cases/*.jpg 인 글을 장소(place.name)마다 가장 최근 한 편씩, 앞에서 HOME_LATEST_COUNT 편.
 * 누수 사례는 누수 쪽 카드가, 안내 글은 사례 목록의 정보 칸이 맡는다.
 */
function homeLatestPlan(insights) {
  const plan = [];
  const seen = new Set();
  for (const a of sortedPublished(insights)) {
    if (!isCase(a) || caseGroup(a) !== 'interior') continue;
    if (!HOME_CASE_IMAGE_RE.test(String(a.image || ''))) continue;
    const name = String((a.place && a.place.name) || '').trim();
    const key = name ? `place:${name}` : `slug:${a.slug}`;
    if (seen.has(key)) continue;
    seen.add(key);
    plan.push(a.slug);
    if (plan.length === HOME_LATEST_COUNT) break;
  }
  return plan;
}

module.exports = {
  BUSINESS_PHONE, LEAK_CATEGORIES, PHOTO_MAX_BYTES, PHOTO_MAX_LONG_SIDE, VARIANT_WIDTHS, SLUG_RE, TEXT_RULES,
  sha256, entryHash, findHiddenAll, hiddenMatcher, isPublished, isCase, validDay, serviceOf, caseGroup, sortedPublished, featuredSlug, latestDay, insertIndex,
  mediaFiles, photosHash, textOf, inspectJpeg, variantPath, photoViolations, structureViolations, entryViolations,
  resolvePath, stripRendered, postRuleViolations, applyExemptions, leakCardPlan, HOME_LATEST_COUNT, homeLatestPlan,
};
