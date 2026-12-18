// 사례 글 화면 확인(브라우저) — 2026-11-29 에 묶음별 e2e 4개(recent-cases-20261013·20261031·20261103·20261104)를 하나로 합쳤다.
// 그 묶음의 글 19편은 그대로 보고, 가장 최근 공개 글 3편을 규칙으로 더한다 — 새 사례를 올리면(scripts/add-case.mjs) 그 글도 이 파일을 고치지 않고 화면 확인을 받는다.
// 숫자(사진 수·서비스·카드 유무)는 fixture 에 적지 않고 data/site.json·누수 카드 규칙에서 계산한다.
// 로컬 GET 만 — 바깥 요청과 제출은 막는다(tests/helpers/e2e-offline.cjs).
require('./helpers/e2e-offline.cjs');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const C = require('../scripts/lib/case-checks.cjs');
// 2026-12-14: 화면 제목은 15자 이내(표시) — 검색 제목(<title>)과 다르다.
const T = require('../scripts/lib/post-titles.cjs');
const root = path.resolve(__dirname, '..');
const site = JSON.parse(fs.readFileSync(path.join(root, 'data/site.json'), 'utf8'));
const cardsData = JSON.parse(fs.readFileSync(path.join(root, 'scripts/leak-cards.json'), 'utf8'));
// 예전 묶음 e2e 가 보던 글(2026-10-13 5편 · 10-31 10편 · 11-03 1편 · 11-04 3편).
const BATCH_SLUGS = [
  'hanbat-woosung-entrance-wall-mortar-repair-20260916', 'geumho-hansarang-bathroom-coating-threshold-20260828', 'hyosung-bathroom-heating-faucet-screed-20260821',
  'yeolmae-bathroom-waterproof-coating-20260821', 'munhwa-samsung-wall-pipe-partial-replacement-20260818',
  'sanho-balcony-drain-tile-replacement-20261029', 'sujeong-town-laundry-rain-pipe-drain-20261029', 'wolpyeong-town-laundry-rain-pipe-joint-20261029',
  'saeyeoul-laundry-rain-pipe-floor-drain-20261022', 'yongjeon-apartment-water-pipe-replacement-20261019', 'sujeong-town-balcony-rain-pipe-joint-20261014',
  'gubong-balcony-rain-pipe-floor-drain-20261008', 'jukdong-yemiji-bathroom-coating-vent-core-20261007', 'seonbi-1danji-boiler-pipe-valve-replacement-20261007',
  'beomjigi-bathroom-demolition-waterproof-faucet-20261002',
  'seonbi-1danji-retaining-wall-plaster-repair-20261103',
  'mokhwa-toilet-reset-ceiling-drain-pipe-20261026', 'dunsan-shop-front-deck-board-repair-20261021', 'sangdae-ipark-bathroom-waterproof-coating-20260830',
];
const sorted = C.sortedPublished(site.insights);
const NEWEST = sorted.slice(0, 3).map((a) => a.slug);
const slugs = [...new Set([...BATCH_SLUGS, ...NEWEST])];
const articles = slugs.map((slug) => site.insights.find((a) => a.slug === slug && C.isPublished(a)));
const carded = new Set(C.leakCardPlan(site.insights, cardsData));
let server, browser, origin;
before(async () => {
  server = http.createServer((req, res) => {
    if (req.method !== 'GET') return res.writeHead(405).end();
    let file;
    try { file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); }
    catch { return res.writeHead(400).end(); }
    if (!file.startsWith(root + path.sep) || path.relative(root, file).split(path.sep).some(p => p.startsWith('.')) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
    const type = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream';
    res.writeHead(200, { 'content-type': type + (type.startsWith('text/') ? '; charset=utf-8' : '') });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ headless: true });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
});

test('보는 글: 예전 묶음 19편이 모두 공개 글이고, 가장 최근 3편이 더해진다', () => {
  assert.equal(BATCH_SLUGS.length, 19);
  assert.ok(articles.every(Boolean), '보는 글 가운데 공개 글이 아닌 것이 있다');
  for (const s of NEWEST) assert.ok(slugs.includes(s));
});

