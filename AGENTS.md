# 코덱스 인수인계서 — manmool (공개 홈페이지 + 전자계약 서버 소스)

> 이 저장소에서 작업하는 모든 AI 에이전트(Codex·Claude)가 시작 전에 읽는 문서.
> 2026-09-06 확인: 공개 배포는 `scripts/build-pages-artifact.mjs`가 만든 `_site` 허용목록을 사용한다.
> 아래 2026-08-10 상태·커밋·검사 개수는 과거 기록이다. 작업 전 최신 `origin/main`과 배포 결과를 확인한다.

## 2026-12-19 레몬(@pikeul251) SEO 추가 개선 3건 (`pickle/manmool-lemon-seo-followup`, 초안 PR · #291 위에 적층)

피클2(레몬, `@pikeul251`)의 `manmool` SEO 추가 개선안 3건을 반영한 **초안 PR**. base 는 `pickle/manmool-lemon-review-fixes`(#291)이고, **병합은 대표 확인 뒤**.

- **진입 페이지 JSON-LD + 업체 엔티티(`@id`) 그래프 통합** — 메인 업체 `@id` 는 `https://01023978629.github.io/manmool/#business`(index.html).
  - `blog.html`: 생성기 `scripts/prerender-posts.py`(`blog_jsonld_markup`·`apply_blog_jsonld`·`write_blog_jsonld`)가 `<!-- blog-jsonld:start/end -->` 사이에 `CollectionPage`(ItemList = 공개 글 전체, publisher = `#business` 참조) + `BreadcrumbList`(홈 › 현장 기록)를 넣는다. 표시가 없으면 `</head>` 앞에 넣는다.
  - `bathroom-check.html`: `WebPage` + `Service`(욕실 방수, provider `{ "@id": "…/#business" }`) + `BreadcrumbList` 추가.
  - `office.html`: Service provider 의 중복 `HomeAndConstructionBusiness` 객체를 `{ "@id": "…/#business" }` 참조로 바꾸고 Service `@id`·`BreadcrumbList` 추가. `leak.html`: 업체 노드에 `parentOrganization: { "@id": "…/#business" }` + `BreadcrumbList` 추가.
  - `posts/*.html` 116편: `BlogPosting` `author`·`publisher` 에 `@id: …/#business`·`url: …/` 추가(생성기 재실행으로 글 전체 갱신).
- **공유·크롤링 메타 일관화** — 진입 5쪽(`index`·`blog`·`leak`·`bathroom-check`·`office`) 모두 `og:locale="ko_KR"`·`og:image:alt`·`twitter:card="summary_large_image"`(blog·bathroom-check·office 에 twitter 5항목 보충). 생성 템플릿(`posts/`·`area/`·`topic/`)은 이미 같다. `scripts/ensure-naver-seo.mjs` 가 진입 5쪽·사례 글·`area/`·`topic/` 에서 이를 검사한다.
- **내부 링크·sitemap·검증기** — `bathroom-check.html` 에 `topic/waterproof.html`·`topic/bathroom.html`·`topic/pipe.html` + 대표 글 3편, `office.html` 에 `topic/pipe.html`·`topic/waterproof.html`·`topic/rain-pipe.html` + 대표 글 3편 정적 링크(`.office-related-links`, `css/office.css?v=20261219-related1`).
  `sitemap.xml` 의 `bathroom-check.html`·`office.html` `<lastmod>` 를 2026-08-10/09 → **2026-12-19** 로 갱신(`blog`·`leak` 줄은 생성기가 최신 글 날짜로 관리하므로 그대로).
  `scripts/ensure-business-identity.mjs` 가 업체 노드 `@id`·`parentOrganization` 연결, Service provider 가 `@id` 참조인지, `BlogPosting` `author`/`publisher` 의 `@id`·`url`, 진입 4쪽(`blog`·`leak`·`bathroom-check`·`office`)·생성 페이지(`posts/`(이동 쪽 제외)·`area/`·`topic/`)의 `BreadcrumbList`(홈 › 현재 쪽, canonical 과 일치)를 검사한다.
  `scripts/ensure-site-integrity.mjs` 의 blog 중복 카드 검사는 `href="posts/<slug>.html"` 만 센다(머리 ItemList 의 글 주소와 겹치지 않게).
- 검사: `scripts/ensure-*.mjs` 전부 · `python3 -m unittest tests/test_prerender_posts.py` 51건(새 `BlogJsonLdTests` 4건) · 관련 Playwright e2e(`case-finder`·`case-pages`·`case-story`·`service-design`·`site-polish`·`unified-brand-design`·`page-recovery`·`leak-fee-range` 등) 통과.

## 2026-12-18 코드·모바일 UI·SEO 점검 반영 (`pickle/manmool-lemon-review-fixes`, 초안 PR)

피클2(레몬, `@pikeul251`)의 `manmool` 점검 결과(코드·SEO·모바일 UI) 가운데 실제 코드로 확인한 것을 반영한 **초안 PR**(병합은 대표 확인 뒤).

- **모바일 모달 가림** — `css/styles.css` `.folio-modal` `z-index` 80 → 100(`.mobile-service-dock` 90 보다 위).
- **없는 `?post=` 슬러그** — `js/blog.js` `renderNotFound()`: 정적 목록 대신 "요청하신 글을 찾을 수 없습니다" + `blog.html` 전체 목록 링크, `meta[name="robots"]` 를 `noindex,nofollow` 로(이 화면에서만). `blog.js?v=20261218-notfound1`.
- **`esc()` · 필터 주소** — `js/blog.js` `esc()` 에 `'`(`&#39;`) 이스케이프 추가(`js/main.js escapeContent` 와 동일). `setupCaseFilters()` 가 분야를 바꿀 때 주소의 `?category=` 도 맞춘다(전체면 지운다). 검색어·정렬은 주소에 쓰지 않는다. 기존 `service-design.e2e` 의 "돌아오면 category=interior" 기대값은 `leak` 로 바꿨다.
- **누수·A/S 지름길 '이전'** — `js/inquiry.js` `showStep()` 이 `stepBackTo[next]` 에 직전 단계를 적고, `#prevStep` 은 거기로 돌아간다(1→3 점프 뒤 이전 → 2단계가 아니라 1단계). 지름길 버튼 리스너 코드(`showStep(3)`)는 그대로 — `ensure-conversion-basics` 정규식 유지. `inquiry.js?v=20261218-prevstep1`.
- **터치 영역·소형 화면** — `.sim-hot-dot::after` 로 48×48px(44 이상) 터치 영역(보이는 점 30/34px 그대로). `.case-finder-fields` 는 이미 `brand-system.css`·`site-polish.css` 의 `@media (max-width: 540px)` 에서 1열이라 손대지 않았다(360px 포함). `:has()` 미지원 브라우저용 `@supports not selector(:has(*))` 블록을 `styles.css` 끝에 더했다 — 상담 바가 있는 쪽의 `body` 꼴(`stories-page`·`story-page`·`office-page`)에 본문 아래 여백(구형 브라우저에서만 적용, `bathroom-check`·`privacy` 도 여백이 조금 붙는다).
- **SEO** — `robots.txt` 에 `Disallow: /*?post=`(레거시 ?post= 중복본). 로컬·관리 전용 화면(`admin`·`case-new`·`mypage`·`field`·`as`)은 Pages 공개 산출물에 아예 없고 기존 검사(`ensure-admin-content-editor`·`ensure-case-new`·`ensure-project-complete`)가 robots.txt 에 이름을 적는 것을 막으므로 적지 않았다. `index.html` JSON-LD `hasOfferCatalog` Service `url` 의 없는 앵커를 실제 id 로: `bathroom-check.html#service`→`bathroom-check.html`, `topic/rain-pipe.html#service`→`topic/rain-pipe.html`, `leak.html#service`→`leak.html#services`(`#projectGuide` 는 id 가 있어 그대로). `ensure-business-identity.mjs` 가 Service `url` 의 쪽·앵커 존재를 본다. `sitemap.xml` 은 홈 줄 lastmod 만 2026-12-18 로 올렸다(다른 줄 그대로 — 일괄 덮어쓰기 안 함).
- 새 화면 시험: `tests/case-finder.e2e.cjs`(없는 ?post= / 있는 글), `tests/inquiry-usability.e2e.cjs`(1→3→이전). `styles.css` 캐시 표시는 올리지 않았다 — 2026-11-28 때와 같은 이유(모든 글·구별 쪽의 `styles.css?v=` 와 고정 검사가 함께 움직인다).


## 2026-12-14 화면 제목 15자 이내 · 네이버 검색 제목 분리 (`pickle/naver-seo-short-titles-20261214`)

대표 요청('화면 제목은 15자 이내, 네이버 검색용 제목·본문 첫 줄에는 대전·세부 공정 키워드 유지'). **병합하면 바로 공개된다.**

- **한 글에 제목 두 벌.** 글의 `data/site.json title` 은 그대로 **검색 제목**이다(지역·세부 공정, `<title>`·OG·`BlogPosting.headline`·breadcrumb).
  **화면 제목**(글 `<h1>`, 목록·관련 글 카드, 누수 쪽 카드 `<h3>`, 홈 '최근 현장 기록' 굵은 줄)은 15자 이내다.
- **정본은 `scripts/post-short-titles.json`** — `{slug: '15자 이내 제목'}`. `data/site.json insights` 는 글 장부 해시가 걸려 있어 손대지 않는다(`post-extras`·`post-topics`·`post-areas` 와 같은 이유).
  글에 `shortTitle`·`seoTitle` 을 넣으면 그 값이 표보다 먼저다(새 글).
- 규칙은 한 벌이다 — `scripts/prerender-posts.py` 의 `display_title`·`seo_title` = `scripts/lib/post-titles.cjs` 의 `displayTitle`·`seoTitle`(검사·시험이 이 파일로 기대값을 만든다).
  · 화면 제목 = 표 값 → (없으면) 글 제목 '｜' 앞에서 지역 앞머리(대전·○구·○동)를 떼고 15자 낱말 경계로 자르기. **안내 글(사례 요약 없음)은 15자 규칙 대상이 아니다**(제목이 물음·설명 문장).
  · 검색 제목 = 글 제목 전체가 41자 이내면 그대로, 넘으면 '｜' 앞 → 41자 낱말 경계(`' · 만물인테리어'` 를 붙여 50자 이내).
- **표에 없는 새 사례 글도 막히지 않는다** — 생성기가 글 제목에서 줄여 쓴다. 다듬으려면 표에 한 줄 넣고 `python3 scripts/prerender-posts.py`.
  표에 넣으면 `posts/`·`blog.html`·`leak.html`·`area/`·`topic/`·`index.html`(홈 카드)이 함께 바뀐다 — **생성기를 돌린 뒤 바뀐 파일을 그대로 커밋한다.**
- **첫 화면 큰 제목은 15자 규칙 대상이 아니다**(2026-12-17 대표 결정: '지역 말 넣은 3줄'). 홈 H1 은 #280 의 3줄(`대전 인테리어·누수·방수` / `견적부터 보증까지,` / `기록으로 확인하세요`) 그대로이고 정본은 `data/site.json company.tagline`. 처음 이 가지가 넣었던 한 줄 제목(`견적부터 보증, 기록으로`)·글자 크기 고정(`css/site-polish.css`)·`site-polish.css?v=20261214-short-titles` 표시는 되돌렸다(`20261125-reviews1` 그대로).
- **네이버 검색 보완**: 진입 5쪽(`index`·`blog`·`leak`·`bathroom-check`·`office`) `<title>` 40자·`description` 80자·OG 6항목, 홈 푸터에 네이버 블로그(`blog.naver.com/1dncjf`)·네이버 플레이스(`2016875023`) 링크.
- 옛 글 보기(`blog.html?post=`)도 같은 제목을 쓴다 — 생성기가 `blog.html` 안에 `<script type="application/json" id="caseTitleMap">` 로 제목 표를 구워 두고 `js/blog.js` 가 읽는다(`scripts/` 는 공개 산출물이 아니라서 표 파일 자체는 나가지 않는다). `blog.js?v=20261214-titles`.
- 새 검사 `scripts/ensure-naver-seo.mjs`(진입 5쪽 제목·설명·OG, 홈 첫 화면 제목=tagline·푸터 링크, 사례 글 화면/검색 제목·OG·headline, 표 길이·중복·금지어·동호수). 워크플로는 고치지 않았다 — `for check in scripts/ensure-*.mjs` 가 같이 돈다.
- 같이 고친 검사·시험(제목 비교 자리): `ensure-public-leak-case-parity`·`ensure-topic-pages`·`ensure-area-pages`·`ensure-weekly-leak-cases`·`ensure-leak-first-experience`(`blog.js` 캐시 표시), `tests/published-posts.test.cjs`·`case-pages`·`case-story`·`case-reader`·`remaining-cases`·`aluminum-screen-case`·`water-outlet-case`·`winter-freeze-guide-20261028`·`buyeo-balcony-case`·`test_prerender_posts.py`.
- 장부: 이 변경은 `data/site.json` 을 건드리지 않는다(`company.tagline`·`siteRestHash` 는 #280 의 값 그대로, 글 줄·`entryHash`·`photosHash` 도 그대로).
- **검색 제목이 겹치는 글**(2026-12-17): 글 제목의 '｜' 앞이 같은 두 글(월평타운 11/26 첫·두 번째 세대)은 검색 제목이 똑같아진다 — 표의 `"_seo"` 칸(`{slug: '검색 제목'}`, 41자 이내·지역 낱말 유지)에 글마다 다른 제목을 적는다. `ensure-naver-seo.mjs` 가 사례 글 검색 제목 중복을 막는다.
- **순서**: 이 가지는 지역 SEO 4건 다시 맞춤(`claude/local-seo-realign-20261217`, #280 대신) 위에 얹었다 — 그쪽이 먼저 공개된 뒤에 병합한다. #275(모아 보기)는 `scripts/prerender-posts.py`·`tests/test_prerender_posts.py` 가 겹친다.

## 2026-12-12 주제 네 가지 추가 · 글에서 주제별 쪽으로 가는 길 (`claude/topic-links-more-topics-20261212`)

대표 요청(2026-12-12 '깃허브 개발 진행 만물'). 자세한 내용은 `docs/topic-pages-20261211.md` 끝의 2026-12-12 절. **병합하면 바로 공개된다.**

- `scripts/post-topics.json` 에 네 줄 — `topic/pipe.html`(배관 28건)·`topic/bathroom.html`(욕실 21건)·`topic/plaster.html`(미장 12건)·`topic/heating.html`(난방 10건).
  고른 기준은 '사례 제목에 10번 이상 나오는 공정 낱말'. '베란다'(18건)는 16건이 우수관 쪽과 겹쳐 뺐고, '교체'(35건)는 공정 이름이 아니라 뺐다. 주제별 쪽은 7장이 됐다.
- 글 끝(상담 칸·구별 '모아 보기' 링크 아래)에 그 글이 든 주제별 쪽으로 가는 한 줄 — `<p class="post-area-link post-topic-links">공정·지역 모아 보기: …</p>`.
  사례 76편에 한 줄씩 들어갔다(글마다 1~5개 링크, 표 순서). 건수는 적지 않는다(사례를 올릴 때마다 옛 글이 전부 바뀌지 않게). 새 CSS·캐시 표시 변경 없음(`.post-area-link` 그대로).
- 검사: `ensure-topic-pages.mjs` ⑥(글의 줄 = 그 글이 든 쪽, 표 순서, 쪽 이름 그대로) · `TopicPageTests` 2건 보탬. 워크플로·`data/site.json`·CSS 는 고치지 않았다.
- 화면은 직접 보지 못했다(브라우저 e2e 는 PR 의 CI 가 돌린다).

## 2026-12-11 주제별 현장 기록 쪽 — 우수관·방수·세종 (`claude/topic-pages-20261211`)

대표 요청('공정별·세종 모아 보기 페이지'). 자세한 기준·검사·변이 표는 `docs/topic-pages-20261211.md`. **병합하면 바로 공개된다.** 이 가지는 아래 홈 '최근 현장 기록' 가지 위에 얹었다(같은 생성기·시험 자리).

- `topic/rain-pipe.html`(우수관 24건)·`topic/waterproof.html`(방수 18건)·`topic/sejong.html`(세종 6건) — `prerender-posts.py` 생성물. 정본은 `scripts/post-topics.json`
  `{slug: {label, word, in, kind}}`. **공개된 실제 사례 가운데 제목(세종은 장소 이름도)에 그 낱말이 글자로 있는 글만** 모은다(본문·분류로는 넣지 않는다 — 짐작 금지). 사례 3건 이상인 주제만 쪽이 생긴다.
- 꼴·CSS 는 구별 쪽(`area/`)과 같다 — `area_html` 의 틀을 `collection_page_html` 로 떼어 같이 쓴다(구별 쪽 4장은 글자 그대로). 새 CSS·캐시 표시 변경 없음.
- 길: `blog.html` 목록 머리의 '공정·지역 모아 보기' 줄(구별 기록 줄 아래), `sitemap.xml` 3줄(lastmod = 그 주제 사례 최신 수정일 — 생성기가 맞춘다). 글 쪽(`posts/`)과 `index.html`·`leak.html` 은 고치지 않았다.
- `PUBLIC_TREE_RULES` `topic`, 사이트 무결성·아이콘·업체 신원·문의 출처 검사가 `topic/` 도 본다. 새 검사 `scripts/ensure-topic-pages.mjs`, `tests/test_prerender_posts.py` `TopicPageTests` 5건 · `SitemapTests` 1건.
  워크플로는 고치지 않았다 — 생성물 비교 줄에 `topic/` 은 없지만 `ensure-topic-pages`(쪽 목록·카드·sitemap·블로그 링크)와 `TopicPageTests`(쪽 파일 = 생성기 결과)가 본다.
- **사례를 올릴 때 달라진 점:** 제목에 '우수관'·'방수'·'세종' 이 있는 사례를 올리면 그 `topic/` 쪽·`blog.html` 건수·`sitemap.xml` 그 줄이 함께 바뀐다(`add-case.mjs` 가 생성기를 돌린다 — 바뀐 파일을 그대로 커밋).
  이 변경이 병합되기 전 `main` 에서 가지를 딴 사례 PR 은 병합 전에 최신 `main` 을 받아 `python3 scripts/prerender-posts.py` 를 한 번 더 돌린다.
- 못 본 것: 이 작업 환경에는 브라우저가 없어 화면을 직접 보지 못했다 — 화면 시험은 PR 의 CI(Playwright)가 돌린다. 주제 이름·더할 주제는 대표 확인.

## 2026-12-11 홈 '최근 현장 기록' 칸 — 새 사례가 홈에 자동으로 뜬다 (`claude/home-latest-cases-20261211`)

대표 요청('홈 최신 사례 자동 표시'). 홈의 실제 사례는 손으로 적은 글 링크 3건(`#serviceCases`)과 옛 카드 3장(`#actualWorkGrid`)뿐이라 12월 사례 9편이 홈에 없었다. **병합하면 바로 공개된다.**

- `index.html` `#realWork` 안, 옛 카드 앞에 생성 칸을 넣었다 — `<!-- home-latest-cases:start … -->` 와 `<!-- home-latest-cases:end -->` 사이만 생성물이다(손으로 고치지 않는다).
  제목 '최근 현장 기록' + 카드 3장(`.real-work-card` 그대로) + '인테리어 사례 모아보기 →'(`blog.html?category=interior`). 옛 카드 3장 위에는 작은 제목 '공정별 기록'(`.real-work-subhead`)을 붙였다.
  옛 카드(`id="actualWorkGrid"`, 관리자 화면 `actualWork`)와 `#serviceCases` 링크 3건은 그대로다.
- 규칙(`scripts/prerender-posts.py` `home_latest_plan` = `scripts/lib/case-checks.cjs` `homeLatestPlan`): 공개 글을 목록 순서(날짜 내림차순)로 보며
  **인테리어 현장 기록**(사례 요약 있음 · 목록 묶음 `interior` · 표지가 `assets/cases/*.jpg`)을 **장소(`place.name`)마다 가장 최근 한 편씩, 3장**.
  누수 글은 누수 쪽 카드(`leak.html #cases`)가 맡아 홈 칸에 넣지 않는다. 장소 이름이 없는 글은 그 글 하나가 한 장소다. 붙일 글이 없으면 칸을 `hidden` 으로 숨긴다.
- 카드 말은 글에 있는 것만: 굵은 줄 = 제목의 '｜' 앞, 작은 줄 = '｜' 뒤(없으면 소개글), 사진 꼬리표 = '실제 현장 · 날짜', 단추 = '현장 기록 보기 →'.
- `sitemap.xml` 홈 줄 `<lastmod>` 는 카드 글의 최신 날짜로 올린다(더 늦은 값은 그대로 — 내리지 않는다). 이번에 2026-08-10 → 2026-12-10.
- `css/service-interior.css`(홈만 쓴다)에 `.real-work-latest`·`.real-work-latest-head`·`.real-work-subhead` 를 더하고 `?v=20261211-latest-cases` 로 올렸다.
- 검사: `tests/published-posts.test.cjs` — 홈 카드 = 규칙, 카드의 사진·alt·날짜·제목이 글과 같음, 장소 겹침 없음, 칸 자리(`#realWork` 안 · `actualWorkGrid` 앞), 홈 lastmod, 내린 글 옛 주소 없음(`index.html` 추가)
  + 변이(새 장소 글·같은 장소 새 글·장소 없는 글은 카드를 바꾸고, 누수·안내·요약 없는 글·사례 사진 아닌 글·내린 글은 안 바꾼다. 홈 파일의 카드 순서·빠진 카드·날짜·제목·사진·표시·자리·숨김을 손으로 바꾸면 걸린다).
  `tests/test_prerender_posts.py` `HomeLatestTests` 4건 · `SitemapTests` 홈 줄 1건. 워크플로는 고치지 않았다 — CI 는 생성기를 돌린 뒤 마지막 전체 `git diff --exit-code` 로 `index.html` 이 최신인지 본다.
- **사례를 올릴 때 달라진 점:** 인테리어 사례를 올리면 `index.html`(카드 칸)과 `sitemap.xml` 홈 줄도 함께 바뀐다 — `add-case.mjs` 가 생성기를 돌리므로 따로 할 일은 없고, 바뀐 파일을 그대로 커밋한다.
  이 변경이 병합되기 전 `main` 에서 가지를 딴 사례 PR 은 병합 전에 최신 `main` 을 받아 `python3 scripts/prerender-posts.py` 를 한 번 더 돌린다(안 그러면 홈 칸이 옛 카드로 남아 `main` 검사가 배포를 막는다).
- 못 본 것: 이 작업 환경에는 브라우저가 없어 화면을 직접 보지 못했다 — 320~1280px 넘침 등 화면 시험은 PR 의 CI(Playwright)가 돌린다. 병합 전에 PR 미리보기나 로컬에서 홈 '실제 시공' 칸을 한 번 본다.

## 2026-12-04 문의 재전송 세대 분리 · 관리사무소 신청의 늦은 응답 막기 (`claude/office-pilot-late-order-20261204`)

코덱스가 12/3 만든 변경(`Documents\Codex\2026-12-03\wpal` — `manmool-inquiry-retry.patch`·office-pilot 수정)에 클로드가 시험을 더해 올린다(대표 '마무리 너가 해줘'). **병합하면 바로 공개된다.**

- `js/lead-transport.js` `retryLatest` — 진행 중 재전송을 세대별 Promise 로 나눈다(`retryInFlightByGeneration`). 이전 세대 재전송 중 새 세대 재전송은 따로 시작하고, 이전 세대의 늦은 성공은 `stale`.
- `js/office-pilot.js` — 신청마다(입력 오류로 끝나도) `attempt` 를 올리고 모든 응답·복사 결과를 `isActiveFailure(attempt, generation)` 로 확인한다. 새 신청이 시작되면 이전 실패 기록을 지운다(`clearFailure`).
  전송 중 다시 제출은 무시하고 [다시 시도]는 처리하는 동안 잠근다. 접수번호 형식(`/^LD-\d{8}-\d{4,6}$/`)·직접 연락(전화·문자·내용 복사) 안내는 그대로.
- 시험: `tests/lead-transport.test.cjs`(세대별 재전송 Promise) · `tests/inquiry-receipt.e2e.cjs`(A 응답이 먼저) · 새 `tests/office-pilot-late-order.e2e.cjs`
  (B 먼저 접수 뒤 A 늦은 응답, B 입력 오류 중 A 늦은 응답 × 성공·실패 — 옛 office-pilot.js 에서 4/4 실패 확인). 새 파일은 deploy-pages.yml 문의 시험 목록에 넣었다.
- 캐시 표시: `lead-transport.js`·`office-pilot.js` 를 `?v=20261204-retrygen1` 로(admin·index·lead-inbox·leak·office·review) — `tests/revenue-conversion.e2e.cjs` 고정값·변형 시험도 같이.
- 알아 둘 점: B 가 시작되면 A 재전송이 실제로 접수함에 들어가도 화면은 그 결과를 무시한다 — 접수함에 A·B 두 줄이 생길 수 있다(대표가 보고 정리).
- 같은 날 제미나이가 낸 시험 설계(`office-pilot.html`·`#officePilotSuccess` 같은 없는 화면 이름, config 를 안 바꿔 라이브 접수함으로 갈 수 있는 구조)는 쓰지 않았다.

## 2026-11-30 신뢰·정합성 정리 (대표 승인, `claude/site-trust-cleanup`)

공개 사이트가 실제로 하지 않는 일을 약속하던 문구·화면을 실제 운영에 맞췄다. **병합하면 바로 공개된다.**

- **고객 전용 링크는 운영하지 않는다.** 실제 통로: 진행 사진·소식은 카카오톡 공유, A/S 는 홈페이지 상담(유형 'A/S·하자 (시공했던 집)')·전화·문자(010-2397-8629)·카카오 채널.
  `data/site.json` FAQ 5개(공사 기간·대금·하자 보증·추가 공사·시공 사진)에서 '고객 전용 링크'·'보증서 자동 발급'·'사진 자동 저장' 을 빼고(법정 보증기간 등 나머지 사실은 그대로)
  `sync-faq-jsonld.py` 로 `index.html` FAQ 구조화 데이터를 다시 만들었다. 손으로 옮겨 둔 `leak.html` FAQ 03·`bathroom-check.html` 보증 줄도 같은 말로.
  정보글 `warranty-5-checks` body[3] 한 문장도 고쳐 `add-case.mjs --rehash`(장부 `edited`)·`remaining-cases` protectedSlugs 해시 재고정(origin/main 의 종전값 먼저 확인).
- **데모 화면을 공개 산출물에서 뺐다** — `mypage.html`·`field.html`·`as.html`·`js/{mypage,field,as,project-state}.js`·`data/project.json` 은 `pages-artifact-policy.mjs` 의
  `LOCAL_ONLY_*`(새 `LOCAL_ONLY_DATA_FILES` — `data/` 도 js/ 처럼 공개 아니면 로컬 전용) — 파일은 저장소에 남고 로컬에서 연다. 홈 하단 '고객 전용 조회' 링크와 robots.txt 의 세 이름을 지웠고,
  `ensure-project-complete.mjs` ⑧ 이 다시 공개되거나 robots·홈이 그 이름을 알리지 않는지 본다. `js/hj-link.js`(index)·`css/app.css`(review)는 다른 공개 화면이 써서 공개 그대로.
- **누수 탐지비 한 가지 말**: '40만~83만원(부가세 별도) · 착수 전 금액 확정 · 누수 위치를 특정하지 못하면 탐지비를 받지 않음'. site.json FAQ 두 곳의 '기본 40만원' 을 범위로,
  `leak.html` FAQ 04 에 범위를 더했다(FAQ 정본 문장 앞부분은 그대로 — `ensure-fee-honesty` FAQ_CANON). 중간 단계 금액은 여전히 leak.html 에 없다.
- `data/config.json` 의 `demoMode`·`_demoMode_help` 삭제(읽는 코드 0곳) — README·integrations 문서·config.example 도 맞춤. `.claude/`·`.codex/` 에이전트 문서의 demoMode 언급은 이번에 손대지 않았다.
- `js/design-bom.js` PRICE_BASIS '2026.07 기준 참고가(실측 후 확정) · 부가세 포함 · 철거·폐기 별도' — 단가를 다시 계산하지 않았으므로 지역('수도권')을 뺐다. index 의 스크립트 `?v=20261130-basis1`.
- 쓰는 곳 없는 합친 글 사진 27개(`assets/cases/wolpyeong-veranda-rain-pipe-20261126-*` 원본 9·축소본 18) `git rm` — 참조 0곳·세대별 두 글 사진과 바이트 같음 확인.
- 장부 `siteRestHash` 를 새 값으로(FAQ 를 고쳐 insights 밖 데이터가 바뀜 — `published-posts.test` 가 알려 준 값). 남은 것: `contract-backend/src/server.mjs` 계약 요약 특약
  '공사 진행 사진은 고객 전용 링크로 공유한다' 는 별도 배포라 이번 범위 밖(대표 확인 대기).

## 사례 올리기(가벼운 방법) — 2026-11-29 부터

대표가 승인한 사례 초안(`…\만물\사례 작성\<YYYY-MM-DD_현장_공정>\web\insights-entry.json` — `published:false` + `web\assets\cases\*.jpg`)을 올릴 때는 **명령 하나**다.

```bash
node scripts/add-case.mjs "<사례 작성 폴더>" --dry-run        # 검사·자리 계획만(아무것도 쓰지 않음)
node scripts/add-case.mjs "<사례 작성 폴더>" ["<다른 폴더>" …]   # 실제로 올리기(여러 건 한 번에 가능, 같은 날짜는 준 차례대로)
node --test tests/published-posts.test.cjs                    # 확인 → 커밋·PR
```

- 스크립트가 다 한다: 초안을 공통 규칙(`scripts/lib/case-checks.cjs` — 동·호수·층·라인·도로명·전화·메일·좌표·협력사·작업자 이름(hidden-terms)·금액·고객 호칭·과장,
  사진 EXIF/GPS/XMP·ICC/C2PA·주석·480KB·긴 변 1600px, 설명·캡션, 표지는 본문 사진, 소개글 '사진 N장' = 실제 장수, 관련 글은 살아 있는 같은 서비스 글·옛 주소 아님 …)과
  글별 규칙(`scripts/post-rules.json`)으로 보고 **하나라도 걸리면 아무 파일도 쓰지 않는다** → 사진 복사(sha256 확인)·축소본(`build-image-variants.py --only`)·
  `data/site.json` 날짜 자리(그 날짜보다 오래된 첫 공개 글 앞)·`scripts/post-areas.json` 구 등록(글에 '대전 ○구'·아는 동이 있을 때만)·장부 한 줄
  (`tests/fixtures/published-posts.json`)·`prerender-posts.py`(글 쪽·목록·RSS·누수 색인·**누수 쪽 카드**·구별 쪽·**sitemap**·(2026-12-11) **홈 '최근 현장 기록' 칸**) → 저장소 파일로 다시 검사 → 바뀐 파일 요약.
- PR 에 들어가는 것: `data/site.json`·장부·`scripts/post-areas.json`(대전 사례만)·사진·축소본·생성물. **검사 파일·fixture·ensure 스크립트·워크플로는 고치지 않는다**
  (대표 사례·lastmod·카드 수·카드 자리·구별 건수는 숫자로 못 박지 않고 규칙으로 계산해 본다). 묶음별 `docs/recent-cases-*.md`·AGENTS 인수인계 항목도 더 쓰지 않는다 — PR 설명이면 된다.
- 손으로 할 것: 초안 문구가 규칙에 걸리면 사례 작성 폴더의 초안을 고친다(대표 확인). 꼭 예외로 둘 표현은 `scripts/post-rules.json` `exempt` 에 규칙 id·slug·이유
  (예: 2층 단독주택 — 층수가 세대를 좁히지 않음). 누수 카드의 짧은 말·위치 줄을 바꾸고 싶으면 `scripts/leak-cards.json` `cards[slug]` 에 `caption`·`small`(없으면 표지 사진 문단 제목·'장소 · 날짜 기록').
- 공개한 글을 일부러 고칠 때: `data/site.json` 을 고친 뒤 `node scripts/add-case.mjs --rehash <slug> --reason "2026-12-01 대표 요청으로 문장 고침"` — 장부 그 줄만 바뀐다.
  공개를 내릴 때는 장부 줄에 `"retired": "날짜 이유"` 를 달고 옛 주소는 `scripts/post-redirects.json`. site.json 의 insights 밖(회사·FAQ·후기)을 고쳤으면 장부 `siteRestHash` 하나만 바꾼다(검사가 새 값을 알려 준다).
- 대표 지시(예: '이 글에는 우수관을 쓰지 않는다')는 그 글의 규칙으로 `scripts/post-rules.json` `rules` 에 남긴다 — 은퇴한 묶음 검사의 글별 규칙 33개가 거기 있다.

## 이 저장소가 무엇인가

### 2026-11-28 배포 — 공개 직전에 이 커밋이 아직 main 머리인지 본다(옛 커밋이 새 공개를 덮은 일)

PR #231(병합 `7194e19`)·#242(병합 `32013b7` — 둘 다 든 main 머리)가 6초 사이에 자동 병합됐는데, GitHub 이 두 push 의 배포 실행을 10분쯤 늦게,
그것도 거꾸로(`32013b7` 실행 10:29:38 → `7194e19` 실행 10:30:04) 만들었다. main 배포의 `concurrency: pages`(진행 중 취소 없음)는 실행을
**만들어진 순서대로** 하나씩 돌리므로 `32013b7` 이 10:45 에 공개된 뒤, 기다리던 `7194e19` 실행이 11:01 에 옛 트리를 덮어 공개했다 —
#242 내용이 main 수동 실행 전까지 사이트에서 빠졌다(run 46135424711 · 46135456988). 공개 파일·검사 변경 없음.
- verify job 끝, `Verify service navigation and responsive layouts` 뒤·`Upload site artifact` 바로 앞에 `Check this commit is still the head of main`
  (id `head` · `scripts/pages-head-guard.mjs` · main 배포 실행에서만): main 머리(API `commits/main` 세 번 → 안 되면 `git ls-remote`)가 이 커밋과 다르면
  `publish=false` — 로그 `main moved on to <sha> — newer run will publish`. 그 커밋의 실행이 이 커밋까지 든 새 트리를 공개한다.
  머리를 못 읽으면 `publish=true`(예전처럼 공개). 스크립트는 늘 0 — 건너뛴 실행은 'success', 산출물 올리기와 deploy job 만 skipped.
- `verify` outputs `publish` · 올리기 `&& steps.head.outputs.publish != 'false'` · deploy job `&& needs.verify.outputs.publish != 'false'`
  (출력이 없으면 공개 — `== 'true'` 로 쓰면 확인 못 할 때 공개가 빠진다). 단계 이름·검사 단계·`cancel-in-progress` 는 그대로, 수동 실행(main)은 그대로 공개.
  머리 확인 이름에 'Deploy to GitHub Pages' 를 넣지 마라(카톡봇은 그 이름의 실패를 GitHub 쪽 실패로 본다).
- `cancel-in-progress` 를 켜도 못 막는다 — 나중에 만들어진 실행(이번엔 옛 커밋)이 먼저 것을 끊어 오히려 옛 커밋만 남고, 공개 중인 실행까지 끊긴다.
- 남은 틈(바꾸지 않음): 묶음의 대기 자리는 하나라, 기다리던 새 커밋 실행이 더 늦게 만들어진 옛 커밋 실행에 밀려 취소되면 새 커밋은 아무도 공개하지 않는다
  (예전에도 그 경우 옛 커밋이 공개됐다 — 이제 사이트가 뒤로 가지는 않는다). 카톡봇이 취소된 배포를 알리면 main 수동 실행으로 푼다.
- 새 검사 `scripts/ensure-pages-head-guard.mjs`(CI 의 `ensure-*` 반복이 돈다): 판단 · 머리 읽기 · 127.0.0.1 가짜 API+임시 저장소로 실제 명령 · 워크플로 구조 ·
  변이 18종을 파일 안에서 모두 잡음. 현장웹(hyeonjang)도 같은 'pages' 묶음이라 같은 수정을 따로 올렸다.

### 2026-11-28 누수 글·욕실 셀프 체크의 '무료' 문구를 FAQ 정본에 맞춤 (PR #231, `mm/free-wording` — 11/09 초안을 main `9d3cb6c` 위에 다시 만듦)

`rainy-season-waterproof-check`·`bathroom-waterproof-signs` 두 정보글에 조건 없는 '점검과 방문 실측은 무료이니 …' 가 남아 있었다.
사이트 FAQ 정본(`data/site.json` faq — `index.html`·`leak.html` 에도 같은 글)은 "인테리어 상담과 1차 방문 실측은 무료입니다. 누수탐지는
장비 탐지에 착수하는 시점부터 유료…" 라, 누수 글이 '점검 무료'라고 하면 현장에서 탐지비를 듣는 순간 홈페이지가 거짓말한 것이 된다(🔴 6 조건형 규칙).
두 글의 그 문장만 "1차 방문 실측은 무료이니(누수탐지는 장비 탐지에 착수하는 시점부터 유료) …" 로 고쳤다 — 금액·효과는 새로 적지 않았고
`updated` 도 달지 않았다(달면 blog/leak `lastmod` 핀·RSS·구별 쪽 `lastmod` 가 같이 움직인다 — 대표가 원하면 그때).

- **기존 글을 한 글자라도 고치면 '기존 n건' 해시 핀이 전부 깨진다**(글을 더할 때는 개수+해시, 고칠 때는 해시만). 이번에 20곳:
  `tests/fixtures/recent-cases-20261013 · 1031 · 1103 · 1104 · 1112 · 1113 · 1117 · 1118 · 1118-taesan · 1121 · 1127 · 1127-wolpyeong · 1128-samsung.json` previousHash,
  `quote-contract-guide` OLD_HASH · `chungmu-cases` baseline · `aluminum-screen-case` oldHash · `water-outlet-case` baseline · `winter-freeze-guide-20261028` PREVIOUS_HASH ·
  `case-reader.e2e` othersHash · `remaining-cases` protectedSlugs. 개수는 그대로, 해시만 다시 고정하고 줄마다 날짜·이유를 적었다. **다시 고정하기 전에
  origin/main 의 site.json 으로 같은 선택식을 돌려 지금 핀과 같은지 확인했다**(20곳 모두 일치, 바뀐 글 객체는 두 정보글뿐, insights 밖 데이터 해시 같음).
- 새 검사 `scripts/ensure-fee-honesty.mjs`(CI 의 `ensure-*` 루프가 자동으로 돈다): ① 어디에도 '점검(과|·|및)방문 실측 무료' 꼴 없음 ② 누수 분야
  단위(글 문단 · `leak.html`·`bathroom-check.html` 의 메타/속성/블록 문단/ld+json 문자열 · `js/leak*.js`·`js/bathroom-check.js` 한 줄)에 '무료' 가 있으면
  같은 단위에 '유료' 경계 ③ FAQ 정본 문장 존재. 정본 site.json · 생성물 `posts/` · 공개 루트 HTML(`pages-artifact-policy` PUBLIC_ROOT_FILES 의 .html) ·
  공개 js(PUBLIC_JS_FILES) · 공개 생성 폴더(PUBLIC_TREE_RULES 의 .html 폴더 — `area/`·`designs/`·`posts/` 전체, 옛 주소 이동 쪽 포함, ①만)를 허용목록 그대로 보므로
  공개 파일을 더하면 자동으로 범위에 든다. 인테리어 화면의 '무료 방문 실측'·'무료 1차 상담' 은 정본과 같은 말이라 막지 않는다(`index.html`·`js/estimate.js`·
  `js/lookbook.js`·`js/simulator.js`·`designs/`). 11/09 뒤에 더한 사례 글·구별 쪽에는 조건 없는 '무료' 가 없었다.
  변이 9종 검출: 정본 되돌림·FAQ 변경·유료 없는 무료 문단·생성물만 되돌림·루트 HTML 되돌림·누수 js 버튼 되돌림·구별 쪽·시안 쪽·옛 주소 이동 쪽.
- `bathroom-check.html`(description·og:description·'왜 만물인테리어인가' 항목)과 `js/bathroom-check.js`(결과 문구, 버튼 '무료 방문 점검 신청'
  → '방문 점검 신청')도 같은 조건형으로. 이 두 파일의 글자는 어느 검사도 고정하지 않아 핀 재고정은 없었다. `bathroom-check.html` 의
  스크립트 주소는 `js/bathroom-check.js?v=20261128-fee` 로 올렸다 — 안 올리면 다시 온 손님 브라우저가 옛 '무료' 문구가 든 스크립트를 캐시에서 쓴다.
- 대표 확인: `leak.html` FAQ 는 '유료(부가세 별도)' 만 있고 `index.html`·site.json FAQ 에는 기본 금액까지 적혀 있어 금액 표기가 갈린다(이번에 안 고침).
  `partial-vs-full-remodel` 의 '무료 방문 실측' 은 인테리어 글이라 정본과 같은 말이다.

### 2026-11-28 대전 중구 오류동 삼성아파트 같은 세대 사례 2건(냉·온수 배관 11/27 · 우수관 11/25) 공개 후보

`claude/case-oryu-samsung-pipes-rainpipe-20261127`는 대표가 "지금 올려"·"우수관은 따로 사례 만들어줘" 한 비공개 초안 두 개를 `published:true`로 더한다 —
`samsung-apt-water-pipe-full-replacement-20261127`(사진 8장)·`oryu-samsung-apt-rain-pipe-base-fitting-20261125`(사진 4장), 둘 다 누수·`방수·설비`. 문구는 초안 그대로(글마다 `entryHash`).
PR #247(월평 세대 나누기) 머리 `82dc5c1` 위에서 만들었다 — #247 이 병합되면 이 PR 의 차이는 두 글 몫만 남는다. **병합하면 바로 공개된다** — 범위·핀 목록은 PR 설명과 `docs/recent-cases-20261128-samsung.md`.

- 배관 글에는 우수관 사진·글이 없다(대표: 따로 사례). 우수관 글에는 자리(베란다·세탁실)를 쓰지 않는다(대표가 말하지 않음). 그 작업 낱말은 11/27 규칙 그대로 분류 이름 칸만 — 새 검사가 막는다.
- 배관 글은 11/27 남대전 바로 뒤(같은 날짜) — FEATURED·blog `lastmod` 그대로. 누수 카드 48→50(배관 맨 앞, 우수관은 11/26 월평 두 장 뒤), leak `lastmod` 2026-11-27.
- `post-areas.json` 중구·오류동 두 건, 동→구 표에 오류동 추가 — 중구 쪽 5→7건, 중구 쪽 `lastmod` 2026-11-27.

### 2026-11-28 월평타운 두 세대 합친 사례(11/26) → 세대별 두 글로 나누기

`claude/case-wolpyeong-split-20261126`는 대표 지시("세대 나눠서 올려줘")로 11/27 공개한 합친 글 `wolpyeong-town-two-homes-veranda-rain-pipe-fitting-20261126`을 내리고
`wolpyeong-town-first-home-veranda-rain-pipe-fitting-20261126`·`wolpyeong-town-second-home-veranda-rain-pipe-fitting-20261126`(사진 6장씩, 누수)로 바꾼다.
**병합하면 바로 공개된다** — 범위·핀 목록은 PR 설명과 `docs/recent-cases-20261128-wolpyeong-split.md`.

- 세대는 공개 글에서 '첫 번째 세대'·'두 번째 세대'로만 부른다. 대표가 공개하지 말라고 한 작업 낱말은 아래 11/27 항목 규칙 그대로(분류 이름 칸만) — 같은 검사가 두 글에 건다.
- **새 방식: 공개한 뒤 내린 글의 옛 주소.** `scripts/post-redirects.json` 에 `{옛 slug: {to, also}}` 를 적으면 `prerender-posts.py` 가 `posts/<옛 slug>.html` 을
  검색 제외·새 글 canonical·바로 이동 쪽으로 만들고(목록·RSS·sitemap 에는 안 넣음), `ensure-site-integrity` 가 그 쪽을 고아 글 대신 이동 쪽으로 검사한다.
  글을 내릴 때 site.json 에서 빼고 이 표에 옛 주소를 적으면 된다. 표에 없는 옛 쪽은 예전처럼 지워진다.
- 날짜 자리(11/27 남대전 뒤, 첫 번째 → 두 번째, 11/18 하이츠빌 앞) — FEATURED·blog `lastmod`(2026-11-27)·leak `lastmod`(2026-11-26) 그대로. 누수 카드 47→48(합친 1장 → 2장, 맨 앞).
- 합친 글 사진(`assets/cases/wolpyeong-veranda-rain-pipe-20261126-*`)은 쓰는 곳이 없지만 검사가 요구하지 않아 남겼다.
  → 2026-11-30 대표 승인으로 원본 9장·축소본 18장을 지웠다(참조 0곳, 세대별 두 글의 사진과 바이트 같음 — git 이력에는 남음).

### 2026-11-28 사례 글 끝 '관련 검색어'·네이버 블로그 링크(37편) (PR #242 — 11/22 초안을 main `9d3cb6c` 위에 다시 만듦)

`claude/post-keywords-blog-links-20261122`는 대표 요청(11/22 "블로그 키워드 10가지 … 만물 웹에 적용", 키워드+블로그 링크, 보이게)으로
사례 37편의 본문 아래·상담 칸 위에 '관련 검색어' 칩 10개와 '네이버 블로그 글로 보기' 버튼, 같은 값의 `<meta name="keywords">`·BlogPosting `keywords` 를 더한다.
**병합하면 바로 공개된다** — 대표 확인(블로그↔만물웹 짝, 특히 오류동/문화동 삼성아파트)은 PR 설명과 `docs/post-extras-20261122.md`.

- **정본은 `scripts/post-extras.json`**(slug → keywords·naverBlog). `site.json` insights 에는 넣지 않았다 — 기존 글을 해시로 고정한 검사 20여 개가 칸 하나로 다 깨진다.
  `data/` 는 공개 허용목록과 정확히 같아야 하므로(`pages-artifact-policy`) 생성 입력인 이 파일은 `scripts/` 에 있다(공개 산출물에 안 나감).
- 생성기 `prerender-posts.py` 가 읽어 `posts/<slug>.html` 에만 그린다(`article_html(a, insights, area_link=None, extras=None)` — 11/25 구별 쪽 링크 인자 뒤에 붙임).
  목록·RSS·누수 색인·구별 쪽·`site.json`·나머지 글은 그대로. `blog.html?post=` JS 보기에는 없다. 해시 핀은 그대로다(insights 를 건드리지 않음).
- 새 검사 `scripts/ensure-post-extras.mjs`(변이 20종 확인): 공개 글만·1~10개·대표 블로그(`blog.naver.com/1dncjf/글번호`) 꼴·블로그 글 중복 금지·
  동·호수/전화/금액/과장 금지·협력사·작업자 이름 금지(11/22 초안의 글자 정규식 대신 `scripts/lib/hidden-terms.cjs` sha256 대조)·생성물이 정본과 같음·정본에 없는 글에 칸이 남지 않음·**내린 글의 옛 주소(`post-redirects.json`)는 정본에 둘 수 없음**
  (11/26 월평타운 합친 글처럼 — 블로그 링크는 대신 올린 글에 붙인다). 단위 시험 `tests/test_prerender_posts.py` `PostExtrasTests`.
- 새 사례를 블로그에도 올렸으면 그 글의 slug 를 `post-extras.json` 에 더하고 생성기를 다시 돌린다(키워드는 지역·공정·검색량으로 — 방법은 docs).
  11/22 뒤 블로그 짝이 생긴 글(11/18 하이츠빌)은 검색량 비교를 거치지 않아 이번 범위(37편)에 넣지 않았다 — 후보는 docs '11/28 다시 얹기'.
- 칸 스타일은 `css/styles.css` 에 있고 그 캐시 표시(`V`)는 올리지 않았다(올리면 모든 글·구별 쪽의 `styles.css?v=` 와 고정 검사가 같이 움직인다).

### 2026-11-27 대전 서구 월평동 월평타운 두 세대 앞·뒤 베란다 우수관 하부 부속 교체(11/26) 사례 1건 공개 후보

`claude/case-wolpyeong-town-two-homes-veranda-rain-pipe-fitting-20261126`는 대표가 승인한(“올려줘”) 비공개 초안을 `published:true`로 더한다 —
`wolpyeong-town-two-homes-veranda-rain-pipe-fitting-20261126`(사진 9장, 누수·`방수·설비`). 문구는 초안 그대로다(새 검사가 글 객체 전체를 `entryHash` 로 고정).
**병합하면 바로 공개된다** — 범위·핀 목록은 PR 설명과 `docs/recent-cases-20261127-wolpyeong.md`.

- **대표 지시: 이 글의 공개 문구에는 '방수' 낱말을 쓰지 않는다.** 지금 공개 문구에 없고, 남는 곳은 분류 이름 `방수·설비` 뿐이다 —
  새 검사 `recent-cases-20261127-wolpyeong` 이 글 객체·글 쪽·목록 카드·RSS·누수 색인·랜딩 카드·서구 쪽 카드에서 막는다. 원고를 고칠 때도 이 규칙을 지킨다.
  (관련 글 카드에 보이는 11/16 삼호 앞베란다 글 제목은 다른 글의 제목이라 그대로 두었다 — 대표 확인 대기.)
- 날짜 자리(11/27 남대전 뒤·11/18 하이츠빌 앞)라 FEATURED·blog `lastmod`(2026-11-27)는 그대로. 가장 새 누수 사례라 누수 카드는 **맨 앞**(카드 수 46→47),
  leak `lastmod` 2026-11-26. 기존 검사의 leak 기대값을 2026-11-26 으로, 카드 위치(slice)는 한 칸씩 뒤로 고쳤다.
- '대전 서구 … 월평동' 이 적힌 사례라 `scripts/post-areas.json` 에 서구·월평동으로 넣었다(동→구 표는 이미 있음). 서구 쪽 9→10건, sitemap 서구 쪽 `lastmod` 2026-11-26.
- 기존 94건은 한 글자도 바꾸지 않았다(origin/main `25f1cd4`). 다시 고정한 핀 목록은 `docs/recent-cases-20261127-wolpyeong.md`.

### 2026-11-27 대전 동구 낭월동 남대전 이편한세상아파트 33평 리모델링(11/27) 사례 1건 공개 후보

`claude/case-nangwol-namdaejeon-epyeonhan-33py-remodel-20261127`는 대표가 승인한 비공개 초안을 `published:true`로 더한다 —
`nangwol-namdaejeon-epyeonhan-33py-remodel-20261127`(사진 12장, 인테리어·`시공 사례`). 문구는 초안 그대로다(새 검사가 글 객체 전체를 `entryHash` 로 고정).
**병합하면 바로 공개된다** — 범위·핀 목록은 PR 설명과 `docs/recent-cases-20261127.md`.

- 가장 새 글이라 맨 앞에 들어가 **대표 사례(FEATURED)가 11/18 하이츠빌에서 이 글로 바뀐다**(인테리어 칸). blog `lastmod` 2026-11-27, leak 은 2026-11-25 그대로
  (인테리어라 누수 카드·색인 없음). 기존 검사의 blog 기대값을 2026-11-27 로, leak 은 따로 2026-11-25 로 보게 고쳤다.
- 공개 위치는 동네+단지명까지. 상표 '한샘'(주방 키친장·안방 붙박이장)·'휴젠트'(욕실 온풍기)는 대표 승인, 바닥은 장판(마루 아님)·도배·전등은 대표 확인 — 새 검사가 지킨다.
- '대전 동구' 가 적힌 사례라 `scripts/post-areas.json` 에 동구·낭월동으로 넣었다(`ensure-area-pages` 동→구 표에 '낭월동' 추가). 동구는 2건이라 구별 쪽은 아직 없다 —
  **동구 사례가 하나 더 생기면 `area/daejeon-dong-gu.html` 이 생기므로** sitemap·`index.html`/`leak.html` 지역 문구를 그때 같이 맞춘다.
- 기존 93건은 한 글자도 바꾸지 않았다(origin/main `4fdd80c`). 다시 고정한 핀 목록은 `docs/recent-cases-20261127.md`.

### 2026-11-25 최근 사례 글 5편 보강 (`claude/case-enrich-20261125`, 로컬 커밋)

대표 요청("최근 5가지 사례 글을 더 보강… 네이버 api 를 사용해서")으로 공개된 최근 5편(11/18 하이츠빌·11/17 새여울·11/16 삼호 앞베란다·11/14 열매마을 욕조 자리·
11/13 태산그린)의 **글만** 보강했다 — 범위·검색어·근거·핀 목록은 `docs/case-enrich-20261125.md`. 새 사례·새 사진 없음, 제목·slug·날짜·장소·사진 순서·상담 안내 그대로.

- **기존 글을 고친 첫 보강이다.** 그동안의 '기존 n건은 한 글자도 바꾸지 않았다' 핀들을 이 5편의 새 글로 다시 계산했다. 고치기 전에 '이 5편만 옛 객체로 되돌리면
  옛 고정값이 나온다'를 검사마다 확인했다(다른 88건·insights 밖 데이터·사진 지문은 그대로).
- 글 구조: 사진 칸은 그대로 두고 설명만 늘렸고, 마지막 칸('확인한 범위와 상담 안내') **바로 앞에 사진 없는 `{h, p}` 칸 하나** — 'N. 알아 두면 좋은 점 — …'.
  첫 문장이 "아래는 이 현장에서 확인한 내용이 아니라, … 일반적으로 정리한 것입니다."로 시작한다(`recent-cases-20261117`·`1118-taesan`·`1121` 이 지킨다).
  현장 사실(원인·시험 결과·시간·자재·금액)을 이 칸에 섞지 마라. 일반 안내에도 가격·기간 숫자, 보장·최상급 표현은 쓰지 않는다.
- 고친 글에는 `updated`(2026-11-25)를 넣는다 — 글 머리 '수정 …', JSON-LD `dateModified`, 그리고 **sitemap 의 그 글·`blog.html`·`leak.html`·구별 쪽 `lastmod` 가 그날로 간다**
  (`ensure-weekly-leak-cases`·`ensure-area-pages`). 그래서 여러 검사의 blog/leak `lastmod` 기대값이 2026-11-25 로 바뀌었다. 다음 사례가 11/25 보다 앞 날짜면 이 값은 그대로다.
- 소개문을 고치면 `leak.html` 누수 카드의 `<p>`(소개문을 손으로 옮긴 것)도 같이 고친다 — 이번에 3장. 목록 검색 글(`data-search`)도 소개문·요약 카드에서 나오므로
  e2e 가 쓰는 검색어의 결과가 달라지지 않는지 본다(이번에는 16개 모두 같음).
- 네이버 API HUB 검색어 비교값·윗자리 글은 주제를 보는 데만 썼다. 남의 글 제목·문장·업체 이름은 글에도 저장소에도 넣지 않는다.

### 2026-11-25 후기 정리·문의 출처·대전 구별 현장 기록 (`claude/reviews-stats-area-20261125`, 로컬 후보)

- **M1 후기**(`docs/reviews-20261125.md`): `new-review.mjs` 가 표시 이름을 성+○○ 로 가리고(`--service leak|interior` 필수), `ensure-review-intake` 가
  가리지 않은 이름·escape 없는 `renderReviews`·접수함으로 새는 후기를 막는다. 후기(`type:'후기'`)는 **메일로만** 간다 — `js/lead-transport.js`
  `inboxAccepts`(접수함 서버는 그대로, 재배포 없음). `leak.html` 에 누수 후기 칸(`#leakReviews`, `<!-- leak-reviews:start/end -->` 사이는
  `prerender-posts.py` 생성물, 0건이면 hidden) — CI 생성물 비교에 `leak.html` 을 더했다. 실제 후기는 여전히 0건이다.
- **M2 문의 출처(계정 없이)**: 인테리어 폼(`js/inquiry.js`)도 누수·파일럿 폼처럼 `captureLeadMetadata(location, 'index-inquiry-submit')` 로
  유입 페이지·신청 단추·`utm_source/medium/campaign` 을 싣는다(`index.html` 이 `js/revenue-conversion.js` 를 먼저 읽는다). 메일 본문·접수함 `utm` 열로
  채널별 문의 수를 센다. 대표용 링크 안내 `docs/운영/문의-출처-링크.md`(당근·네이버 블로그·카카오 채널 × 인테리어·누수), 처리방침
  `#privacy-lead-source`. **GA4 등 계정형 도구는 넣지 않았다** — 새 검사 `ensure-lead-attribution` 이 배선·안내 링크(정본 코드로 실제 기록되는지)·
  추적 도구 유입을 본다. 화면 확인은 `tests/inquiry-receipt.e2e.cjs` 새 시험(이 PC 에는 playwright 가 없어 CI 에서만 돈다).
- **M3 대전 구별 현장 기록**(`docs/area-pages-20261125.md`): `area/daejeon-{jung,seo,yuseong,daedeok}-gu.html`(사례 5·9·5·8건) — `prerender-posts.py`
  생성물, 정본은 옆 파일 `scripts/post-areas.json`(28건, 글에 '○구' 또는 그 구의 동이 글자로 있는 사례만 — 짐작 금지, insights 는 그대로라 해시 고정 변화 없음).
  사례 3건 이상인 구만 쪽을 만든다(동구 1건은 쪽 없음). 블로그 목록·글 27편('모아 보기')·`index.html`/`leak.html` 지역 문구에서 링크, sitemap(lastmod = 그 구 사례 최신일, 손으로),
  `PUBLIC_TREE_RULES` `area`, 사이트 무결성·아이콘·업체 신원 검사가 `area/` 도 본다. 새 검사 `ensure-area-pages`. **구가 글에 없는 대전 사례 32건은 대표 확인 목록**(그 문서).
  새 사례 글에 '대전 ○구' 를 적으면 `post-areas.json` 에도 넣어야 검사가 통과한다.
- **검토 반영(같은 날)**: 인테리어 폼은 처음 들어온 주소의 출처를 스크립트가 읽히는 순간 잡아 둔 사본으로 보내고, `main.js` 는 주소를 다시 쓸 때
  (`currentPageUrl` — 시안 창 닫기·`MANMUL_HASH.build`) `?검색어` 를 지키며 가이드 상담 링크에 utm_* 를 잇는다(`tests/lead-source-persist.test.cjs`).
  후기 기본 날짜는 한국 시각, 처리방침 시행일 2026-11-25, 구별 쪽 동 줄은 '글에 동 이름이 적힌 기록' 만 센다.
  고친 js/css 의 캐시 표시는 `20261125-reviews1`(글·구별 쪽의 site-polish 는 생성기 `V_POLISH`) — 고정값 옮긴 곳은 `docs/reviews-20261125.md` '검토 반영'.

### 2026-11-21 대전 유성구 관평동 하이츠빌아파트 확장부 난방 배관·미장(11/18, 진행 중) 사례 1건 공개 후보

`claude/case-heightsville-extension-floor-heating-screed-20261118`는 대표가 검토한 비공개 초안을 `published:true`로 더한다 —
`heightsville-extension-floor-heating-screed-20261118`(사진 9장, 인테리어·`바닥·미장`). 대표가 11/21 단지가 관평동이라고 확인해 장소 표기만
'대전 유성구 관평동 하이츠빌아파트'로 고쳤고 나머지 문구는 초안 그대로다. **병합하면 바로 공개된다** — 대표 확인 대기 8개는 PR 설명과 `docs/recent-cases-20261121.md`.

- 가장 새 글이라 맨 앞에 들어가 **대표 사례(FEATURED)가 11/17 새여울에서 이 글로 바뀐다**(인테리어 칸). 인테리어라 누수 카드·색인 없음.
- **blog/leak `lastmod` 가 처음으로 갈라졌다** — blog 2026-11-18(최신 공개 글), leak 2026-11-17(누수 페이지 최신 사례 카드, `ensure-weekly-leak-cases` 규칙 그대로).
  기존 검사의 `['blog.html','leak.html']` 같은 값 기대를 각각 따로 보게 고쳤다. 다음 누수 사례가 더 새것이면 둘이 다시 같아진다.
- 진행 중 사례다(남은 작업은 다음 방문 때). 완공처럼 쓰지 않는다 — 새 검사 `recent-cases-20261121` 이 막는다. 공개 위치는 동네+단지명까지.
- 기존 92건은 한 글자도 바꾸지 않았다(origin/main `520dc41`). 다시 고정한 핀 목록은 `docs/recent-cases-20261121.md`.

### 2026-11-19 정리 — A/S 상담 유형·내부 화면 비공개·포털 설정 저장소 고정·문의 접수함 켜기

`claude/tidy-20261119` (대표 정리 목록 12·17·28·32·33번 중 만물웹 몫).

- **A/S·하자 상담 유형(현장웹과 공통 약속 — 바꾸지 말 것)**: `index.html` 상담 폼 '공간 유형'에 `<option value="A/S">A/S·하자 (시공했던 집)</option>`.
  값에는 '·' 를 넣지 않는다 — 현장웹 `webWorkClassify` 가 메일 '공간' 줄을 '·' 로 나눠 첫 칸 `A/S`(별칭 AS·하자·하자보수)를 service `as`(표시 'A/S·하자')로 읽는다.
  누수처럼 연락처 지름길(`#asShortcut`, '만물인테리어에서 시공한 집…평수·공사 범위를 건너뛰셔도 됩니다')과 요청 내용 안내('어느 아파트(단지)·동네인지,
  언제 시공한 곳인지, 어떤 증상인지' — 지름길이 1단계 지역 칸을 건너뛰고, 현장웹 A/S 접수는 단지명으로 현장 짝을 찾는다)를 준다. 예상견적(`manmul:estimate`)이
  유형을 바꿔도 안내가 따라 바뀐다(`prefillFromEstimate` → `syncTypeGuides`). 전송 코드는 그대로(제목에 유형이 이미 붙는다).
  `ensure-lead-route-parity` ⑥이 폼 유형 값 = **로컬 약속 목록**·공간 줄 첫 칸을 지킨다 — 현장웹 코드는 읽지 않으므로 병합 순서는 못 잡는다.
  **현장웹 v613(정리 묶음 — A/S 분류, 판 이름 hyeonjang-v613-tidy) 라이브 배포 뒤에 병합한다**(병합 전 https://01023978629.github.io/hyeonjang/ 에서 A/S 분류가 보이는지 PR 체크리스트에 남긴다) —
  먼저 나가면 A/S 메일이 현장웹에서 '모르는 유형'으로 거부된다.
- **admin.html·case-new.html 을 Pages 공개 산출물에서 뺐다**(로그인 없이 공개 주소에서 열리던 내부 화면). `scripts/pages-artifact-policy.mjs` 의 `LOCAL_ONLY_*`
  (페이지 2·js 4·css 2). 파일은 저장소에 남고 로컬에서 연다(README '로컬 전용 화면'). robots 의 두 줄과 `js/main.js` 미리보기 배너의 admin 링크를 뗐다.
  `ensure-admin-content-editor`·`ensure-case-new`·`ensure-pages-artifact` 가 '공개 허용목록·산출물에 없음'을 지킨다. `lead-inbox.html`·`office-*` 는 그대로 공개.
- **포털 설정 저장소 고정**: `office-portal-api.json` 을 라이브 값 그대로 두고 배포 중 주입 단계를 뺐다(저장소 = 라이브).
  `ensure-office-portal` 이 주입 재등장(주석 밖 워크플로에 설정 스크립트·파일 이름이 나오면 실패)을 막는다.
  `tests/office-portal-rbac.e2e.cjs` 의 '꺼진 설정' 검사는 저장소 파일 대신 꺼짐 설정을 직접 route 한다.
  포털 **서버 소스**는 보안 검토가 끝날 때까지 이 공개 저장소에 올리지 않는다(정본은 대표 PC 의 외부 작업본). 현장웹 `apps-script-office-portal/` 은 옛 판이다.
- **PR 검사**: `deploy-pages.yml` 이 main 으로 가는 PR 에서도 `verify` job(전체 검사·산출물 빌드·화면 검사)을 돈다. `deploy` job(Pages 공개)은
  main push·main 수동 실행에서만, `github-pages` 환경과 쓰기 권한도 그 job 에만 있다. 예전에는 e2e 가 병합 뒤 main 에서 처음 돌았다.
- **문의 접수함 켬**(PR #238): `data/config.json` `inbox` 에 대표가 배포한 주소가 들어가 있다. 메일(Web3Forms)과 접수함은 둘 다 나간다(기존 `deliver`).
  편집기 입구 `leadInboxSetup()`(웹 action 아님)과 접수함 service `A/S·하자` 를 더했다. 대표 안내 `docs/운영/문의접수함-켜기.md`,
  현장웹이 부를 API 는 `apps-script-lead-inbox/README.md` '현장웹(hyeonjang)에서 부를 때'.
  로그인 실패 잠금은 전역 키 하나(`lead-login:fail`)다 — 막혀도 손님 접수·메일은 무관하므로 우선 이대로 켰다(바꿀 때는 서버 코드부터).
  서버가 스크립트 속성을 쓰지 않는 규칙(`ensure-lead-inbox`) 때문에 비밀값 자동 생성은 넣지 않았다. 관리 비밀번호는 8~64자.
- 관리사무소 PIN 접수(`office-request.*`)는 주소를 `office-api.json` 하나에서만 읽는다(`js/office-request-api.js` `CONFIG_PATH`). 새 접수 서버 배포 뒤 메인 세션이 그 파일만 바꾼다.

### 2026-11-18 청주 용암동 태산그린아파트 옥상 배수구 2곳·앞베란다 우수관 하부(11/13) 사례 1건 공개 후보

`claude/case-taesan-roof-drain-balcony-20261113`는 대표 요청("현장 웹에 프로젝트 및 사진 정리하고 만물 웹에 사례도 추가해줘")으로 사례 1건을
`published:true`로 더한다 — `taesan-roof-drain-balcony-rain-pipe-20261113`(사진 9장, 누수). **병합하면 바로 공개된다** — 대표 확인 대기 항목은
PR 설명과 `docs/recent-cases-20261118-taesan.md`.

- 날짜 자리(11/14 열매마을 뒤·11/12 문창동 앞)라 FEATURED·blog/leak `lastmod`(2026-11-17)는 그대로다. 누수 카드는 11/16 삼호 카드 뒤(카드 수 45→46).
- **`data/leak-case-index.json` 예산을 10KB → 16KB 로 올렸다**(52건·10,261바이트). 키·형식은 그대로. 다음에 넘으면 그때 항목 축소를 정한다.
- 대전 밖(충북 청주시) 아파트 사례다. 단지명까지만 쓰고 동 번호·라인·호수·관리사무소(발주처)·금액은 쓰지 않는다 — 새 검사 `recent-cases-20261118-taesan` 이 막는다.
- 기존 `taesan-rain-pipe-replacement`·`taesan-lexan-frame` 은 '대전 태산그린아파트'로 적혀 있다(청주로 보임 — 대표 확인 대기, 이 PR 에서는 손대지 않음).
- 기존 91건은 한 글자도 바꾸지 않았다(origin/main `e3e888f`). 다시 고정한 핀 목록은 `docs/recent-cases-20261118-taesan.md`.

### 2026-11-18 충남 공주 공장 컨테이너 옆 판넬 지붕·벽체(11/9) 사례 1건 공개 후보

`claude/case-gongju-factory-container-panel-roof-wall-20261109`는 대표 요청("만물웹에 사례 작성해줘" → 비공개 초안 → "올려줘")으로 사례 1건을
`published:true`로 더한다 — `gongju-factory-container-panel-roof-wall-20261109`(사진 8장, 인테리어·새 분류 `판넬·조립식`).
**병합하면 바로 공개된다** — 대표 확인 대기 항목은 PR 설명과 `docs/recent-cases-20261118.md`.

- 대전 밖(충남 공주시) 판넬·조립식 사례다. 위치는 시까지만 쓰고 공장(발주처) 이름·주소·금액은 쓰지 않는다 — 새 검사 `recent-cases-20261118` 이
  다른 지명·시 아래 단위·발주처 표기를 막는다.
- 날짜 자리(11/10 사례 뒤·11/6 앞)라 FEATURED·blog/leak `lastmod`(2026-11-17)·`leak.html` 카드 수(45)는 그대로다. 인테리어라 누수 카드·색인 없음.
- `recent-cases-20261112` 의 '세 글 연속' 조건을, 날짜상 그 사이에 들어가는 이 글만 낄 수 있게 고쳤다(`LATER`). 다음에 11/7~11/9 글을 더하면 거기에 더한다.
- 기존 90건은 한 글자도 바꾸지 않았다(origin/main `66ae5bd` 해시 그대로, 새 검사가 고정). 다시 고정한 핀 목록은 `docs/recent-cases-20261118.md`.

### 2026-11-17 새여울아파트 양변기 배관 삽입(11/17)·삼호아파트 앞베란다 우수관 방수(11/16)·열매마을 욕조 자리 방수·바닥 미장(11/14, 진행 중)·목양마을아파트 세면대 배관(11/10) 사례 4건 공개

`claude/cases-saeyeoul-samho-yeolmae-mokyang-20261117`는 대표 요청("사례 만물웹 만들어줘" → 초안 수정 요청 → "올려줘")으로 사례 4건을
`published:true`로 더한다 — `saeyeoul-toilet-drain-pipe-insert-20261117`(사진 4장, 누수), `samho-front-balcony-rain-pipe-waterproof-20261116`(5장, 누수),
`yeolmae-bathtub-area-waterproof-floor-screed-20261114`(4장, 인테리어·진행 중), `mokyang-washbasin-drain-pipe-20261110`(5장, 누수).
대표 승인("바로공개", 2026-11-17)으로 PR #234 를 병합했다. 범위·제외 사진·확인 사항은 `docs/recent-cases-20261117.md`.

- 세 글(11/17·11/16·11/14)이 맨 앞에 들어가 **대표 사례(FEATURED)가 11/17 새여울로 바뀐다**. 목양(11/10)은 날짜 자리 — 11/12 사례 뒤, 같은 날 먼저
  공개한 삼호·유원 묶음 바로 앞(그 묶음을 고정한 `recent-cases-20261112` 가 갈라지지 않게). `leak.html` 카드 수 핀 42→45, blog/leak `lastmod` 2026-11-17.
  기존 86건은 한 글자도 바꾸지 않았다(새 검사 `recent-cases-20261117` 이 고정).
- 삼호는 페인트 마감이 따로라 완료로 쓰지 않고, 새여울 배관 삽입 단계는 사진이 없다고 본문에 밝혔다 — 새 검사가 둘 다 지킨다.
- 다시 고정한 핀: `docs/recent-cases-20261117.md` 목록. 다음에 실제 사례를 더할 때도 이 목록을 같이 챙겨라.
- ⚠ `data/leak-case-index.json` 이 10KB 예산까지 약 200바이트 남았다(51건·10,041바이트). 다음 누수 사례 1건이면 `ensure-leak-case-index` 가 막을 수
  있다 — 그때 색인 항목 축소나 예산을 같이 정한다.
- 병합 뒤 첫 배포(run 44069722749)가 마지막 단계에서 멈췄다 — `ubuntu-latest` 가 26.04 로 바뀌어 index.html 1280px '상담' 버튼이 41px 로 그려졌다
  (44px 검사). `deploy-pages.yml` 을 `runs-on: ubuntu-24.04` 로 고정했다(hyeonjang PR #218 과 같은 조치). 26.04 로 올리려면 그 버튼 최소 너비부터 고친다.

### 2026-11-13 문창동 난방 분배기·밸브(11/12)·교촌동 미메이드아파트 온수 배관(11/12)·탄방동 바닥 미장(11/12, 진행 중) 사례 3건 공개

`claude/cases-munchang-mimade-tanbang-20261113`는 대표 요청("이번주에 사례 올리지 않은 것은 만물 웹과 당근 네이버지도 카카오지도에 올려줘")으로
사례 3건을 `published:true`로 더한다 — `munchang-heating-manifold-valve-replacement-20261112`(사진 6장, 누수),
`gyochon-mimade-boiler-hot-water-pipe-repair-20261112`(3장, 누수), `tanbang-house-floor-screed-20261112`(8장, 인테리어·진행 중).
범위·제외 사진·확인 사항은 `docs/recent-cases-20261113.md`.

- 세 글이 맨 앞에 들어가 **대표 사례(FEATURED)가 11/12 문창동으로 바뀐다**. `leak.html` #cases 맨 앞 카드는 누수 2건만(카드 수 핀 40→42),
  blog/leak `lastmod` 2026-11-12. 기존 83건은 한 글자도 바꾸지 않았다(새 검사 `recent-cases-20261113` 이 고정).
- 탄방동은 **공사 중 사례**다(도배·마루 전). 완공처럼 쓰지 않는다 — 새 검사가 '완공·시공 완료' 같은 표현을 막는다. 도배·마루가 끝나면 같은 글을
  고치지 말고 완료 사례를 따로 더하는 편이 기존 글 고정 검사와 맞는다.
- 다시 고정한 핀: `docs/recent-cases-20261113.md` 끝 목록. 다음에 실제 사례를 더할 때도 이 목록을 같이 챙겨라.
- 문창동 원본 사진 속 보일러 A/S 스티커(다른 업체 전화번호)·제조사 모델명, 서비스점 접수 화면 정보는 공개 글·사진에 넣지 않는다.

### 2026-11-12 삼호아파트·유원아파트 베란다 우수관 하부(11/10)·열매마을 우수관 박스(11/6) 사례 3건 공개

`claude/cases-yeolmae-samho-yuwon-20261112`는 대표 요청("만물 웹에는 최신 사례 올려줘")으로 사례 3건을 `published:true`로 더한다 —
`samho-balcony-rain-pipe-base-replacement-20261110`(사진 7장), `yuwon-balcony-rain-pipe-base-drain-20261110`(9장),
`yeolmae-rain-pipe-box-replacement-20261106`(8장). 범위·제외 사진·확인 사항은 `docs/recent-cases-20261112.md`.

- 세 글이 11/3 선비마을보다 새것이라 site.json 맨 앞(날짜 순)에 들어가고 **대표 사례(FEATURED)가 11/10 삼호로 바뀐다**.
  `leak.html` #cases 맨 앞 카드 3장(카드 수 핀 37→40), blog/leak `lastmod` 2026-11-10. 기존 80건은 한 글자도 바꾸지 않았다(`4a50d2f` 해시 그대로).
- 기존 검사 12곳의 핀을 다시 고정했다(날짜 주석) — 맨 앞 글·FEATURED·첫 누수 카드·`lastmod`·'삼호아파트' 검색 건수를 가정한 검사 포함.
  다음에 실제 사례를 더할 때도 이 목록(`docs/recent-cases-20261112.md` 끝)을 같이 챙겨라.
- `data/leak-case-index.json` 은 이제 한 줄 JSON 이다 — 들여쓰기본이 10KB 예산(`ensure-leak-case-index`)을 넘었다. 키·순서·내용은 그대로.
- 같은 날 목양마을 '세면대 배관' 사진은 작업 전후가 분명하지 않아 넣지 않았다(대표 설명 대기).

### 2026-11-04 목화아파트·둔산동 데크·아이파크시티 사례 3건 공개 후보

`claude/cases-ipark-mokhwa-deck-20261104`는 PR #227(11/3 선비마을) 위에 쌓은 브랜치로, 사례 3건을 `published:true`로 더한다 —
`mokhwa-toilet-reset-ceiling-drain-pipe-20261026`(사진 12장), `dunsan-shop-front-deck-board-repair-20261021`(10장),
`sangdae-ipark-bathroom-waterproof-coating-20260830`(8장). **병합하면 바로 공개된다** — 대표 확인 사항은 PR 설명과
`docs/recent-cases-20261104.md`에 있다. #227을 먼저 병합해야 이 PR에 이 커밋만 남는다.

- 세 글은 site.json의 날짜 자리에 넣었다(생성기는 날짜 내림차순·같은 날짜는 원래 순서). 모두 11/3보다 오래돼 FEATURED는 그대로다.
- 데크 보수는 `데크·목공 보수`/`interior`다. `ensure-public-leak-case-parity`가 누수 분야 글만 `leak.html` 카드로 허용하므로
  누수 랜딩 카드는 목화·아이파크 2장만 더했다(카드 수 핀 35→37). 인테리어 사례를 더할 때 누수 카드를 만들지 마라.
- 기존 77건은 한 글자도 바꾸지 않았다(`b6a32c3` insights 해시 그대로). 개별 검사 9곳의 핀을 다시 고정했고(날짜 주석),
  `recent-cases-20261103`의 고정 대상도 이제 '이 글 빼고 전부'(79건)다. 기존 77건 전체는 `recent-cases-20261104`가 고정한다.
- 사진 폴더 이름(아이파크 '저수조')·폴더에 붙은 도로명·번지·상호·발주처는 공개 글에 넣지 않는다 — 검사가 금지 표현과
  도로명 주소 패턴으로 막는다.

### 2026-11-03 선비마을 1단지 외벽(옹벽) 미장 보수 사례 1건 공개 후보

`claude/seonbi-wall-plaster-20261103`은 11월 3일 작업 사례 1건(`seonbi-1danji-retaining-wall-plaster-repair-20261103`,
사진 9장)을 `published:true`로 더한다. **병합하면 바로 공개된다** — 대표 확인 사항은 PR 설명과 `docs/recent-cases-20261103.md`에 있다.

- 분류 `방수·설비`/`leak`. 가장 최근 실제 사례라 `blog.html` 대표 사례 칸과 `leak.html` #cases 첫 카드로 간다(카드 수 핀 34→35,
  `quote-contract-guide` FEATURED 교체). 기존 76건은 한 글자도 바꾸지 않았고(origin/main `2e0c484` 해시 그대로) 생성기가
  바꾼 것은 관련 글 카드뿐이다.
- 기존 개별 검사 8개의 '나머지 n건' 핀을 다시 고정했다(날짜 주석). 기존 76건 전체는 새 검사 `recent-cases-20261103`이 따로 고정한다.
- 금액·견적번호·발주처·작업자·원인·성능 주장은 공개 글에 넣지 않는다 — 검사가 금지 표현으로 막는다.
- 다음에 실제 사례를 더할 때도 이 8개 핀·카드 수·FEATURED 를 같이 챙겨야 한다.

### 2026-10-31 10월 사례 10건과 정보글 '11월 동파 예방' 공개

PR #225(`claude/october-cases-20261031`)가 10월 현장 사진 사례 10건을 공개했다(`date` = 사진으로 확인한 작업일,
범위·검증은 `docs/recent-cases-20261031.md`). 이어서 `claude/info-winter-freeze-20261028`(PR #224)을 그 main 위에
다시 맞춰 정보글 1건(`winter-pipe-freeze-prevention-november`)을 `published:true`로 더했다 — 대표 공개 승인 2026-10-31.
새 사진은 없고 이미 공개된 선비마을·평화로운아파트 사진 4장만 다시 참조한다.

- 분류가 `방수·설비`라 누수 분야(목록 '누수·배관' 칸, 누수 상담 버튼, `leak-case-index`)로 간다.
  기존 정보글 `rainy-season-waterproof-check`와 같은 형식이다.
- 누수 분야의 최근 3건은 `ensure-public-leak-case-parity`가 `leak.html` #cases 카드를 요구한다. 이 글은 10/29 사례
  3건 다음 자리라 요구 대상은 아니지만, 계절 안내로 찾을 수 있게 카드를 날짜 자리에 둔다. 그 칸 제목은 '실제 현장 기록'이라
  카드 라벨을 "실제 보온 작업 사진 · 동파 예방 안내", 링크 문구를 "동파 점검 순서 보기"로 해 안내 글임을 밝혔다
  (`bathroom-waterproof-signs` 카드와 같은 방식). 카드 수 핀 33→34.
- 기존 75건은 한 글자도 바꾸지 않았다(origin/main 1f1dfe2 해시 그대로). '나머지 n건' 해시를 고정한 검사들은
  개수·해시를 다시 고정했다. 기존 75건 전체는 `winter-freeze-guide-20261028`이, 10월 사례 밖 66건은
  `recent-cases-20261031`이 따로 고정한다.
- `quote-contract-guide`의 'order' 규칙은 "site.json 맨 앞 글 = 대표 사례"였는데, 맨 앞이 사례 요약 없는
  정보글이면 대표 사례 칸에 갈 수 없어 깨진다. "맨 앞 실제 사례(caseSummary 있음) = 대표 사례"로 바꿨다
  (`prerender-posts.py`의 대표 사례 규칙과 같다). 변이 2종 추가.
- 다음에 누수 분야 정보글을 더할 때도 랜딩 카드와 이 핀들을 같이 챙겨야 한다.

### 2026-09-09 방수 사례 현장명 정정

대표가 `buyeo-buyeong-balcony-waterproofing` 사례의 실제 현장명을
**논산 강산부영아파트**로 정정했다. 이후 공개 제목·본문·사진 설명·지도 검색명은
이 이름을 사용한다. 아래 9월 8일의 부여 표기는 당시 기록이며 현재 현장명이 아니다.
기존 링크 보호를 위해 slug와 사진 파일명은 유지한다. 실제 사진·시공 단계와
현장 앱 원본 자료는 이 정정 작업으로 변경하지 않는다.

### 2026-09-08 주간 실제 사례 추가

`codex/weekly-cases-20260908`은 부여 부영아파트 베란다 방수 1건을 추가한다.
초기 상태 → 1차 몰탈 후 → 2차 도막 도포 단계의 실제 사진 6장을 사용한다.
승인된 일반 번호판 가림 외 시공 모습을 바꾸지 않고, 공개 이미지의 EXIF를 제거했다.
최종 마감·담수시험·누수 원인 확정은 확인된 사실이 아니므로 완료로 쓰지 않는다.
기존 37개 원고 정본과 현장 앱 자료는 보존한다. 범위·검증은
`docs/buyeo-balcony-case-20260908.md` 참고. 이 기록 자체는 배포 성공을 뜻하지 않는다.

### 2026-09-08 마스터 비밀번호 확장 후보

`codex/portal-master-password-20260908`은 직원 숫자 6자리 로그인은 유지하고
system_admin에 공백 없는 8~64자 ASCII 비밀번호를 추가한다. 로그인 전 역할은
추정하지 않고 실제 역할 판정은 포털 서버에 맡긴다. 비밀번호 원문 trim·저장·로그 금지.
계정·권한·현장 자료 변경이 아닌 로컬 후보다. 독립 포털 Apps Script 백엔드 선행 배포,
Pages 배포, 소유자 인증 후 계정 발급은 각각 별도로 확인한다.
기존 직원 포털 연결 6개 파일은 자동 보안 검토의 구체적 승인 대기 상태이며,
이 브랜치의 추가 로그인 변경까지 공개 배포 승인된 것으로 간주하지 않는다.

### 2026-09-08 직원 포털 연결 후보

`codex/office-mobile-bridge-20260908`은 서버가 확인한 단지 코드와 직원 권한으로
시설접수 링크를 연결한다. `portalMe` 성공 전에는 href가 없으며, 로그아웃·만료·
권한 거부 후 링크와 단지명을 제거한다. 별도 PIN 인증·대표 수락·현장 오더 흐름을
안내하고 이메일 포털 작업지시와 자동 합치기/자동 로그인은 하지 않는다.
실제 서버·계정·접수는 변경하지 않았다. 신규 공개 배포는 별도 승인 전이다.
검증 근거와 운영 확인 경계는 `docs/office-intake-link-20260908.md` 참고.

### 2026-09-07 로컬 사례 원고 후보

`codex/blog-story-rewrite-20260907`은 사례 25건을 짧은 문단·공정별 사진 설명으로 정리한다.
일반 안내 12건의 정본은 보존한다. 정본 `data/site.json`에서 `prerender-posts.py`로 생성하며,
빈 줄은 별도 문단, 단일 줄바꿈은 `<br>`로 이스케이프 출력한다. `blog.html?post=`도 본문 사진을 유지한다.
원고 변경 때는 누수 페이지 사례 카드·sitemap과 `tests/case-story.e2e.cjs`도 확인한다.
로컬 후보이며 공개 배포 완료를 뜻하지 않는다. 검증·사실성 기준은 `docs/case-blog-rewrite-20260907.md` 참고.

만물인테리어(대전, 1인 시공업체)의 두 덩어리가 산다:

1. **공개 홈페이지** (루트) — GitHub Pages. **main 병합 = 즉시 공개 배포.**
   `_site` 허용목록만 공개로 서빙하지만 **어떤 저장소 파일에도 비밀값을 넣으면 안 된다.**
2. **`apps-script-contract/`** — 전자계약 Google Apps Script 서버의 **소스**.
   여기 커밋해도 배포되지 않는다 — 사장님이 자기 구글 계정에 붙여넣어 배포한다
   (`SETUP.md` 절차). 운영 배포·health·selfTest 는 2026-08-10 완료했지만,
   저장소 커밋이 자동으로 운영 서버에 반영되는 구조는 아니다.

현장 앱은 자매 저장소 `01023978629/hyeonjang`. **사진 중계 서버 소스도
저쪽(`hyeonjang/apps-script/`)이다 — 여기 것과 혼동 금지.**

> **인수인계서는 저장소 밖(2026-11-25)**: 예전 `integrations/인수인계서.md`(협력사 이름·사업자번호·업체별 금액 포함)는 공개 저장소에서 빼고 대표 PC 에만 비공개로 둔다 — 다시 넣지 마라(`ensure-conversion-basics` 가 막는다).
> 같은 이유로 `integrations/사장님-인계서.md`·`docs/운영/대표님-5분-답변지.md`(거래처 이름·거래 금액)도 뺐다. 공개 저장소에는 협력사·거래처 이름, 거래별 금액, 동·호수, 고객 정보를 두지 않는다 —
> 검사가 그런 낱말을 알아야 하면 글자 대신 sha256 으로 대조한다(`scripts/lib/hidden-terms.cjs`, 낱말 목록은 대표 PC 비공개 인수인계서).

## 🔴 절대 금지

1. **비밀값을 어디에도 넣지 마라.** `ADMIN_TOKEN`·`PEPPER`·API 키·고객 전화번호
   원문은 Script Properties 에만 산다. 공개 파일에 민감정보를 포함하지 않는다.
   단, `data/config.json`의 `forms.accessKey`는 Web3Forms가 정적 웹 클라이언트에
   공개하도록 설계한 **public form identifier**이며 비밀 API 키가 아니다
   (`https://docs.web3forms.com/getting-started/faq`). 이 예외를 다른 키·토큰에
   확대하지 말고, 기존 값은 채팅·로그·테스트 fixture에 복사하거나 출력하지 않는다.
2. **고객 서명 토큰은 해시만 저장.** 원문 저장 코드를 만들지 마라.
3. **고객 경로에 계약 ID 를 받는 코드를 만들지 마라.** 토큰만 받는다 —
   ID 추측으로 남의 계약이 열리면 끝이다.
4. **Solapi 실발송은 계속 OFF.** `ALIMTALK_LIVE` 를 켜는 코드·문서를 쓰지 마라.
   selfTest 는 그것이 켜져 있으면 일부러 실패한다.
5. **`contract-backend/` 를 지우지 마라** (은퇴한 Fly 서버 — 이전 참고용 보관).
   되살리지도 마라.
6. **요금을 "무료"라고 단정하는 문구를 쓰지 마라.** 조건형만:
   "결제계정이 없을 때만 무료". (hyeonjang `cost-honesty.check.js` 와 같은 규칙)
7. main 직접 push 금지 — 브랜치 → PR → 검증 → 병합(대표 승인).
8. 검증하지 않은 것을 완료라고 보고하지 마라.

## ✅ 검증 절차

> 2026-10-23 문서·CI 정리: ensure 개수(8→26)·전자계약 검사 수(파일 6·pure 130·wiring 158)·잠금 동작 7개(`payment.update` 제거)·README `admin.html` 설명(승인/보류/거절은 `lead-inbox.html`)·`deploy-pages.yml` 에 designs 드리프트 검사 단계 추가. 코드에서 센 값만 적었다.

**홈페이지 변경:**
```bash
for f in scripts/ensure-*.mjs; do node "$f" >/dev/null 2>&1 || echo "FAIL $f"; done
# 종료코드로 판정하라 — 일부 스크립트는 통과해도 표를 길게 출력한다
```
**브라우저 e2e 는 실서버와 끊고 쓴다(2026-11-19).** playwright 를 쓰는 `tests/*.cjs` 의 첫 require 는
`require('./helpers/e2e-offline.cjs');` 다. 이 helper 가 모든 브라우저 context 에서 `data/config.json` 의 `inbox`·`n8n`
접수 경로만 끄고(저장소 값은 라이브 접수함이 켜진 운영 값이다) Apps Script·Web3Forms 로 가는 요청과, 시험이 받지 않은
로컬 밖 쓰기 요청(POST 등)을 막는다. 막은 요청이 하나라도 있으면 그 시험 파일은 실패한다. 시험 라우트가 직접
처리하지 않는 요청은 `route.continue()` 가 아니라 `route.fallback()` 으로 넘긴다 — continue 는 helper 를 건너뛴다.
`page.request`·`route.fetch()` 같은 브라우저 밖 요청도 helper 를 거치지 않으므로 쓰지 않는다(로컬 서버 확인은 `node:http`).
접수함을 시험하려면 page 라우트로 가짜 주소(`https://script.google.com/macros/s/fixture-…/exec`)를 켜고 그 주소를 직접 받는다.
`scripts/ensure-e2e-offline.mjs` 가 지키고, 배포 워크플로가 첫 e2e 전에 돌린다. 계기: PR #238 병합 뒤 배포 검사의 e2e 가
라이브 접수함에 시험 행 16개를 남기고 9건이 깨졌다.

**블로그 글은 `posts/*.html` 을 손으로 만들지 마라.** 그건 생성물이다.
정본은 `data/site.json` 의 `insights` 하나뿐이고, 거기에 항목을 넣은 뒤
`python3 scripts/prerender-posts.py` 를 돌리면 `posts/<slug>.html` 과
`blog.html` 목록이 함께 만들어진다. (2026-11-29) `sitemap.xml` 의 글·목록·구별 쪽 줄과 `leak.html` 누수 카드 칸도 같이 맞춰진다 —
사례를 새로 올릴 때는 이것까지 `node scripts/add-case.mjs` 가 한다(맨 위 '사례 올리기(가벼운 방법)').
**생성 전에 반드시 `origin/main` 의 `data/site.json` 을 기준으로 삼아라.** 오래된
로컬 사본으로 생성해 푸시하면 그 사이 main 에 들어간 글 40건의 개정과 `leak.html`
의 기능(카톡 문의 버튼·신청 목적·서비스 디자인)이 통째로 옛날로 돌아간다 —
2026-09-10 에 실제로 일어나 배포 게이트가 3번 연속 떨어졌다(복구 커밋 "복구: 옛 site.json 재생성으로 되돌아간 글·leak.html").
`leak.html` 은 대부분 손으로 고치는 쪽이지만 두 칸은 생성물이다 — 누수 후기 칸(leak-reviews 표시 사이)과 (2026-11-29) `#cases` 카드 칸.
카드 칸은 `scripts/leak-cards.json`(옛 카드 순서·카드 없는 옛 글·글별 칸) + `data/site.json` 으로 그린다: 모든 공개 누수 글에 카드 한 장, 새 글은 날짜 자리.
카드를 손으로 넣지 말고, 카드 수 핀도 없다(`ensure-promo-pages` 는 같은 규칙으로 센다).
목록 검색은 정적 카드의 공개 제목·설명·분류·`caseSummary`만 사용한다.
필터 UI를 바꾸면 `tests/case-finder.e2e.cjs`와 브랜드 화면 검사를 실행한다.
실제 현장 사례는 `scripts/new-case-post.mjs` 에 6항목(동네+단지/증상/탐지 방법/
원인+전유·공용/공사 내용/소요시간)을 줘 **비공개 초안**부터 만든다. 이 도구는
동·호수·고객명·연락처를 거부하고 `published:false` 로 저장한다. 실제 자료 없이
사례를 지어내지 마라.

손으로 `posts/*.html` 을 만들면 **고아 글**이 된다 — 파일은 있는데 목록·홈
어디에도 안 떠서 손님이 볼 방법이 없다. 실제로 2026-08-02 관리사무소 대상
글이 그 상태로 방치됐다(문서에는 "검사가 잡는다"고 적혀 있었지만 그런 검사가
없었다). 지금은 `ensure-site-integrity.mjs` 가 site.json↔posts↔blog.html
세 방향을 대조해 잡는다. 표현 안전수칙: 최상급·보증
과장 금지("최저가"·"100%"·"평생 보증" 금지). 하자보수 기간은 **공종별 법정
기간을 그대로** 써라 — 건산법 시행령 별표4 기준 방수 3년·급배수 등 설비 2년·
실내건축(마감) 1년. 예전 수칙("준공 후 1년까지만")이 법정보다 짧게 적는 원인이
됐다: "방수 2년"이 법령 이름을 달고 사이트 전체에 퍼져 있었다(실제는 3년).
줄여 말한다고 책임이 줄지 않는다 — 계약서로 단축하려면 사유·보증수수료 명시
요건(시행령 제30조②)이 붙고, 못 갖추면 법원은 법정기간을 적용해 왔다.

## 그림·아이콘 (2026-09-19)

**시안 카탈로그 300칸 중 사진 파일로 그려지는 것은 60칸뿐이다.** 나머지 240칸은
`assets/design-sheets/` 스프라이트 시트(한 장에 방 16칸)로 그려지고, 그 칸들의
`photo` 값은 **화면에 나오지 않는다**. `js/main.js` 의 카드 만드는 줄이 `__designSheet`
를 먼저 보기 때문이다(격자·모달·유사 시안 썸네일 세 곳 모두). 사진을 쓰는 것은
`catalogBatch: '2026-07-27-space300'` 60칸이다.

그래서 `scripts/report-photo-duplicates.mjs` 가 말하는 **겹침 59건은 전부 안 보이는 칸이다.**
그 숫자를 근거로 이미지를 사지 마라 — 2026-09-19 에 그 계산으로 19장을 주문했고 4장이 남았다.
`ensure-lookbook-honesty.mjs` 의 `DUP_CEILING = 59` 도 같은 이유로 잘 안 내려간다.
공간별 실제 부족분은 space300 60칸만 세야 나온다.

**아이콘 파일은 `assets/site/` 에 둔다. 루트에 두지 마라.**
`PUBLIC_ROOT_FILES`(scripts/pages-artifact-policy.mjs) 는 이름 고정 목록이라, 거기 없는
루트 파일은 `_site` 에 복사되지 않는데 **`ensure-pages-artifact` 는 그래도 통과한다.**
대표 폰에서 "아이콘이 안 뜨네" 로만 드러난다. `assets/` 아래 png·svg·webp 는 자동으로 나간다.
단 **`.ico` 는 `assets/` 어디에 둬도 빌드가 통째로 실패한다**(허용 확장자에 없다).

**아이콘 SVG 에 `<text>` 를 쓰지 마라.** 한중일 글꼴이 없는 기기에서 네모(두부)가 된다.
글자가 필요하면 큰 크기로 굽고 윤곽을 따 `path` 로 박는다. 로고 글자는 **번체 萬** 이다
(공개 HTML 65장이 전부 그렇다). 예전 파비콘만 간체 万 이었고 그래서 탭과 헤더가 달랐다.
아이콘 바탕은 `--brand`(#b8895a) 가 아니라 `--brand-btn`(#8a6239) 을 쓴다 — 흰 글자 대비가
3.10:1 대 5.40:1 이라 16px 탭에서 갈린다(css/styles.css:11 주석이 그 이유로 이 색을 따로 둔다).

이것들을 `scripts/ensure-brand-icons.mjs` 가 지킨다(변이 11건 검증). 그 전에는 `ensure-*`
어디에도 og:image·파비콘·head 를 보는 곳이 **하나도 없었고**, 실제로 공개 페이지 20장에
탭 아이콘이 아예 없었다(광고로 들어오는 `leak.html` 포함).

**공유 카드 `og-image.png` 은 이름과 1200×630 만 지키면 배선을 고칠 것이 없다.**
치수를 바꾸면 `index.html`·`bathroom-check.html` 의 `og:image:width/height` 를 같이 고쳐라 —
그 숫자를 보는 검사가 없어 조용히 틀린 채 나간다. 그림을 바꿨으면 그 카드를 쓰는 페이지의
`og:image:alt` 도 같이 고친다. **글자가 들어가는 그림은 생성 모델에 맡기지 마라** — HTML 을
헤드리스 크로미움으로 구우면 한글이 또렷하고 다시 만들 수 있다.

**새 헤드리스 크로미움은 창 높이에서 87px 를 떼어 간다**(`--headless=old` 는 제거됐다).
`--window-size=W,H` 로 굽으면 아래 87줄이 투명하게 남는다. `H+87` 로 요청해 잘라내라.
이걸 모르고 구운 아이콘은 아래가 잘린 채로 나오고, 글리프가 가운데 있으면 눈치채기 어렵다.

**`tests/quote-contract-guide.test.cjs` 의 `OLD_COUNT`·`OLD_HASH`** 는 나머지 글(2026-09-19
현재 47편)이 그대로인지 본다. 글을 더하거나 `image`·`imageAlt` 를 정당하게 고쳤으면 둘 다 다시
고정하고 **주석에 무엇이 왜 바뀌었는지** 적어라(그 줄의 기존 주석이 그 관례를 보여 준다).
개수는 `inspect` 와 합성 fixture 두 곳에서 쓰이므로 상수 하나로 둔다 — 숫자를 박으면 한쪽만
고쳐진다. 다시 고정한 뒤에는 변이(기존 글 제목 바꾸기·한 편 빼기)로 여전히 드리프트를 잡는지
확인한다. 이 검사는 CI 에 있어서, 안 고치면 병합 즉시 배포가 멈춘다.

## 업체 정보는 한 곳에서 (2026-09-25)

**정본은 `data/site.json` 의 `company`** (이름·전화 `010-2397-8629`·사업자번호·주소). 페이지마다 손으로 적힌
구조화 데이터·`tel:` 링크·푸터 사업자번호는 전부 이것과 같아야 한다 — `scripts/ensure-business-identity.mjs`
가 루트 HTML + posts/ 전체를 대조한다(변이 7종 검증). 2026-09-25 에 `office.html` 이 전화 `+82-10-…`·주소
`(석교동)` 없음·사업자번호 없음으로 첫 화면과 달랐다. 검색엔진·AI 검색은 이름·전화·주소가 **글자까지 같아야**
하나의 업체로 묶는다 — 표기가 다르면 다른 업체다.

- 구조화 데이터 주소는 `addressRegion` 대전광역시 · `addressLocality` 중구 · `streetAddress` "돌다리로19번길 9, 1층(석교동)".
- 첫 화면 `areaServed` 는 **구 단위**(동구·중구·서구·유성구·대덕구 + 세종·충남). "대전"만 적으면 동네 검색에 안 잡힌다.
- `sameAs` 에는 **실제로 열어 둔 채널만**(지금은 `config.json` kakao 가 ready 라 카카오 채널 하나). 네이버 플레이스·
  구글 비즈니스 프로필 주소가 생기면 여기 더한다 — 자리표시자 주소는 검사가 막는다.
- 글 페이지에는 `BreadcrumbList`(홈 › 현장 기록 › 글)가 붙는다(`prerender-posts.py` 생성). 절대주소만.

## 글을 더할 때 (2026-09-19)

정본은 `data/site.json` 의 `insights` 하나다. **사례는 `node scripts/add-case.mjs` 로 올린다(맨 위 '사례 올리기(가벼운 방법)')** — 아래 표는 그 스크립트가 하는 일이자,
안내 글처럼 손으로 넣을 때 챙길 곳이다(2026-11-29 정리).

| 고칠 곳 | 안 고치면 |
|---|---|
| `python3 scripts/prerender-posts.py` | `posts/*.html`·`blog.html`·`rss.xml`·`data/leak-case-index.json`·누수 카드 칸·`area/`·`sitemap.xml`(글 줄·blog/leak/구별 쪽·홈 `<lastmod>`)·(2026-12-11) `index.html` 의 '최근 현장 기록' 칸·`topic/`(주제별 쪽)·`sitemap.xml` 의 주제별 쪽 줄 이 안 맞는다. CI 첫 단계가 `git diff --exit-code` 로 막는다 |
| `python3 scripts/prerender-designs.py` | 시안의 `tip`·`trendLabel` 을 고쳤다면 `designs/*.html` 8장이 옛 글을 들고 남는다. CI `Verify generated designs are current` 단계(`git diff --exit-code -- designs`, 2026-10-23 추가 — 그 전에는 CI 가 이 생성기를 돌리지 않아 잡지 못했다)가 잡는다 |
| 장부 `tests/fixtures/published-posts.json` 한 줄 | `tests/published-posts.test.cjs` 가 "공개 글인데 장부에 없다" 로 막는다(add-case 가 쓴다 — 고친 글은 `--rehash`) |
| (2026-11-25) 글에 '대전 ○구' 를 적었으면 `scripts/post-areas.json` | `ensure-area-pages` 가 "post-areas.json 에 없다" 로 막는다(add-case 가 글자로 확인되는 구·동만 등록한다) |

**목록 분야 필터(`case_group`)의 규칙은 두 곳에 따로 적혀 있다** — `scripts/prerender-posts.py`
의 `case_group()` 과 `tests/case-finder.e2e.cjs` 의 `caseGroup()`. 검사가 생성기를 독립적으로
검증하려고 일부러 베낀 것이니 **같이 고쳐야 한다**(한쪽만 고치면 그 자리에서 빨간불이 난다).
2026-09-19 에 `'가이드'` 를 더했다 — 공정 설명 글은 '인테리어' 칸(실제로 한 작업의 기록)이
아니라 '정보' 칸에 들어가야 손님이 시공 실적으로 읽지 않는다.

**설명 글에는 `image` 가 없어도 된다**(`cover` 색으로 그려진다 — 이미 2건이 그렇다). 다만
카드가 색 덩어리로만 보이니, 사진이 생기면 `image`·`imageAlt` 를 같이 채워라.

**`office-request.html` 과 지원 파일 6개는 SHA-256 으로 고정돼 있다**
(`tests/fixtures/office-request-commercial-baseline.json`). `<link rel="icon">` 한 줄만 넣어도
`ensure-revenue-operations` 가 막는다. 손대지 마라.

**전자계약 서버 변경:**
```bash
node --test apps-script-contract/test/*.mjs   # 파일 6개(node --test 는 13건으로 센다); pure 130 + wiring 158, 화면 screens.e2e 12건은 Playwright 가 있을 때만(없으면 건너뜀·CI 는 실패)
```
- **`PROTOCOL.md` 가 규약이다. 코드보다 먼저 고쳐라.** 문서와 코드가 어긋나면
  코드가 틀린 것이다.
- 테스트 하네스는 `.gs` 원본을 **복사하지 않고** `node:vm` 으로 그대로 읽는다.
  소스를 테스트용으로 복제하지 마라 — 언젠가 한쪽만 고쳐진다.
- 새 검사는 변이 검증(보호 동작을 되돌려 실패 확인)까지.

## 후기 수집과 누수 요금 범위 (2026-10-23)

**후기는 `review.html` 로 받는다.** 대문 후기 섹션은 `data/site.json` 의 `reviews` 가 비면 숨겨진다(허위 후기
미노출). 2026-10-23 전까지 고객 페이지(`js/mypage.js`)의 "후기 작성" 버튼은 `alert('데모')` 였다 — 후기를 받을
통로 자체가 없었다. 지금 흐름:

1. 손님이 `review.html` 에서 별점·공사 종류·현장(단지명까지)·후기·표시 이름·확인 연락처(선택)를 적고 동의 2종
   (개인정보·공개)을 체크한다 → 상담 폼과 같은 `js/lead-transport.js` 로 `type:'후기'` 메일이 간다(제목
   `[홈페이지 후기]`, 본문은 `buildReviewText`). 보내기 전에 `js/pii-rules.js` 로 동·호수·전화·이메일을 막는다
   ('고객명' 규칙은 "김○○ 고객" 같은 표시 이름을 오탐하므로 제외 — 배포 검사와 같은 4종만 쓴다).
2. 대표가 메일을 확인하고 `node scripts/new-review.mjs --rating 5 --name "홍길동" --service interior --space "유성구 ○○아파트 · 욕실
   리모델링" --text "…"` 로 `reviews` 맨 앞에 옮겨 적는다(2026-11-25부터 이름은 성+○○ 로 가려 넣고, `--service leak|interior` 필수 —
   누수 후기는 `python3 scripts/prerender-posts.py` 로 `leak.html` 후기 칸도 다시 그린다). 이 도구도 같은 규칙으로 거부한다. **넣는 순간 대문에
   공개되므로** 브랜치 → PR → 병합(대표 승인). 확인 연락처는 게시용이 아니다 — 메일에 `(비공개)` 로 찍히고
   `reviews` 에는 넣지 않는다. 받지 않은 후기를 지어내지 마라.
3. `scripts/ensure-review-intake.mjs` 가 폼 요소·동의 2종 required·허니팟·규칙 정본 사용·영구 저장소 미사용·
   처리방침 문단(`#privacy-review-items`)·푸터 링크·mypage 실연결·공개 허용목록·`reviews` 의 개인정보를 본다
   (변이 8건 검증). 화면 동작은 `tests/review-intake.e2e.cjs`(정상 전송·PII 차단·동의 미체크·허니팟·실패 복구),
   본문·제목은 `tests/lead-transport.test.cjs`, 옮겨 적기 도구는 `scripts/new-review.test.mjs`.

- `review.html` 은 `noindex` 라 sitemap 에 넣지 않는다. 새 공개 페이지는 `scripts/pages-artifact-policy.mjs`
  허용목록(`review.html`·`js/review.js`)에 있어야 배포된다 — 빠지면 조용히 404 다.
- 현장 앱(`hyeonjang`) 문자 센터의 리뷰 요청 문자는 `https://01023978629.github.io/manmool/review.html` 주소를 쓴다
  (저쪽 `REVIEW_FALLBACK_URL`·`hjReviewLink()`, 2026-11-25 조사 때 확인). 네이버 플레이스가 생기면 그쪽 후기 링크도 같이 둔다.

**누수 탐지비는 범위만 공개한다(대표 결정 2026-10-23).** 5단계 표(40·57·65·65·83만원)는 `site.json`
`leakPricing` 에 `published:true` 로 확정돼 있지만, 대문은 인테리어 전용이라 `data-surface="leak-only"` 로 닫혀
있고 `leak.html` 에는 표가 없어 공개 화면 어디에도 금액이 없었다(숨고는 '대전 누수탐지' 페이지에서 평균
30만원·15~80만원을 공개해 손님이 그 앵커를 들고 온다). 이제 `leak.html` 첫 화면 `#leakFeeRange`·FAQ·구조화
데이터 `AggregateOffer` 세 곳에 **최소~최대(40만~83만원, 부가세 별도)** 만 적는다. 숫자는 손으로 적혀 있어
`ensure-leak-pricing.mjs` 가 `site.json` 단계 최소·최대와 대조하고, 중간 단계 금액(57·65만원)이나 단계별 표
컴포넌트가 `leak.html` 에 나오면 막는다(변이 6건 검증, 화면은 `tests/leak-fee-range.e2e.cjs`). 요금을 바꾸면
정본과 `leak.html` 두 곳을 같이 고쳐라. 단계별 표를 공개하려면 대표 결정부터 다시 받는다.

## 전자계약 서버 핵심 불변식

- 통신: 단일 `/exec` + `text/plain` POST(preflight 회피), 커스텀 헤더 금지,
  HTTP 는 항상 200 — `ok` 필드로 성패 판정.
- 토큰: 32바이트+ 무작위, SHA-256 해시만 저장, sign 72h/view 15m 만료, 1회성.
- 문서지문 `docHash = SHA-256(정렬JSON({amount, body}))` — 금액 바꿔치기 검출.
- 대금 분할 50/40/10, 잔금은 나머지 전부. 계약번호 `MM-YYYY-NNNN`.
- 잠금 동작(`create·lock·signlink.issue·quickSend·void·settings.set·sign.submit` 7개 — `payment.update` 는 2026-08-13 삭제, `PROTOCOL.md` 동시성 항목과 `wiring.test.mjs` 가 대조)은 LockService 안, 멱등키는
  인증 통과 후 조회, 고객 캐시는 토큰 해시별 분리.
- AI 중계(`ai.ask`): 키는 헤더로만, 갈 수 있는 곳은 아는 두 곳뿐, 한도는
  횟수만 막는다(요금 아님), 유료(openai)는 `AI_ALLOW_PAID=1` 없이 거절.
- **오류 코드는 `GW_ERROR_CODES`(Code.gs) 와 `PROTOCOL.md` 코드표가 같아야 한다.**
  목록에 없는 코드는 조용히 `SERVER_ERROR` 로 내려간다. 실제로 AI 코드 4개가
  통째로 빠져 있어 `AI_QUOTA` 가 `SERVER_ERROR` 로 뭉개졌고, 앱은 한도를 모른 채
  기기 키로 계속 호출했다 — 한도를 한 곳에서 세려고 키를 서버로 옮긴 의미가
  사라진다. 새 코드를 던지려면 **PROTOCOL.md 코드표부터** 고치고 두 곳을 맞춰라.
  `wiring.test.mjs` 가 대조한다.
- **동작 이름도 같은 규칙이다(2026-09-18).** PROTOCOL.md 관리자·고객 표에 적힌 action 은 전부
  `Code.gs` 동작표(`gwActions_`)에 배선되어 있어야 한다. 오류 코드표는 대조하고 있었는데
  동작 이름은 아무도 대조하지 않아, 문서에만 있는 동작이 "모르는 동작"으로 거절될 수 있었다.
  `wiring.test.mjs` 0-3 절이 규약 → 코드 방향으로 대조한다(별칭만 있는 동작은 허용).
- **문서 종류 `docKind` — 계약서(`contract`, 기본)와 하자보증서(`warranty`) (PR #199).**
  갈라지는 자리는 둘뿐이다: ① 보증서는 금액 0 허용·`Payments` 회차를 만들지 않는다
  ② 보증서 본문은 앱이 보낸 조항을 그대로 쓴다 — **서버가 보증 문구를 지어내지 않는다**
  (지어내면 고객이 받은 보증서와 서명한 보증서가 갈라진다). 조항 없이 만들면 `BAD_REQUEST`.
  `docKind` 열은 `COLS_CONTRACTS` **맨 뒤**에만 있다(빈 칸 = 계약서). `contract.signature {id}`
  는 관리자 전용으로 서명 PNG 를 되돌려주며 서명 전은 `BAD_STATE` — 빈 서명을 내주지 않는다.
  보증서 완성본(사진 포함)은 현장 앱이 만든다. 배포 뒤 `ensureSheets_()` 한 번(수동검증 B-6).

## 작업 분류 — 누가 할 수 있는 일인가 (2026-08-05)

에이전트가 "못 하는 일"을 **전부 코덱스로 넘기면 안 된다.** 대부분은 사람 손이
필요하고, 코덱스 몫으로 적어 두면 아무도 안 하는 채로 남는다. 세 칸으로 나눈다.
(자매 저장소 `hyeonjang/AGENTS.md` 에 같은 표가 있다 — 한쪽만 고치지 마라.)

### 🅰 에이전트가 한다 (Claude·Codex 아무나 — 저장소 안에서 끝나는 일)

홈페이지 콘텐츠·SEO·전자계약 서버 소스·문서. 위 검증 절차만 지키면 된다.
남은 후보: `수동검증-체크리스트.md` 실환경 절차 갱신, 블로그 추가 집필.

### 🅱 사장님만 할 수 있다 (브라우저·본인 계정·결제 — 에이전트는 대신 못 누른다)

| 일 | 어디서 | 지금 상태 |
|---|---|---|
| 전자계약 Apps Script 배포 | 본인 구글 계정 | 완료 — health·selfTest 통과(2026-08-10) |
| Script Properties 에 비밀값 입력 | Apps Script | 완료 — 값은 저장소·로그에 기록하지 않음 |
| Gemini API 키 발급 | `aistudio.google.com/api-keys` | **막힘** — "The request is suspicious" 재시도 필요 |
| 네이버·구글 소유확인 코드 | 서치어드바이저·서치콘솔 | 코드는 들어가 있다(2026-12-11 확인) — 구글은 이 저장소 `google11dc37fbc3ab6e98.html`, 네이버는 맨 위 주소 저장소 `01023978629/01023978629.github.io` 의 `index.html` 메타(2026-08-11). 새 코드를 받을 필요는 없다. 남은 것은 서치어드바이저에서 확인 상태·사이트맵 제출 보기(대표 로그인) — `integrations/GROWTH.md` §1 머리말 |
| Threads 토큰 재발급 | Meta | 2026-06-19 만료 |

### 🅲 사장님이 자료를 줘야 에이전트가 한다

고객 후기 섹션 — **실제 후기가 있어야 한다. 지어내면 안 된다.**

## 지금 상태와 남은 일 (2026-08-10)

- 운영 main 은 `128ac72`; 이전 #96은 main 이 아닌 작업 브랜치에 병합돼 있다.
  현재 작업은 `codex/install-rehearsal-20260810` → `codex/site-defects-20260810` →
  `codex/case-post-pipeline-20260810` → `codex/leak-pricing-ready-20260810` 순으로 쌓여
  있으므로 아래쪽부터 병합해야 한다.
- 홈페이지 회귀: `scripts/ensure-*.mjs` 8개 전부 통과(2026-10-23 현재 26개). 누수 상담 유형은 접수→관리자→
  현장앱 인계까지 보존되며, 공개 블로그 본문에 숫자 동·호수가 있으면 실패한다.
- (2026-10-23) 후기 수집 통로 `review.html` 과 옮겨 적기 도구 `scripts/new-review.mjs` 가 생겼다. **실제 후기는 아직 0건**이고 지어내지 않는다. 누수 탐지비는 `leak.html` 에 범위(40만~83만원, 부가세 별도)만 공개한다.
- 실제 현장 사례 생성 도구는 준비됐지만 **실제 사례는 추가하지 않았다.** 대표가
  6항목을 줄 때만 `scripts/new-case-post.mjs` 로 `published:false` 초안을 만든다.
- 누수탐지 5단계 금액(40/57/65/65/83만원)과 화면 컴포넌트는 준비됐으나
  `published:false`. 부가세 포함/별도는 대표 확인 전이며, 공개하면 안 된다.
- 전자계약 서버: 운영 배포·health·selfTest 완료. 설치 리허설 5개 정상 경로와
  모든 변이 검증 통과, 실제 `clasp` 호출 0. 대표 폰 실기기 서명·완료 PDF 확인은 남음.
- 서브에이전트 10종: `.codex/agents/` (원칙: single-writer, PII 금지,
  무승인 발송 0, 허위 완료 보고 금지).
