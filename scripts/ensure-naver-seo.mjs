/* ensure-naver-seo.mjs — 네이버 검색(서치어드바이저)·네이버 블로그 유입 기준을 지킨다
 *
 * 2026-12-14 대표 요청('점수 seo 네이버 블러그 용으로 확인해서 만물웹 수정').
 * 네이버 서치어드바이저가 공개한 기준만 검사한다(추측 규칙을 넣지 않는다):
 *   · 사이트 간단체크 — "제목은 40자, 설명은 80자 이내로 작성하기를 권장합니다."
 *     https://searchadvisor.naver.com/guide/diagnose-site
 *   · 콘텐츠 마크업 — 페이지마다 고유한 제목, 같은 제목·같은 설명이 여러 쪽에 있으면 노출에 불이익.
 *     https://searchadvisor.naver.com/guide/markup-content
 *   · SEO 기본 가이드 — <h1> 이 둘 이상이면 로봇이 주제를 고르지 못한다.
 *     https://searchadvisor.naver.com/guide/seo-help
 *   · robots.txt — 사이트 루트의 robots.txt 를 따르며, 없으면 전부 수집 허용.
 *     https://searchadvisor.naver.com/guide/seo-basic-robots
 *
 * 첫 화면 큰 제목(H1) 크기는 검색 기준이 아니라 대표가 정한 화면 기준이다
 * (2026-12-14: "글씨가 크거나 제목이 길 필요가 있어?" — PC 36~44px·모바일 28~32px, 두 줄 유지).
 * 이 검사는 그 값이 조용히 다시 커지지 않게 지킨다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fail = [];
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const has = (rel) => fs.existsSync(path.join(ROOT, rel));
const chars = (text) => [...text.trim()].length;

/* 검색 결과에 제목·설명이 그대로 쓰이는 대표 진입 쪽. 관리·포털 화면은 noindex 라 빼고 본다. */
const ENTRY_PAGES = ['index.html', 'blog.html', 'leak.html', 'bathroom-check.html', 'office.html'];
/* 관리·포털·오류 화면 — 사람이 주소로 들어오는 쪽이 아니라 검색에 내보내지 않는다. */
const NON_ENTRY = new Set(['404.html', 'lead-inbox.html', 'office-request.html', 'office-portal.html', 'office-login.html', 'office-admin.html']);

const isMachineVerificationFile = (name) => /^(?:google|naver)[A-Za-z0-9_-]{8,}\.html$/i.test(name);
const htmlPages = [
  ...fs.readdirSync(ROOT).filter((f) => f.endsWith('.html') && !isMachineVerificationFile(f)),
  ...['posts', 'area', 'topic', 'designs'].flatMap((dir) =>
    fs.existsSync(path.join(ROOT, dir))
      ? fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.html')).map((f) => `${dir}/${f}`)
      : []),
];
const isNoindex = (src) => /name="robots"[^>]*content="[^"]*noindex/i.test(src);
const headOf = (src) => src.split('</head>')[0] || '';
const attr = (head, re) => (head.match(re) || [])[1];

/* ① 대표 진입 쪽 — 제목 40자·설명 80자, 고유한 값, 공유 카드(OG) 여섯 칸 ------------- */
const seenTitle = new Map();
const seenDesc = new Map();
for (const rel of ENTRY_PAGES) {
  if (!has(rel)) { fail.push(`${rel}: 파일이 없다`); continue; }
  const head = headOf(read(rel));
  const title = attr(head, /<title>([^<]*)<\/title>/);
  const desc = attr(head, /<meta name="description" content="([^"]*)"/);
  if (!title) { fail.push(`${rel}: <title> 이 없다(네이버 검색 제목이 비어 보인다)`); }
  else if (chars(title) > 40) fail.push(`${rel}: 제목이 ${chars(title)}자다 — 네이버 권장 40자 이내(핵심 낱말을 앞에)`);
  else if (chars(title) < 10) fail.push(`${rel}: 제목이 ${chars(title)}자다 — 너무 짧아 주제가 드러나지 않는다`);
  if (!desc) { fail.push(`${rel}: meta description 이 없다(네이버 스니펫을 본문에서 긁어 간다)`); }
  else if (chars(desc) > 80) fail.push(`${rel}: 설명이 ${chars(desc)}자다 — 네이버 권장 80자 이내(모바일에서 잘린다)`);
  else if (chars(desc) < 40) fail.push(`${rel}: 설명이 ${chars(desc)}자다 — 40자 이상으로 페이지 내용을 요약한다`);
  for (const [label, value, map] of [['제목', title, seenTitle], ['설명', desc, seenDesc]]) {
    if (!value) continue;
    const key = value.trim();
    if (map.has(key)) fail.push(`${rel}: ${label}이 ${map.get(key)} 와 같다 — 네이버는 같은 ${label}을 중복 문서로 본다`);
    else map.set(key, rel);
  }
  const canonical = attr(head, /<link rel="canonical" href="([^"]*)"/);
  if (!canonical || !/^https:\/\/01023978629\.github\.io\/manmool\//.test(canonical)) {
    fail.push(`${rel}: canonical 이 절대 주소가 아니다(네이버가 다른 주소로 모은다)`);
  }
  const og = {
    type: attr(head, /<meta property="og:type" content="([^"]*)"/),
    title: attr(head, /<meta property="og:title" content="([^"]*)"/),
    description: attr(head, /<meta property="og:description" content="([^"]*)"/),
    image: attr(head, /<meta property="og:image" content="([^"]*)"/),
    url: attr(head, /<meta property="og:url" content="([^"]*)"/),
    siteName: attr(head, /<meta property="og:site_name" content="([^"]*)"/),
  };
  for (const [name, value] of Object.entries(og)) {
    if (!value) fail.push(`${rel}: og:${name === 'siteName' ? 'site_name' : name} 가 없다 — 카톡·블로그 공유 카드가 비어 나온다`);
  }
  if (og.image && !/^https:\/\/01023978629\.github\.io\/manmool\//.test(og.image)) {
    fail.push(`${rel}: og:image 가 절대 https 주소가 아니다`);
  }
  for (const dim of ['width', 'height']) {
    const value = attr(head, new RegExp(`<meta property="og:image:${dim}" content="([^"]*)"`));
    if (value && !/^\d+$/.test(value)) fail.push(`${rel}: og:image:${dim} 가 숫자가 아니다(${value})`);
  }
}

