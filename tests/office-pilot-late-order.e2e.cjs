/* office-pilot-late-order.e2e.cjs — 관리사무소 시험운영 신청: 늦게 온 이전 신청(A)의 재시도 응답이 새 신청(B)을 바꾸지 않는다

   inquiry-receipt.e2e.cjs 의 '관리사무소 지연 응답' 시험(A 응답이 B 보다 먼저 오는 순서)에 빠진 두 경우를 더한다 (2026-12-03 클로드).
   ① B 가 먼저 접수된 뒤 A 재시도가 늦게 성공·실패해도 B 의 접수 화면·접수번호·상태 글·비워진 입력칸이 그대로다.
   ② B 가 입력 오류로 막혀 있는 동안 A 재시도가 늦게 성공·실패해도 B 의 오류 문구·입력값이 그대로이고
      새 전송도 나가지 않는다. 그 뒤 B 를 고쳐 내면 B 의 접수번호로 정상 접수된다.

   응답은 시험이 직접 푼다: 접수함 요청을 route 로 붙잡아 두었다가 fulfill 한다(고정 대기 없음).
   'A 재시도 처리가 끝났다'는 신호: ManmulLead.retryLatest 가 돌려준 Promise 가 끝나면 window.__officeRetrySettled 를 올리고,
   그 값을 기다린 뒤 setTimeout 0 한 번으로 남은 then 처리(화면 갱신)까지 비운다.
   실제 전송은 모두 가로챈다(helpers/e2e-offline.cjs + 가짜 접수함 주소 · 메일은 늘 실패 응답). 이름·번호는 지어낸 값이다. */
const { siteConfigWithInboxOff } = require('./helpers/e2e-offline.cjs');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const INBOX_URL = 'https://script.google.com/macros/s/fixture-lead-inbox/exec';
const RECEIPT_A = 'LD-20260903-0001';
const RECEIPT_B = 'LD-20260903-0042';
const NAME_A = '테스트 신청 A';
const NAME_B = '테스트 신청 B';
const PHONE_ERROR = '연락처를 10~11자리 국내 전화번호로 입력해 주세요.';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.xml': 'application/xml',
};
let server, browser, origin;

before(async () => {
  server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const target = path.resolve(ROOT, rel);
    if (!target.startsWith(ROOT + path.sep) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(target).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((r) => server.close(r));
});

/* 접수함: 맨 처음 요청(A 처음 신청)만 바로 실패, 그 뒤 요청은 신청 이름별로 붙잡아 두고 시험이 푼다. 메일은 늘 바로 실패. */
async function openOffice() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const received = [];
  const held = new Map();
  const heldFor = (name) => {
    if (!held.has(name)) {
      let resolve;
      const promise = new Promise((r) => { resolve = r; });
      held.set(name, { promise, resolve });
    }
    return held.get(name);
  };
  await page.route('**/data/config.json*', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ ...siteConfigWithInboxOff(), inbox: { enabled: true, url: INBOX_URL } }),
  }));
  await page.route('https://api.web3forms.com/**', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"success":false}' }));
  await page.route(INBOX_URL, (route) => {
    const body = route.request().postDataJSON();
    const name = body && body.payload ? body.payload.complexName : '';
    received.push(name);
    if (received.length === 1) return route.fulfill({ contentType: 'application/json', json: { ok: false, error: 'server-error' } });
    heldFor(name).resolve(route);
  });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error));
  await page.goto(`${origin}/office.html`, { waitUntil: 'networkidle' });
  return { page, ctx, received, pageErrors, inboxRequest: (name) => heldFor(name).promise };
}

async function fillValid(page, name) {
  await page.fill('#pilotComplexName', name);
  await page.fill('#pilotOfficeContactName', '테스트 담당');
  await page.fill('#pilotPhone', '070-1234-5678');
  await page.fill('#pilotRegion', '테스트 지역');
  await page.check('input[name="pilotInterest"][value="leak-piping"]');
  await page.check('#pilotPrivacyConsent');
}

/* A 처음 신청 → 실패 화면 → 재시도 Promise 감시 → [다시 시도] → 붙잡힌 A 재시도 요청을 돌려준다. */
async function failThenRetryA(page, inboxRequest) {
  await fillValid(page, NAME_A);
  await page.click('#officePilotSubmit');
  await page.locator('#officePilotRetry').waitFor();
  await page.evaluate(() => {
    const lead = window.ManmulLead;
    const original = lead.retryLatest;
    window.__officeRetrySettled = 0;
    lead.retryLatest = function () {
      const promise = original.apply(this, arguments);
      const done = () => { window.__officeRetrySettled += 1; };
      promise.then(done, done);
      return promise;
    };
  });
  await page.click('#officePilotRetry');
  return inboxRequest(NAME_A);
}

