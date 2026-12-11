#!/usr/bin/env node
/* add-case.mjs — 사례 올리기 한 줄 (2026-11-29, 대표 결정 '사례 올리기 가볍게')
 *
 * 사용
 *   node scripts/add-case.mjs "<사례 작성 폴더>" ["<다른 폴더>" …] [--dry-run] [--python <python 실행 파일>]
 *     폴더 = …\만물\사례 작성\<YYYY-MM-DD_현장_공정>\ — web\insights-entry.json(published:false 초안) + web\assets\cases\*.jpg
 *   node scripts/add-case.mjs --rehash <slug> --reason "2026-12-01 대표 요청으로 한 문장 고침"
 *     이미 공개한 글을 data/site.json 에서 일부러 고친 뒤 — 장부(tests/fixtures/published-posts.json) 그 줄의 해시만 새로 적고 생성물을 다시 만든다.
 *
 * 하는 일 — 먼저 전부 검사하고, 하나라도 걸리면 아무것도 쓰지 않는다(--dry-run 은 검사와 계획만).
 *   1. 초안 검사: scripts/lib/case-checks.cjs 규칙(동·호수·전화·주소·좌표·협력사 이름·금액·과장, 사진 EXIF/GPS/XMP·크기·긴 변, 설명·캡션,
 *      표지는 본문 사진 가운데 하나, 관련 글은 살아 있는 같은 서비스 글이고 옛 주소가 아님 …) + scripts/post-rules.json(글별 규칙·예외).
 *      이미 있는 slug·옛 주소 slug·저장소의 같은 이름 다른 사진도 막는다.
 *   2. 사진 복사(바이트 그대로, sha256 확인) → 480w/960w 축소본(scripts/build-image-variants.py --only, 같은 설정·새 사진만).
 *   3. data/site.json 에 published:true 로 날짜 자리(그 날짜보다 오래된 첫 공개 글 앞 = 같은 날짜 글들 뒤)에 넣는다.
 *   4. 글에 '대전 ○구'(또는 아는 동)가 적힌 사례는 scripts/post-areas.json 에 구·동을 등록한다(짐작 금지 — scripts/lib/daejeon-areas.cjs).
 *   5. 장부에 한 줄 덧붙인다(entryHash·photosHash).
 *   6. python scripts/prerender-posts.py — 글 쪽·목록·RSS·누수 색인·누수 쪽 카드·구별 쪽·sitemap·홈(index.html) '최근 현장 기록' 칸을 다시 만든다.
 *   7. 새 글을 저장소 파일로 다시 검사하고(축소본 포함) 바뀐 파일을 짧게 알린다.
 * 검사·고정값 파일은 고치지 않는다 — 그다음은 node --test tests/published-posts.test.cjs 와 PR.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const C = require('./lib/case-checks.cjs');
const P = require('./lib/published-posts.cjs');
const A = require('./lib/daejeon-areas.cjs');

export const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_REL = 'data/site.json';
const AREAS_REL = 'scripts/post-areas.json';

/* ── 파일 ─────────────────────────────────────────────────────────────── */
function readText(file) {
  const raw = fs.readFileSync(file, 'utf8');
  return { text: raw.replace(/\r\n/g, '\n'), eol: raw.includes('\r\n') ? '\r\n' : '\n' };
}
function writeText(file, text, eol = '\n') {
  fs.writeFileSync(file, eol === '\n' ? text : text.replace(/\n/g, eol));
}
export const siteText = (site) => JSON.stringify(site, null, 2) + '\n';
const sameBytes = (a, b) => fs.readFileSync(a).equals(fs.readFileSync(b));

