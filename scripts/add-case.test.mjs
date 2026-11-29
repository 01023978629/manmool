// scripts/add-case.mjs 의 검사·자리 규칙·파일 꼴 (2026-11-29). 파이썬·사진 생성 없이 — 실제로 쓰는 단계는 PR 의 합성 사례 증명과 CI 생성물 비교가 본다.
// 임시 폴더의 합성 초안만 쓰고(공개된 사진 바이트를 새 이름으로 빌린다) 저장소 파일은 건드리지 않는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { DEFAULT_ROOT, insertPosition, parsePostAreas, formatPostAreas, insertArea, loadState, loadDraft, planCases, siteText } from './add-case.mjs';

const require = createRequire(import.meta.url);
const P = require('./lib/published-posts.cjs');
const root = DEFAULT_ROOT;
const BASE_SLUG = 'samsung-apt-water-pipe-full-replacement-20261127';

test('저장소 파일 꼴: site.json·post-areas.json·장부를 add-case 가 쓰는 꼴 그대로 다시 쓸 수 있다', () => {
  const state = loadState(root);
  assert.equal(siteText(state.site), fs.readFileSync(path.join(root, 'data/site.json'), 'utf8').replace(/\r\n/g, '\n'));
  const areas = fs.readFileSync(path.join(root, 'scripts/post-areas.json'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(formatPostAreas(parsePostAreas(areas)), areas);
  assert.equal(P.formatManifest(P.readManifest(root)), fs.readFileSync(path.join(root, P.MANIFEST_REL), 'utf8').replace(/\r\n/g, '\n'));
});

test('날짜 자리: 그 날짜보다 오래된 첫 공개 글 앞(같은 날짜 글 뒤), 초안(published:false)은 자리 계산에서 뺀다', () => {
  const list = [{ date: '2026-11-27' }, { date: '2026-11-27', published: false }, { date: '2026-11-25' }, { date: '2026-11-20', published: false }];
  assert.equal(insertPosition(list, '2026-12-01'), 0);
  assert.equal(insertPosition(list, '2026-11-27'), 2);
  assert.equal(insertPosition(list, '2026-11-26'), 2);
  assert.equal(insertPosition(list, '2026-11-25'), 3);
  assert.equal(insertPosition(list, '2026-01-01'), 3);
  assert.equal(insertPosition([], '2026-01-01'), 0);
});

test('구 등록 줄: 같은 구 묶음 안 날짜 자리, 처음 나온 구는 끝에 새 묶음', () => {
  const text = '{\n  "a-20261127": { "gu": "중구", "dong": "오류동" },\n  "b-20261110": { "gu": "중구" },\n\n  "c-20261126": { "gu": "서구" }\n}\n';
  const dates = { 'a-20261127': '2026-11-27', 'b-20261110': '2026-11-10', 'c-20261126': '2026-11-26', 'n-20261120': '2026-11-20', 'm-20261101': '2026-11-01' };
  const groups = parsePostAreas(text);
  insertArea(groups, 'n-20261120', { gu: '중구', dong: '시험동' }, (s) => dates[s]);
  insertArea(groups, 'm-20261101', { gu: '동구' }, (s) => dates[s]);
  assert.equal(formatPostAreas(groups), '{\n  "a-20261127": { "gu": "중구", "dong": "오류동" },\n  "n-20261120": { "gu": "중구", "dong": "시험동" },\n  "b-20261110": { "gu": "중구" },\n\n  "c-20261126": { "gu": "서구" },\n\n  "m-20261101": { "gu": "동구" }\n}\n');
  assert.throws(() => parsePostAreas('{\n  bad line\n}\n'));
});

/** 임시 사례 작성 폴더 — 기존 공개 글을 새 slug·새 사진 이름으로 바꾼 합성 초안. */
function syntheticFolder(change = () => {}) {
  const site = JSON.parse(fs.readFileSync(path.join(root, 'data/site.json'), 'utf8'));
  const entry = structuredClone(site.insights.find((a) => a.slug === BASE_SLUG));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'add-case-test-'));
  const cases = path.join(dir, 'web', 'assets', 'cases');
  fs.mkdirSync(cases, { recursive: true });
  const rename = new Map();
  for (const b of entry.body.filter((x) => x.img)) {
    const name = path.basename(b.img).replace('samsung-water-pipe-20261127', 'synthetic-add-case-20261128');
    rename.set(b.img, `assets/cases/${name}`);
    fs.copyFileSync(path.join(root, b.img), path.join(cases, name));
  }
  for (const b of entry.body) if (b.img) b.img = rename.get(b.img);
  entry.image = rename.get(entry.image);
  entry.slug = 'synthetic-add-case-water-pipe-20261128';
  entry.date = '2026-11-28';
  entry.published = false;
  change(entry, cases);
  fs.writeFileSync(path.join(dir, 'web', 'insights-entry.json'), JSON.stringify(entry, null, 2));
  return dir;
}

