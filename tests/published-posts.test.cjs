// 공개 글 전부를 한 벌의 규칙으로 (2026-11-29, '사례 올리기 가볍게').
//
// 예전에는 사례 묶음마다 검사 파일(tests/recent-cases-*.test.cjs 13개 + fixture 13개)이 있었고, 글 하나를 올릴 때마다
// 그 파일들의 '앞선 글 N건 묶음 해시·건수·대표 사례·카드 자리·lastmod' 고정값을 25군데 다시 맞췄다. 이 파일이 그 일을 규칙으로 바꾼다.
//   ① 장부(tests/fixtures/published-posts.json): 공개 글마다 한 줄 — 문구(entryHash)·사진(photosHash)·날짜가 그대로인지, 장부에 없는 공개 글이 없는지,
//      공개 글 순서가 장부 규칙(옛 순서 + 날짜 자리)과 같은지, site.json 의 다른 데이터(회사·FAQ·후기…)가 그대로인지.
//   ② 내용 규칙(scripts/lib/case-checks.cjs): 모든 공개 글에 동·호수·전화·주소·좌표·협력사 이름·과장 표현 없음, 사진 EXIF·크기, 설명·캡션, 관련 글…
//      글별 대표 지시와 옛 글 예외는 scripts/post-rules.json — 예외는 정말 필요한 것만(고친 글은 예외를 지운다).
//   ③ 생성물: 모든 공개 글이 글 쪽·목록·RSS·sitemap·누수 색인·누수 쪽 카드·구별 쪽에 규칙대로 있고, 내린 글의 옛 주소는 어디에도 없다.
//      홈(index.html) '최근 현장 기록' 칸도 생성물이다(2026-12-11) — 인테리어 현장 기록 가운데 장소마다 가장 최근 한 편씩.
//      대표 사례·lastmod·카드 수·카드 자리는 숫자로 못 박지 않고 규칙으로 계산해 본다.
// 새 사례를 올려도(node scripts/add-case.mjs) 이 파일은 고치지 않는다. 공개 글 내용만 보고 바깥에 쓰지 않는다.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const C = require('../scripts/lib/case-checks.cjs');
const P = require('../scripts/lib/published-posts.cjs');
const { GROUPS } = require('../scripts/lib/hidden-terms.cjs');
// 화면 제목(15자 이내)＝표시, 검색 제목(지역·세부 공정)＝<title> — 2026-12-14. 생성기(scripts/prerender-posts.py)와 같은 규칙.
const T = require('../scripts/lib/post-titles.cjs');

const root = path.resolve(__dirname, '..');
const BASE = 'https://01023978629.github.io/manmool';
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const byteCache = new Map();
const readBytes = (rel) => {
  if (!byteCache.has(rel)) { try { byteCache.set(rel, fs.readFileSync(path.join(root, rel))); } catch { byteCache.set(rel, null); } }
  return byteCache.get(rel);
};
const site = JSON.parse(read('data/site.json'));
const manifest = P.readManifest(root);
const rules = JSON.parse(read('scripts/post-rules.json'));
const cardsData = JSON.parse(read('scripts/leak-cards.json'));
const redirects = Object.fromEntries(Object.entries(JSON.parse(read('scripts/post-redirects.json'))).filter(([k]) => !k.startsWith('_')));
const postAreas = JSON.parse(read('scripts/post-areas.json'));
const published = site.insights.filter(C.isPublished);
const bySlug = new Map(published.map((a) => [a.slug, a]));
const ctxFor = (insights, bytes = readBytes) => ({
  published: new Map(insights.filter(C.isPublished).map((a) => [a.slug, a])), redirects: new Set(Object.keys(redirects)), readBytes: bytes, variants: true,
});
const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#x27;');

/* ── 생성물 읽기 ─────────────────────────────────────────────────────────── */
const blog = read('blog.html'), rss = read('rss.xml'), leak = read('leak.html'), sitemap = read('sitemap.xml');
const leakIndex = JSON.parse(read('data/leak-case-index.json'));
const home = read('index.html');
const HOME_START = '<!-- home-latest-cases:start', HOME_END = '<!-- home-latest-cases:end -->';
const homeBlock = (html) => { const s = html.indexOf(HOME_START), e = html.indexOf(HOME_END); return s < 0 || e < s ? '' : html.slice(s, e); };
const homeCards = (html) => [...homeBlock(html).matchAll(/<a class="real-work-card" href="posts\/([^"]+)\.html">[\s\S]*?<\/a>/g)].map((m) => ({ slug: m[1], html: m[0] }));
const areaFiles = fs.readdirSync(path.join(root, 'area')).filter((f) => f.endsWith('.html')).map((f) => 'area/' + f);
const areaHtml = Object.fromEntries(areaFiles.map((f) => [f, read(f)]));
const casesSection = (() => { const s = leak.search(/<section\b[^>]*\bid="cases"/); return s < 0 ? '' : leak.slice(s, leak.indexOf('</section>', s)); })();
const leakCards = [...casesSection.matchAll(/<article\b[^>]*class="case-card registered-case"[^>]*>[\s\S]*?<\/article>/g)].map((m) => m[0]);
const cardSlug = (card) => (card.match(/href="posts\/([^"]+)\.html"/) || [])[1];
const sitemapLastmod = (rel, xml = sitemap) => (xml.match(new RegExp(`<loc>${BASE.replace(/[./]/g, '\\$&')}/${rel.replace(/[./]/g, '\\$&')}</loc>\\s*<lastmod>([^<]+)</lastmod>`)) || [])[1];
const sitemapPosts = (xml = sitemap) => [...xml.matchAll(/<loc>https:\/\/01023978629\.github\.io\/manmool\/posts\/([^<]+)\.html<\/loc>/g)].map((m) => m[1]);
function rendered(slug) {
  const page = fs.existsSync(path.join(root, `posts/${slug}.html`)) ? read(`posts/${slug}.html`) : '';
  const areaCard = Object.values(areaHtml).map((h) => (h.match(new RegExp(`<a class="insight-card" href="\\.\\./posts/${slug}\\.html"[\\s\\S]*?</a>`)) || [])[0]).find(Boolean) || '';
  return {
    page,
    leakCard: leakCards.find((c) => cardSlug(c) === slug) || '',
    listCard: (blog.match(new RegExp(`<a class="insight-(?:card|featured)" href="posts/${slug}\\.html"[\\s\\S]*?</a>`)) || [])[0] || '',
    rssItem: (rss.match(new RegExp(`<item>(?:(?!</item>)[\\s\\S])*?/posts/${slug}\\.html[\\s\\S]*?</item>`)) || [])[0] || '',
    leakIndex: JSON.stringify(leakIndex.cases.find((x) => x.slug === slug) || ''),
    areaCard,
  };
}