async function releaseA(page, routeA, lateA) {
  await routeA.fulfill({
    contentType: 'application/json',
    json: lateA === 'success' ? { ok: true, receiptNo: RECEIPT_A } : { ok: false, error: 'server-error' },
  });
  await page.waitForFunction(() => window.__officeRetrySettled >= 1);
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
}

const formValues = (page) => page.evaluate(() => {
  const form = document.getElementById('officePilotForm');
  return [...form.elements].filter((el) => el.name).map((el) => [el.name, el.type === 'checkbox' ? el.checked : el.value]);
});
const pilotState = (page) => page.evaluate(() => {
  const status = document.getElementById('officePilotStatus');
  const done = document.getElementById('officePilotDone');
  return { status: status.textContent, statusErr: status.classList.contains('err'), doneHidden: done.hidden, doneHtml: done.innerHTML };
});

for (const lateA of ['success', 'failure']) {
  test(`관리사무소 순서 ①: B 가 먼저 접수된 뒤 A 재시도가 늦게 ${lateA === 'success' ? '성공' : '실패'}해도 B 화면이 그대로다`, async (t) => {
    const { page, ctx, received, pageErrors, inboxRequest } = await openOffice();
    t.after(() => ctx.close());
    const routeA = await failThenRetryA(page, inboxRequest);

    await page.fill('#pilotComplexName', NAME_B);
    await page.click('#officePilotSubmit');
    const routeB = await inboxRequest(NAME_B);
    await routeB.fulfill({ contentType: 'application/json', json: { ok: true, receiptNo: RECEIPT_B } });
    const receipt = page.locator('#officePilotDone .office-pilot-receipt b');
    await receipt.waitFor();
    assert.equal(await receipt.innerText(), RECEIPT_B);
    const stateB = await pilotState(page);
    const valuesB = await formValues(page);
    assert.equal(valuesB.find(([n]) => n === 'complexName')[1], '', 'B 접수 뒤 입력칸이 비워져야 한다');

    await releaseA(page, routeA, lateA);

    assert.deepEqual(await pilotState(page), stateB, 'A 의 늦은 응답이 B 접수 화면·상태 글을 바꿨다');
    assert.deepEqual(await formValues(page), valuesB, 'A 의 늦은 응답이 입력칸을 바꿨다');
    assert.equal(await page.locator('#officePilotRetry').count(), 0, 'B 접수 뒤 A 의 실패 단추가 다시 나왔다');
    assert.equal((await page.content()).includes(RECEIPT_A), false, 'A 접수번호가 화면에 나왔다');
    assert.deepEqual(received, [NAME_A, NAME_A, NAME_B]);
    assert.deepEqual(pageErrors, []);
  });

  test(`관리사무소 순서 ②: B 가 입력 오류로 막힌 동안 A 재시도가 늦게 ${lateA === 'success' ? '성공' : '실패'}해도 오류·입력값이 그대로다`, async (t) => {
    const { page, ctx, received, pageErrors, inboxRequest } = await openOffice();
    t.after(() => ctx.close());
    const routeA = await failThenRetryA(page, inboxRequest);

    await page.fill('#pilotComplexName', NAME_B);
    await page.fill('#pilotPhone', '123');
    await page.click('#officePilotSubmit');
    const status = page.locator('#officePilotStatus');
    await page.waitForFunction((msg) => document.getElementById('officePilotStatus').textContent === msg, PHONE_ERROR);
    const stateErr = await pilotState(page);
    const valuesErr = await formValues(page);
    assert.equal(stateErr.statusErr, true);
    assert.equal(stateErr.doneHidden, true);

    await releaseA(page, routeA, lateA);

    assert.deepEqual(await pilotState(page), stateErr, 'A 의 늦은 응답이 B 의 입력 오류 화면을 바꿨다');
    assert.deepEqual(await formValues(page), valuesErr, 'A 의 늦은 응답이 B 의 입력값을 지웠다');
    assert.deepEqual(received, [NAME_A, NAME_A], '입력 오류인데 전송이 나갔다');

    // 고쳐 내면 B 는 정상 접수된다(A 번호가 아니라 B 번호).
    await page.fill('#pilotPhone', '070-1234-5678');
    await page.click('#officePilotSubmit');
    const routeB = await inboxRequest(NAME_B);
    await routeB.fulfill({ contentType: 'application/json', json: { ok: true, receiptNo: RECEIPT_B } });
    const receipt = page.locator('#officePilotDone .office-pilot-receipt b');
    await receipt.waitFor();
    assert.equal(await receipt.innerText(), RECEIPT_B);
    assert.equal(await status.textContent(), '');
    assert.equal((await page.content()).includes(RECEIPT_A), false, 'A 접수번호가 화면에 나왔다');
    assert.deepEqual(received, [NAME_A, NAME_A, NAME_B]);
    assert.deepEqual(pageErrors, []);
  });
}
