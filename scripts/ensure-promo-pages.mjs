import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import checks from './lib/case-checks.cjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const index = read('index.html');
const leak = read('leak.html');
const main = read('js/main.js');
const inquiry = read('js/inquiry.js');
const leakTheme = read('css/leak-theme.css');
const site = JSON.parse(read('data/site.json'));
const fail = [];
const check = (condition, message) => { if (!condition) fail.push(message); };

const indexHead = index.split('</head>')[0] || '';
const indexBody = index.split('</head>')[1] || '';
const leakHead = leak.split('</head>')[0] || '';

// 2026-12-02 대표 요청(PR #252): 홈 검색 제목에 '대전 누수'·'누수탐지'를 함께 넣는다.
// 인테리어가 맨 앞이라는 것만 지키고, 예전 '누수탐지 금지'는 거둔다(누수탐지는 실제로 하는 유료 업무 — FAQ·사례 분류에 있음).
check(/<title>대전 인테리어·/.test(indexHead), 'index.html 검색 제목이 "대전 인테리어"로 시작하지 않는다');
check(/<title>[^<]*대전 누수/.test(indexHead), 'index.html 검색 제목에 "대전 누수"가 없다');
check(/id="realWork"/.test(index) && (index.match(/class="real-work-card"/g) || []).length >= 3,
  'index.html 에 실제 현장 공정 카드 3개가 없다');
check((index.match(/class="real-work-photo"/g) || []).length === (index.match(/실제 (?:현장|공정) ·/g) || []).length,
  '실제 현장 사진의 출처 구분 라벨이 빠졌다');
check(/디지털 참고 시안\s*·\s*실제 완공 사진 아님/.test(index), '디자인 참고 시안을 실제 완공 사진과 구분하는 고지가 없다');
check(/data-featured-slugs="apt-office-construction-notice,budget-guide-34py,partial-vs-full-remodel"/.test(index),
  '인테리어 대문 추천 글이 누수 최신글과 분리되지 않았다');
check(/dataset\.featuredSlugs/.test(main), '추천 인테리어 글 순서를 읽는 렌더 로직이 없다');
check(/id="reviews" hidden/.test(index) && /reviews\.length === 0[\s\S]{0,100}section\.hidden = true/.test(main),
  '실제 후기가 없을 때 빈 리뷰 섹션을 숨기는 장치가 없다');
check(!/href="admin\.html"/.test(indexBody) && !/현장관리\(데모\)|웹 리드 관리|연동 가이드/.test(indexBody),
  '공개 인테리어 대문에 운영자·데모 메뉴가 노출된다');
check(site.company.tagline.includes('견적부터 보증까지') && site.services[0]?.title.includes('전체 리모델링'),
  'data/site.json 의 첫 화면·서비스 정본이 아직 누수 중심이다');
