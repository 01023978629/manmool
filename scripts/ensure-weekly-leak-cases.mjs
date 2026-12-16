import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import T from './lib/post-titles.cjs';

export const WEEKLY_CASES = [
  { slug: 'apartment-basement-cast-iron-pipe-repair', images: [
    'assets/cases/apartment-basement-cast-iron-pipe-repair-cover.jpg',
    'assets/cases/apartment-basement-cast-iron-pipe-repair-1.jpg',
    'assets/cases/apartment-basement-cast-iron-pipe-repair-2.jpg',
    'assets/cases/apartment-basement-cast-iron-pipe-repair-3.jpg',
    'assets/cases/apartment-basement-cast-iron-pipe-repair-4.jpg',
    'assets/cases/apartment-basement-cast-iron-pipe-repair-5.jpg'
  ]},
  { slug: 'apartment-balcony-rain-pipe-replacement', images: [
    'assets/cases/apartment-balcony-rain-pipe-replacement-cover.jpg',
    'assets/cases/apartment-balcony-rain-pipe-replacement-1.jpg',
    'assets/cases/apartment-balcony-rain-pipe-replacement-2.jpg',
    'assets/cases/apartment-balcony-rain-pipe-replacement-3.jpg'
  ]},
  { slug: 'apartment-upper-lower-rain-pipe-repair', images: [
    'assets/cases/apartment-upper-lower-rain-pipe-repair-cover.jpg',
    'assets/cases/apartment-upper-lower-rain-pipe-repair-1.jpg',
    'assets/cases/apartment-upper-lower-rain-pipe-repair-2.jpg',
    'assets/cases/apartment-upper-lower-rain-pipe-repair-3.jpg',
    'assets/cases/apartment-upper-lower-rain-pipe-repair-4.jpg',
    'assets/cases/apartment-upper-lower-rain-pipe-repair-5.jpg'
  ]}
];

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
let mutationChecks = 0;
const allImages = WEEKLY_CASES.flatMap((item) => item.images);

function jpegSize(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  const sof = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
  let offset = 2;
  while (offset + 4 <= buffer.length) {
    if (buffer[offset] !== 0xff) { offset += 1; continue; }
    while (offset < buffer.length && buffer[offset] === 0xff) offset += 1;
    const marker = buffer[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (offset + 2 > buffer.length) return null;
    const length = buffer.readUInt16BE(offset);
    if (length < 2 || offset + length > buffer.length) return null;
    if (sof.has(marker) && length >= 7) {
      return { height: buffer.readUInt16BE(offset + 3), width: buffer.readUInt16BE(offset + 5) };
    }
    offset += length;
  }
  return null;
}

if (WEEKLY_CASES.map((item) => item.images.length).join(',') !== '6,4,6') failures.push('사례별 사진 수는 6,4,6이어야 한다');
if (allImages.length !== 16) failures.push(`전체 사진 수가 ${allImages.length}장이다`);
if (new Set(allImages).size !== allImages.length) failures.push('새 사례 사진 경로가 중복된다');
for (const relative of allImages) {
  const absolute = path.join(ROOT, relative);
  if (!fs.existsSync(absolute)) { failures.push(`사진 없음: ${relative}`); continue; }
  const buffer = fs.readFileSync(absolute);
  if (buffer.length > 500000) failures.push(`사진이 500KB를 넘음: ${relative}`);
  if (buffer.includes(Buffer.from('Exif\0\0', 'binary'))) failures.push(`EXIF가 남음: ${relative}`);
  const size = jpegSize(buffer);
  if (!size) failures.push(`JPEG 치수를 읽을 수 없음: ${relative}`);
  else if (size.width !== 1200 || size.height !== 1600) failures.push(`사진 실측 치수가 1200x1600이 아님: ${relative} ${size.width}x${size.height}`);
}

const expectedContent = [
  // 제목 정정(2026-08-29): 사진 4장 전부 수직관은 기존 관이고 새것은 하부 연결
  // 부속뿐이다 — "우수관 교체"는 사진이 뒷받침하지 않아 "보수·부속 교체"로 내렸다.
  {
    slug: 'apartment-balcony-rain-pipe-replacement',
    date: '2026-08-28',
    publicApartmentName: '한밭우성아파트',
    caseSummarySite: '대전 한밭우성아파트 베란다',
    coverAlt: '수직 우수관 하부 연결부와 바닥 마감 상태'
  },
  {
    slug: 'apartment-upper-lower-rain-pipe-repair',
    date: '2026-08-28',
    publicApartmentName: '목양마을아파트',
    caseSummarySite: '대전 목양마을아파트',
    coverAlt: '수직 우수관과 천장 관통부 현장 상태',
    finalImage: 'assets/cases/apartment-upper-lower-rain-pipe-repair-5.jpg',
    finalAlt: '우수관 하부 연결 부속과 원형 배수구 그릴 설치 상태',
    finalCaption: '우수관 하부 연결 부속과 바닥 배수구 그릴을 설치한 모습'
  },
  {
    slug: 'apartment-basement-cast-iron-pipe-repair',
    date: '2026-08-26',
    publicApartmentName: '유원아파트',
    caseSummarySite: '대전 유원아파트 지하실',
    coverAlt: '지하실 주철관 두 라인에 슬리브 보수를 마친 상태'
  }
];
const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'site.json'), 'utf8'));
const blog = fs.readFileSync(path.join(ROOT, 'blog.html'), 'utf8');
const rss = fs.readFileSync(path.join(ROOT, 'rss.xml'), 'utf8');
const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
const styles = fs.readFileSync(path.join(ROOT, 'css', 'styles.css'), 'utf8');
const leak = fs.readFileSync(path.join(ROOT, 'leak.html'), 'utf8');
const privacy = fs.readFileSync(path.join(ROOT, 'privacy.html'), 'utf8');
const forbiddenPrivacyFields = new Set(['place', 'address', 'location', 'source', 'sourcePath', 'project', 'apartment', 'building', 'unit', 'unitNo', 'gps', 'coordinates', 'latitude', 'longitude']);
const absolutePathPattern = /(?:\b[A-Za-z]:[\\/]|^\\\\|\bfile:\/\/)/i;
const phonePattern = /01[016789](?:[ .-]?\d){7,8}\b/;
const unitPattern = /(?:\d{1,4}\s*(?:동|호)|\d{1,3}\s*[-/]\s*\d{3,4})/;
const detailedAddressPattern = /(?:[가-힣]+(?:로|길)\s*\d+(?:-\d+)?|[가-힣]+(?:동|리|읍|면)\s*\d+(?:-\d+)?|\d+(?:-\d+)?번지)/;
const coordinatePattern = /(?:위도|경도|좌표|GPS|latitude|longitude)\s*[:=]?\s*[+-]?\d{1,3}(?:\.\d+)?/i;
const namedBuildingPattern = /[가-힣]{2,}(?:아파트|빌딩)/;