/* ── ① 장부 ──────────────────────────────────────────────────────────────── */
function manifestProblems(siteData, m, bytes = readBytes) {
  const out = [];
  const pub = siteData.insights.filter(C.isPublished);
  const live = new Map(pub.map((a) => [a.slug, a]));
  const seen = new Set();
  if (!Number.isInteger(m.orderBaseline) || m.orderBaseline < 0 || m.orderBaseline > m.posts.length) out.push('orderBaseline 이 장부 줄 수 안의 정수가 아니다');
  for (const line of m.posts) {
    const where = `장부 ${line.slug}`;
    if (seen.has(line.slug)) out.push(`${where}: 같은 글이 두 줄이다`);
    seen.add(line.slug);
    for (const k of ['edited', 'retired']) if (Object.hasOwn(line, k) && !(typeof line[k] === 'string' && line[k].trim())) out.push(`${where}: ${k} 에는 '날짜 이유' 를 적는다`);
    if (line.retired) { if (live.has(line.slug)) out.push(`${where}: retired 인데 아직 공개 글이다`); continue; }
    const a = live.get(line.slug);
    if (!a) { out.push(`${where}: data/site.json 의 공개 글이 아니다 — 내린 글이면 줄을 지우지 말고 "retired" 를 단다`); continue; }
    if (a.date !== line.date) out.push(`${where}: date ${a.date} ≠ 장부 ${line.date}`);
    const now = C.entryHash(a);
    if (now !== line.entryHash) out.push(`${where}: 글이 바뀌었다(entryHash ${now}) — 일부러 고쳤으면 node scripts/add-case.mjs --rehash ${line.slug} --reason "날짜 이유"`);
    const photos = C.photosHash(a, bytes);
    if (photos !== line.photosHash) out.push(`${where}: 사진·영상 파일이 바뀌었다(photosHash ${photos}) — 일부러 바꿨으면 --rehash`);
  }
  for (const a of pub) if (!seen.has(a.slug)) out.push(`${a.slug}: 공개 글인데 장부에 없다 — node scripts/add-case.mjs 로 올린다(손으로 site.json 에 넣지 않는다)`);
  const rest = P.restHash(siteData);
  if (rest !== m.siteRestHash) out.push(`site.json 의 insights 밖(회사·FAQ·후기·시안…)이 바뀌었다(${rest}) — 일부러 고쳤으면 장부 siteRestHash 를 이 값으로 바꾼다`);
  const order = P.expectedOrder(m);
  const actual = pub.map((a) => a.slug);
  if (JSON.stringify(order) !== JSON.stringify(actual)) {
    const k = order.findIndex((s, i) => s !== actual[i]);
    out.push(`공개 글 순서가 장부 규칙과 다르다 — ${k}번째: site.json ${actual[k]} · 장부 ${order[k]} (새 글은 날짜 자리 = 그 날짜보다 오래된 첫 글 앞)`);
  }
  return out;
}

test('장부: 공개 글마다 문구·사진·날짜가 장부 줄과 같고, 장부 밖 공개 글이 없고, 순서·나머지 데이터가 그대로', () => {
  assert.deepEqual(manifestProblems(site, manifest), []);
  assert.equal(published.length, manifest.posts.filter((p) => !p.retired).length);
});

test('장부 변이: 문구·사진·삭제·순서·장부 밖 글·회사 데이터·잘못된 새 줄을 잡는다', () => {
  const probe = (change, expected) => {
    const s = structuredClone(site), m = structuredClone(manifest);
    let bytes = readBytes;
    const r = change(s, m);
    if (typeof r === 'function') bytes = r;
    const problems = manifestProblems(s, m, bytes);
    assert.ok(problems.some((p) => expected.test(p)), `${expected} 를 기대했는데: ${problems.join(' / ') || '없음'}`);
  };
  const k = 10;
  probe((s) => { s.insights[k].body[0].p += ' 변이'; }, /글이 바뀌었다/);
  probe((s) => { s.insights[k].relatedSlugs = [...(s.insights[k].relatedSlugs || [])].reverse().concat('x'); }, /글이 바뀌었다/);
  probe((s) => { s.insights.splice(k, 1); }, /공개 글이 아니다/);
  probe((s) => { [s.insights[k], s.insights[k + 1]] = [s.insights[k + 1], s.insights[k]]; }, /순서가 장부 규칙과 다르다/);
  probe((s) => { s.insights.splice(3, 0, { ...structuredClone(s.insights[3]), slug: 'synthetic-unlisted-post-20261127' }); }, /장부에 없다/);
  probe((s) => { s.company.phone = '010-0000-0000'; }, /insights 밖/);
  probe((s) => { s.insights[k].published = false; }, /공개 글이 아니다/);
  const photo = C.mediaFiles(site.insights[0])[0];
  probe(() => (rel) => (rel === photo ? Buffer.from('changed') : readBytes(rel)), /사진·영상 파일이 바뀌었다/);
  // 새 글을 날짜 자리가 아닌 맨 앞에 넣으면 순서 규칙이 잡는다. 날짜 자리에 넣으면 통과한다.
  const fresh = (date) => ({ ...structuredClone(site.insights.find((a) => a.date < '2026-11-20')), slug: `synthetic-new-post-${date.replaceAll('-', '')}`, date });
  probe((s, m) => { const a = fresh('2026-11-26'); s.insights.unshift(a); m.posts.push(P.manifestLine(a, readBytes)); }, /순서가 장부 규칙과 다르다/);
  {
    const s = structuredClone(site), m = structuredClone(manifest), a = fresh('2026-11-26');
    const pub = s.insights.filter(C.isPublished);
    s.insights.splice(s.insights.indexOf(pub[C.insertIndex(pub, a.date)]), 0, a);
    m.posts.push(P.manifestLine(a, readBytes));
    assert.deepEqual(manifestProblems(s, m), []);
  }
  probe((s, m) => { m.posts[k].edited = ''; }, /edited/);
});