// 2026-12-14 로컬 SEO: 첫 화면 큰 제목(H1)에 지역·서비스 키워드가 없으면 '대전 누수·인테리어' 검색에서
// 페이지 주제가 무엇인지 가장 강한 신호를 놓친다. 정본(site.json tagline)과 화면 양쪽을 본다.
check(/^대전[^\n]*누수/.test(site.company.tagline) && site.company.tagline.split('\n')[0].includes('방수'),
  'data/site.json 첫화면 제목(tagline) 첫 줄에 대전·누수·방수가 없다 — 홈 H1 지역·서비스 키워드');
{
  const h1 = (indexBody.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '';
  check(/대전[\s\S]*누수[\s\S]*방수/.test(h1) && h1.trim().length > 10,
    'index.html H1 에 대전·누수·방수 키워드가 없다 — H1 은 검색에 가장 강한 지역·서비스 신호다(정본 data/site.json tagline 을 고치고 index.html 정적 글자도 같이 바꿔라)');
}
check(/data-surface="leak-only"/.test(index) && /section\.dataset\.surface === 'leak-only'/.test(main),
  '누수 요금표가 인테리어 대문에서 다시 열릴 수 있다');

check(/"@type": "HomeAndConstructionBusiness"/.test(leakHead), 'leak.html 지역 업체 구조화 데이터가 없다');
check(/"@type": "FAQPage"/.test(leakHead), 'leak.html FAQ 구조화 데이터가 없다');
check(/og:image/.test(leakHead) && /case-hanbat-drain\.jpg/.test(leakHead), 'leak.html 공유용 실제 현장 이미지가 없다');
// 카드 수 — 2026-11-29 까지는 사례를 올릴 때마다 이 숫자(33→…→50)를 손으로 올렸다(카드가 조용히 사라지거나 겹치는 사고를 잡는 핀).
// 이제 카드 칸은 생성물이다(scripts/prerender-posts.py 가 scripts/leak-cards.json + data/site.json 으로 그린다). 규칙: 모든 공개 누수 글에
// 카드 한 장(leak-cards.json noCard 의 옛 글만 뺀다). 그래서 기대 수도 같은 규칙으로 센다 — 빠지거나 겹치면 여기와
// tests/published-posts.test.cjs(카드 순서·내용)·CI 생성물 비교가 잡는다. 안내 글 카드는 라벨·링크 문구로 안내 글임을 밝힌다(winter-freeze-guide-20261028 검사).
const leakCardRules = JSON.parse(read('scripts/leak-cards.json'));
const expectedCards = checks.leakCardPlan(site.insights, leakCardRules);
const shownCards = [...leak.matchAll(/<article class="case-card registered-case">[\s\S]*?href="posts\/([^"]+)\.html"/g)].map((m) => m[1]);
check((leak.match(/class="case-card registered-case"/g) || []).length === expectedCards.length && new Set(shownCards).size === shownCards.length,
  `leak.html 실제 사례·공정 카드가 규칙대로 ${expectedCards.length}장(공개 누수 글 − 카드 없는 옛 글)이 아니거나 겹친다 — python3 scripts/prerender-posts.py`);
check((leak.match(/assets\/cases\/(?:case-(?:hanbat-drain|blue-floor)|samsung-apartment-drain-(?:before|after-wide)|geumseong-basement-pipe-valve-cover)\.jpg/g) || []).length >= 5,
  'leak.html 사례 카드가 검증한 실제 공정 사진을 사용하지 않는다');
// 금성백조 사례는 카드에서 글로 이어져야 한다. 사진만 있고 링크가 끊기면
// 누수 페이지에서 본 손님이 현장 기록을 못 읽는다.
check(/href="posts\/geumseong-basement-pipe-valve\.html"/.test(leak)
  && /geumseong-basement-pipe-valve-cover\.jpg/.test(leak),
  '금성백조 지하배관 사례가 누수 페이지 카드에서 글로 이어지지 않는다');
// 카드가 몇 개든 한 줄에 눕게 — repeat(3,1fr) 로 못 박으면 넷째 카드만 둘째 줄에 혼자 남는다
check(/\.case-grid \{[^}]*repeat\(auto-fit/.test(leakTheme),
  'leak.html 사례 격자가 카드 수에 맞춰 눕지 않는다(repeat(auto-fit) 아님)');
check(/case-photo-pair two-photos/.test(leak)
  && /samsung-apartment-drain-before\.jpg/.test(leak)
  && /samsung-apartment-drain-after-wide\.jpg/.test(leak),
  '삼성아파트 사례의 작업 전후 사진이 누수 페이지에 함께 연결되지 않았다');
// 예전에는 인테리어 폼(index.html?type=누수#inquiry)으로 넘겼다. 지금은 누수 페이지
// 안에서 바로 접수한다 — 급한 손님을 다른 페이지로 한 번 더 보내지 않기 위해서다.
// 검사하는 것은 '어느 주소로 가느냐'가 아니라 '접수까지 이어지느냐'이다.
check(/id="leakForm"/.test(leak) && /href="#leakInquiry"/.test(leak),
  '누수 페이지에서 온라인 상담으로 이어지는 길이 없다 (#leakInquiry 폼과 그리로 가는 링크)');
check(/(?:new URLSearchParams\(location\.search\)\.get|params\.get)\('type'\)/.test(inquiry),
  '누수 온라인 상담 링크의 유형을 폼에 자동 반영하지 않는다');
check(!/무조건|최저가|100%/.test(leak), '누수 홍보 문구에 과장 표현이 남아 있다');

if (fail.length) {
  console.error(`FAIL  홍보 페이지 분리·전환 ${fail.length}건`);
  fail.forEach((x) => console.error('  - ' + x));
  process.exit(1);
}

console.log('PASS  누수 실제 사례·SEO·온라인 상담 + 인테리어 전용 대문·현장 증거·전환 동선');
