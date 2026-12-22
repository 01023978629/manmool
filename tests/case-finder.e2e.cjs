/* Public blog finder: real generated cards, no account access or submissions. */
require('./helpers/e2e-offline.cjs');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const published = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/site.json'), 'utf8'))
  .insights.filter((item) => item && item.published !== false)
  .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
function caseGroup(item) {
  const service = Object.hasOwn(item, 'service')
    ? (item.service === 'leak' ? 'leak' : 'interior')
    : (['방수·설비', '누수탐지·수리'].includes(item.category) ? 'leak' : 'interior');
  // scripts/prerender-posts.py 의 case_group 과 일부러 따로 적어 둔 기대값이다 — 함께 고쳐야 한다.
  // '가이드' 는 2026-09-19 '인테리어 공정 가이드' 8편이 정보 칸에 들어가면서 더했다.
  return service === 'leak' ? 'leak' : /견적|계약|보증|관리|브랜드|가이드/.test(item.category || '') ? 'info' : 'interior';
}
const featured = published.find((item) => Object.keys(item.caseSummary || {}).length && caseGroup(item) !== 'info');
const featuredSlug = featured?.slug;
// 전체는 분야 순서로 묶고 각 분야 안에서 대표 우선/날짜순을 유지한다.
const groupKeys = ['leak', 'interior', 'info'];
const allSlugs = groupKeys.flatMap(group => [featured, ...published.filter(item => item !== featured)]
  .filter(item => item && caseGroup(item) === group).map(item => item.slug));
const bySlug = new Map(published.map((item) => [item.slug, item]));
// 2026-11-29: 검색 결과는 글 이름·건수를 적어 두지 않고 js/blog.js 와 같은 규칙으로 계산한다 — 같은 단지 사례가 새로 올라와도 이 파일을 고치지 않는다.
// 검색 글자 = 목록 카드 data-search(제목·소개·분류·사례 요약), NFKC·소문자·띄어쓰기 없앰, 모든 낱말이 들어 있어야 한다. 보여 주는 차례는 전체 목록 차례(allSlugs).
const normalizeSearch = (value) => String(value || '').normalize('NFKC').toLocaleLowerCase('ko-KR');
const searchText = (item) => [item.title, item.excerpt, item.category, ...['site', 'issue', 'work', 'result'].map((key) => (item.caseSummary || {})[key])]
  .map((value) => String(value || '')).join(' ');
function expectedSearch(query, group = 'all') {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  return allSlugs.filter((slug) => {
    const item = bySlug.get(slug);
    const text = normalizeSearch(searchText(item)).replace(/\s/g, '');
    return (group === 'all' || caseGroup(item) === group) && terms.every((term) => text.includes(term));
  });
}
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.xml': 'application/xml',
};
let server, browser, origin;

before(async () => {
  server = http.createServer((req, res) => {
    if (req.method !== 'GET') { res.writeHead(405).end(); return; }
    let target;
    try {
      target = path.resolve(ROOT, '.' + decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname));
    } catch (_) { res.writeHead(400).end(); return; }
    if (!target.startsWith(ROOT + path.sep) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      res.writeHead(404).end(); return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(target)] || 'application/octet-stream' });
    fs.createReadStream(target).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true });
});

after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

async function openBlog(t, options = {}) {
  const { fallback = false, ...contextOptions } = options;
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...contextOptions });
  const requests = [];
  const errors = [];
  await context.route('**/*', (route) => {
    const request = route.request();
    requests.push({ url: request.url(), method: request.method() });
    if (!request.url().startsWith(origin + '/') || request.method() !== 'GET') return route.abort();
    if (fallback && new URL(request.url()).pathname === '/blog.html') {
      const html = fs.readFileSync(path.join(ROOT, 'blog.html'), 'utf8');
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html.replace(
        /(<div class="container" id="blogRoot">)[\s\S]*?\r?\n      <\/div>/,
        '$1</div>') });
    }
    return route.fallback();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  // 사진 많은 실제 목록의 초기 로딩만 여유를 둔다. 조작·검증 제한은 6초 유지.
  page.setDefaultNavigationTimeout(20000);
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, [], '브라우저 JavaScript 오류');
    assert.deepEqual(requests.filter((request) => request.method !== 'GET'), [], '폼이나 데이터를 전송함');
  });
  await page.goto(`${origin}/blog.html`, { waitUntil: 'networkidle' });
  if (options.javaScriptEnabled !== false) await page.locator('#caseFinder').waitFor({ state: 'visible' });
  return { page, requests };
}