/* ② 모든 공개 쪽 — 제목 고유, <h1> 은 하나 ------------------------------------------- */
const titleOwner = new Map();
for (const rel of htmlPages) {
  const src = read(rel);
  if (isNoindex(src)) continue;               // 관리·포털·후기 입력 화면은 검색에 안 낸다
  if (NON_ENTRY.has(rel)) continue;
  const head = headOf(src);
  const title = attr(head, /<title>([^<]*)<\/title>/);
  if (title) {
    const key = title.trim();
    if (titleOwner.has(key)) fail.push(`${rel}: 제목이 ${titleOwner.get(key)} 와 같다 — 네이버는 같은 제목의 쪽을 하나만 남긴다`);
    else titleOwner.set(key, rel);
  }
  const h1 = (src.match(/<h1[\s>]/g) || []).length;
  if (h1 !== 1) fail.push(`${rel}: <h1> 이 ${h1}개다 — 네이버는 주제를 하나로 읽지 못한다(정확히 1개)`);
}

/* ③ 첫 화면 큰 제목 크기 — site-polish.css 의 마지막 값이 화면에 적용된다 -------------- */
{
  const css = read('css/site-polish.css');
  const decls = [];
  // 규칙 하나하나(selector { body })를 보고, 그 규칙이 어떤 @media 안에 있는지 앞쪽 글자로 판단한다
  // (마지막 @media 가 아직 닫히지 않았으면 그 안이다 — 중괄호 깊이로 확인).
  const blockRe = /([^{}]+)\{([^{}]*)\}/g;
  let match;
  while ((match = blockRe.exec(css))) {
    const selector = match[1].replace(/\/\*[\s\S]*?\*\//g, '').trim();
    if (!/\.hero-title\b/.test(selector)) continue;
    const size = (match[2].match(/font-size:\s*([^;]+);/) || [])[1];
    if (!size) continue;
    const before = css.slice(0, match.index);
    const opened = [...before.matchAll(/@media\s*\(max-width:\s*(\d+)px\)/g)];
    const lastOpen = opened.length ? opened[opened.length - 1] : null;
    let breakpoint = null;
    if (lastOpen) {
      const depth = (before.slice(lastOpen.index).match(/\{/g) || []).length - (before.slice(lastOpen.index).match(/\}/g) || []).length;
      if (depth > 0) breakpoint = Number(lastOpen[1]);
    }
    const clampMax = /clamp\(\s*[^,]+,\s*[^,]+,\s*([\d.]+)px\s*\)/.exec(size);
    const px = /^\s*([\d.]+)px\s*$/.exec(size);
    const maxPx = clampMax ? Number(clampMax[1]) : px ? Number(px[1]) : null;
    if (maxPx == null) continue;
    decls.push({ breakpoint, size: size.trim(), maxPx, selector });
  }
  const desktop = decls.filter((d) => d.breakpoint === null);
  const mobile = decls.filter((d) => d.breakpoint === 760);
  if (!desktop.length) fail.push('css/site-polish.css: 첫 화면 큰 제목(.hero-title) 크기 규칙을 찾지 못했다');
  for (const d of desktop) if (d.maxPx > 44) fail.push(`css/site-polish.css: .hero-title 최대 ${d.maxPx}px — 대표 기준 44px 이하(${d.size})`);
  for (const d of mobile) if (d.maxPx > 32) fail.push(`css/site-polish.css: 모바일 .hero-title 최대 ${d.maxPx}px — 대표 기준 32px 이하(${d.size})`);
  if (!mobile.length) fail.push('css/site-polish.css: 모바일(760px 이하) .hero-title 크기 규칙이 없다');
}

/* ④ 검색로봇·피드 — 전체 차단이 없고, 사이트맵·RSS 위치를 알린다 ----------------------- */
{
  const robots = has('robots.txt') ? read('robots.txt') : '';
  if (!robots) fail.push('robots.txt 가 없다');
  else {
    if (/^\s*Disallow:\s*\/\s*$/m.test(robots)) fail.push('robots.txt 가 사이트 전체(/)를 막고 있다 — 네이버 로봇이 아무것도 못 읽는다');
    if (!/^\s*Sitemap:\s*https:\/\/01023978629\.github\.io\/manmool\/sitemap\.xml/m.test(robots)) {
      fail.push('robots.txt 에 sitemap.xml 위치가 없다(로봇이 알 길이 없다)');
    }
  }
  const index = read('index.html');
  if (!/rel="alternate"[^>]+application\/rss\+xml[^>]+rss\.xml/.test(index)) {
    fail.push('index.html 에 RSS 발견 링크가 없다 — 네이버 RSS 제출·구독 경로');
  }
}

if (fail.length) {
  console.error(`FAIL  네이버 검색 기준 ${fail.length}건`);
  fail.forEach((x) => console.error('  - ' + x));
  process.exit(1);
}
console.log(`OK  네이버 검색 기준 (진입 ${ENTRY_PAGES.length}쪽 제목·설명·OG, 공개 ${htmlPages.length}쪽 제목·h1, 첫 화면 제목 크기, robots·RSS)`);
