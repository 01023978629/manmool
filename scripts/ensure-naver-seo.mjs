/* ensure-naver-seo.mjs — 네이버 검색에 보이는 제목·설명·공유 카드·화면 제목의 한계 (2026-12-14)
 *
 * 왜: 네이버·검색 결과에는 지역(대전)과 세부 공정이 든 제목이 유리하지만, 화면(<h1>·목록 카드)에서는 15자 이내 짧은 제목이 읽기 좋다.
 * 두 가지를 한 글에서 나눠 쓰기 시작했으므로(scripts/prerender-posts.py · scripts/lib/post-titles.cjs), 아래를 파일 내용으로 지킨다.
 *
 *   ① 진입 5쪽(index·blog·leak·bathroom-check·office)
 *        <title> 40자 이내 + '대전' (지역 낱말) · <meta name="description"> 80자 이내 · 공유(OG) 6항목(og:type·og:title·og:description·og:url·og:image·og:site_name)
 *   ② 홈: 첫 화면 큰 제목(H1) = data/site.json company.tagline, 푸터에 네이버 블로그·네이버 플레이스 링크
 *        (2026-12-17 대표 결정: 홈 큰 제목은 지역 말을 넣은 3줄 — 15자 규칙은 사례 글 화면 제목에만 둔다. 지역·서비스 낱말은 ensure-promo-pages.mjs 가 본다)
 *   ③ 사례 글(pre posts/<slug>.html): 화면 제목(<h1>) 15자 이내 · 검색 제목(<title>) 50자 이내(' · 만물인테리어' 포함)이면서 지역 낱말이 있다
 *        · og:title·twitter:title 이 <title> 과 같고 · 구조화 데이터 headline 이 검색 제목이다 · 검색 제목이 글끼리 겹치지 않는다
 *   ④ 화면 제목 표(scripts/post-short-titles.json): 공개 사례 글의 slug 만, 15자 이내, 겹치는 제목 없음,
 *        금지어(최저가·무조건·100%·평생·업계 1위)와 동·호수·층수 없음
 *        표의 '_seo' 칸(검색 제목을 따로 정한 글): 공개 사례 글의 slug 만, 41자 이내, 지역 낱말 유지
 *
 * 표에 없는 새 사례 글은 생성기가 글 제목에서 15자로 줄여 쓰므로 '사례 올리기'(scripts/add-case.mjs)는 막히지 않는다 —
 * 다만 다듬고 싶으면 표에 한 줄 넣고 python3 scripts/prerender-posts.py 를 다시 돌린다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import T from './lib/post-titles.cjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const passes = [];
const check = (ok, failure, pass) => (ok ? passes.push(pass) : failures.push(failure));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const readIf = (rel) => { try { return read(rel); } catch { return null; } };

const TITLE_MAX = 40;          // 진입 쪽 <title> (네이버 검색 결과에 잘리지 않는 길이)
const DESCRIPTION_MAX = 80;    // 진입 쪽 meta description
const POST_TITLE_MAX = 50;     // 사례 글 <title> — ' · 만물인테리어' 포함
const OG_KEYS = ['og:type', 'og:title', 'og:description', 'og:url', 'og:image', 'og:site_name', 'og:locale', 'og:image:alt'];
// 2026-12-19: 진입 5쪽·생성 페이지의 공유·크롤링 메타를 한 벌로 맞춘다.
const TWITTER_CARD_META = /<meta\s+name="twitter:card"\s+content="summary_large_image"\s*\/?>/i;
const REGION = /대전/;
// 사례 글의 지역 낱말 — 글마다 대전·세종·청주·논산 등 현장이 다르다. 검색 제목은 글에 적힌 지역 낱말을 잃지 않아야 한다.
const ANY_REGION = /대전|세종|청주|공주|논산|옥천|충남|충북|계룡|아산|천안/;
const BANNED = /최저가|무조건|100\s*%|평생|업계\s*1위/;
const PRIVATE = /\d+\s*동\s*\d+\s*호|\d+\s*동(?![가-힣])|(?<![\d제])(?<!제\s)\d+\s*호(?![가-힣])|\d+\s*층/;
const ENTITIES = [['&amp;', '&'], ['&quot;', '"'], ['&#x27;', "'"], ['&#39;', "'"], ['&lt;', '<'], ['&gt;', '>'], ['&nbsp;', ' ']];
const unescape = (value) => ENTITIES.reduce((out, [from, to]) => out.split(from).join(to), String(value ?? ''));
const attr = (head, propertyName) => {
  const match = head.match(new RegExp(`<meta\\s+property="${propertyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s+content="([^"]*)"`, 'i'))
    || head.match(new RegExp(`<meta\\s+content="([^"]*)"\\s+property="${propertyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'i'));
  return match ? unescape(match[1]) : '';
};
const headOf = (html) => String(html || '').split('</head>')[0] || '';
const textOf = (html) => unescape(String(html || '').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();

const site = JSON.parse(read('data/site.json'));
const published = (site.insights || []).filter((a) => a && a.published !== false);
const bySlug = new Map(published.map((a) => [a.slug, a]));
const table = T.loadShortTitles();

/* ① 진입 5쪽 ------------------------------------------------------------- */
const ENTRY_PAGES = ['index.html', 'blog.html', 'leak.html', 'bathroom-check.html', 'office.html'];
for (const rel of ENTRY_PAGES) {
  const src = readIf(rel);
  if (src == null) { failures.push(`${rel} 이 없다`); continue; }
  const head = headOf(src);
  const title = textOf((head.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '');
  const description = unescape((head.match(/<meta\s+name="description"\s+content="([^"]*)"/i) || [])[1] || '');
  check(!!title && title.length <= TITLE_MAX, `${rel}: 검색 제목이 ${TITLE_MAX}자 이내가 아니다(${title.length}자) — "${title}"`, `${rel} 제목 ${title.length}자`);
  check(REGION.test(title), `${rel}: 검색 제목에 지역 낱말 '대전'이 없다 — "${title}"`, `${rel} 제목 지역 낱말`);
  check(!!description && description.length <= DESCRIPTION_MAX,
    `${rel}: meta description 이 ${DESCRIPTION_MAX}자 이내가 아니다(${description.length}자) — 네이버 검색 결과에 잘린다`, `${rel} 설명 ${description.length}자`);
  for (const key of OG_KEYS) {
    check(!!attr(head, key), `${rel}: 공유 카드 항목 ${key} 가 없다`, `${rel} ${key}`);
  }
  check(attr(head, 'og:title').length > 0 && attr(head, 'og:title').length <= TITLE_MAX + 20,
    `${rel}: og:title 이 너무 길다(${attr(head, 'og:title').length}자)`, `${rel} og:title 길이`);
  check(attr(head, 'og:locale') === 'ko_KR', `${rel}: og:locale 이 ko_KR 가 아니다`, `${rel} og:locale`);
  check(TWITTER_CARD_META.test(head), `${rel}: twitter:card(summary_large_image) 가 없다`, `${rel} twitter:card`);
}

/* ② 홈 첫 화면 제목·푸터 ------------------------------------------------- */
{
  const index = readIf('index.html') || '';
  const hero = textOf((index.match(/<h1 class="hero-title"[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '');
  const tagline = String((site.company || {}).tagline || '').trim();
  check(!!hero, 'index.html: 첫 화면 큰 제목(<h1 class="hero-title">)이 비어 있다', `홈 첫 화면 제목 ${hero.length}자`);
  check(hero === tagline.replace(/\s+/g, ' ').trim(),
    `index.html: 첫 화면 큰 제목("${hero}")과 data/site.json company.tagline("${tagline}")이 다르다 — 화면 글자를 바꾸면 정본도 같이 고친다`, '홈 첫 화면 제목 = 회사 tagline');
  const footer = (index.match(/<footer[\s\S]*?<\/footer>/) || [''])[0];
  check(/href="https:\/\/blog\.naver\.com\/1dncjf"/.test(footer), 'index.html: 푸터에 네이버 블로그(blog.naver.com/1dncjf) 링크가 없다', '푸터 네이버 블로그');
  check(/2016875023/.test(footer) && /naver\.com/.test(footer), 'index.html: 푸터에 네이버 플레이스(2016875023) 링크가 없다', '푸터 네이버 플레이스');
}

/* ③ 사례 글 화면 제목·검색 제목 ----------------------------------------- */
const casePosts = published.filter((a) => a.caseSummary && typeof a.caseSummary === 'object');
{
  // 검색 제목이 두 글에서 똑같으면 검색 결과에서 어느 현장인지 가릴 수 없다 — 표의 '_seo' 칸에 글마다 다른 제목을 적는다.
  const seen = new Map();
  for (const a of casePosts) {
    const key = T.seoTitle(a);
    seen.set(key, [...(seen.get(key) || []), a.slug]);
  }
  const sameSearch = [...seen.entries()].filter(([, slugs]) => slugs.length > 1);
  check(sameSearch.length === 0,
    `검색 제목이 똑같은 사례 글이 있다: ${sameSearch.slice(0, 3).map(([title, slugs]) => `"${title}" ← ${slugs.join(', ')}`).join(' / ')} — scripts/post-short-titles.json 의 '_seo' 칸에 다른 제목을 적는다`,
    '사례 글 검색 제목 중복 없음');
}
for (const a of casePosts) {
  const html = readIf(`posts/${a.slug}.html`);
  if (html == null) { failures.push(`posts/${a.slug}.html 이 없다 — python3 scripts/prerender-posts.py`); continue; }
  const head = headOf(html);
  const shown = textOf((html.match(/<h1 class="post-title">([\s\S]*?)<\/h1>/) || [])[1] || '');
  const searchTitle = textOf((head.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '');
  const expectedShown = T.displayTitle(a);
  const expectedSearch = `${T.seoTitle(a)} · 만물인테리어`;
  check(shown === expectedShown, `${a.slug}: 화면 제목("${shown}")이 화면 제목 표·생성 규칙("${expectedShown}")과 다르다 — python3 scripts/prerender-posts.py`, `${a.slug} 화면 제목`);
  check(shown.length <= T.DISPLAY_TITLE_MAX, `${a.slug}: 화면 제목이 ${T.DISPLAY_TITLE_MAX}자 이내가 아니다(${shown.length}자)`, `${a.slug} 화면 제목 길이`);
  check(searchTitle === expectedSearch, `${a.slug}: 검색 제목("${searchTitle}")이 생성 규칙("${expectedSearch}")과 다르다`, `${a.slug} 검색 제목`);
  check(searchTitle.length <= POST_TITLE_MAX, `${a.slug}: 검색 제목이 ${POST_TITLE_MAX}자 이내가 아니다(${searchTitle.length}자)`, `${a.slug} 검색 제목 길이`);
  // 글에 적힌 지역 낱말이 검색 제목에서 사라지지 않았는가(짧은 화면 제목에서 지역을 떼도 검색 제목에는 남긴다).
  const sourceRegion = ANY_REGION.test(`${a.title || ''} ${(a.place || {}).name || ''}`);
  check(!sourceRegion || ANY_REGION.test(searchTitle), `${a.slug}: 검색 제목에 글의 지역 낱말이 없다 — "${searchTitle}"`, `${a.slug} 검색 제목 지역 낱말`);
  check(attr(head, 'og:title') === searchTitle && unescape((head.match(/<meta name="twitter:title" content="([^"]*)"/i) || [])[1] || '') === searchTitle,
    `${a.slug}: og:title·twitter:title 이 검색 제목과 다르다`, `${a.slug} 공유 제목`);
  check(attr(head, 'og:locale') === 'ko_KR' && !!attr(head, 'og:image:alt') && TWITTER_CARD_META.test(head),
    `${a.slug}: 공유·크롤링 메타(og:locale·og:image:alt·twitter:card)가 빠졌다 — python3 scripts/prerender-posts.py`, `${a.slug} 공유 메타`);
  const headline = (html.match(/"headline":\s*"((?:[^"\\]|\\.)*)"/) || [])[1] || '';
  check(headline && JSON.parse(`"${headline}"`) === T.seoTitle(a), `${a.slug}: 구조화 데이터 headline 이 검색 제목과 다르다`, `${a.slug} headline`);
}

/* ③-2 생성 묶음 쪽(area/·topic/)의 공유·크롤링 메타 ---------------------- */
for (const dir of ['area', 'topic']) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) continue;
  for (const f of fs.readdirSync(abs).filter((n) => n.endsWith('.html'))) {
    const rel = `${dir}/${f}`;
    const head = headOf(read(rel));
    check(attr(head, 'og:locale') === 'ko_KR' && !!attr(head, 'og:image:alt') && TWITTER_CARD_META.test(head),
      `${rel}: 공유·크롤링 메타(og:locale·og:image:alt·twitter:card)가 빠졌다 — python3 scripts/prerender-posts.py`, `${rel} 공유 메타`);
  }
}

/* ④ 화면 제목 표 --------------------------------------------------------- */
{
  const unknown = Object.keys(table).filter((slug) => !bySlug.has(slug));
  check(unknown.length === 0, `scripts/post-short-titles.json 에 공개 글이 아닌 slug 가 있다: ${unknown.slice(0, 5).join(', ')}`, '표 slug 공개 글');
  const missing = casePosts.filter((a) => !table[a.slug]).map((a) => a.slug);
  if (missing.length) {
    // 막지 않는다 — 생성기가 글 제목에서 15자로 줄여 쓴다. 다만 손으로 다듬으라고 알린다.
    console.log(`  · 화면 제목 표에 없는 사례 글 ${missing.length}건 — 글 제목에서 줄여 쓴다(다듬으려면 scripts/post-short-titles.json): ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ' …' : ''}`);
  }
  const tooLong = Object.entries(table).filter(([, value]) => value.length > T.DISPLAY_TITLE_MAX);
  check(tooLong.length === 0, `표의 화면 제목이 ${T.DISPLAY_TITLE_MAX}자를 넘는다: ${tooLong.slice(0, 5).map(([slug, v]) => `${slug}(${v.length}자)`).join(', ')}`, '표 화면 제목 길이');
  const values = Object.values(table);
  const dupes = [...new Set(values.filter((value, i) => values.indexOf(value) !== i))];
  check(dupes.length === 0, `표에 같은 화면 제목이 두 번 있다(어느 현장인지 헷갈린다): ${dupes.slice(0, 5).join(', ')}`, '표 화면 제목 중복 없음');
  for (const [slug, value] of Object.entries(table)) {
    check(!BANNED.test(value), `표의 화면 제목에 금지어가 있다: ${slug} "${value}"`, `${slug} 금지어`);
    check(!PRIVATE.test(value), `표의 화면 제목에 동·호수·층수가 있다: ${slug} "${value}"`, `${slug} 개인정보`);
  }
  // '_seo' 칸 — 검색 제목을 따로 정한 글
  for (const [slug, value] of Object.entries(T.loadSeoTitles())) {
    check(bySlug.has(slug), `표 '_seo' 칸에 공개 글이 아닌 slug 가 있다: ${slug}`, `${slug} _seo 공개 글`);
    check(value.length <= T.SEO_TITLE_MAX, `표 '_seo' 칸의 검색 제목이 ${T.SEO_TITLE_MAX}자를 넘는다: ${slug}(${value.length}자)`, `${slug} _seo 길이`);
    check(ANY_REGION.test(value), `표 '_seo' 칸의 검색 제목에 지역 낱말이 없다: ${slug} "${value}"`, `${slug} _seo 지역 낱말`);
    check(!BANNED.test(value) && !PRIVATE.test(value), `표 '_seo' 칸의 검색 제목에 금지어나 동·호수·층수가 있다: ${slug} "${value}"`, `${slug} _seo 금지어·개인정보`);
  }
}

if (failures.length) {
  console.error(`✗ 네이버 검색·화면 제목 ${failures.length}건 문제`);
  failures.slice(0, 40).forEach((failure) => console.error(`  - ${failure}`));
  if (failures.length > 40) console.error(`  … 그 밖 ${failures.length - 40}건`);
  process.exit(1);
}

console.log(`✓ 네이버 검색 제목·설명·화면 제목 정상 — 진입 5쪽 · 사례 글 ${casePosts.length}건 · 표 ${Object.keys(table).length}건 (${passes.length}항목)`);