function cardLinks(page, visible = false) {
  return page.locator(`#blogRoot a[href^="posts/"]${visible ? ':visible' : ''}`);
}

async function slugs(page, visible = false) {
  return cardLinks(page, visible).evaluateAll((links) => links.map((link) =>
    decodeURIComponent(link.getAttribute('href').split('/').pop().replace(/\.html(?:[?#].*)?$/, ''))));
}

async function search(page, value, expectedCount) {
  await page.locator('#caseSearch').fill(value);
  if (expectedCount !== undefined) {
    await page.waitForFunction((count) => [...document.querySelectorAll('#blogRoot a[href^="posts/"]')]
      .filter((link) => link.getClientRects().length > 0).length === count, expectedCount);
  }
}

async function reset(page) {
  await page.locator('[data-case-reset]:visible').first().click();
  await page.waitForFunction((count) => [...document.querySelectorAll('#blogRoot a[href^="posts/"]')]
    .filter((link) => link.getClientRects().length > 0).length === count, published.length);
}

async function assertFirstImagePriority(page) {
  const images = await page.locator('#blogRoot .ic-image').evaluateAll(items => items.map(image => ({
    loading: image.getAttribute('loading'), priority: image.getAttribute('fetchpriority'), sizes: image.getAttribute('sizes'),
    card: image.closest('a').className,
  })));
  assert.ok(images.length > 0);
  assert.equal(images[0].loading, 'eager');
  assert.equal(images[0].priority, 'high');
  assert.ok(images.slice(1).every(image => image.loading === 'lazy' && image.priority !== 'high'));
  for (const image of images.filter(image => image.card === 'insight-card')) {
    if (image.sizes) assert.match(image.sizes, /356px$/);
  }
}

test('JavaScript 없이 공개 목록과 모든 글 링크를 한 벌 유지한다', async (t) => {
  const { page } = await openBlog(t, { javaScriptEnabled: false });
  assert.deepEqual(await slugs(page, true), allSlugs);
  assert.equal(new Set(await slugs(page)).size, published.length);
  assert.equal(await page.locator('.insight-featured:visible').count(), 1);
  assert.equal(await page.locator('#caseFinder').isVisible(), false, '동작하지 않는 검색 폼을 표시함');
  assert.equal(await page.locator('#caseEmpty').isVisible(), false);
  assert.equal(await page.locator('#blogRoot h1').count(), 1);
  await assertFirstImagePriority(page);
});

test('기본 목록은 추가 데이터 요청 없이 접근 가능한 검색과 최신 대표 사례를 제공한다', async (t) => {
  const { page, requests } = await openBlog(t);
  assert.deepEqual(await slugs(page, true), allSlugs);
  assert.equal(await page.locator('.insight-featured:visible').count(), 1);
  assert.equal(await page.locator('.insights-grid .insight-card').count(), published.length - 1);
  assert.equal(await page.locator('#caseSearch').getAttribute('maxlength'), '120');
  assert.equal(await page.getByRole('searchbox').count(), 1);
  for (const id of ['caseSearch', 'caseSort']) {
    assert.equal(await page.locator(`#${id}`).evaluate((el) => Boolean(el.labels?.length || el.getAttribute('aria-label'))), true, `${id} 이름 누락`);
  }
  assert.equal(await page.locator('#caseFilterStatus').getAttribute('aria-live'), 'polite');
  assert.match(await page.locator('#caseFilterStatus').innerText(), new RegExp(`${published.length}건`));
  assert.equal(requests.some((request) => /\/data\/site\.json(?:\?|$)/.test(request.url)), false);
  await assertFirstImagePriority(page);
});

test('단지명 띄어쓰기·여러 단어·전각 숫자를 찾고 작업 요약만 검색한다', async (t) => {
  const { page } = await openBlog(t);
  const spaced = expectedSearch('금호 한사랑 평탄화');
  assert.ok(spaced.includes('daejeon-geumho-hansarang-balcony-floor-screed'), '띄어 쓴 단지명·여러 낱말로 찾는다');
  await search(page, '금호 한사랑 평탄화', spaced.length);
  assert.deepEqual(await slugs(page, true), spaced);
  assert.equal(await page.locator('.insights-grid .insight-card:visible').count(), spaced.length, '대표 사례가 검색 결과에서 빠짐');
  const fullWidth = expectedSearch('선비마을 ３단지');
  assert.ok(fullWidth.includes('seonbi-pipe-replacement'), '전각 숫자를 찾는다');
  await search(page, '선비마을 ３단지', fullWidth.length);
  assert.deepEqual(await slugs(page, true), fullWidth);
  // '양생' 은 금호한사랑 확장부 글의 본문에만 있다 — 본문은 검색하지 않는다.
  const bodyOnly = expectedSearch('금호한사랑 양생');
  assert.ok(!bodyOnly.includes('daejeon-geumho-hansarang-balcony-floor-screed'));
  await search(page, '금호한사랑 양생', bodyOnly.length);
  assert.deepEqual(await slugs(page, true), bodyOnly);
  if (!bodyOnly.length) assert.equal(await page.locator('#caseEmpty').isVisible(), true, '본문 전용 단어까지 검색됨');
  await search(page, '금호한사랑 존재하지않는공정', 0);
  assert.equal(await page.locator('#caseEmpty').isVisible(), true, '검색 단어를 OR로 처리함');
});

test('분야 필터는 대표 우선 대신 최신 날짜순이며 정보 글을 대표 시공으로 표시하지 않는다', async (t) => {
  const { page } = await openBlog(t);
  for (const group of ['info', 'interior', 'leak']) {
    await page.locator(`[data-case-filter="${group}"]`).click();
    assert.deepEqual(await slugs(page, true), published.filter((item) => caseGroup(item) === group).map((item) => item.slug));
    assert.equal(await page.locator('.insight-featured:visible').count(), 0);
  }
  await reset(page);
  assert.deepEqual(await slugs(page, true), allSlugs);
  assert.notEqual(await page.locator('.insight-featured').getAttribute('data-group'), 'info');
});

test('검색과 분야를 함께 적용하고 결과 없음 안내에서 상담과 초기화로 이어진다', async (t) => {
  const { page } = await openBlog(t);
  await search(page, '한밭우성 우수관', expectedSearch('한밭우성 우수관').length);
  await page.locator('[data-case-filter="leak"]').click();
  const hanbatLeak = expectedSearch('한밭우성 우수관', 'leak');
  assert.ok(hanbatLeak.includes('apartment-balcony-rain-pipe-replacement'));
  assert.deepEqual(await slugs(page, true), hanbatLeak);
  await page.locator('[data-case-filter="interior"]').click();
  const hanbatInterior = expectedSearch('한밭우성 우수관', 'interior');
  assert.deepEqual(await slugs(page, true), hanbatInterior);
  assert.equal(await page.locator('#caseSearch').inputValue(), '한밭우성 우수관');
  if (!hanbatInterior.length) assert.equal(await page.locator('#caseEmpty').isVisible(), true);
  for (const group of ['leak', 'interior', 'info']) {
    await search(page, '해당없는단지와공정', 0);
    await page.locator(`[data-case-filter="${group}"]`).click();
    assert.equal(await page.locator(`[data-case-filter="${group}"]`).getAttribute('aria-pressed'), 'true');
    const links = await page.locator('#caseEmpty a[href]').evaluateAll((items) => items.map((item) => item.getAttribute('href')));
    assert.equal(links.some((href) => group === 'leak'
      ? /(?:^|\/)leak\.html(?:[?#]|$)/.test(href)
      : /(?:^|\/)index\.html#inquiry$/.test(href)), true, `${group} 상담 경로 누락`);
  }
  await page.locator('#caseSort').selectOption('oldest');
  await reset(page);
  assert.equal(await page.locator('#caseSearch').inputValue(), '');
  assert.equal(await page.locator('#caseSort').inputValue(), 'newest');
  assert.equal(await page.locator('[data-case-filter="all"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#caseEmpty').isVisible(), false);
  assert.deepEqual(await slugs(page, true), allSlugs);
  assert.equal(await page.locator('.insight-featured').getAttribute('href'), `posts/${featuredSlug}.html`);
});

test('오래된순은 대표 사례를 포함해 실제 DOM 순서를 바꾸고 최신순 복귀시 중복하지 않는다', async (t) => {
  const { page } = await openBlog(t);
  await page.locator('#caseSort').selectOption('oldest');
  const oldest = await slugs(page, true);
  assert.equal(oldest.length, published.length);
  assert.equal(new Set(oldest).size, published.length);
  assert.equal(await page.locator('.insights-grid .insight-card:visible').count(), published.length);
  for (const group of groupKeys) {
    const dates = oldest.filter(slug => caseGroup(bySlug.get(slug)) === group).map(slug => bySlug.get(slug).date);
    assert.deepEqual(dates, [...dates].sort());
  }
  assert.equal(oldest.includes(featuredSlug), true);
  await page.locator('#caseSort').selectOption('newest');
  assert.deepEqual(await slugs(page, true), allSlugs);
  assert.equal(await page.locator('.insight-featured:visible').count(), 1);
  assert.equal(new Set(await slugs(page)).size, published.length);
});

test('글을 읽고 브라우저 뒤로가기를 하면 검색어·분야·정렬·결과가 복원된다', async (t) => {
  const { page } = await openBlog(t);
  await search(page, '배관');
  await page.locator('[data-case-filter="leak"]').click();
  await page.locator('#caseSort').selectOption('oldest');
  const before = await slugs(page, true);
  assert.equal(before.length > 1 && before.length < published.length, true);
  const href = await cardLinks(page, true).first().getAttribute('href');
  await cardLinks(page, true).first().click();
  await page.waitForURL(`${origin}/${href}`);
  await page.goBack({ waitUntil: 'networkidle' });
  await page.locator('#caseFinder').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#caseSearch').inputValue(), '배관');
  assert.equal(await page.locator('#caseSort').inputValue(), 'oldest');
  assert.equal(await page.locator('[data-case-filter="leak"]').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await slugs(page, true), before);
});

test('검색어는 텍스트로 처리하며 URL·저장소·네트워크에 쓰지 않고 Enter도 전송하지 않는다', async (t) => {
  const { page, requests } = await openBlog(t);
  const payload = '<img src=x onerror=window.caseFinderXss=1>';
  const start = requests.length;
  await search(page, payload, 0);
  await page.locator('#caseSearch').press('Enter');
  assert.equal(page.url(), `${origin}/blog.html`);
  assert.equal(await page.evaluate(() => window.caseFinderXss), undefined);
  assert.equal(await page.locator('#blogRoot img[src="x"]').count(), 0);
  assert.equal(await page.locator('#caseEmpty').isVisible(), true);
  const storage = await page.evaluate(() => ({
    local: JSON.stringify(Object.entries(localStorage)),
    session: JSON.stringify(Object.entries(sessionStorage)),
    state: JSON.stringify(history.state?.manmoolCaseFinder || {}),
  }));
  assert.equal(storage.local.includes(payload) || storage.session.includes(payload), false);
  assert.equal(storage.state.includes(payload), true, '뒤로가기 복원 상태가 없음');
  assert.equal(requests.slice(start).some((request) => request.url.includes('onerror') || /[?&](?:q|search|query)=/.test(request.url)), false);
});

for (const width of [320, 390]) {
  test(`${width}px 모바일에서 검색·빈 결과·초기화가 가로 넘침 없이 동작한다`, async (t) => {
    const { page } = await openBlog(t, { viewport: { width, height: 844 }, isMobile: true });
    // 2026-10-13: same complex now has separate coating and balcony-screed records(같은 단지 기록이 더 올라와도 계산값을 따른다).
    const geumho = expectedSearch('금호한사랑');
    assert.ok(['geumho-hansarang-bathroom-coating-threshold-20260828', 'daejeon-geumho-hansarang-balcony-floor-screed'].every((slug) => geumho.includes(slug)));
    await search(page, '금호한사랑', geumho.length);
    assert.deepEqual(await slugs(page, true), geumho);
    await search(page, '모바일에서찾을수없는현장'.repeat(6), 0);
    const metrics = await page.evaluate(() => ({
      width: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
      short: [...document.querySelectorAll('#caseSearch, #caseSort, [data-case-filter], [data-case-reset]')]
        .filter((el) => el.getClientRects().length && el.getBoundingClientRect().height < 44)
        .map((el) => el.id || el.textContent.trim()),
    }));
    assert.equal(metrics.scroll, metrics.width, '가로 스크롤 발생');
    assert.deepEqual(metrics.short, [], '모바일 조작 영역 44px 미만');
    await reset(page);
    assert.deepEqual(await slugs(page, true), allSlugs);
  });
}

for (const javaScriptEnabled of [false, true]) {
  test(`전체 목록은 세 분야 제목·건수·사진 카드를 중복 없이 묶는다 (JS ${javaScriptEnabled})`, async (t) => {
    const { page } = await openBlog(t, { javaScriptEnabled });
    assert.deepEqual(await page.locator('[data-case-group]:visible').evaluateAll(items => items.map(el => el.dataset.caseGroup)), groupKeys);
    for (const group of groupKeys) {
      const section = page.locator(`[data-case-group="${group}"]`);
      const expected = published.filter(item => caseGroup(item) === group).length;
      assert.equal(await section.locator('[data-case-group-count]').innerText(), `${expected}건`);
      assert.equal(await section.locator('a[data-group]').count(), expected);
      assert.deepEqual(await section.locator('a[data-group]').evaluateAll(items => [...new Set(items.map(el => el.dataset.group))]), [group]);
      assert.equal(await section.locator('h2').getAttribute('id'), `caseGroup-${group}`);
      if (javaScriptEnabled && process.env.CASE_GROUP_SCREENSHOTS) {
        fs.mkdirSync(process.env.CASE_GROUP_SCREENSHOTS, { recursive: true });
        await page.setViewportSize({ width: 390, height: 844 });
        await section.locator('h2').evaluate(el => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 90));
        await page.screenshot({ path: path.join(process.env.CASE_GROUP_SCREENSHOTS, `${group}-390.png`) });
      }
    }
    assert.equal(new Set(await slugs(page, true)).size, published.length);
  });
}

test('검색·필터 후 전체로 돌아가도 분야별 결과 건수와 빈 구역 숨김을 유지한다', async (t) => {
  const { page } = await openBlog(t);
  // 삼호아파트 기록 건수·분야는 계산한다(2026-11-17 까지 3→4→5건으로 손으로 올렸다).
  const samho = expectedSearch('삼호아파트');
  assert.ok(samho.length >= 5);
  await search(page, '삼호아파트', samho.length);
  const samhoGroups = groupKeys.filter((group) => samho.some((slug) => caseGroup(bySlug.get(slug)) === group));
  assert.deepEqual(await page.locator('[data-case-group]:visible').evaluateAll((items) => items.map((el) => el.dataset.caseGroup)), samhoGroups);
  for (const group of samhoGroups) {
    assert.equal(await page.locator(`[data-case-group="${group}"] [data-case-group-count]`).innerText(), `${samho.filter((slug) => caseGroup(bySlug.get(slug)) === group).length}건`);
  }
  await page.locator('[data-case-filter="info"]').click();
  const samhoInfo = expectedSearch('삼호아파트', 'info');
  assert.equal(await page.locator('[data-case-group]:visible').count(), samhoInfo.length ? 1 : 0);
  if (!samhoInfo.length) assert.equal(await page.locator('#caseEmpty').isVisible(), true);
  await reset(page);
  assert.equal(await page.locator('[data-case-group]:visible').count(), 3);
  await page.locator('[data-case-filter="interior"]').click();
  assert.deepEqual(await page.locator('[data-case-group]:visible').evaluateAll(items => items.map(el => el.dataset.caseGroup)), ['interior']);
  await page.locator('[data-case-filter="all"]').click();
  assert.deepEqual(await slugs(page, true), allSlugs);
});

test('없는 글 주소(?post=)는 전체 목록 대신 찾을 수 없음 안내·전체 목록 링크·noindex 를 보여 준다', async (t) => {
  const { page } = await openBlog(t);
  await page.goto(`${origin}/blog.html?post=__no_such_case_20261218__`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: '요청하신 글을 찾을 수 없습니다' }).waitFor();
  assert.equal(await page.locator('#blogRoot .insights-grid').count(), 0, '전체 목록이 그대로 남아 있다');
  assert.equal(await page.locator('#blogRoot a[href="blog.html"]').count() > 0, true, '전체 목록 링크가 없다');
  assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex,nofollow');
  // 있는 글 주소는 그대로 글로 열리고 noindex 가 붙지 않는다
  await page.goto(`${origin}/blog.html?post=${encodeURIComponent(featuredSlug)}`, { waitUntil: 'networkidle' });
  await page.locator('article.post').waitFor();
  assert.equal(await page.locator('meta[name="robots"]').count(), 0, '실제 글에 noindex 가 붙었다');
});

test('정적 목록 복구 렌더도 동일한 세 분야와 가이드 분류를 사용한다', async (t) => {
  const { page } = await openBlog(t, { fallback: true });
  await assertFirstImagePriority(page);
  assert.equal(await cardLinks(page, true).count(), published.length);
  for (const group of groupKeys) {
    const actual = await page.locator(`[data-case-group="${group}"] a[data-group]`).evaluateAll(links => links.map(link => link.getAttribute('href')));
    assert.deepEqual(actual, published.filter(item => caseGroup(item) === group).map(item => `posts/${item.slug}.html`));
  }
  await page.locator('[data-case-filter="info"]').click();
  assert.deepEqual(await slugs(page, true), published.filter(item => caseGroup(item) === 'info').map(item => item.slug));
});