/* ── ② 내용 규칙 ─────────────────────────────────────────────────────────── */
const KNOWN_RULES = new Set([...C.TEXT_RULES.map((r) => r.id), 'privacy.hidden', 'entry.structure', 'slug.date', 'excerpt.photoCount', 'figure.text', 'figure.refs',
  'cover.alt', 'cover.inBody', 'leak.cover', 'guide.disclaimer', 'related.valid', 'media.exists', 'photo.jpeg', 'photo.metadata', 'photo.app0Only',
  'photo.comment', 'photo.size', 'photo.longSide', 'photo.variants']);
function contentProblems(siteData, ruleData, bytes = readBytes, render = rendered) {
  const ctx = ctxFor(siteData.insights, bytes);
  const raw = [];
  for (const a of siteData.insights.filter(C.isPublished)) raw.push(...C.entryViolations(a, ctx), ...C.postRuleViolations(a, ruleData, render(a.slug)));
  const { kept, used } = C.applyExemptions(raw, ruleData);
  const out = kept.map((v) => `${v.slug} [${v.rule}] ${v.detail}`);
  for (const [rule, entries] of Object.entries(ruleData.exempt || {})) {
    if (!KNOWN_RULES.has(rule)) out.push(`post-rules.json exempt: 모르는 규칙 ${rule}`);
    for (const [slug, reason] of Object.entries(entries)) {
      if (!(typeof reason === 'string' && reason.trim())) out.push(`post-rules.json exempt ${rule} ${slug}: 이유가 없다`);
      else if (!ctx.published.has(slug)) out.push(`post-rules.json exempt ${rule} ${slug}: 공개 글이 아니다`);
      else if (!used.has(`${rule}|${slug}`)) out.push(`post-rules.json exempt ${rule} ${slug}: 이제 걸리지 않는다 — 예외를 지운다`);
    }
  }
  return out;
}

test('내용 규칙: 모든 공개 글 — 개인정보·과장·사진(EXIF·크기·축소본)·설명·관련 글·글별 대표 지시, 예외는 필요한 것만', () => {
  assert.deepEqual(contentProblems(site, rules), []);
});

test('글별 규칙 파일 꼴: id·이유·공개 글 slug·정규식·보기', () => {
  const ids = new Set();
  for (const r of rules.rules) {
    assert.ok(r.id && !ids.has(r.id), r.id);
    ids.add(r.id);
    assert.ok(typeof r.why === 'string' && r.why.trim(), r.id);
    assert.ok(Array.isArray(r.slugs) && r.slugs.length && r.slugs.every((s) => bySlug.has(s)), `${r.id}: slugs 는 공개 글`);
    if (r.forbid) {
      const re = new RegExp(r.forbid, r.flags || '');
      assert.ok(typeof r.example === 'string' && re.test(r.example), `${r.id}: example 이 forbid 에 걸려야 한다`);
      for (const t of r.in || ['entry']) assert.ok(['entry', 'own', 'page', 'leakCard', 'listCard', 'rssItem', 'leakIndex', 'areaCard'].includes(t), `${r.id}: in ${t}`);
    }
    for (const q of r.require || []) { assert.ok(q.path && q.match, r.id); new RegExp(q.match); }
    for (const g of r.hidden || []) assert.ok(Object.hasOwn(GROUPS, g), `${r.id}: hidden 묶음 ${g}`);
  }
});

