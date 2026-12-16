'use strict';
/* post-titles.cjs — 화면 제목(15자 이내)과 검색 제목 나누기 (2026-12-14)
 *
 * 왜: 네이버 검색에는 지역·세부 공정이 든 긴 제목이 유리하지만, 화면(글 <h1>·목록 카드·관련 글·누수 쪽 카드·홈 카드)에서는
 * 15자 이내 짧은 제목이 읽기 좋다. 정본은 scripts/post-short-titles.json {slug: '15자 이내 제목'} 이고,
 * 글 객체에 shortTitle·seoTitle 이 있으면 그 값이 먼저다(새 글).
 * scripts/prerender-posts.py 의 display_title·seo_title 과 같은 규칙이어야 한다 — 검사(scripts/ensure-*.mjs)와
 * 화면 시험(tests/*.e2e.cjs)이 이 파일로 기대값을 만든다.
 *
 * 표에 없는 글은 글 제목에서 줄여 쓴다(사례 올리기가 막히지 않게).
 *   화면 제목: 제목의 '｜' 앞 → 지역 앞머리(대전·○구·○동) 떼기 → 15자에서 낱말 경계로 자르기
 *   검색 제목: 제목 전체가 41자 이내면 그대로, 넘으면 '｜' 앞 → 41자에서 낱말 경계로 자르기
 *   ('<검색 제목> · 만물인테리어' 가 50자 안에 들어오는 값이다.)
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const SHORT_TITLES_REL = 'scripts/post-short-titles.json';
const DISPLAY_TITLE_MAX = 15;
const SEO_TITLE_MAX = 41;
const TITLE_BREAK = '｜';
const REGION_HEAD_RE = /^(?:대전광역시|대전|세종특별자치시|세종|충청남도|충남|충청북도|충북)\s+/;
const DISTRICT_HEAD_RE = /^[가-힣]+(?:구|군)\s+/;
const DONG_HEAD_RE = /^[가-힣0-9]+(?:동|읍|면)\s+/;

/** {slug: '화면 제목'} — '_' 로 시작하는 설명 키는 뺀다. */
function loadShortTitles(root = ROOT) {
  const map = {};
  let raw;
  try {
    raw = fs.readFileSync(path.join(root, SHORT_TITLES_REL), 'utf8');
  } catch {
    return map;
  }
  const data = JSON.parse(raw);
  for (const [slug, value] of Object.entries(data)) {
    if (slug.startsWith('_') || typeof value !== 'string') continue;
    const title = value.replace(/\s+/g, ' ').trim();
    if (title) map[slug] = title;
  }
  return map;
}

/** {slug: '검색 제목'} — 표의 '_seo' 칸. 글 제목의 '｜' 앞이 다른 글과 같아 검색 제목이 겹치는 글만 넣는다(2026-12-17). */
function loadSeoTitles(root = ROOT) {
  const map = {};
  let raw;
  try {
    raw = fs.readFileSync(path.join(root, SHORT_TITLES_REL), 'utf8');
  } catch {
    return map;
  }
  const data = JSON.parse(raw)._seo;
  if (!data || typeof data !== 'object') return map;
  for (const [slug, value] of Object.entries(data)) {
    if (slug.startsWith('_') || typeof value !== 'string') continue;
    const title = value.replace(/\s+/g, ' ').trim();
    if (title) map[slug] = title;
  }
  return map;
}

const flat = (value) => String(value || '').replace(/\s+/g, ' ').trim();
/** 글 제목의 '｜' 앞 — 무엇을 했는지가 먼저 오는 자리. */
const titleHead = (title) => flat(String(title || '').split(TITLE_BREAK)[0]);

/** 낱말 경계에서 limit 자 이내로 줄인다(낱말 하나가 넘게 길면 그 낱말을 자른다). */
function clipTitle(value, limit) {
  const text = flat(value);
  if (text.length <= limit) return text;
  let cut = text.slice(0, limit);
  if (cut.includes(' ')) cut = cut.slice(0, cut.lastIndexOf(' '));
  return cut.trim() || text.slice(0, limit).trim();
}

/** 화면에 보이는 제목 — 글의 shortTitle → 표 → 글 제목에서 줄인 값. */
function displayTitle(entry, table = loadShortTitles()) {
  const a = entry || {};
  const given = flat(a.shortTitle || table[a.slug] || '');
  if (given) return clipTitle(given, DISPLAY_TITLE_MAX);
  // 안내 글(견적·계약·보증·공정 설명)은 15자 규칙 대상이 아니다 — 물음·설명 문장이 제목이라 줄이면 뜻이 상한다.
  if (!(a.caseSummary && typeof a.caseSummary === 'object')) return flat(a.title);
  let head = titleHead(a.title) || flat(a.title);
  for (const pattern of [REGION_HEAD_RE, DISTRICT_HEAD_RE, DONG_HEAD_RE]) {
    const stripped = head.replace(pattern, '');
    if (stripped && stripped.length < head.length) head = stripped.trim();
  }
  return clipTitle(head, DISPLAY_TITLE_MAX);
}

/** 검색에 보이는 제목 — 글의 seoTitle → 표의 '_seo' 칸 → 글 제목 전체(41자 이내면) → '｜' 앞 → 줄인 값. */
function seoTitle(entry, table = loadShortTitles(), seoTable = loadSeoTitles()) {
  const a = entry || {};
  const given = flat(a.seoTitle || seoTable[a.slug] || '');
  if (given) return clipTitle(given, SEO_TITLE_MAX);
  const full = flat(a.title);
  if (full.length <= SEO_TITLE_MAX) return full;
  const head = titleHead(full);
  if (head && head.length <= SEO_TITLE_MAX) return head;
  return clipTitle(full, SEO_TITLE_MAX);
}

module.exports = {
  ROOT, SHORT_TITLES_REL, DISPLAY_TITLE_MAX, SEO_TITLE_MAX, TITLE_BREAK,
  loadShortTitles, loadSeoTitles, titleHead, clipTitle, displayTitle, seoTitle,
};