for (const width of [320, 390, 1280]) {
  test(width + 'px 사례 글: 사진·캡션·옛 주소(blog.html?post=)·서비스별 상담·상담 준비·관련 글·가로 넘침 없음', { timeout: 600000 }, async t => {
    const context = await browser.newContext({ viewport: { width, height: 850 } });
    t.after(() => context.close());
    await context.route('**/*', route => route.request().url().startsWith(origin + '/') && route.request().method() === 'GET' ? route.fallback() : route.abort());
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (const article of articles) {
      const figures = article.body.filter(b => b.img);
      const leak = C.serviceOf(article) === 'leak';
      for (const route of ['posts/' + article.slug + '.html', 'blog.html?post=' + article.slug]) {
        await page.goto(origin + '/' + route);
        await page.locator('.post-title').waitFor();
        assert.equal(await page.locator('.post-title').innerText(), T.displayTitle(article), article.slug);
        assert.equal(await page.locator('.post-body .post-figure').count(), figures.length, article.slug);
        for (const [i, b] of figures.entries()) {
          const figure = page.locator('.post-body .post-figure').nth(i);
          await figure.scrollIntoViewIfNeeded();
          await figure.locator('img').evaluate(img => img.decode());
          assert.equal((await figure.locator('img').getAttribute('src')).replace(/^\.\.\//, ''), b.img);
          assert.equal(await figure.locator('figcaption').innerText(), b.imgCaption);
          assert.ok(await figure.locator('img').evaluate(img => img.complete && img.naturalWidth > 0), b.img);
        }
        const href = (await page.locator('.post-cta .btn-primary').getAttribute('href')).replace(/^\.\.\//, '');
        assert.equal(href, leak ? 'leak.html?case=' + article.slug + '#leakInquiry' : 'index.html#estimator');
        if (!leak) assert.equal((await page.locator('.post-cta .btn-ghost').getAttribute('href')).replace(/^\.\.\//, ''), 'index.html#inquiry');
        if (article.consultation) {
          assert.ok((await page.locator('.post-cta-prep').innerText()).includes(article.consultation.photos), article.slug);
          assert.ok((await page.locator('.post-cta-scope').innerText()).includes(article.consultation.scope), article.slug);
        }
        const related = await page.locator('.post-related .insight-card').evaluateAll(nodes => nodes.map(n => n.getAttribute('href').split('/').pop().replace('.html', '')));
        assert.deepEqual(related.slice(0, (article.relatedSlugs || []).length), article.relatedSlugs || []);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), article.slug);
      }
      if (width === 390 && process.env.MANMOOL_SCREENSHOT_DIR) {
        await page.goto(origin + '/posts/' + article.slug + '.html');
        await page.locator('img').evaluateAll(async images => {
          await Promise.all(images.map(async img => { img.loading = 'eager'; await img.decode(); }));
        });
        await page.screenshot({ path: path.join(process.env.MANMOOL_SCREENSHOT_DIR, article.slug + '-390.png'), fullPage: true });
      }
    }
    assert.deepEqual(errors, []);
  });
}

test('모바일 목록: 대표 사례는 규칙대로, 각 글은 자기 분야 필터와 검색에서 한 번 보이고 열린다', { timeout: 300000 }, async t => {
  const context = await browser.newContext({ viewport: { width: 390, height: 850 } });
  t.after(() => context.close());
  await context.route('**/*', route => route.request().url().startsWith(origin + '/') && route.request().method() === 'GET' ? route.fallback() : route.abort());
  const page = await context.newPage();
  await page.goto(origin + '/blog.html');
  assert.equal(await page.locator('.insight-featured').getAttribute('href'), 'posts/' + C.featuredSlug(site.insights) + '.html');
  for (const article of articles) {
    await page.goto(origin + '/blog.html');
    await page.locator(`[data-case-filter="${C.caseGroup(article)}"]`).click();
    await page.locator('#caseSearch').fill(article.title.split('｜')[0]);
    const link = page.locator('#blogRoot a[href="posts/' + article.slug + '.html"]:visible');
    assert.equal(await link.count(), 1, article.slug);
    await link.click();
    await page.locator('.post-title').waitFor();
    assert.equal(await page.locator('.post-title').innerText(), T.displayTitle(article), article.slug);
  }
});

for (const width of [390, 1280]) {
  test(width + 'px 누수 쪽: 카드가 붙는 글은 사진이 뜨는 카드 한 장(인테리어 글은 카드 없음), 링크가 글로 간다', { timeout: 300000 }, async t => {
    const context = await browser.newContext({ viewport: { width, height: 850 } });
    t.after(() => context.close());
    await context.route('**/*', route => route.request().url().startsWith(origin + '/') && route.request().method() === 'GET' ? route.fallback() : route.abort());
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(origin + '/leak.html');
    for (const article of articles) {
      const card = page.locator('#cases .case-card', { has: page.locator(`a.text-button[href="posts/${article.slug}.html"]`) });
      assert.equal(await card.count(), carded.has(article.slug) ? 1 : 0, article.slug);
      if (!carded.has(article.slug)) continue;
      await card.scrollIntoViewIfNeeded();
      const img = card.locator('img');
      await img.evaluate(el => { el.loading = 'eager'; return el.decode(); });
      assert.equal(await img.getAttribute('src'), article.image);
      assert.equal(await img.getAttribute('alt'), article.imageAlt);
      assert.ok(await img.evaluate(el => el.complete && el.naturalWidth > 0), article.slug);
      assert.equal(await card.locator('h3').innerText(), T.displayTitle(article), article.slug);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    const first = articles.find(a => carded.has(a.slug)).slug;
    await page.locator(`#cases a.text-button[href="posts/${first}.html"]`).click();
    await page.locator('.post-title').waitFor();
    assert.equal(new URL(page.url()).pathname, '/posts/' + first + '.html');
    assert.deepEqual(errors, []);
  });
}
