'use strict';
/* published-posts.cjs — 공개한 글 장부(tests/fixtures/published-posts.json) 읽기·쓰기·순서 규칙 (2026-11-29)

   장부는 덧붙이기만 한다: 글 하나 = 한 줄 {slug, date, entryHash, photosHash}.
     entryHash  = 글 객체(JSON) sha256 — 문구·사진 순서·캡션까지 고정(scripts/lib/case-checks.cjs entryHash)
     photosHash = 글이 쓰는 사진·영상 파일 이름과 내용 sha256 목록의 sha256
   예전에는 묶음마다 '앞선 글 N건 묶음 해시'를 고정해 글 하나를 올릴 때마다 13개 고정값을 다시 맞췄다. 이제 앞선 글은 각자 자기 줄로 고정되고,
   새 글은 줄 하나를 덧붙인다(scripts/add-case.mjs 가 쓴다).
   일부러 고친 글은 그 줄의 해시만 새 값으로 바꾸고 "edited": "날짜 이유" 를 단다(node scripts/add-case.mjs --rehash <slug> --reason "…").
   공개를 내린 글은 줄을 지우지 않고 "retired": "날짜 이유" 를 단다(옛 주소는 scripts/post-redirects.json).

   순서 규칙(site.json insights 의 공개 글 순서): 앞 orderBaseline 줄은 2026-11-29 site.json 순서 그대로(옛 글은 날짜순이 아닌 곳이 있다),
   그 뒤 줄은 덧붙인 차례대로 '이 날짜보다 오래된 첫 글 앞'(같은 날짜 글들 뒤)에 끼운다 — add-case 가 넣는 자리와 같다.
   siteRestHash = site.json 에서 insights 를 뺀 나머지(회사·FAQ·후기·시안…)의 sha256 — 사례 PR 이 다른 데이터를 건드리지 않았는지 본다.
   일부러 고쳤다면 이 값 하나만 바꾼다(검사가 새 값을 알려 준다). */
const fs = require('node:fs');
const path = require('node:path');
const checks = require('./case-checks.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const MANIFEST_REL = 'tests/fixtures/published-posts.json';
const LINE_KEYS = ['slug', 'date', 'entryHash', 'photosHash', 'edited', 'retired'];

function readManifest(root = ROOT) {
  return JSON.parse(fs.readFileSync(path.join(root, MANIFEST_REL), 'utf8'));
}
const restHash = (site) => { const { insights, ...rest } = site; return checks.sha256(JSON.stringify(rest)); };

/** 장부 한 줄(공개 글 그대로, 사진은 readBytes 로 읽는다). */
function manifestLine(entry, readBytes) {
  return { slug: entry.slug, date: entry.date, entryHash: checks.entryHash(entry), photosHash: checks.photosHash(entry, readBytes) };
}
const lineText = (p) => '{' + [...LINE_KEYS.filter((k) => Object.hasOwn(p, k)), ...Object.keys(p).filter((k) => !LINE_KEYS.includes(k))]
  .map((k) => `${JSON.stringify(k)}: ${JSON.stringify(p[k])}`).join(', ') + '}';
/** 사람이 읽기 좋게 — 머리 칸은 한 줄씩, 글은 한 줄에 하나. */
function formatManifest(m) {
  const head = Object.entries(m).filter(([k]) => k !== 'posts').map(([k, v]) => (Array.isArray(v)
    ? `  ${JSON.stringify(k)}: [\n${v.map((x) => '    ' + JSON.stringify(x)).join(',\n')}\n  ]`
    : `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`));
  return `{\n${head.join(',\n')},\n  "posts": [\n${m.posts.map((p) => '    ' + lineText(p)).join(',\n')}\n  ]\n}\n`;
}

/** 장부가 정하는 공개 글 순서(slug 목록). */
function expectedOrder(manifest) {
  const list = [];
  (manifest.posts || []).forEach((p, i) => {
    if (p.retired) return;
    if (i < manifest.orderBaseline) list.push(p);
    else list.splice(checks.insertIndex(list, p.date), 0, p);
  });
  return list.map((p) => p.slug);
}

module.exports = { MANIFEST_REL, readManifest, restHash, manifestLine, formatManifest, expectedOrder, lineText };
