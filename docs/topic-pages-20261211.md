# 주제별 현장 기록 쪽 — 우수관·방수·세종 (2026-12-11)

대표 요청(2026-12-11, 만물 웹 개발 후보 "전부" — '공정별·세종 모아 보기 페이지').

`topic/<slug>.html` — 같은 공정·같은 지역의 **실제 사례 글 목록**만 모은 쪽이다. 구별 쪽(`area/`, `docs/area-pages-20261125.md`)과 같은 꼴·같은 CSS 를 쓰고,
지어낸 소개 문장 없이 사례 글에 이미 공개된 제목·소개·날짜·분류와 서비스 링크(누수 상담·인테리어 상담)·전화만 둔다.

| 쪽 | 사례 | 누수·배관 / 인테리어 | 기록 날짜 | sitemap lastmod |
|---|---:|---|---|---|
| `topic/rain-pipe.html` 우수관 | 24 | 23 / 1 | 2026-06-24 ~ 2026-12-09 | 2026-12-09 |
| `topic/waterproof.html` 방수 | 18 | 8 / 10 | 2026-06-20 ~ 2026-12-10 | 2026-12-10 |
| `topic/sejong.html` 세종 | 6 | 2 / 4 | 2026-06-20 ~ 2026-10-02 | 2026-10-02 |

## 글을 고르는 기준 — 글자만, 짐작 금지

정본은 `scripts/post-topics.json` `{slug: {label, word, in, kind}}` 이다(사례 글 `insights` 는 한 글자도 고치지 않았다).

- **공개된 실제 사례(`caseSummary` 가 있는 글) 가운데 제목에 `word` 가 글자 그대로 있는 글**만 넣는다. `in` 에 `"place"` 가 있으면 장소 이름(`place.name`)도 본다(세종).
- 본문에 한 번 스친 낱말, 분류('방수·설비'), 안내 글은 넣지 않는다. 분류가 '방수·설비' 인 사례는 63편이지만 제목에 '방수' 가 있는 글은 18편이다.
- 사례가 **3건 이상인 주제만** 쪽이 생긴다(얇은 쪽은 검색엔진이 '도어웨이'로 본다). 3건 아래로 내려가면 생성기가 쪽을 지우지 않고 알리고, 검사가 막는다.
- `kind` 는 머리 문장만 바꾼다 — `"work"`: "…현장 기록 가운데 제목에 '우수관'이 들어간 24건을 최신순으로 모았습니다", `"place"`: "만물인테리어가 세종에서 작업한 현장 기록 6건을 …".
- 한 글이 여러 쪽에 들어갈 수 있다(제목에 '우수관'·'방수' 가 둘 다 있는 글 2편, 세종 방수 글 5편).

## 바뀐 곳

- `scripts/prerender-posts.py`: `load_post_topics`·`topic_matches`·`topic_pages_for`·`topic_html`·`write_topic_pages`·`topic_nav_markup`.
  구별 쪽과 같은 틀을 쓰도록 `area_html` 의 틀을 `collection_page_html` 로 떼어 냈다 — **구별 쪽 4장은 한 글자도 바뀌지 않았다**(생성 뒤 `git diff -- area` 빈 결과).
- `blog.html` 목록 머리, '대전 구별 기록' 아래에 '공정·지역 모아 보기' 링크 줄(`.case-area-links.case-topic-links` — 기존 CSS 그대로, 새 CSS 없음).
- `sitemap.xml`: 쪽 3개(lastmod = 그 주제 사례의 최신 수정일, 생성기가 맞춘다). 구별 쪽 줄들 바로 뒤.
- `scripts/pages-artifact-policy.mjs` `PUBLIC_TREE_RULES` 에 `['topic', /\.html$/i]`. 사이트 무결성·아이콘·업체 신원·문의 출처(추적 도구 없음) 검사가 `topic/` 도 본다.
  '무료' 표현 검사(`ensure-fee-honesty`)는 허용목록을 그대로 따라가 저절로 본다.
- 새 검사 `scripts/ensure-topic-pages.mjs`(CI 의 `ensure-*` 반복에서 자동으로 돈다) · `tests/test_prerender_posts.py` `TopicPageTests` 5건 + `SitemapTests` 1건.
- **글 쪽(`posts/*.html`)은 고치지 않았다** — 같은 날 열려 있는 다른 PR(검색어 칸·본문 다듬기)이 글 쪽을 바꾸고 있어 겹치지 않게 했다.
  글에서 주제별 쪽으로 가는 '모아 보기' 링크는 그 PR 들이 병합된 뒤 따로 더할 수 있다(구별 쪽 링크 `post-area-link` 와 같은 자리).
- 워크플로(`deploy-pages.yml`)는 고치지 않았다. 생성물 비교 줄(`git diff -- … area …`)에는 `topic/` 이 없지만, 쪽 목록·카드·sitemap·블로그 링크는
  `ensure-topic-pages` 가 파일 내용으로 직접 보고, `TopicPageTests` 가 "쪽 파일 = 생성기 결과" 를 글자 단위로 비교한다. 마지막 전체 `git diff --exit-code` 도 그대로 본다.

## 새 사례를 올릴 때