test('합성 초안 계획: 문제 없음, 날짜 자리, 누수 카드, 글에 적힌 구·동 등록, 새 사진 8장 — 아무 파일도 쓰지 않는다', () => {
  const before = fs.readFileSync(path.join(root, 'data/site.json'), 'utf8');
  const dir = syntheticFolder();
  try {
    const draft = loadDraft(dir);
    assert.equal(draft.entry.published, true);
    assert.equal(draft.draftPublished, false);
    const state = loadState(root);
    const plan = planCases(state, [draft]);
    assert.deepEqual(plan.problems, []);
    assert.equal(plan.items.length, 1);
    // 자리는 숫자로 못 박지 않는다(새 글이 올라가면 바뀐다) — 날짜 규칙으로 계산한 자리와 같은지 본다.
    assert.equal(plan.items[0].at, insertPosition(state.site.insights, '2026-11-28'));
    assert.equal(plan.items[0].leak, true);
    assert.deepEqual(plan.items[0].area, { gu: '중구', dong: '오류동' });
    assert.equal(plan.items[0].newPhotos.length, 8);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  assert.equal(fs.readFileSync(path.join(root, 'data/site.json'), 'utf8'), before);
});

test('합성 초안 막기: 이미 있는 slug·옛 주소 slug·동호수·전화·금액·EXIF 사진·같은 이름 다른 사진·없는 관련 글', () => {
  const cases = [
    [(e) => { e.slug = BASE_SLUG; }, /이미 data\/site\.json 에 있다/],
    [(e) => { e.slug = 'wolpyeong-town-two-homes-veranda-rain-pipe-fitting-20261126'; e.date = '2026-11-26'; }, /내린 글의 옛 주소/],
    [(e) => { e.body[0].p += ' 101동 1203호'; }, /\[privacy\.unit\]/],
    [(e) => { e.body[1].p += ' 연락처 010-1234-5678'; }, /\[privacy\.phone\]/],
    [(e) => { e.caseSummary.result += ' 350만 원'; }, /\[case\.money\]/],
    [(e) => { e.relatedSlugs = ['no-such-post-20261101']; }, /\[related\.valid\]/],
    [(e, dir) => {
      const file = path.join(dir, path.basename(e.image));
      const data = fs.readFileSync(file);
      const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0x00, 0x0a]), Buffer.from('Exif\0\0GP')]);
      fs.writeFileSync(file, Buffer.concat([data.subarray(0, 2), app1, data.subarray(2)]));
    }, /\[photo\.metadata\]/],
    [(e) => { e.image = 'assets/cases/samsung-water-pipe-20261127-01.jpg'; }, /\[cover\.inBody\]/],
  ];
  for (const [change, expected] of cases) {
    const dir = syntheticFolder(change);
    try {
      const plan = planCases(loadState(root), [loadDraft(dir)]);
      assert.ok(plan.problems.some((p) => expected.test(p)), `${expected}: ${plan.problems.join(' / ') || '문제 없음'}`);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  // 저장소에 같은 이름의 다른 사진이 있으면 덮어쓰지 않는다.
  const dir = syntheticFolder((e, casesDir) => {
    const name = path.basename(e.body.find((b) => b.img).img);
    fs.renameSync(path.join(casesDir, name), path.join(casesDir, 'samsung-water-pipe-20261127-02.jpg'));
    e.body.find((b) => b.img).img = 'assets/cases/samsung-water-pipe-20261127-02.jpg';
  });
  try {
    const plan = planCases(loadState(root), [loadDraft(dir)]);
    assert.ok(plan.problems.some((p) => /같은 이름의 다른 사진/.test(p)), plan.problems.join(' / '));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('두 초안을 한 번에: 같은 날짜는 넣은 차례대로, 서로 관련 글로 걸 수 있다', () => {
  const a = syntheticFolder((e) => { e.relatedSlugs = ['synthetic-add-case-second-20261128', ...e.relatedSlugs.slice(0, 1)]; });
  const b = syntheticFolder((e, casesDir) => {
    for (const x of e.body.filter((y) => y.img)) {
      const name = path.basename(x.img).replace('synthetic-add-case-20261128', 'synthetic-add-case-b-20261128');
      fs.renameSync(path.join(casesDir, path.basename(x.img)), path.join(casesDir, name));
      if (e.image === x.img) e.image = `assets/cases/${name}`;
      x.img = `assets/cases/${name}`;
    }
    e.slug = 'synthetic-add-case-second-20261128';
  });
  try {
    const state = loadState(root);
    const plan = planCases(state, [loadDraft(a), loadDraft(b)]);
    assert.deepEqual(plan.problems, []);
    const at = insertPosition(state.site.insights, '2026-11-28');
    assert.deepEqual(plan.items.map((x) => x.at), [at, at + 1]);
    assert.equal(plan.items[1].after, 'synthetic-add-case-water-pipe-20261128');
  } finally { for (const d of [a, b]) fs.rmSync(d, { recursive: true, force: true }); }
});