/** 'caseSummary.result' · 'body[-1].p' · 'figures[-2].imgAlt' 경로의 글자를 바꾼다(변이용). */
function mutatePath(a, spec, fn) {
  if (spec === 'text') { // 글 전체 — 모든 글자 칸에서 바꾼다
    const walk = (v) => (typeof v === 'string' ? fn(v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v);
    Object.assign(a, walk(structuredClone(a)));
    return;
  }
  const parts = spec.split('.');
  let cur = a;
  for (let i = 0; i < parts.length; i++) {
    const [, name, idx] = parts[i].match(/^([A-Za-z]+)(?:\[(-?\d+)\])?$/);
    const container = name === 'figures' ? cur.body.filter((b) => b.img) : cur[name];
    const last = i === parts.length - 1;
    if (idx !== undefined) {
      const item = container.at(Number(idx));
      if (last) { const arr = name === 'figures' ? a.body : container; arr[arr.indexOf(item)] = fn(item); return; }
      cur = item;
    } else if (last) { cur[name] = fn(cur[name]); return; } else cur = container;
  }
}

test('내용 규칙 변이: 각 공통 규칙·사진 규칙·글별 규칙이 실제로 잡는다', () => {
  const caseSlug = 'samho-balcony-rain-pipe-base-replacement-20261110';
  const hits = (s, slug, rule, render = rendered) => {
    const ctx = ctxFor(s.insights);
    const a = s.insights.find((x) => x.slug === slug);
    return [...C.entryViolations(a, ctx), ...C.postRuleViolations(a, rules, render(slug))].some((v) => v.rule === rule);
  };
  // 변이는 insights 만 복사한다(site 전체 복사는 느리다).
  const withEntry = (slug, change) => { const s = { insights: structuredClone(site.insights) }; change(s.insights.find((x) => x.slug === slug), s); return s; };
  for (const r of C.TEXT_RULES) {
    assert.ok(!hits(site, caseSlug, r.id), `${r.id} 원본은 통과`);
    assert.ok(hits(withEntry(caseSlug, (a) => { a.body[0].p += ' ' + r.example; }), caseSlug, r.id), `${r.id} 가 '${r.example}' 를 잡는다`);
  }
  assert.ok(hits(withEntry(caseSlug, (a) => { a.body[1].p += ' 010-2397-8629'; }), caseSlug, 'privacy.phone') === false, '업체 대표번호는 허용');
  // 협력사·작업자 이름 대조(hidden-terms): 실제 낱말은 글자로 둘 수 없어 합성 묶음으로 같은 대조기를 시험한다(실제 대조기는 hidden-terms 의 모든 묶음).
  const synthetic = C.hiddenMatcher({ synthetic: [[4, C.sha256('합성낱말')]] });
  assert.deepEqual(synthetic('앞 합성낱말 뒤'), { group: 'synthetic', length: 4, index: 2 });
  assert.equal(synthetic('합성 낱말'), null);
  assert.ok(hits(withEntry(caseSlug, (a) => { a.excerpt = a.excerpt.replace(/사진 \d+장/, '사진 99장'); }), caseSlug, 'excerpt.photoCount'));
  assert.ok(hits(withEntry(caseSlug, (a) => { a.body[0].p += ' 99번 사진과 같은 자리'; }), caseSlug, 'figure.refs'));
  assert.ok(hits(withEntry(caseSlug, (a) => { delete a.body.find((b) => b.img).imgCaption; }), caseSlug, 'figure.text'));
  assert.ok(hits(withEntry(caseSlug, (a) => { a.image = 'assets/cases/aluminum-screen-20261006-01.jpg'; }), caseSlug, 'cover.inBody'));
  assert.ok(hits(withEntry(caseSlug, (a) => { a.relatedSlugs = [Object.keys(redirects)[0]]; }), caseSlug, 'related.valid'));
  assert.ok(hits(withEntry(caseSlug, (a) => { a.relatedSlugs = ['no-such-post']; }), caseSlug, 'related.valid'));
  assert.ok(hits(withEntry(caseSlug, (a) => { a.relatedSlugs = [caseSlug]; }), caseSlug, 'related.valid'));
  assert.ok(hits(withEntry(caseSlug, (a) => { a.relatedSlugs = ['tanbang-house-floor-screed-20261112']; }), caseSlug, 'related.valid'), '다른 서비스');
  assert.ok(hits(withEntry(caseSlug, (a) => { a.slug = a.slug.replace(/\d{8}$/, '20261111'); }), caseSlug.replace(/\d{8}$/, '20261111'), 'slug.date'));
  assert.ok(hits(withEntry(caseSlug, (a) => { a.body.splice(1, 0, { h: '9. 알아 두면 좋은 점', p: '일반 안내입니다.' }); }), caseSlug, 'guide.disclaimer'));
  assert.ok(hits(withEntry(caseSlug, (a) => { a.date = '2026-13-45'; }), caseSlug, 'entry.structure'));
  // 사진 규칙: 합성 JPEG(APP0 만인 진짜 공개 사진 한 장에 머리를 끼워 넣는다).
  const clean = readBytes(site.insights.find((x) => x.slug === caseSlug).image);
  assert.deepEqual(C.photoViolations('x.jpg', clean), []);
  const seg = (marker, payload) => { const b = Buffer.alloc(4 + payload.length); b[0] = 0xff; b[1] = marker; b.writeUInt16BE(payload.length + 2, 2); payload.copy(b, 4); return b; };
  const inject = (s) => Buffer.concat([clean.subarray(0, 2), s, clean.subarray(2)]);
  const ruleOf = (data, opts) => C.photoViolations('x.jpg', data, opts).map((v) => v.rule);
  assert.ok(ruleOf(inject(seg(0xe1, Buffer.from('Exif\0\0GPS')))).includes('photo.metadata'));
  assert.ok(ruleOf(inject(seg(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/')))).includes('photo.metadata'));
  assert.ok(ruleOf(inject(seg(0xe2, Buffer.from('ICC_PROFILE\0')))).includes('photo.app0Only'));
  assert.ok(ruleOf(inject(seg(0xeb, Buffer.from('JP\0\0c2pa')))).includes('photo.app0Only'));
  assert.ok(ruleOf(inject(seg(0xfe, Buffer.from('comment')))).includes('photo.comment'));
  assert.ok(ruleOf(Buffer.concat([clean, Buffer.alloc(C.PHOTO_MAX_BYTES)])).includes('photo.size'));
  assert.ok(ruleOf(Buffer.from('not a jpeg')).includes('photo.jpeg'));
  { const big = Buffer.from(clean); const sof = [...big.keys()].find((i) => big[i] === 0xff && [0xc0, 0xc1, 0xc2].includes(big[i + 1])); big.writeUInt16BE(2400, sof + 7); assert.ok(ruleOf(big).includes('photo.longSide')); }
  assert.ok(hits(site, caseSlug, 'photo.metadata') === false);
  {
    const file = site.insights.find((x) => x.slug === caseSlug).image;
    const s = structuredClone(site);
    const ctx = ctxFor(s.insights, (rel) => (rel === file ? inject(seg(0xe1, Buffer.from('Exif\0\0'))) : readBytes(rel)));
    assert.ok(C.entryViolations(s.insights.find((x) => x.slug === caseSlug), ctx).some((v) => v.rule === 'photo.metadata'));
    const noVariant = ctxFor(s.insights, (rel) => (rel.includes('/resized/') ? null : readBytes(rel)));
    assert.ok(C.entryViolations(s.insights.find((x) => x.slug === caseSlug), noVariant).some((v) => v.rule === 'photo.variants'));
  }
  // 글별 규칙(post-rules.json): forbid 는 보기 글을 대상에 덧붙이면, require 는 그 말을 지우면, absent·onlyAs·section 은 어기면 잡는다.
  for (const r of rules.rules) {
    const slug = r.slugs[0];
    const ruleId = `rule:${r.id}`;
    assert.ok(!hits(site, slug, ruleId), `${r.id} 원본은 통과`);
    if (r.forbid) {
      for (const target of r.in || ['entry']) {
        if (target === 'entry' || target === 'own') assert.ok(hits(withEntry(slug, (a) => { a.body[0].p += ' ' + r.example; }), slug, ruleId), `${r.id} ${target}`);
        else assert.ok(hits(site, slug, ruleId, (s) => { const x = rendered(s); x[target] += ' ' + r.example; return x; }), `${r.id} ${target}`);
      }
    }
    for (const q of r.require || []) {
      const neg = q.match.match(/^\^\(\?!\.\*(.+)\)$/);
      const s = withEntry(slug, (a) => mutatePath(a, q.path, (v) => (neg ? `${neg[1]} ${v}` : String(v).replace(new RegExp(q.match, 'g'), '').replace(new RegExp(q.match, 'g'), ''))));
      assert.ok(hits(s, slug, ruleId), `${r.id} require ${q.path}`);
    }
    for (const field of r.absent || []) assert.ok(hits(withEntry(slug, (a) => { a[field] = { name: '변이' }; }), slug, ruleId), `${r.id} absent ${field}`);
    for (const [word] of r.onlyAs || []) assert.ok(hits(withEntry(slug, (a) => { a.body[0].p += ` ${word}`; }), slug, ruleId), `${r.id} onlyAs ${word}`);
    if (r.section) assert.ok(hits(withEntry(slug, (a) => { a.body = a.body.filter((b) => !new RegExp(r.section.heading).test(b.h)); }), slug, ruleId), `${r.id} section`);
  }
  // 예외는 필요한 것만 — 쓰지 않는 예외, 이유 없는 예외, 모르는 규칙은 걸린다.
  const extra = structuredClone(rules);
  extra.exempt['privacy.unit'] = { [caseSlug]: '변이' };
  assert.ok(contentProblems(site, extra).some((p) => /이제 걸리지 않는다/.test(p)));
  const blank = structuredClone(rules); const [r0, m0] = Object.entries(blank.exempt)[0]; m0[Object.keys(m0)[0]] = ''; void r0;
  assert.ok(contentProblems(site, blank).some((p) => /이유가 없다/.test(p)));
});

/* ── ③ 생성물 ────────────────────────────────────────────────────────────── */
test('글 쪽: 모든 공개 글 — 제목·canonical·검색 허용·사진·서비스별 상담 버튼·관련 글 순서·구별 기록 링크', () => {
  const guPages = new Map();
  for (const [gu, key] of [['중구', 'jung-gu'], ['서구', 'seo-gu'], ['유성구', 'yuseong-gu'], ['대덕구', 'daedeok-gu'], ['동구', 'dong-gu']]) {
    const items = published.filter((a) => C.isCase(a) && postAreas[a.slug] && postAreas[a.slug].gu === gu);
    if (items.length >= 3) for (const a of items) guPages.set(a.slug, `daejeon-${key}`);
  }
  for (const a of published) {
    const html = read(`posts/${a.slug}.html`);
    assert.ok(html.includes(`<h1 class="post-title">${esc(T.displayTitle(a))}</h1>`), `${a.slug} 화면 제목`);
    assert.ok(html.includes(`<title>${esc(T.seoTitle(a))} · 만물인테리어</title>`), `${a.slug} 검색 제목`);
    assert.ok(html.includes(`<link rel="canonical" href="${BASE}/posts/${a.slug}.html" />`), a.slug);
    assert.doesNotMatch(html, /name="robots"[^>]*noindex/, a.slug);
    for (const b of a.body.filter((x) => x.img)) assert.ok(html.includes(`src="../${esc(b.img)}"`), `${a.slug} ${b.img}`);
    const cta = (html.match(/<div class="post-cta">[\s\S]*?<\/div>/) || [''])[0];
    if (C.serviceOf(a) === 'leak') assert.ok(cta.includes(`href="../leak.html?case=${encodeURIComponent(a.slug)}#leakInquiry"`), a.slug);
    else assert.ok(cta.includes('href="../index.html#estimator"') && cta.includes('href="../index.html#inquiry"') && !cta.includes('leak.html'), a.slug);
    const related = [...((html.match(/<div class="post-related">[\s\S]*?<\/div>\s*<\/div>/) || [''])[0]).matchAll(/class="insight-card" href="([^"]+)\.html"/g)].map((m) => m[1]);
    assert.equal(related.length, Math.min(3, published.length - 1), a.slug);
    assert.deepEqual(related.slice(0, (a.relatedSlugs || []).length), a.relatedSlugs || [], `${a.slug} 관련 글 순서`);
    const areaLinks = [...html.matchAll(/href="\.\.\/area\/(daejeon-[a-z-]+)\.html"/g)].map((m) => m[1]);
    assert.deepEqual(areaLinks, guPages.has(a.slug) ? [guPages.get(a.slug)] : [], `${a.slug} 구별 기록 링크`);
  }
});

test('목록·대표 사례·RSS·누수 색인: 모든 공개 글이 한 번씩, 대표 사례와 묶음은 규칙대로', () => {
  for (const a of published) {
    const cards = [...blog.matchAll(new RegExp(`<a class="insight-(card|featured)" href="posts/${a.slug}\\.html" data-group="([a-z]+)" data-date="([^"]+)"`, 'g'))];
    assert.equal(cards.length, 1, `blog.html ${a.slug}`);
    assert.equal(cards[0][2], C.caseGroup(a), a.slug);
    assert.equal(cards[0][3], a.date, a.slug);
  }
  const featured = [...blog.matchAll(/<a class="insight-featured" href="posts\/([^"]+)\.html" data-group="([a-z]+)"/g)];
  assert.equal(featured.length, 1);
  assert.equal(featured[0][1], C.featuredSlug(site.insights));
  assert.notEqual(featured[0][2], 'info');
  assert.equal((rss.match(/<item>/g) || []).length, published.length);
  for (const a of published) assert.equal(rss.split(`<link>${BASE}/posts/${a.slug}.html</link>`).length - 1, 1, `rss ${a.slug}`);
  const leakPosts = C.sortedPublished(site.insights).filter((a) => C.serviceOf(a) === 'leak')
    .sort((x, y) => (x.date === y.date ? (x.slug < y.slug ? -1 : 1) : x.date < y.date ? 1 : -1));
  assert.deepEqual(leakIndex.cases.map((x) => x.slug), leakPosts.map((a) => a.slug));
  for (const x of leakIndex.cases) assert.deepEqual(x, { slug: x.slug, title: bySlug.get(x.slug).title, service: 'leak', published: true });
  assert.ok(fs.statSync(path.join(root, 'data/leak-case-index.json')).size < 16 * 1024);
});

test('누수 쪽 카드: 공개 누수 글마다 한 장(옛 예외만 빼고), 규칙대로의 자리, 카드 내용은 글과 같다', () => {
  const plan = C.leakCardPlan(site.insights, cardsData);
  assert.deepEqual(leakCards.map(cardSlug), plan);
  assert.equal(new Set(plan).size, plan.length);
  for (const a of published.filter((x) => C.serviceOf(x) === 'leak')) {
    assert.equal(plan.includes(a.slug), !Object.hasOwn(cardsData.noCard, a.slug), `${a.slug} 카드`);
  }
  for (const [slug, reason] of Object.entries(cardsData.noCard)) {
    assert.ok(bySlug.has(slug) && C.serviceOf(bySlug.get(slug)) === 'leak' && reason.trim(), `noCard ${slug}`);
  }
  for (const slug of cardsData.order) assert.ok(bySlug.has(slug) && C.serviceOf(bySlug.get(slug)) === 'leak', `order ${slug}`);
  for (const card of leakCards) {
    const a = bySlug.get(cardSlug(card));
    if (cardsData.cards[a.slug] && cardsData.cards[a.slug].html) continue;
    assert.ok(card.includes(`src="${esc(a.image)}"`) && card.includes(`alt="${esc(a.imageAlt)}"`), a.slug);
    assert.ok(card.includes(`<h3>${esc(T.displayTitle(a))}</h3>`) && card.includes(`<p>${esc(a.excerpt)}</p>`), a.slug);
    assert.equal((card.match(new RegExp(`href="posts/${a.slug}\\.html"`, 'g')) || []).length, 2, a.slug);
    if (!C.isCase(a)) assert.doesNotMatch(card, /현장 기록 보기/, `${a.slug} 안내 글 카드는 현장 기록이라 부르지 않는다`);
  }
  // 변이: 카드 순서·빠진 카드·겹친 카드는 생성 규칙과 어긋난다.
  const swapped = [...plan]; [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
  assert.notDeepEqual(swapped, plan);
  const withNew = structuredClone(site);
  const base = withNew.insights.find((x) => x.slug === 'samsung-apt-water-pipe-full-replacement-20261127');
  withNew.insights.splice(1, 0, { ...structuredClone(base), slug: 'synthetic-leak-20261126', date: '2026-11-26' });
  const planNew = C.leakCardPlan(withNew.insights, cardsData);
  assert.equal(planNew.length, plan.length + 1);
  assert.equal(planNew.indexOf('synthetic-leak-20261126'), plan.findIndex((s) => bySlug.get(s).date < '2026-11-26'));
});

/* 홈 '최근 현장 기록' 칸 — 생성기(scripts/prerender-posts.py home_latest_*)가 그린 카드를 규칙으로 다시 계산해 본다. */
const homePlace = (a) => String((a.place && a.place.name) || '').trim() || `slug:${a.slug}`;
const homeEligible = (a) => C.isCase(a) && C.caseGroup(a) === 'interior' && /^assets\/cases\/[A-Za-z0-9._-]+\.jpg$/.test(String(a.image || ''));
function homeProblems(html, insights) {
  const out = [];
  const pub = C.sortedPublished(insights);
  const by = new Map(pub.map((a) => [a.slug, a]));
  const count = (needle) => html.split(needle).length - 1;
  if (count(HOME_START) !== 1 || count(HOME_END) !== 1) return ['index.html 에 home-latest-cases 시작·끝 표시가 한 번씩 있어야 한다'];
  const start = html.indexOf(HOME_START);
  // 칸은 #realWork 안, 관리자 화면이 고치는 옛 카드(id="actualWorkGrid") 앞이다 — 두 묶음이 섞이지 않는다.
  if (!(html.indexOf('id="realWork"') >= 0 && html.indexOf('id="realWork"') < start && start < html.indexOf('id="actualWorkGrid"'))) out.push('칸이 #realWork 안, actualWorkGrid 앞에 있지 않다');
  const block = homeBlock(html);
  const cards = homeCards(html);
  const plan = C.homeLatestPlan(insights);
  if (JSON.stringify(cards.map((c) => c.slug)) !== JSON.stringify(plan)) out.push(`카드가 규칙과 다르다 — 홈 ${cards.map((c) => c.slug).join(', ') || '없음'} · 규칙 ${plan.join(', ') || '없음'}`);
  if (count('class="real-work-card"') - (html.slice(html.indexOf('id="actualWorkGrid"')).split('class="real-work-card"').length - 1) !== cards.length) out.push('칸 안에 읽지 못한 카드가 있다');
  if (/id="latestCases" hidden>/.test(block) !== (plan.length === 0)) out.push('붙일 글이 없을 때만 칸을 숨긴다');
  if (!block.includes('<a class="service-case-link" href="blog.html?category=interior">')) out.push('인테리어 사례 목록으로 가는 링크가 없다');
  const places = new Set();
  for (const card of cards) {
    const a = by.get(card.slug);
    if (!a) { out.push(`${card.slug}: 공개 글이 아니다`); continue; }
    if (!homeEligible(a)) out.push(`${a.slug}: 인테리어 현장 기록(사례 요약·사례 사진)이 아니다`);
    if (places.has(homePlace(a))) out.push(`${a.slug}: 같은 장소 카드가 두 장이다`);
    places.add(homePlace(a));
    const title = String(a.title || '').trim();
    const bar = title.indexOf('｜');
    const head = T.displayTitle(a);
    const desc = (bar < 0 ? '' : title.slice(bar + 1)).trim() || String(a.excerpt || '').trim();
    const want = [`<img src="${esc(a.image)}" `, ` alt="${esc(a.imageAlt || a.title)}" />`, `<em>실제 현장 · ${esc(a.date)}</em>`, `<strong>${esc(head)}</strong><small>${esc(desc)}</small><b>현장 기록 보기 →</b>`];
    for (const piece of want) if (!card.html.includes(piece)) out.push(`${a.slug}: 카드에 ${piece} 가 없다`);
    if (!desc) out.push(`${a.slug}: 카드 작은 줄이 비었다`);
  }
  // 규칙을 다른 길로 한 번 더: 카드가 붙지 않은 자격 있는 글은 '같은 장소의 더 최근 카드가 있거나', '칸이 찼고 마지막 카드보다 최근이 아니다'.
  const carded = cards.map((c) => by.get(c.slug)).filter(Boolean);
  const last = carded.at(-1);
  for (const a of pub.filter(homeEligible)) {
    if (carded.includes(a)) continue;
    const same = carded.find((c) => homePlace(c) === homePlace(a));
    if (same ? String(same.date) < String(a.date) : !(carded.length === C.HOME_LATEST_COUNT && String(a.date) <= String(last.date))) out.push(`${a.slug}: 더 최근 현장 기록인데 홈 카드에 없다`);
  }
  return out;
}

test('홈 최근 현장 기록: 인테리어 현장 기록을 장소마다 가장 최근 한 편씩, 카드 내용은 글과 같다', () => {
  assert.deepEqual(homeProblems(home, site.insights), []);
  const plan = C.homeLatestPlan(site.insights);
  assert.equal(plan.length, Math.min(C.HOME_LATEST_COUNT, new Set(published.filter(homeEligible).map(homePlace)).size));
  for (const slug of plan) assert.ok(read(`posts/${slug}.html`).length > 0, slug);
});

test('홈 최근 현장 기록 변이: 새 사례·같은 장소의 새 글은 카드를 바꾸고, 누수·안내·사진 없는 글·내린 글은 바꾸지 않는다', () => {
  const plan = C.homeLatestPlan(site.insights);
  const top = bySlug.get(plan[0]);
  const after = (change) => { const s = structuredClone(site); change(s); return s; };
  const newer = (extra) => ({ ...structuredClone(top), slug: 'synthetic-home-20991231', date: '2099-12-31', ...extra });
  // 새 장소의 더 최근 현장 기록 → 맨 앞 카드가 되고, 홈은 생성기를 다시 돌리기 전까지 규칙과 어긋난다(CI 가 잡는다).
  const fresh = after((s) => { s.insights.unshift(newer({ place: { name: '대전 시험구 합성동 새 장소' } })); });
  assert.deepEqual(C.homeLatestPlan(fresh.insights), ['synthetic-home-20991231', ...plan.slice(0, C.HOME_LATEST_COUNT - 1)]);
  assert.ok(homeProblems(home, fresh.insights).some((p) => /카드가 규칙과 다르다/.test(p)));
  // 같은 장소의 더 최근 글 → 그 장소 카드만 새 글로 바뀐다(장수는 그대로).
  const same = after((s) => { s.insights.unshift(newer({})); });
  assert.deepEqual(C.homeLatestPlan(same.insights), ['synthetic-home-20991231', ...plan.slice(1)]);
  // 장소 이름이 없는 글은 그 글 하나가 한 장소다.
  const noPlace = after((s) => { s.insights.unshift(newer({ place: undefined })); });
  assert.deepEqual(C.homeLatestPlan(noPlace.insights), ['synthetic-home-20991231', ...plan.slice(0, C.HOME_LATEST_COUNT - 1)]);
  // 누수 글·안내 글·사례 요약 없는 글·사례 사진이 아닌 글·내린 글은 카드가 되지 않는다.
  for (const extra of [{ service: 'leak' }, { category: '인테리어 공정 가이드' }, { caseSummary: undefined }, { caseSummary: {} }, { image: '' }, { image: 'assets/img/cover.svg' }, { published: false }]) {
    const s = after((x) => { x.insights.unshift(newer({ place: { name: '대전 시험구 합성동 새 장소' }, ...extra })); });
    assert.deepEqual(C.homeLatestPlan(s.insights), plan, JSON.stringify(extra));
  }
  // 홈 파일을 손으로 고치면 걸린다: 카드 순서·빠진 카드·날짜 꼬리표·제목·사진·표시.
  const cards = homeCards(home);
  const broken = (change, expected) => {
    const problems = homeProblems(change(home), site.insights);
    assert.ok(problems.some((p) => expected.test(p)), `${expected} 를 기대했는데: ${problems.join(' / ') || '없음'}`);
  };
  if (cards.length >= 2) broken((h) => h.replace(cards[0].html, '\u0000').replace(cards[1].html, cards[0].html).replace('\u0000', cards[1].html), /카드가 규칙과 다르다/);
  broken((h) => h.replace(cards[0].html, ''), /카드가 규칙과 다르다/);
  broken((h) => h.replace(`<em>실제 현장 · ${top.date}</em>`, '<em>실제 현장 · 2026-01-01</em>'), /실제 현장/);
  broken((h) => h.replace(cards[0].html, cards[0].html.replace(/<strong>[^<]*<\/strong>/, '<strong>다른 제목</strong>')), /<strong>/);
  broken((h) => h.replace(cards[0].html, cards[0].html.replace(`src="${esc(top.image)}"`, 'src="assets/cases/other.jpg"')), /<img src=/);
  broken((h) => h.replace(HOME_END, ''), /표시가 한 번씩/);
  broken((h) => h.replace('id="actualWorkGrid"', 'id="movedGrid"').replace('id="realWork"', 'id="actualWorkGrid" data-x="realWork"'), /actualWorkGrid 앞/);
  broken((h) => h.replace('id="latestCases"', 'id="latestCases" hidden'), /숨긴다/);
});

test('sitemap: 모든 공개 글 주소(수정일 이상), 내린 글·옛 주소 없음, 목록·누수 쪽·구별 쪽·홈 lastmod 는 규칙대로', () => {
  const inMap = sitemapPosts();
  assert.equal(new Set(inMap).size, inMap.length);
  for (const a of published) {
    assert.ok(inMap.includes(a.slug), `sitemap ${a.slug}`);
    const day = sitemapLastmod(`posts/${a.slug}.html`);
    assert.ok(C.validDay(day) && day >= (a.updated || a.date), `${a.slug} lastmod ${day}`);
  }
  for (const slug of inMap) assert.ok(bySlug.has(slug), `sitemap 의 ${slug} 는 공개 글이 아니다`);
  assert.equal(sitemapLastmod('blog.html'), C.latestDay(published));
  assert.equal(sitemapLastmod('leak.html'), C.latestDay(C.leakCardPlan(site.insights, cardsData).map((s) => bySlug.get(s))));
  // 홈 줄: '최근 현장 기록' 카드 글의 최신 날짜 이상(생성기는 올리기만 하고 내리지 않는다).
  { const day = sitemapLastmod(''), cardDay = C.latestDay(C.homeLatestPlan(site.insights).map((s) => bySlug.get(s))); assert.ok(C.validDay(day) && (!cardDay || day >= cardDay), `홈 lastmod ${day} < ${cardDay}`); }
  for (const file of areaFiles) {
    const gu = { 'area/daejeon-jung-gu.html': '중구', 'area/daejeon-seo-gu.html': '서구', 'area/daejeon-yuseong-gu.html': '유성구', 'area/daejeon-daedeok-gu.html': '대덕구', 'area/daejeon-dong-gu.html': '동구' }[file];
    const items = published.filter((a) => C.isCase(a) && postAreas[a.slug] && postAreas[a.slug].gu === gu);
    assert.equal(sitemapLastmod(file), C.latestDay(items), file);
  }
});

test('내린 글의 옛 주소: 작은 이동 쪽(검색 제외)만 남고 목록·RSS·sitemap·색인·카드·홈·구별 기록·다른 글 어디에도 없다', () => {
  for (const [old, r] of Object.entries(redirects)) {
    assert.ok(!bySlug.has(old), old);
    const page = read(`posts/${old}.html`);
    assert.match(page, /<meta name="robots" content="noindex, follow" \/>/);
    assert.ok(page.includes(`<link rel="canonical" href="${BASE}/posts/${r.to}.html" />`), old);
    assert.ok(page.includes(`<meta http-equiv="refresh" content="0; url=${r.to}.html" />`), old);
    for (const s of [r.to, ...(r.also || [])]) assert.ok(page.includes(`<a href="${s}.html">${esc(bySlug.get(s).title)}</a>`), `${old} → ${s}`);
    assert.doesNotMatch(page, /<img|<script|assets\/cases/);
    for (const file of ['blog.html', 'rss.xml', 'sitemap.xml', 'data/leak-case-index.json', 'leak.html', 'index.html', 'scripts/post-areas.json', ...areaFiles]) {
      assert.ok(!read(file).includes(old), `${file} 에 ${old}`);
    }
    for (const a of published) assert.ok(!read(`posts/${a.slug}.html`).includes(`${old}.html`), `${a.slug} 가 ${old} 로 잇는다`);
  }
});
