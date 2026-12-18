#!/usr/bin/env node
/* ensure-topic-pages.mjs — 주제별 현장 기록 쪽(topic/<slug>.html)이 '글자로 확인되는 사례만, 사실만' 으로 만들어졌는가 (2026-12-11)
 *
 * 정본: scripts/post-topics.json {slug: {label, word, in, kind}} → scripts/prerender-posts.py 가 사례 3건 이상인 주제만 쪽을 만든다.
 * 글을 고르는 규칙은 하나다 — 공개된 실제 사례(caseSummary) 가운데 제목(in 에 "place" 가 있으면 장소 이름도)에 word 가 글자 그대로 있는 글.
 * 이 검사가 막는 사고:
 *  ① 표가 망가짐 — slug·label·word·in·kind 꼴, 숨겨야 할 이름이 주제가 됨.
 *  ② 얇은 쪽·남은 쪽 — 사례가 3건 미만인 주제에 쪽이 있거나, 3건 이상인데 쪽이 없다(새 사례를 올리고 생성기를 안 돌림).
 *  ③ 섞인 글·빠진 글 — 쪽의 카드가 규칙으로 고른 사례(최신순)와 다르다. 카드 글의 제목·장소에 낱말이 없다.
 *  ④ 지어낸 내용 — 쪽에 금액·협력사 이름·좌표가 들어갔다(사례 글에 없는 말).
 *  ⑤ 끊긴 길 — sitemap(lastmod = 그 주제 사례 최신 수정일)·블로그 목록 링크·공개 허용목록(PUBLIC_TREE_RULES)이 쪽 목록과 어긋난다.
 *  ⑥ 글의 '공정·지역 모아 보기' 줄(2026-12-12) — 그 글이 든 쪽만, 표 순서대로, 쪽 이름 그대로. 쪽에 없는 글에 줄이 있거나 든 글에 줄이 없다.
 * 워크플로의 생성물 비교(git diff -- … area …)에는 topic/ 이 없다 — 그래서 ②·③·⑤ 를 이 검사가 파일 내용으로 직접 본다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUBLIC_TREE_RULES } from './pages-artifact-policy.mjs';
import hidden from './lib/hidden-terms.cjs';
import T from './lib/post-titles.cjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://01023978629.github.io/manmool';
export const MIN_CASES = 3;
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const fail = [];
const ok = [];
const check = (cond, bad, good) => { if (cond) ok.push(good); else fail.push(bad); };

const site = JSON.parse(read('data/site.json'));
const all = Array.isArray(site.insights) ? site.insights : [];
const published = all.filter((a) => a && a.published !== false);
const isCase = (a) => !!(a && a.caseSummary);
// 생성기와 같은 순서: 날짜 내림차순(같은 날짜는 원래 순서).
const ordered = published.map((a, i) => [a, i]).sort((x, y) => (String(y[0].date || '') > String(x[0].date || '') ? 1 : String(y[0].date || '') < String(x[0].date || '') ? -1 : x[1] - y[1])).map(([a]) => a);

/* ① 표 꼴 */
let topics = {};
try {
  const raw = JSON.parse(read('scripts/post-topics.json'));
  check(raw && typeof raw === 'object' && !Array.isArray(raw), 'scripts/post-topics.json 이 {slug: {label, word, in, kind}} 객체가 아니다', 'post-topics.json 꼴');
  topics = Object.fromEntries(Object.entries(raw || {}).filter(([k]) => !k.startsWith('_')));
} catch (e) { fail.push('scripts/post-topics.json 을 읽지 못했다: ' + e.message); }
const FIELDS = new Set(['title', 'place']);
for (const [slug, t] of Object.entries(topics)) {
  const where = `post-topics.json "${slug}"`;
  const shape = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && t && typeof t === 'object' && !Array.isArray(t)
    && Object.keys(t).every((k) => ['label', 'word', 'in', 'kind'].includes(k))
    && typeof t.label === 'string' && /^[가-힣A-Za-z0-9·\s]{1,12}$/.test(t.label) && t.label === t.label.trim()
    && typeof t.word === 'string' && /^[가-힣A-Za-z0-9]{2,12}$/.test(t.word)
    && Array.isArray(t.in) && t.in.length > 0 && t.in.includes('title') && t.in.every((f) => FIELDS.has(f)) && new Set(t.in).size === t.in.length
    && (t.kind === 'work' || t.kind === 'place');
  check(shape, `${where}: 꼴이 다르다 — label(1~12자)·word(한글·영문·숫자 2~12자)·in(["title"] 또는 ["title","place"])·kind("work"|"place")`, `${where} 꼴`);
  if (!shape) continue;
  const hit = hidden.findHidden(`${t.label}\n${t.word}`, 'partners', 'people');
  check(!hit, `${where}: 주제 이름에 공개하지 않는 이름이 있다(${hit ? hidden.describeHidden(hit) : ''})`, `${where} 숨길 이름 없음`);
}
const valid = Object.entries(topics).filter(([slug, t]) => ok.includes(`post-topics.json "${slug}" 꼴`) && t);