/* ── 자리 규칙 ────────────────────────────────────────────────────────── */
/** 새 공개 글이 들어갈 site.json 위치 — 그 날짜보다 오래된 첫 '공개' 글 앞(같은 날짜 글들 뒤). 장부 순서 규칙과 같다. */
export function insertPosition(insights, date) {
  const k = insights.findIndex((a) => C.isPublished(a) && String(a.date || '') < String(date || ''));
  if (k >= 0) return k;
  const last = insights.map((a, i) => (C.isPublished(a) ? i : -1)).filter((i) => i >= 0).at(-1);
  return last === undefined ? 0 : last + 1;
}

/** scripts/post-areas.json — 구별 묶음(빈 줄로 나눔)·한 줄에 한 글 꼴을 그대로 읽고 쓴다. */
export function parsePostAreas(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines[0] !== '{' || lines.at(-1) !== '' || lines.at(-2) !== '}') throw new Error('post-areas.json 꼴이 예상과 다르다');
  const groups = [[]];
  for (const line of lines.slice(1, -2)) {
    if (!line.trim()) { groups.push([]); continue; }
    const m = line.match(/^  ("(?:[^"\\]|\\.)+"): (\{[^{}]*\}),?$/);
    if (!m) throw new Error(`post-areas.json 줄을 읽지 못했다: ${line}`);
    groups.at(-1).push({ slug: JSON.parse(m[1]), raw: m[2], value: JSON.parse(m[2]) });
  }
  return groups.filter((g) => g.length);
}
export function formatPostAreas(groups) {
  const all = groups.flat();
  const last = all.at(-1);
  return '{\n' + groups.map((g) => g.map((e) => `  ${JSON.stringify(e.slug)}: ${e.raw}${e === last ? '' : ','}`).join('\n')).join('\n\n') + '\n}\n';
}
const areaRaw = (v) => '{ ' + Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${JSON.stringify(x)}`).join(', ') + ' }';
/** 구 묶음 안에서 그 날짜보다 오래된 첫 글 앞에 넣는다. 그 구 묶음이 없으면 끝에 새 묶음. */
export function insertArea(groups, slug, area, dateOf) {
  const entry = { slug, raw: areaRaw(area), value: area };
  const group = groups.find((g) => g.every((e) => e.value.gu === area.gu));
  if (!group) { groups.push([entry]); return groups; }
  const k = group.findIndex((e) => String(dateOf(e.slug) || '') < String(dateOf(slug) || ''));
  group.splice(k < 0 ? group.length : k, 0, entry);
  return groups;
}

/* ── 상태·초안 읽기 ───────────────────────────────────────────────────── */
export function loadState(root) {
  const siteFile = readText(path.join(root, SITE_REL));
  const site = JSON.parse(siteFile.text);
  if (siteText(site) !== siteFile.text) throw new Error('data/site.json 꼴이 JSON.stringify(…, null, 2) 와 다르다 — 손으로 고친 줄바꿈·들여쓰기를 먼저 맞춘다');
  const manifestFile = readText(path.join(root, P.MANIFEST_REL));
  const manifest = JSON.parse(manifestFile.text);
  const areasFile = readText(path.join(root, AREAS_REL));
  const areaGroups = parsePostAreas(areasFile.text);
  if (formatPostAreas(areaGroups) !== areasFile.text) throw new Error('scripts/post-areas.json 꼴(구별 묶음·한 줄에 한 글)이 예상과 다르다');
  const redirects = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(path.join(root, 'scripts/post-redirects.json'), 'utf8'))).filter(([k]) => !k.startsWith('_')));
  const rules = JSON.parse(fs.readFileSync(path.join(root, 'scripts/post-rules.json'), 'utf8'));
  return { root, site, siteEol: siteFile.eol, manifest, manifestEol: manifestFile.eol, areaGroups, areasEol: areasFile.eol, redirects, rules };
}

/** 사례 작성 폴더 하나 — 폴더(web\insights-entry.json 이 든) 또는 insights-entry.json 파일 경로. */
export function loadDraft(input) {
  const abs = path.resolve(input);
  const entryFile = fs.existsSync(abs) && fs.statSync(abs).isFile() ? abs
    : [path.join(abs, 'web', 'insights-entry.json'), path.join(abs, 'insights-entry.json')].find((f) => fs.existsSync(f));
  if (!entryFile) throw new Error(`${input}: web\\insights-entry.json 이 없다`);
  const webDir = path.dirname(entryFile);
  const entry = JSON.parse(fs.readFileSync(entryFile, 'utf8').replace(/^﻿/, ''));
  const draftPublished = entry.published;
  entry.published = true;  // 초안 그대로, 공개 여부만 바꾼다(키 자리는 그대로)
  const sources = new Map();
  for (const rel of C.mediaFiles(entry)) {
    const candidate = path.join(webDir, ...rel.split('/'));
    if (fs.existsSync(candidate)) sources.set(rel, candidate);
  }
  const casesDir = path.join(webDir, 'assets', 'cases');
  const unused = fs.existsSync(casesDir)
    ? fs.readdirSync(casesDir).filter((f) => /\.jpe?g$/i.test(f) && !sources.has(`assets/cases/${f}`)) : [];
  return { input, entryFile, webDir, entry, draftPublished, sources, unused };
}

/* ── 검사·계획 ────────────────────────────────────────────────────────── */
export function planCases(state, drafts) {
  const problems = [];
  const warnings = [];
  const root = state.root;
  const existing = new Map(state.site.insights.map((a) => [a.slug, a]));
  const seen = new Set();
  for (const d of drafts) {
    const slug = d.entry.slug;
    if (existing.has(slug)) problems.push(`${slug}: 이미 data/site.json 에 있다 — 공개한 글을 고친 것이면 --rehash 로 장부만 새로 적는다`);
    if (Object.hasOwn(state.redirects, slug)) problems.push(`${slug}: 내린 글의 옛 주소다(scripts/post-redirects.json) — 다른 slug 를 쓴다`);
    if (state.manifest.posts.some((p) => p.slug === slug)) problems.push(`${slug}: 장부에 이미 있다`);
    if (seen.has(slug)) problems.push(`${slug}: 같은 slug 를 두 번 올리려 한다`);
    seen.add(slug);
    if (d.draftPublished !== false) warnings.push(`${slug}: 초안의 published 가 false 가 아니었다(${JSON.stringify(d.draftPublished)}) — true 로 올린다`);
    for (const f of d.unused) warnings.push(`${slug}: web\\assets\\cases\\${f} 는 글에 없어 올리지 않는다`);
  }
  const published = new Map([...state.site.insights.filter(C.isPublished).map((a) => [a.slug, a]), ...drafts.map((d) => [d.entry.slug, d.entry])]);
  const readBytes = (rel) => {
    for (const d of drafts) if (d.sources.has(rel)) return fs.readFileSync(d.sources.get(rel));
    try { return fs.readFileSync(path.join(root, rel)); } catch { return null; }
  };
  const ctx = { published, redirects: new Set(Object.keys(state.redirects)), readBytes, variants: false };
  for (const d of drafts) {
    const raw = [...C.entryViolations(d.entry, ctx), ...C.postRuleViolations(d.entry, state.rules, null)];
    for (const v of C.applyExemptions(raw, state.rules).kept) problems.push(`${v.slug} [${v.rule}] ${v.detail}`);
    for (const [rel, src] of d.sources) {
      const dest = path.join(root, ...rel.split('/'));
      if (fs.existsSync(dest) && !sameBytes(dest, src)) problems.push(`${d.entry.slug}: ${rel} — 저장소에 같은 이름의 다른 사진이 있다(사진 이름을 바꾼다)`);
    }
  }
  // 날짜 자리·구 등록·카드 — 앞 초안부터 차례로 넣어 본다(같은 날짜는 넣은 차례대로 뒤에).
  const insights = [...state.site.insights];
  const bySlug = new Map(insights.map((a) => [a.slug, a]));
  const items = [];
  for (const d of drafts) {
    const at = insertPosition(insights, d.entry.date);
    insights.splice(at, 0, d.entry);
    bySlug.set(d.entry.slug, d.entry);
    const area = A.areaFor(d.entry, Object.fromEntries(state.areaGroups.flat().map((e) => [e.slug, e.value])), bySlug);
    if (area.error) problems.push(`${d.entry.slug}: ${area.error}`);
    const before = insights.slice(0, at).filter(C.isPublished).at(-1);
    const newPhotos = [...d.sources.keys()].filter((rel) => !fs.existsSync(path.join(root, ...rel.split('/'))));
    items.push({ draft: d, at, after: before ? before.slug : null, area, newPhotos, leak: C.serviceOf(d.entry) === 'leak' });
  }
  return { problems, warnings, items };
}

/* ── 쓰기 ─────────────────────────────────────────────────────────────── */
export function findPython(explicit) {
  const tries = explicit ? [[explicit]] : process.env.PYTHON ? [[process.env.PYTHON]] : [['python3'], ['python'], ['py', '-3']];
  for (const [cmd, ...pre] of tries) {
    const r = spawnSync(cmd, [...pre, '-c', 'import sys; print(sys.version_info[0])'], { encoding: 'utf8' });
    if (r.status === 0 && String(r.stdout).trim() === '3') return [cmd, ...pre];
  }
  return null;
}
function runPython(python, root, args, label) {
  const r = spawnSync(python[0], [...python.slice(1), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  if (r.status !== 0) throw new Error(`${label} 실패(${r.status}):\n${r.stderr || r.stdout}`);
  return String(r.stdout || '');
}

export function applyPlan(state, plan, { python }) {
  const root = state.root;
  // 1. 사진 — 바이트 그대로 복사하고 확인
  const copied = [];
  for (const it of plan.items) {
    for (const rel of it.newPhotos) {
      const dest = path.join(root, ...rel.split('/'));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(it.draft.sources.get(rel), dest);
      if (!sameBytes(dest, it.draft.sources.get(rel))) throw new Error(`${rel}: 복사한 사진이 원본과 다르다`);
      copied.push(rel);
    }
  }
  // 2. 축소본(새 사진만)
  const caseJpgs = copied.filter((rel) => /^assets\/cases\/[^/]+\.jpg$/.test(rel));
  if (caseJpgs.length) runPython(python, root, ['scripts/build-image-variants.py', '--only', ...caseJpgs], '축소본 만들기');
  // 3. site.json — 날짜 자리
  for (const it of plan.items) state.site.insights.splice(insertPosition(state.site.insights, it.draft.entry.date), 0, it.draft.entry);
  writeText(path.join(root, SITE_REL), siteText(state.site), state.siteEol);
  // 4. 구 등록
  const dateOf = (slug) => (state.site.insights.find((a) => a.slug === slug) || {}).date;
  let areasChanged = false;
  for (const it of plan.items) {
    if (!it.area.gu) continue;
    insertArea(state.areaGroups, it.draft.entry.slug, it.area.dong ? { gu: it.area.gu, dong: it.area.dong } : { gu: it.area.gu }, dateOf);
    areasChanged = true;
  }
  if (areasChanged) writeText(path.join(root, AREAS_REL), formatPostAreas(state.areaGroups), state.areasEol);
  // 5. 장부 한 줄씩
  const readBytes = (rel) => { try { return fs.readFileSync(path.join(root, rel)); } catch { return null; } };
  for (const it of plan.items) state.manifest.posts.push(P.manifestLine(it.draft.entry, readBytes));
  writeText(path.join(root, P.MANIFEST_REL), P.formatManifest(state.manifest), state.manifestEol);
  // 6. 생성물
  const out = runPython(python, root, ['scripts/prerender-posts.py'], '생성물 만들기(prerender-posts.py)');
  // 7. 저장소 파일로 다시 검사(축소본 포함)
  const site = JSON.parse(fs.readFileSync(path.join(root, SITE_REL), 'utf8'));
  const ctx = { published: new Map(site.insights.filter(C.isPublished).map((a) => [a.slug, a])), redirects: new Set(Object.keys(state.redirects)), readBytes, variants: true };
  const after = [];
  for (const it of plan.items) {
    const a = ctx.published.get(it.draft.entry.slug);
    const raw = [...C.entryViolations(a, ctx), ...C.postRuleViolations(a, state.rules, null)];
    after.push(...C.applyExemptions(raw, state.rules).kept.map((v) => `${v.slug} [${v.rule}] ${v.detail}`));
  }
  return { copied, prerender: out, after };
}

/* ── 고친 글 다시 적기 ────────────────────────────────────────────────── */
export function rehash(root, slug, reason, { python, prerender = true } = {}) {
  const state = loadState(root);
  if (!(typeof reason === 'string' && reason.trim())) throw new Error('--reason "날짜 이유" 를 적는다(예: "2026-12-01 대표 요청으로 문장 고침")');
  const entry = state.site.insights.find((a) => a.slug === slug && C.isPublished(a));
  const line = state.manifest.posts.find((p) => p.slug === slug);
  if (!entry) throw new Error(`${slug}: data/site.json 의 공개 글이 아니다`);
  if (!line) throw new Error(`${slug}: 장부에 없다 — 새 글이면 사례 작성 폴더로 올린다`);
  const readBytes = (rel) => { try { return fs.readFileSync(path.join(root, rel)); } catch { return null; } };
  const ctx = { published: new Map(state.site.insights.filter(C.isPublished).map((a) => [a.slug, a])), redirects: new Set(Object.keys(state.redirects)), readBytes, variants: true };
  const problems = C.applyExemptions([...C.entryViolations(entry, ctx), ...C.postRuleViolations(entry, state.rules, null)], state.rules).kept;
  if (problems.length) return { changed: false, problems: problems.map((v) => `${v.slug} [${v.rule}] ${v.detail}`) };
  const next = P.manifestLine(entry, readBytes);
  if (next.entryHash === line.entryHash && next.photosHash === line.photosHash && next.date === line.date) return { changed: false, problems: [] };
  const dateMoved = next.date !== line.date;
  Object.assign(line, next, { edited: reason.trim() });
  writeText(path.join(root, P.MANIFEST_REL), P.formatManifest(state.manifest), state.manifestEol);
  const out = prerender ? runPython(python, root, ['scripts/prerender-posts.py'], '생성물 만들기(prerender-posts.py)') : '';
  return { changed: true, problems: [], dateMoved, prerender: out };
}

/* ── 알림 ─────────────────────────────────────────────────────────────── */
function changedFiles(root) {
  const r = spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) return null;
  return String(r.stdout).split('\n').filter(Boolean).map((l) => l.slice(3).replace(/^"|"$/g, ''));
}
function summarize(files) {
  const groups = new Map();
  for (const f of files) {
    const key = f.startsWith('assets/cases/resized/') ? 'assets/cases/resized/ (축소본)' : f.startsWith('assets/') ? 'assets/ (사진)'
      : f.startsWith('posts/') ? 'posts/ (글 쪽)' : f.startsWith('area/') ? 'area/ (구별 쪽)' : f.startsWith('topic/') ? 'topic/ (주제별 쪽)' : f;
    groups.set(key, (groups.get(key) || 0) + 1);
  }
  return [...groups].map(([k, n]) => (n > 1 || k.endsWith(')') ? `${k} ${n}개` : k));
}

export function main(argv = process.argv.slice(2)) {
  const opts = { dryRun: false, python: null, root: DEFAULT_ROOT, rehash: null, reason: null, folders: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--python') opts.python = argv[++i];
    else if (a === '--root') opts.root = path.resolve(argv[++i]);
    else if (a === '--rehash') opts.rehash = argv[++i];
    else if (a === '--reason') opts.reason = argv[++i];
    else if (a === '-h' || a === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]); return 0; }
    else opts.folders.push(a);
  }
  const python = opts.dryRun ? null : findPython(opts.python);
  if (!opts.dryRun && !python) { console.error('python 3 을 찾지 못했다 — --python <python.exe> 로 알려 준다'); return 2; }

  if (opts.rehash) {
    const r = rehash(opts.root, opts.rehash, opts.reason, { python });
    if (r.problems.length) { console.error(`✗ ${opts.rehash}: 규칙에 걸려 장부를 고치지 않았다\n` + r.problems.map((p) => '  - ' + p).join('\n')); return 1; }
    if (!r.changed) { console.log(`${opts.rehash}: 장부와 같다 — 바꿀 것이 없다`); return 0; }
    console.log(`✓ ${opts.rehash}: 장부 줄을 새로 적었다(edited: ${opts.reason})${r.dateMoved ? ' — 날짜가 바뀌었다: site.json 의 자리도 날짜 규칙에 맞는지 본다' : ''}`);
    const files = changedFiles(opts.root);
    if (files) console.log('바뀐 파일: ' + summarize(files).join(' · '));
    return 0;
  }
  if (!opts.folders.length) { console.error('사례 작성 폴더를 하나 이상 준다 — node scripts/add-case.mjs "<폴더>" [--dry-run]'); return 2; }

  const state = loadState(opts.root);
  const drafts = opts.folders.map(loadDraft);
  const plan = planCases(state, drafts);
  for (const w of plan.warnings) console.log('  주의: ' + w);
  if (plan.problems.length) {
    console.error(`✗ 올리지 않았다 — 고칠 것 ${plan.problems.length}건(아무 파일도 쓰지 않았다)`);
    for (const p of plan.problems) console.error('  - ' + p);
    console.error('  옛 글처럼 꼭 예외로 둘 것은 scripts/post-rules.json exempt 에 규칙·slug·이유를 적는다(대표 확인 뒤).');
    return 1;
  }
  console.log(`${opts.dryRun ? '계획' : '올리는 글'} ${plan.items.length}건:`);
  for (const it of plan.items) {
    const a = it.draft.entry;
    const photos = C.mediaFiles(a).length;
    const area = it.area.gu ? `구별 기록 ${it.area.gu}${it.area.dong ? '·' + it.area.dong : ''}` : `구별 기록 없음(${it.area.skip})`;
    console.log(`  - ${a.slug} · ${a.date} · ${C.serviceOf(a) === 'leak' ? '누수' : '인테리어'}/${C.caseGroup(a)} · 사진 ${photos}장(새 ${it.newPhotos.length})`);
    console.log(`    자리: ${it.after ? it.after + ' 뒤' : '맨 앞'} · ${it.leak ? '누수 쪽 카드 생성' : '누수 쪽 카드 없음'} · ${area}`);
  }
  if (opts.dryRun) { console.log('--dry-run: 아무 파일도 쓰지 않았다'); return 0; }

  const result = applyPlan(state, plan, { python });
  if (result.after.length) {
    console.error('✗ 쓰고 난 뒤 다시 본 검사에 걸렸다 — git checkout 으로 되돌리고 원인을 고친다');
    for (const p of result.after) console.error('  - ' + p);
    return 1;
  }
  console.log(`✓ 올렸다 — 사진 ${result.copied.length}장 복사, 생성물 다시 만듦`);
  const files = changedFiles(opts.root);
  if (files) console.log(`바뀐 파일 ${files.length}개: ` + summarize(files).join(' · '));
  console.log('다음: node --test tests/published-posts.test.cjs → 커밋·PR(검사·고정값 파일은 고치지 않는다)');
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try { process.exitCode = main(); } catch (e) { console.error('✗ ' + (e && e.message ? e.message : e)); process.exitCode = 1; }
}