function hasAllowedBuildingBoundaryViolation(value, allowedName, allowedSuffixes = []) {
  let searchFrom = 0;
  while (searchFrom < value.length) {
    const index = value.indexOf(allowedName, searchFrom);
    if (index < 0) return false;
    const previous = index > 0 ? value[index - 1] : '';
    if (previous && /[\p{L}\p{N}]/u.test(previous)) return true;

    const suffix = value.slice(index + allowedName.length);
    // 승인된 정본의 문장은 바뀔 수 있지만, 다른 단지·별관으로 고유명을 확장하면 안 된다.
    // 아래 검사는 allowedSuffixes에도 앞서므로 오염된 정본을 그대로 허용하지 않는다.
    const extension = suffix.replace(/^(?:에서|의)/u, '').replace(/^[\s(·,\-—]+/u, '');
    if (/^(?:(?:제)?[0-9가-힣]+단지|별관|동관|타워)/u.test(extension)) return true;
    const isApprovedSuffix = !suffix || allowedSuffixes.includes(suffix) || /^[.!?…]+\s*$/u.test(suffix);
    if (!isApprovedSuffix) return true;
    searchFrom = index + allowedName.length;
  }
  return false;
}

function privacyViolations(value, { allowedBuildingNames = [], allowedBuildingSuffixes = {} } = {}) {
  const violations = [];
  const allowedBuildingNameSet = new Set(
    allowedBuildingNames.filter((name) => typeof name === 'string' && name.trim()).map((name) => name.trim())
  );
  function walk(node, keyPath = '') {
    if (Array.isArray(node)) {
      node.forEach((entry, index) => walk(entry, `${keyPath}[${index}]`));
      return;
    }
    if (node && typeof node === 'object') {
      for (const [key, entry] of Object.entries(node)) {
        const nextPath = keyPath ? `${keyPath}.${key}` : key;
        if (forbiddenPrivacyFields.has(key)) violations.push(`${nextPath}: 비공개 필드`);
        walk(entry, nextPath);
      }
      return;
    }
    if (typeof node !== 'string') return;
    if (absolutePathPattern.test(node)) violations.push(`${keyPath}: 절대 경로`);
    if (phonePattern.test(node)) violations.push(`${keyPath}: 전화번호`);
    if (unitPattern.test(node)) violations.push(`${keyPath}: 동호수`);
    if (detailedAddressPattern.test(node)) violations.push(`${keyPath}: 상세 주소`);
    if (coordinatePattern.test(node)) violations.push(`${keyPath}: 좌표`);
    const buildingNames = node.match(new RegExp(namedBuildingPattern.source, 'g')) || [];
    const hasUnknownBuilding = buildingNames.some((name) => !allowedBuildingNameSet.has(name));
    const hasExtendedAllowedBuilding = [...allowedBuildingNameSet].some((name) => (
      hasAllowedBuildingBoundaryViolation(node, name, allowedBuildingSuffixes[name] || [])
    ));
    if (hasUnknownBuilding || hasExtendedAllowedBuilding) violations.push(`${keyPath}: 단지·건물 고유명`);
  }
  walk(value);
  return violations;
}

function escapeMarkup(value) {
  return String(value == null ? '' : value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#x27;');
}

// 생성기를 import하지 않는 독립 계약: 빈 줄은 문단, 단일 줄바꿈은 <br>다.
function renderedParagraphs(value) {
  return String(value == null ? '' : value).replace(/\r\n?/g, '\n')
    .split(/\n[\t ]*\n+/).map((paragraph) => paragraph.trim()).filter(Boolean)
    .map((paragraph) => `<p>${escapeMarkup(paragraph).replaceAll('\n', '<br>')}</p>`).join('');
}

function validIsoDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function latestPublicDay(insights) {
  return (Array.isArray(insights) ? insights : []).filter((item) => item && item.published !== false)
    .map((item) => item.updated || item.date).filter(validIsoDay).sort().at(-1) || '';
}

function latestLinkedCaseDay(insights, markup) {
  // 누수 페이지에서 실제로 소개하는 카드만 날짜에 영향을 준다.
  // 별도 정보 글의 발행 때문에 변경 없는 누수 페이지 날짜를 올리지 않는다.
  const cases = String(markup || '').match(/<section\b[^>]*\bid=["']cases["'][^>]*>([\s\S]*?)<\/section>/i)?.[1] || '';
  const linked = new Set([...cases.matchAll(/<a\b[^>]*\bhref=["']posts\/([a-z0-9-]+)\.html(?:[?#][^"']*)?["']/gi)]
    .map((match) => match[1]));
  return latestPublicDay((Array.isArray(insights) ? insights : []).filter((item) => item && linked.has(item.slug)));
}

function publicTextValues(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(publicTextValues);
  if (value && typeof value === 'object') return Object.values(value).flatMap(publicTextValues);
  return [];
}

function postBodyMarkup(post) {
  const marker = '<div class="post-body">', start = post.indexOf(marker);
  if (start < 0) return '';
  const end = post.indexOf('</div>', start + marker.length);
  return end < 0 ? '' : post.slice(start + marker.length, end);
}

function bodyParagraphViolations({ item, post }) {
  const violations = [], body = postBodyMarkup(post);
  const sections = Array.isArray(item.body) ? item.body : [];
  const headings = [...body.matchAll(/<h2>[\s\S]*?<\/h2>/g)];
  if (headings.length !== sections.length) violations.push('정적 글 본문 소제목 수 불일치');
  sections.forEach((section, index) => {
    const heading = headings[index], expectedHeading = `<h2>${escapeMarkup(section.h)}</h2>`;
    if (!heading || heading[0] !== expectedHeading) { violations.push(`정적 글 본문 ${index + 1} 소제목 불일치`); return; }
    const start = heading.index + heading[0].length;
    const end = headings[index + 1]?.index ?? body.length;
    const sectionMarkup = body.slice(start, end).trim();
    const actual = sectionMarkup.split('<figure class="post-figure">')[0].trim();
    if (actual !== renderedParagraphs(section.p)) violations.push(`정적 글 본문 ${index + 1} 문단 불일치`);
  });
  return violations;
}

if (renderedParagraphs(' 첫 줄\r\n다음 <줄> & "인용"\r\n \r\n둘째 \'문단\'\n\n') !== '<p>첫 줄<br>다음 &lt;줄&gt; &amp; &quot;인용&quot;</p><p>둘째 &#x27;문단&#x27;</p>') failures.push('문단 렌더링 계약 fixture 불일치');
if (latestPublicDay([{ date: '2026-08-28', updated: '2026-09-07' }, { date: '2026-09-04' }, { date: '2099-01-01', published: false }, { date: '2026-02-30' }]) !== '2026-09-07') failures.push('공개 글 수정일 최댓값 fixture 불일치');
const linkedDayFixtures = [
  { slug: 'linked-case', date: '2026-09-07', updated: '2026-09-08' },
  { slug: 'new-guide', date: '2026-09-09', category: '견적·계약 가이드' },
  { slug: 'unlinked-case', date: '2026-09-09', service: 'leak' },
  { slug: 'private-case', date: '2099-01-01', published: false },
  { slug: 'invalid-case', date: '2099-02-30' },
  { slug: 'invalid-update', date: '2099-01-01', updated: 'invalid' }
];
const linkedDayMarkup = '<section id="cases"><a href="posts/linked-case.html">사례</a>'
  + '<a href="posts/private-case.html">비공개</a><a href="posts/invalid-case.html">잘못된 날짜</a>'
  + '<a href="posts/invalid-update.html">잘못된 수정일</a></section>'
  + '<aside><a href="posts/new-guide.html">새 정보 글</a><a href="posts/unlinked-case.html">다른 링크</a></aside>';
if (latestPublicDay(linkedDayFixtures) !== '2026-09-09') failures.push('전체 글 기준 blog/RSS 최신 날짜 fixture 불일치');
if (latestLinkedCaseDay(linkedDayFixtures, linkedDayMarkup) !== '2026-09-08') failures.push('누수 카드 한정 수정일 fixture 불일치');
if (latestLinkedCaseDay(linkedDayFixtures, linkedDayMarkup.replace('posts/linked-case.html', 'posts/absent.html')) !== '') failures.push('유효한 공개 카드 없는 누수 날짜 fixture 불일치');
if (latestLinkedCaseDay(linkedDayFixtures, '<section id="other"><a href="posts/new-guide.html">정보</a></section>') !== '') failures.push('누수 사례 영역 밖 링크가 날짜에 포함된다');
const paragraphFixture = { body: [{ h: '작업 과정', p: '첫 줄\n다음 줄\n\n둘째 <설명>' }] };
const paragraphFixturePost = '<div class="post-body"><h2>작업 과정</h2><p>첫 줄<br>다음 줄</p><p>둘째 &lt;설명&gt;</p></div>';
if (bodyParagraphViolations({ item: paragraphFixture, post: paragraphFixturePost }).length) failures.push('정상 다중 문단 fixture가 차단된다');
for (const [label, post] of [
  ['문단 누락', paragraphFixturePost.replace('<p>둘째 &lt;설명&gt;</p>', '')],
  ['문단 합침', paragraphFixturePost.replace('</p><p>', ' ')],
  ['단일 줄바꿈 누락', paragraphFixturePost.replace('<br>', ' ')],
  ['HTML 이스케이프 누락', paragraphFixturePost.replace('&lt;설명&gt;', '<설명>')]
]) {
  mutationChecks += 1;
  if (!bodyParagraphViolations({ item: paragraphFixture, post }).includes('정적 글 본문 1 문단 불일치')) failures.push(`문단 오염 fixture가 통과했다: ${label}`);
}

const caseSummaryFields = [
  ['site', '현장'],
  ['issue', '문제'],
  ['work', '작업'],
  ['result', '결과']
];

function articleService(item) {
  if (item.service === 'leak' || item.service === 'interior') return item.service;
  return item.category === '방수·설비' || item.category === '누수탐지·수리' ? 'leak' : 'interior';
}

function caseSummaryViolations({ item, post }) {
  const violations = [];
  const summary = item.caseSummary;
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) {
    return ['사례 핵심 요약 데이터가 없다'];
  }

  const expectedKeys = caseSummaryFields.map(([key]) => key);
  const actualKeys = Object.keys(summary);
  if (JSON.stringify(actualKeys) !== JSON.stringify(expectedKeys)) {
    violations.push('사례 핵심 요약 필드가 site·issue·work·result 순서가 아니다');
  }
  for (const [key, label] of caseSummaryFields) {
    const value = summary[key];
    if (typeof value !== 'string' || !value.trim()) {
      violations.push(`사례 핵심 요약 ${label}이 비어 있다`);
      continue;
    }
    if (value.length > 90) violations.push(`사례 핵심 요약 ${label}이 90자를 넘는다`);
  }

  const coverStart = post.indexOf('<div class="post-cover"');
  const coverEnd = coverStart < 0 ? -1 : post.indexOf('</div>', coverStart);
  const summaryStart = post.indexOf('<section class="post-summary"');
  const summaryEnd = summaryStart < 0 ? -1 : post.indexOf('</section>', summaryStart);
  const bodyStart = post.indexOf('<div class="post-body">');
  if (summaryStart < 0 || summaryEnd < 0) {
    violations.push('정적 글에 사례 핵심 요약 카드가 없다');
    return violations;
  }
  if ((post.match(/<section class="post-summary"/g) || []).length !== 1) {
    violations.push('정적 글에 사례 핵심 요약 카드가 한 번만 나오지 않는다');
  }
  if (coverEnd < 0 || summaryStart <= coverEnd || bodyStart <= summaryEnd) {
    violations.push('사례 핵심 요약 카드가 표지와 본문 사이에 있지 않다');
  }

  const summaryMarkup = post.slice(summaryStart, summaryEnd + 10);
  if (!summaryMarkup.includes('aria-labelledby="caseSummaryTitle"')) {
    violations.push('사례 핵심 요약 카드에 접근 가능한 제목 연결이 없다');
  }
  for (const [key, label] of caseSummaryFields) {
    const value = summary[key];
    if (typeof value !== 'string' || !value.trim()) continue;
    if (!summaryMarkup.includes(`<dt>${label}</dt>`)) {
      violations.push(`정적 글 사례 핵심 요약에 ${label} 라벨이 없다`);
    }
    const renderedValue = escapeMarkup(value).replace(/\r?\n/g, '<br>');
    if (!summaryMarkup.includes(`<dd>${renderedValue}</dd>`)) {
      violations.push(`정적 글 사례 핵심 요약 ${label} 내용이 데이터와 다르다`);
    }
  }
  return violations;
}

function relatedServiceViolations({ item, post, insights }) {
  const violations = [];
  insights = (Array.isArray(insights) ? insights : []).filter((entry) => entry && entry.published !== false)
    .slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const relatedStart = post.indexOf('<div class="post-related">');
  const relatedEnd = relatedStart < 0 ? -1 : post.indexOf('<footer class="site-footer">', relatedStart);
  const relatedMarkup = relatedStart < 0 || relatedEnd < 0 ? '' : post.slice(relatedStart, relatedEnd);
  if (!relatedMarkup) return ['다른 인사이트 영역이 없다'];

  const links = [...relatedMarkup.matchAll(/<a class="insight-card" href="([^"/]+)\.html">/g)]
    .map((match) => match[1]);
  const expectedCount = Math.min(3, insights.filter((entry) => entry.slug !== item.slug).length);
  if (links.length !== expectedCount) violations.push(`관련 사례가 ${expectedCount}건이 아니다`);
  if (links.includes(item.slug)) violations.push('관련 사례에 현재 글이 포함됐다');
  if (new Set(links).size !== links.length) violations.push('관련 사례가 중복 노출된다');

  const bySlug = new Map(insights.map((entry) => [entry.slug, entry]));
  const currentService = articleService(item);
  const otherInsights = insights.filter((entry) => entry.slug !== item.slug);
  const sameServiceInsights = otherInsights.filter((entry) => articleService(entry) === currentService);
  const fallbackInsights = otherInsights.filter((entry) => articleService(entry) !== currentService);
  const requested = Array.isArray(item.relatedSlugs) ? item.relatedSlugs : [];
  const preferred = requested.map(slug => sameServiceInsights.find(entry => entry.slug === slug)).filter(Boolean);
  const expectedLinks = [...new Set(preferred.concat(sameServiceInsights, fallbackInsights).map(entry => entry.slug))].slice(0, expectedCount);
  const sameServiceCount = sameServiceInsights.length;
  const priorityCount = Math.min(expectedCount, sameServiceCount);
  links.slice(0, priorityCount).forEach((slug) => {
    if (!bySlug.has(slug) || articleService(bySlug.get(slug)) !== currentService) {
      violations.push('같은 서비스 사례보다 다른 서비스 사례가 먼저 노출된다');
    }
  });
  if (sameServiceCount >= expectedCount && links.some((slug) => !bySlug.has(slug) || articleService(bySlug.get(slug)) !== currentService)) {
    violations.push('같은 서비스 사례가 충분한데 다른 서비스 사례가 노출된다');
  }
  if (JSON.stringify(links) !== JSON.stringify(expectedLinks)) {
    violations.push('관련 사례가 같은 서비스 내 지정 사례 우선·원본 순서를 따르지 않는다');
  }
  return violations;
}

function artifactParityViolations({ item, expected, post, blog, rss }) {
  const violations = [];
  // 2026-12-14: 화면 제목(15자 이내)과 검색 제목(<title>·OG·구조화 데이터)을 나눠 본다.
  const title = escapeMarkup(T.displayTitle(item));
  const searchTitle = escapeMarkup(T.seoTitle(item));
  const excerpt = escapeMarkup(item.excerpt);
  const coverAlt = escapeMarkup(item.imageAlt);
  const imageUrl = `https://01023978629.github.io/manmool/${item.image}`;
  const postTitle = `<h1 class="post-title">${title}</h1>`;
  const postExcerpt = `<p class="post-excerpt">${excerpt}</p>`;

  if (!post.includes(postTitle)) violations.push('정적 글 제목 불일치');
  if (!post.includes(postExcerpt)) violations.push('정적 글 요약 불일치');
  if (!post.includes(`<title>${searchTitle} · 만물인테리어</title>`)) violations.push('SEO title 불일치');
  if (!post.includes(`<meta name="description" content="${excerpt}" />`)) violations.push('SEO description 불일치');
  if (!post.includes(`<meta property="og:title" content="${searchTitle} · 만물인테리어" />`)) violations.push('OG title 불일치');
  if (!post.includes(`<meta property="og:description" content="${excerpt}" />`)) violations.push('OG description 불일치');
  if (!post.includes(`<meta property="og:image" content="${imageUrl}" />`)) violations.push('OG image 불일치');
  if (!post.includes(`<meta name="twitter:card" content="summary_large_image" />`)) violations.push('Twitter card 불일치');
  if (!post.includes(`<meta name="twitter:title" content="${searchTitle} · 만물인테리어" />`)) violations.push('Twitter title 불일치');
  if (!post.includes(`<meta name="twitter:description" content="${excerpt}" />`)) violations.push('Twitter description 불일치');
  if (!post.includes(`<meta name="twitter:image" content="${imageUrl}" />`)) violations.push('Twitter image 불일치');
  if (!post.includes(`"headline": "${searchTitle}"`)) violations.push('JSON-LD headline 불일치');
  if (!post.includes(`"description": "${excerpt}"`)) violations.push('JSON-LD description 불일치');
  if (!post.includes(`"dateModified": "${item.updated || item.date}"`)) violations.push('JSON-LD dateModified 불일치');

  const coverStart = post.indexOf('<div class="post-cover"');
  const coverEnd = coverStart < 0 ? -1 : post.indexOf('</div>', coverStart);
  const cover = coverStart < 0 || coverEnd < 0 ? '' : post.slice(coverStart, coverEnd + 6);
  if (!cover.includes(`alt="${coverAlt}"`)) violations.push('정적 글 표지 설명 불일치');

  if (expected.finalImage) {
    const finalSection = (item.body || []).at(-1) || {};
    const bodyMarker = '<div class="post-body">';
    const bodyStart = post.indexOf(bodyMarker);
    const bodyContentStart = bodyStart < 0 ? -1 : bodyStart + bodyMarker.length;
    const bodyEnd = bodyContentStart < 0 ? -1 : post.indexOf('</div>', bodyContentStart);
    const postBody = bodyContentStart < 0 || bodyEnd < 0 ? '' : post.slice(bodyContentStart, bodyEnd);
    if (!postBody) violations.push('정적 글 본문 영역 없음');

    const heading = `<h2>${escapeMarkup(finalSection.h)}</h2>`;
    const paragraph = renderedParagraphs(finalSection.p);
    const headings = [...postBody.matchAll(/<h2>[\s\S]*?<\/h2>/g)];
    const lastHeading = headings.at(-1);
    if (!lastHeading || lastHeading[0] !== heading) violations.push('정적 글 마지막 소제목 불일치');
    const headingEnd = lastHeading ? lastHeading.index + lastHeading[0].length : -1;
    const paragraphStart = headingEnd < 0 ? -1 : postBody.indexOf(paragraph, headingEnd);
    if (paragraphStart !== headingEnd) violations.push('정적 글 마지막 설명 불일치');

    const figureStart = postBody.lastIndexOf('<figure class="post-figure">');
    const figureEnd = figureStart < 0 ? -1 : postBody.indexOf('</figure>', figureStart);
    const finalFigure = figureStart < 0 || figureEnd < 0 ? '' : postBody.slice(figureStart, figureEnd + 9);
    const expectedImage = `../${expected.finalImage}`;
    if (!finalFigure.includes(`src="${expectedImage}"`)) violations.push('정적 글 마지막 사진 불일치');
    if (!finalFigure.includes(`alt="${escapeMarkup(expected.finalAlt)}"`)) violations.push('정적 글 마지막 사진 설명 불일치');
    if (!finalFigure.includes(`<figcaption>${escapeMarkup(expected.finalCaption)}</figcaption>`)) violations.push('정적 글 마지막 사진 캡션 불일치');
    const paragraphEnd = paragraphStart < 0 ? -1 : paragraphStart + paragraph.length;
    if (paragraphEnd < 0 || figureStart !== paragraphEnd) violations.push('정적 글 마지막 소제목·설명·사진 순서 불일치');
    if (figureEnd < 0 || postBody.slice(figureEnd + 9).trim()) violations.push('정적 글 마지막 사진 뒤에 본문이 남아 있음');

    const expectedImageMarker = `src="${expectedImage}"`;
    const globalExpectedImageStart = post.lastIndexOf(expectedImageMarker);
    if (globalExpectedImageStart >= 0 && (bodyContentStart < 0 || globalExpectedImageStart < bodyContentStart || globalExpectedImageStart >= bodyEnd)) {
      violations.push('정적 글 마지막 사진이 본문 밖에 있음');
    }
    const absoluteFigureStart = figureStart < 0 || bodyContentStart < 0 ? -1 : bodyContentStart + figureStart;
    if (absoluteFigureStart < 0 || post.lastIndexOf('<figure class="post-figure">') !== absoluteFigureStart) {
      violations.push('정적 글 마지막 사진이 본문 마지막이 아님');
    }
  }

  const cardMarker = `href="posts/${expected.slug}.html"`;
  const cardLinkStart = blog.indexOf(cardMarker);
  const cardStart = cardLinkStart < 0 ? -1 : blog.lastIndexOf('<a ', cardLinkStart);
  const cardEnd = cardStart < 0 ? -1 : blog.indexOf('</a>', cardStart);
  const card = cardStart < 0 || cardEnd < 0 ? '' : blog.slice(cardStart, cardEnd + 4);
  if (!card.includes(`<b>${title}</b>`)) violations.push('블로그 카드 제목 불일치');
  if (!card.includes(`<span class="ic-excerpt">${excerpt}</span>`)) violations.push('블로그 카드 요약 불일치');
  if (!card.includes(`alt="${coverAlt}"`)) violations.push('블로그 카드 표지 설명 불일치');

  const canonical = `https://01023978629.github.io/manmool/posts/${expected.slug}.html`;
  const rssLink = `<link>${canonical}</link>`;
  const rssLinkStart = rss.indexOf(rssLink);
  const rssItemStart = rssLinkStart < 0 ? -1 : rss.lastIndexOf('<item>', rssLinkStart);
  const rssItemEnd = rssLinkStart < 0 ? -1 : rss.indexOf('</item>', rssLinkStart);
  const rssItem = rssItemStart < 0 || rssItemEnd < 0 ? '' : rss.slice(rssItemStart, rssItemEnd + 7);
  // RSS 는 크롤러·구독자가 보는 피드라 글 제목 전체를 그대로 둔다(화면 제목과 다르다).
  if (!rssItem.includes(`<title>${escapeMarkup(item.title)}</title>`)) violations.push('RSS 제목 불일치');
  if (!rssItem.includes(`<description>${excerpt}</description>`)) violations.push('RSS 요약 불일치');

  return violations;
}

const privacyFixtures = [
  ...Array.from(forbiddenPrivacyFields, (field) => [`빈 ${field} 필드`, { [field]: '' }]),
  ['Windows 절대 경로', { note: 'C:\\fixtures\\private.jpg' }],
  ['UNC 경로', { note: '\\\\server\\share\\private.jpg' }],
  ['file 경로', { note: 'file:///fixtures/private.jpg' }],
  ['공백 전화번호', { note: '010 1234 5678' }],
  ['점 전화번호', { note: '010.1234.5678' }],
  ['하이픈 전화번호', { note: '010-1234-5678' }],
  ['동호수', { note: '101동 1203호' }],
  ['동호수 조합', { note: '101-1203' }],
  ['도로명 주소', { note: '가람로 12-3' }],
  ['지번 주소', { note: '푸른동 123-4' }],
  ['GPS 필드', { gps: '36.3504, 127.3845' }],
  ['좌표 필드', { coordinates: { latitude: 36.3504, longitude: 127.3845 } }],
  ['좌표 문자열', { note: 'GPS: 36.3504, 127.3845' }],
  ['단지 고유명', { note: '가람아파트' }],
  ['건물 고유명', { note: '푸른빌딩' }]
];
for (const [label, fixture] of privacyFixtures) {
  if (!privacyViolations(fixture).length) failures.push(`개인정보 차단 fixture가 통과했다: ${label}`);
}
if (privacyViolations({ title: '대전 아파트 배관 보수' }).length) failures.push('개인정보 차단 fixture가 일반적인 대전 아파트 표현을 막는다');
const allowedApartment = {
  allowedBuildingNames: ['목양마을아파트'],
  allowedBuildingSuffixes: {
    목양마을아파트: [' 상·하층 배관 보수', '에서 배관을 확인했다', '의 배관을 확인했다']
  }
};
if (privacyViolations({ title: '목양마을아파트 상·하층 배관 보수' }, allowedApartment).length) failures.push('정확히 허용한 아파트명과 승인 문맥이 차단된다');
if (privacyViolations({ title: '목양마을아파트에서 배관을 확인했다' }, allowedApartment).length) failures.push('허용 아파트명 뒤 조사 "에서"가 차단된다');
if (privacyViolations({ title: '목양마을아파트의 배관을 확인했다' }, allowedApartment).length) failures.push('허용 아파트명 뒤 조사 "의"가 차단된다');
if (privacyViolations({ title: '목양마을아파트.' }, allowedApartment).length) failures.push('허용 아파트명 뒤 문장 종료가 차단된다');
if (!privacyViolations({ title: '새목양마을아파트 배관 보수' }, allowedApartment).length) failures.push('허용 아파트명의 접두 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트2단지 배관 보수' }, allowedApartment).length) failures.push('허용 아파트명의 숫자 접미 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트 2단지 배관 보수' }, allowedApartment).length) failures.push('허용 아파트명의 공백 숫자 접미 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트 제2단지 배관 보수' }, allowedApartment).length) failures.push('허용 아파트명의 제2단지 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트 제이단지 배관 보수' }, allowedApartment).length) failures.push('허용 아파트명의 한글 단지 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트별관 배관 보수' }, allowedApartment).length) failures.push('허용 아파트명의 별관 접미 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트동관 배관 보수' }, allowedApartment).length) failures.push('허용 아파트명의 동관 접미 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트 동관 배관 보수' }, allowedApartment).length) failures.push('허용 아파트명의 공백 동관 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트타워 배관 보수' }, allowedApartment).length) failures.push('허용 아파트명의 타워 접미 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트 타워 배관 보수' }, allowedApartment).length) failures.push('허용 아파트명의 공백 타워 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트(제2단지)' }, allowedApartment).length) failures.push('허용 아파트명의 괄호 단지 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트·제2단지' }, allowedApartment).length) failures.push('허용 아파트명의 가운뎃점 단지 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트-제2단지' }, allowedApartment).length) failures.push('허용 아파트명의 하이픈 단지 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트, 제2단지' }, allowedApartment).length) failures.push('허용 아파트명의 쉼표 단지 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트 (제2단지)' }, allowedApartment).length) failures.push('허용 아파트명의 공백 괄호 단지 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트 , 제2단지' }, allowedApartment).length) failures.push('허용 아파트명의 공백 쉼표 단지 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트 — 제2단지' }, allowedApartment).length) failures.push('허용 아파트명의 공백 대시 단지 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트에서(제2단지)' }, allowedApartment).length) failures.push('허용 아파트명의 조사 뒤 괄호 단지 변형이 통과한다');
if (!privacyViolations({ title: '목양마을아파트 가람아파트 배관 보수' }, allowedApartment).length) failures.push('허용 아파트명과 다른 단지명이 함께 통과한다');
if (!privacyViolations({ title: '목양마을아파트 (제2단지)' }, { allowedBuildingNames: ['목양마을아파트'], allowedBuildingSuffixes: { 목양마을아파트: [' (제2단지)'] } }).length) failures.push('정본 문맥 허용목록이 다른 단지 확장 차단을 우회한다');
if (!/\.nav-toggle\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;/s.test(styles)) failures.push('메뉴 토글 44px 터치 영역 CSS 계약이 없다');