/* 규칙 — 생성기 topic_matches 와 따로 적은 같은 규칙 */
const texts = (a, t) => [String(a.title || ''), ...(t.in.includes('place') ? [String((a.place || {}).name || '')] : [])];
const matches = (a, t) => texts(a, t).some((text) => text.includes(t.word));

/* ② 기대하는 쪽 = 사례 3건 이상인 주제 */
const expected = [];
for (const [slug, t] of valid) {
  const items = ordered.filter((a) => isCase(a) && matches(a, t));
  if (items.length >= MIN_CASES) expected.push({ slug, topic: t, file: `topic/${slug}.html`, items });
}
const latest = (items) => items.map((a) => String(a.updated || a.date || '')).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().pop();
const actualFiles = exists('topic') ? fs.readdirSync(path.join(ROOT, 'topic')).filter((f) => f.endsWith('.html')).map((f) => 'topic/' + f).sort() : [];
check(JSON.stringify(actualFiles) === JSON.stringify(expected.map((p) => p.file).sort()),
  `topic/ 쪽 목록 [${actualFiles.join(', ')}] 이 사례 ${MIN_CASES}건 이상인 주제 [${expected.map((p) => p.file).join(', ')}] 와 다르다 — python3 scripts/prerender-posts.py (남은 쪽은 대표 확인 뒤 정리)`,
  `topic 쪽 ${expected.length}장 = 사례 ${MIN_CASES}건 이상인 주제`);