따로 할 일은 없다. 제목에 '우수관'·'방수'·'세종' 이 있는 사례를 올리면 `add-case.mjs` 가 돌리는 생성기가 그 쪽·블로그 링크 건수·sitemap lastmod 를 함께 바꾼다 — 바뀐 `topic/` 파일을 같이 커밋한다.
이 변경이 병합되기 전 `main` 에서 가지를 딴 사례 PR 은 병합 전에 최신 `main` 을 받아 `python3 scripts/prerender-posts.py` 를 한 번 더 돌린다.

주제를 더하려면 `scripts/post-topics.json` 에 한 줄을 더하고 생성기를 돌린다(예: `"plaster": { "label": "미장", "word": "미장", "in": ["title"], "kind": "work" }`).
낱말은 사례 제목에 실제로 쓰는 말이어야 하고, 사례가 3건 이상이어야 쪽이 생긴다.

## 검사

- `scripts/ensure-topic-pages.mjs`(확인 137건): ① 표 꼴(slug·label·word·in·kind, 숨길 이름 없음) ② 쪽 목록 = 3건 이상인 주제, 남은 쪽 없음
  ③ 쪽 카드 = 규칙으로 고른 사례(최신순)·카드 제목 = 글 제목·제목/h1·canonical·연락/서비스 링크·구조화 데이터·다른 쪽 링크 ④ 금액·협력사 이름·좌표 없음
  ⑤ sitemap 목록·lastmod, 블로그 링크(이름·건수), 공개 허용목록.
- `TopicPageTests`: 3건 문턱·공개/실제 사례만·제목만(장소는 주제가 시킬 때만)·표 꼴 오류는 생성을 멈춤, 쪽 내용·escape·JSON-LD, 조사(이/가), 블로그 링크 자리, 저장소 쪽 = 생성기 결과.

### 변이 표 — 26건 가운데 24건 잡힘(못 잡은 2건은 표 아래에 이유)

| 변이 | 잡은 검사 |
|---|---|
| 쪽에서 사례 카드 하나 빠짐 · 카드 순서 바뀜 | ensure-topic-pages, test_prerender_posts |
| 쪽에 금액 · 좌표 | ensure-topic-pages, test_prerender_posts |
| 쪽 제목 건수 틀림 · canonical 틀림 | ensure-topic-pages, test_prerender_posts |
| 표에 없는 주제 쪽이 남음 | ensure-topic-pages, test_prerender_posts |
| sitemap lastmod 틀림 · 세종 쪽 주소 빠짐 | ensure-topic-pages(+ ensure-site-integrity), test_prerender_posts |
| blog 링크 건수 틀림 · 링크 하나 빠짐 | ensure-topic-pages |
| 허용목록에서 topic 뺌 | ensure-topic-pages |
| 표에 주제를 더하고 생성기를 안 돌림 · kind 틀림 | ensure-topic-pages, test_prerender_posts |
| 쪽 전화 링크가 정본과 다름 | ensure-topic-pages, ensure-business-identity |
| 쪽 링크 깨짐 | ensure-site-integrity |
| 생성기: 1건만 있어도 쪽 · 실제 사례 아닌 글도 셈 · 내린 글도 셈 · 장소 이름을 늘 봄 | test_prerender_posts |
| 생성기: 블로그 주제 링크 빠짐 · sitemap 새 줄 안 넣음 · sitemap lastmod 안 맞춤 · 카드 제목 escape 제거 | test_prerender_posts |

'세종을 제목만 보게' 변이는 지금 자료에서 결과가 같다(세종 6건 모두 제목에 '세종' 이 있다) — `TopicPageTests` 의 가상 글로는 잡힌다.

'쪽 탭 아이콘 줄 하나 빠짐' 변이는 잡히지 않는다 — `ensure-brand-icons` 는 아이콘 링크가 하나도 없거나 경로가 깨졌을 때만 실패한다(구별 쪽도 같다).
주제 쪽은 그 검사의 쪽 목록에 들어 있고, 쪽 머리는 구별 쪽과 같은 함수가 그리므로 한 줄만 빠지는 일은 생성기를 고칠 때만 생긴다.

이 작업 환경에는 브라우저가 없어 화면을 직접 보지 못했고 브라우저 e2e 는 돌리지 못했다(PR 의 CI 가 돌린다). 쪽의 틀·CSS 는 구별 쪽과 같은 것이고,
블로그 목록의 새 링크 줄은 구별 기록 줄과 같은 클래스(줄바꿈되는 flex)다. e2e 가 세는 `#blogRoot a[href^="posts/"]`·`a[data-group]` 에는 새 링크(`topic/…`)가 들지 않는다.

## 대표 확인이 필요한 점

- 쪽 이름('우수관 현장 기록'·'방수 현장 기록'·'세종 현장 기록')과 주제 세 가지가 맞는지. 더할 주제(예: 미장·분배기·배관 교체)가 있으면 표에 한 줄이면 된다.
- 옛 글 `taesan-rain-pipe-replacement` 는 제목이 '대전 태산그린아파트 우수관 교체…' 라 우수관 쪽에 들어간다. 이 단지의 지역 표기(대전/청주)는 전부터 대표 확인 대기다 —
  쪽은 글 제목을 그대로 보여 주므로 글 제목을 고치면 같이 바뀐다.