const leakHeroRelative = 'assets/cases/case-hanbat-drain.jpg';
const leakHeroSize = jpegSize(fs.readFileSync(path.join(ROOT, leakHeroRelative)));
if (!leakHeroSize || leakHeroSize.width !== 1400 || leakHeroSize.height !== 1050) {
  failures.push(`누수 대표 사진 실측 치수가 1400x1050이 아니다: ${leakHeroSize?.width || 0}x${leakHeroSize?.height || 0}`);
}
const leakHeroTag = leak.match(/<img[^>]+src="assets\/cases\/case-hanbat-drain\.jpg"[^>]*>/)?.[0] || '';
if (!/width="1400"\s+height="1050"/.test(leakHeroTag)) failures.push('누수 대표 사진 HTML 치수가 실측 1400x1050과 다르다');
if (!/<meta property="og:image:width" content="1400" \/>/.test(leak)
    || !/<meta property="og:image:height" content="1050" \/>/.test(leak)) {
  failures.push('누수 대표 사진 OG 치수가 실측 1400x1050과 다르다');
}

// 2026-11-25: 시행일 2026-08-30 → 2026-11-25(후기 메일 전용·표시 이름 가림·문의 출처 기록 문단을 더함). sitemap lastmod 도 같이.
if (!/시행일 2026-11-25/.test(privacy)) failures.push('개인정보처리방침 시행일이 2026-11-25가 아니다');
const latestDay = latestPublicDay(site.insights);
if (!latestDay) failures.push('공개 글의 유효한 최신 날짜가 없다');
const latestLeakDay = latestLinkedCaseDay(site.insights, leak);
if (!latestLeakDay) failures.push('누수 페이지 공개 사례 카드의 유효한 최신 날짜가 없다');
for (const [page, expectedDay] of [['leak', latestLeakDay], ['blog', latestDay]]) {
  const entry = sitemap.match(new RegExp(`<url>\\s*<loc>https://01023978629\\.github\\.io/manmool/${page}\\.html</loc>\\s*<lastmod>([^<]+)</lastmod>`));
  if (entry?.[1] !== expectedDay) failures.push(`${page}.html sitemap lastmod가 해당 목록의 최신 공개 글 수정일 ${expectedDay}와 다르다`);
}
const privacyEntry = sitemap.match(/<url>\s*<loc>https:\/\/01023978629\.github\.io\/manmool\/privacy\.html<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/);
if (privacyEntry?.[1] !== '2026-11-25') failures.push('privacy.html sitemap lastmod가 2026-11-25가 아니다');
const expectedBuildDate = latestDay ? new Date(`${latestDay}T00:00:00.000Z`).toUTCString().replace('GMT', '+0900') : '';
if (!expectedBuildDate || !rss.includes(`<lastBuildDate>${expectedBuildDate}</lastBuildDate>`)) {
  failures.push(`RSS lastBuildDate가 가장 최근 공개 글 수정일 ${latestDay}와 다르다`);
}