/* ③·④ 쪽 내용 — 규칙으로 고른 사례만, 사실만 */
const MONEY = /\d[\d,.]*\s*(?:천|만|억)\s*원|\d{1,3}(?:,\d{3})+\s*원|₩/;
const PARTNERS = {
  [Symbol.match](text) {
    const hit = hidden.findHidden(text, 'partners', 'people');
    return hit ? [hidden.describeHidden(hit)] : null;
  },
};
const COORD = /\b\d{2,3}\.\d{5,}\b|위도|경도/;
const visibleText = (html) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
for (const page of expected) {
  if (!exists(page.file)) continue;
  const html = read(page.file);
  const where = page.file;
  const n = page.items.length;
  const name = `${page.topic.label} 현장 기록`;
  const linked = [...html.matchAll(/<a class="insight-card" href="\.\.\/posts\/([^"]+)\.html"/g)].map((m) => m[1]);
  check(JSON.stringify(linked) === JSON.stringify(page.items.map((a) => a.slug)),
    `${where}: 사례 카드가 제목${page.topic.in.includes('place') ? '·장소' : ''}에 '${page.topic.word}' 가 적힌 사례 ${n}건(최신순)과 다르다 — python3 scripts/prerender-posts.py`, `${where} 사례 ${n}건`);
  for (const a of page.items) {
    check(html.includes(`<b>${escHtml(T.displayTitle(a))}</b>`), `${where}: "${a.slug}" 카드 제목이 화면 제목(15자 이내)과 다르다`, `${where} ${a.slug} 제목`);
    check(exists(`posts/${a.slug}.html`), `${where}: 카드가 가리키는 posts/${a.slug}.html 이 없다`, `${where} ${a.slug} 글 있음`);
  }
  check(html.includes(`<title>${escHtml(name)} ${n}건 · 만물인테리어</title>`) && (html.match(/<h1>/g) || []).length === 1 && html.includes(`<h1>${escHtml(name)}</h1>`),
    `${where}: 제목·h1 이 "${name}" 이 아니다`, `${where} 제목`);
  check(html.includes(`<link rel="canonical" href="${BASE}/${page.file}" />`), `${where}: canonical 이 자기 주소가 아니다`, `${where} canonical`);
  check(/href="tel:01023978629"/.test(html) && html.includes('href="../leak.html#leakInquiry"') && html.includes('href="../index.html#inquiry"') && html.includes('href="../blog.html"'),
    `${where}: 전화·누수 상담·인테리어 상담·목록 링크가 다 있지 않다`, `${where} 연락·서비스 링크`);
  const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch { return null; } });
  const collection = lds.find((o) => o && o['@type'] === 'CollectionPage');
  check(lds.length === 2 && lds.every(Boolean) && lds.some((o) => o['@type'] === 'BreadcrumbList') && collection && collection.mainEntity && collection.mainEntity.numberOfItems === n
    && JSON.stringify(collection.mainEntity.itemListElement.map((x) => x.url)) === JSON.stringify(page.items.map((a) => `${BASE}/posts/${a.slug}.html`)),
    `${where}: 구조화 데이터(BreadcrumbList·CollectionPage ${n}건)가 맞지 않다`, `${where} 구조화 데이터`);
  const text = visibleText(html) + '\n' + [...html.matchAll(/\b(?:alt|content)="([^"]*)"/g)].map((m) => m[1]).join('\n');
  for (const [label, re] of [['금액', MONEY], ['협력사 이름', PARTNERS], ['좌표', COORD]]) {
    const hit = text.match(re);
    check(!hit, `${where}: ${label}로 보이는 "${hit && hit[0]}" 가 있다 — 주제별 쪽은 사례 글의 사실만`, `${where} ${label} 없음`);
  }
  const others = [...html.matchAll(/<nav class="area-others"[\s\S]*?<\/nav>/g)].map((m) => m[0]).join('');
  const otherLinks = [...others.matchAll(/href="([a-z0-9-]+)\.html"/g)].map((m) => m[1]);
  check(JSON.stringify(otherLinks) === JSON.stringify(expected.filter((p) => p.slug !== page.slug).map((p) => p.slug)),
    `${where}: '다른 모아 보기' 링크가 다른 주제별 쪽 목록과 다르다`, `${where} 다른 쪽 링크`);
}