for (const expected of expectedContent) {
  const matches = (site.insights || []).filter((item) => item && item.slug === expected.slug);
  if (matches.length !== 1) { failures.push(`${expected.slug}: insight가 ${matches.length}건이다`); continue; }
  const item = matches[0];
  const media = [item.image, ...(item.body || []).filter((section) => section.img).map((section) => section.img)];
  const wantedMedia = WEEKLY_CASES.find((entry) => entry.slug === expected.slug).images;
  if (item.published === false) failures.push(`${expected.slug}: 승인된 공개 사례가 비공개로 바뀌었다`);
  if (item.date !== expected.date || !validIsoDay(item.updated || item.date) || (item.updated || item.date) < item.date) failures.push(`${expected.slug}: 최초 발행일 또는 수정일이 유효하지 않다`);
  if (typeof item.title !== 'string' || !item.title.includes(expected.publicApartmentName)) failures.push(`${expected.slug}: 제목에 공개 아파트명이 없다`);
  if (typeof item.excerpt !== 'string' || !item.excerpt.includes(expected.publicApartmentName)) failures.push(`${expected.slug}: 첫 설명에 공개 아파트명이 없다`);
  if (expected.caseSummarySite && item.caseSummary?.site !== expected.caseSummarySite) failures.push(`${expected.slug}: 사례 핵심 요약 현장명이 다르다`);
  if (item.imageAlt !== expected.coverAlt) failures.push(`${expected.slug}: 표지 사진 설명이 다르다`);
  if (expected.finalImage) {
    const finalSection = (item.body || []).at(-1);
    if (!finalSection || !String(finalSection.h || '').trim() || finalSection.img !== expected.finalImage) failures.push(`${expected.slug}: 완료 사진이 본문 마지막에 없다`);
    const finalText = String(finalSection?.p || '').replace(/\s+/g, '');
    if (!/우수관/.test(finalText) || !/(?:부품|부속)/.test(finalText) || !/교체/.test(finalText) || !/배수구그릴/.test(finalText)) failures.push(`${expected.slug}: 완료 작업 설명에서 우수관 부품 교체·배수구 그릴 사실이 빠졌다`);
    if (finalSection?.imgAlt !== expected.finalAlt) failures.push(`${expected.slug}: 완료 사진 alt가 다르다`);
    if (finalSection?.imgCaption !== expected.finalCaption) failures.push(`${expected.slug}: 완료 사진 캡션이 다르다`);
  }
  if (item.category !== '방수·설비' || item.service !== 'leak') failures.push(`${expected.slug}: 누수 서비스 분류가 아니다`);
  if ((item.body || []).length < 4 || item.body.length > 6) failures.push(`${expected.slug}: 본문 소제목이 4~6개가 아니다`);
  if (JSON.stringify(media) !== JSON.stringify(wantedMedia)) failures.push(`${expected.slug}: 사진 순서 또는 수가 다르다`);
  const approvedApartmentSuffixes = expected.publicApartmentName
    ? publicTextValues(item)
        .filter((value) => typeof value === 'string' && value.includes(expected.publicApartmentName))
        .flatMap((value) => {
          const suffixes = []; let from = 0;
          for (let index = value.indexOf(expected.publicApartmentName, from); index >= 0; index = value.indexOf(expected.publicApartmentName, from)) {
            from = index + expected.publicApartmentName.length;
            suffixes.push(value.slice(from));
          }
          return suffixes;
        })
    : [];
  const publicPrivacy = privacyViolations(item, {
    allowedBuildingNames: expected.publicApartmentName ? [expected.publicApartmentName] : [],
    allowedBuildingSuffixes: expected.publicApartmentName
      ? { [expected.publicApartmentName]: approvedApartmentSuffixes }
      : {}
  });
  if (publicPrivacy.length) failures.push(`${expected.slug}: 공개 데이터에 개인정보가 있다 (${publicPrivacy.join(', ')})`);
  const postPath = path.join(ROOT, 'posts', `${expected.slug}.html`);
  if (!fs.existsSync(postPath)) { failures.push(`${expected.slug}: 정적 글이 없다`); continue; }
  const post = fs.readFileSync(postPath, 'utf8');
  for (const violation of artifactParityViolations({ item, expected, post, blog, rss })) {
    failures.push(`${expected.slug}: ${violation}`);
  }
  for (const violation of bodyParagraphViolations({ item, post })) {
    failures.push(`${expected.slug}: ${violation}`);
  }
  const firstParagraphs = renderedParagraphs(item.body?.[0]?.p);
  const withoutFirstParagraph = firstParagraphs ? post.replace(firstParagraphs, '') : post;
  mutationChecks += 1;
  if (withoutFirstParagraph === post || !bodyParagraphViolations({ item, post: withoutFirstParagraph }).includes('정적 글 본문 1 문단 불일치')) failures.push(`${expected.slug}: 실제 첫 문단 누락 변이를 잡지 못했다`);
  for (const violation of caseSummaryViolations({ item, post })) {
    failures.push(`${expected.slug}: ${violation}`);
  }
  for (const violation of accessibilityViolations(post)) {
    failures.push(`${expected.slug}: ${violation}`);
  }
  for (const violation of relatedServiceViolations({ item, post, insights: site.insights || [] })) {
    failures.push(`${expected.slug}: ${violation}`);
  }

  if (expected.finalImage) {
    const finalSection = (item.body || []).at(-1) || {};
    const titleMarkup = `<h1 class="post-title">${escapeMarkup(T.displayTitle(item))}</h1>`;
    const excerptMarkup = `<p class="post-excerpt">${escapeMarkup(item.excerpt)}</p>`;
    const headingMarkup = `<h2>${escapeMarkup(finalSection.h)}</h2>`;
    const paragraphMarkup = renderedParagraphs(finalSection.p);
    const blogTitleMarkup = `<b>${escapeMarkup(T.displayTitle(item))}</b>`;
    const blogExcerptMarkup = `<span class="ic-excerpt">${escapeMarkup(item.excerpt)}</span>`;
    const rssTitleMarkup = `<title>${escapeMarkup(item.title)}</title>`;
    const rssExcerptMarkup = `<description>${escapeMarkup(item.excerpt)}</description>`;
    const finalFigureStart = post.lastIndexOf('<figure class="post-figure">');
    const finalFigureEnd = finalFigureStart < 0 ? -1 : post.indexOf('</figure>', finalFigureStart);
    const finalFigureMarkup = finalFigureStart < 0 || finalFigureEnd < 0 ? '' : post.slice(finalFigureStart, finalFigureEnd + 9);
    const postWithoutFinalFigure = finalFigureMarkup ? post.slice(0, finalFigureStart) + post.slice(finalFigureEnd + 9) : post;
    const ctaStart = postWithoutFinalFigure.indexOf('<div class="post-cta">');
    const figureOutsideBody = !finalFigureMarkup || ctaStart < 0
      ? post
      : postWithoutFinalFigure.slice(0, ctaStart) + finalFigureMarkup + '\n          ' + postWithoutFinalFigure.slice(ctaStart);
    const mutationFixtures = [
      { label: '정적 글 제목', source: 'post', original: post, mutated: post.replace(titleMarkup, '<h1 class="post-title">오염된 사례 제목</h1>'), expectedViolation: '정적 글 제목 불일치' },
      { label: '정적 글 요약', source: 'post', original: post, mutated: post.replace(excerptMarkup, '<p class="post-excerpt">오염된 사례 요약</p>'), expectedViolation: '정적 글 요약 불일치' },
      { label: '정적 글 마지막 소제목', source: 'post', original: post, mutated: post.replace(headingMarkup, '<h2>오염된 마지막 소제목</h2>'), expectedViolation: '정적 글 마지막 소제목 불일치' },
      { label: '정적 글 마지막 설명', source: 'post', original: post, mutated: post.replace(paragraphMarkup, '<p>오염된 마지막 작업 설명</p>'), expectedViolation: '정적 글 마지막 설명 불일치' },
      { label: '정적 글 본문 밖 마지막 사진', source: 'post', original: post, mutated: figureOutsideBody, expectedViolation: '정적 글 마지막 사진이 본문 밖에 있음' },
      { label: '블로그 카드 제목', source: 'blog', original: blog, mutated: blog.replace(blogTitleMarkup, '<b>오염된 블로그 카드 제목</b>'), expectedViolation: '블로그 카드 제목 불일치' },
      { label: '블로그 카드 요약', source: 'blog', original: blog, mutated: blog.replace(blogExcerptMarkup, '<span class="ic-excerpt">오염된 블로그 카드 요약</span>'), expectedViolation: '블로그 카드 요약 불일치' },
      { label: 'RSS 제목', source: 'rss', original: rss, mutated: rss.replace(rssTitleMarkup, '<title>오염된 RSS 제목</title>'), expectedViolation: 'RSS 제목 불일치' },
      { label: 'RSS 요약', source: 'rss', original: rss, mutated: rss.replace(rssExcerptMarkup, '<description>오염된 RSS 요약</description>'), expectedViolation: 'RSS 요약 불일치' }
    ];
    for (const fixture of mutationFixtures) {
      mutationChecks += 1;
      if (fixture.mutated === fixture.original) {
        failures.push(`${expected.slug}: 생성물 오염 fixture 대상을 찾지 못했다 (${fixture.label})`);
        continue;
      }
      const artifacts = { item, expected, post, blog, rss, [fixture.source]: fixture.mutated };
      const mutationViolations = artifactParityViolations(artifacts);
      if (!mutationViolations.includes(fixture.expectedViolation)) {
        failures.push(`${expected.slug}: 생성물 오염 fixture가 통과했다 (${fixture.label})`);
      }
    }
  }

  const canonical = `https://01023978629.github.io/manmool/posts/${expected.slug}.html`;
  if (!post.includes(`<link rel="canonical" href="${canonical}"`)) failures.push(`${expected.slug}: canonical이 없다`);
  if (!post.includes('data-service="leak"')) failures.push(`${expected.slug}: 누수 상담 CTA가 없다`);
  for (const image of wantedMedia) if (!post.includes(`../${image}`)) failures.push(`${expected.slug}: 정적 글에 사진 누락 ${image}`);
  for (const section of (item.body || []).filter((entry) => entry.img)) {
    if (typeof section.imgAlt !== 'string' || !section.imgAlt.trim()) failures.push(`${expected.slug}: 본문 사진 alt가 비어 있다 ${section.img}`);
    if (typeof section.imgCaption !== 'string' || !section.imgCaption.trim()) failures.push(`${expected.slug}: 본문 사진 캡션이 비어 있다 ${section.img}`);
    if (typeof section.imgAlt === 'string' && section.imgAlt.trim() && !post.includes(`alt="${section.imgAlt}"`)) failures.push(`${expected.slug}: 정적 글에 사진 alt가 없다 ${section.img}`);
    if (typeof section.imgCaption === 'string' && section.imgCaption.trim() && !post.includes(`<figcaption>${section.imgCaption}</figcaption>`)) failures.push(`${expected.slug}: 정적 글에 사진 캡션이 없다 ${section.img}`);
  }
  if (!blog.includes(expected.slug) || !rss.includes(expected.slug) || !sitemap.includes(expected.slug)) failures.push(`${expected.slug}: 목록·RSS·sitemap 연결이 빠졌다`);
  if (sitemapLastmod(sitemap, expected.slug) !== (item.updated || item.date)) failures.push(`${expected.slug}: sitemap lastmod가 수정일과 다르다`);
}

function accessibilityViolations(post) {
  const violations = [];
  if (!post.includes('<a class="skip-link" href="#main">본문으로 건너뛰기</a>')) violations.push('skip-link가 없다');
  if (!post.includes('<main id="main">')) violations.push('본문 main 랜드마크가 없다');
  if (!post.includes('id="navToggle" aria-label="메뉴 열기" aria-expanded="false" aria-controls="mainNav"')) violations.push('메뉴 토글 aria-controls가 없다');
  return violations;
}

function sitemapLastmod(sitemapXml, slug) {
  const canonical = `https://01023978629.github.io/manmool/posts/${slug}.html`;
  const start = sitemapXml.indexOf(`<loc>${canonical}</loc>`);
  const end = start < 0 ? -1 : sitemapXml.indexOf('</url>', start);
  const entry = start < 0 || end < 0 ? '' : sitemapXml.slice(sitemapXml.lastIndexOf('<url>', start), end + 6);
  const match = entry.match(/<lastmod>([^<]+)<\/lastmod>/);
  return match?.[1] || '';
}

// 열매 실제 사례에는 승인된 요약을 추가했다. 요약 없는 안내 글의 빈 카드 방지는 계속 검사한다.
const legacyWithoutSummary = (site.insights || []).find((item) => item.slug === 'wallpaper-silk-paper');
const legacyPost = fs.readFileSync(path.join(ROOT, 'posts', 'wallpaper-silk-paper.html'), 'utf8');
if (legacyWithoutSummary?.caseSummary) failures.push('요약 미지정 레거시 글에 사례 핵심 요약 데이터가 생겼다');
if (legacyPost.includes('<section class="post-summary"')) failures.push('요약 미지정 레거시 글에 빈 사례 핵심 요약 카드가 생겼다');

if (failures.length) {
  console.error(`최근 누수 사례 검사 실패 ${failures.length}건`);
  failures.forEach((message) => console.error('  - ' + message));
  process.exit(1);
}
console.log(`PASS 최근 누수 사례 3건 · 사진 16장 · 원고/문단 오염 변이 ${mutationChecks}건 차단`);