/* ⑤ 길 — sitemap·블로그 목록·허용목록 */
const sitemap = read('sitemap.xml');
const sitemapTopics = [...sitemap.matchAll(/<loc>https:\/\/01023978629\.github\.io\/manmool\/(topic\/[^<]+)<\/loc>/g)].map((m) => m[1]).sort();
check(JSON.stringify(sitemapTopics) === JSON.stringify(expected.map((p) => p.file).sort()), `sitemap.xml 의 topic 주소 [${sitemapTopics.join(', ')}] 가 쪽 목록과 다르다 — python3 scripts/prerender-posts.py`, 'sitemap topic 목록');
for (const page of expected) {
  const lastmod = (sitemap.match(new RegExp(`<loc>${BASE.replace(/[./]/g, '\\$&')}/${page.file.replace(/[./]/g, '\\$&')}</loc>\\s*<lastmod>([^<]+)</lastmod>`)) || [])[1];
  check(lastmod === latest(page.items), `sitemap.xml ${page.file} lastmod "${lastmod}" ≠ ${page.topic.label} 사례 최신 수정일 ${latest(page.items)}`, `${page.file} lastmod`);
}
const blog = read('blog.html');
const blogNavs = [...blog.matchAll(/<nav class="case-area-links case-topic-links"[\s\S]*?<\/nav>/g)].map((m) => m[0]);
const blogNav = blogNavs[0] || '';
const blogLinks = [...blogNav.matchAll(/<a href="topic\/([a-z0-9-]+)\.html">([^<]*) <small>(\d+)건<\/small><\/a>/g)].map((m) => `${m[1]}|${m[2]}|${m[3]}`);
check(blogNavs.length === (expected.length ? 1 : 0)
  && JSON.stringify(blogLinks) === JSON.stringify(expected.map((p) => `${p.slug}|${escHtml(p.topic.label)}|${p.items.length}`))
  && [...blog.matchAll(/href="topic\/([a-z0-9-]+)\.html"/g)].length === expected.length,
  'blog.html 주제별 기록 링크가 쪽 목록·이름·건수와 다르다 — python3 scripts/prerender-posts.py', 'blog 주제별 링크');
check(PUBLIC_TREE_RULES.has('topic') && PUBLIC_TREE_RULES.get('topic').test('x.html') && !PUBLIC_TREE_RULES.get('topic').test('x.json'),
  'scripts/pages-artifact-policy.mjs PUBLIC_TREE_RULES 에 topic(.html 만)이 없다 — 쪽이 배포에서 조용히 빠진다', '공개 허용목록 topic');

/* ⑥ 글의 '공정·지역 모아 보기' 줄 — 그 글이 든 쪽만, 표 순서대로(2026-12-12) */
let linkedPosts = 0;
for (const a of published) {
  const postFile = `posts/${a.slug}.html`;
  if (!exists(postFile)) continue;
  const html = read(postFile);
  const want = expected.filter((p) => p.items.includes(a));
  const lines = [...html.matchAll(/<p class="post-area-link post-topic-links">([\s\S]*?)<\/p>/g)].map((m) => m[1]);
  const wantLine = '공정·지역 모아 보기: ' + want.map((p) => `<a href="../topic/${p.slug}.html">${escHtml(p.topic.label)} 현장 기록</a>`).join(' · ');
  const hrefs = [...html.matchAll(/href="\.\.\/topic\/([^"]*)"/g)].map((m) => m[1]);
  check(want.length
    ? lines.length === 1 && lines[0] === wantLine && JSON.stringify(hrefs) === JSON.stringify(want.map((p) => `${p.slug}.html`))
    : lines.length === 0 && hrefs.length === 0,
  `${postFile}: '공정·지역 모아 보기' 줄이 ${want.length ? `[${want.map((p) => p.file).join(', ')}]` : '없어야 하는데'} 와 다르다 — python3 scripts/prerender-posts.py`,
  `${a.slug} 주제별 모아 보기`);
  if (want.length) linkedPosts += 1;
}
const inSomePage = new Set(expected.flatMap((p) => p.items.map((a) => a.slug))).size;
check(linkedPosts === inSomePage, `주제별 쪽에 든 사례 ${inSomePage}편 가운데 글 쪽이 있는 것은 ${linkedPosts}편뿐이다 — python3 scripts/prerender-posts.py`, '쪽에 든 사례마다 글 쪽 있음');

if (fail.length) {
  console.error(`✗ 주제별 현장 기록 ${fail.length}건 문제`);
  fail.forEach((x) => console.error('  - ' + x));
  process.exit(1);
}
console.log(`✓ 주제별 현장 기록 정상 — 쪽 ${expected.length}장(${expected.map((p) => `${p.topic.label} ${p.items.length}`).join(' · ')}) · 모아 보기 줄이 있는 글 ${linkedPosts}편 · 확인 ${ok.length}건`);
