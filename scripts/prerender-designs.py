# prerender-designs.py — 대표 시안 8개(공간별 1개)를 정적 페이지로 뜬다
#
# 왜: 시안 300개가 전부 index.html 모달 안에만 있어 검색엔진 진입점이 홈 하나뿐이다.
# 해시 주소(#design=id)는 공유용으로는 되지만 검색엔진은 해시를 색인하지 않는다.
# 그래서 공간별 대표 1개씩만 정적 페이지로 떠서 '대전 거실 인테리어' 류 검색의 착지면을 만든다.
#
# 대표 선정 기준(기계적·재현 가능): 공간별로 '사진이 가장 덜 재사용된 시안'
# (재사용 횟수 같으면 imageAlt 있는 쪽 → id 순). 사진이 고유해야 페이지가 고유해 보인다.
#
# 정직성 원칙:
#  - 금액을 여기서 계산하지 않는다. 예상비용은 홈 카탈로그(DesignBom)가 한 곳에서만 낸다.
#  - 디지털 참고 시안임을 명시한다(실제 시공 사진으로 오해 금지).
#  - 데이터에 있는 것(자재·팔레트·팁)만 옮겨 적는다.
#
# 실행: python3 scripts/prerender-designs.py   (site.json 의 portfolio 를 읽어 designs/ 재생성)
# sitemap 은 이 스크립트가 직접 갱신하지 않는다 — 파일이 늘면 ensure-site-integrity 가 알려준다.
import json, os, html, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://01023978629.github.io/manmool'

with open(os.path.join(ROOT, 'data', 'site.json'), encoding='utf-8') as f:
    site = json.load(f)
port = site['portfolio']

use = collections.Counter((x.get('photo') or '').split('?')[0] for x in port)
best = {}
for x in port:
    ph = (x.get('photo') or '').split('?')[0]
    key = (use[ph], 0 if x.get('imageAlt') else 1, x['id'])
    sp = x['spaceType']
    if sp not in best or key < best[sp][0]:
        best[sp] = (key, x)

E = html.escape

# 공간별로 시공 전에 확인할 점 — 데이터에 없는 일반 안내라 사실만 적는다(금액·기간 약속 없음).
# 2026-12-21: 시안 쪽이 140단어 안팎으로 얇아 색인 품질 감점(content_designs_words < 200) → 설명 보강.
SPACE_NOTES = {
    '거실': '거실은 집에서 가장 넓은 면적을 차지해 바닥재와 벽 마감의 톤이 전체 분위기를 좌우합니다. 소파와 TV 시청 거리, 창으로 드는 빛의 방향, 가족이 오가는 통로 폭을 먼저 정하고 가구 배치를 맞춥니다. 내추럴·모던·프렌치 어느 스타일이든 기존 벽체 평활도와 콘센트 위치를 확인한 뒤 마감재를 고르면 시공 뒤 어긋남을 줄일 수 있습니다.',
    '침실': '침실은 잠자리 동선과 수납량이 만족도를 가릅니다. 붙박이장을 넣을 벽의 길이와 문 여닫는 자리, 침대 옆 통로 폭을 실측으로 확인하고, 창가 결로나 햇빛에 바래는 자재는 피하는 것이 좋습니다. 조명은 메인등 하나보다 벽등과 간접등을 나눠 두면 늦은 시간에도 눈부시지 않습니다.',
    '주방': '주방은 물과 열이 늘 닿는 공간이라 상판·도어·수전 자재의 내구성을 먼저 봅니다. 냉장고와 식기세척기 문이 열렸을 때의 통로, 싱크대 배수관과 환기 위치를 함께 확인해 배치를 정합니다. 타일 마감은 벽체 평활도와 줄눈 폭을 어떻게 잡느냐에 따라 관리 난이도가 달라집니다.',
    '욕실': '욕실은 방수층과 배수 물매, 타일의 미끄럼 저항이 함께 맞아야 오래 씁니다. 쓸고 닦는 면적이 적다면 도어 대신 파티션을 두는 편이 관리에 편하고, 오래된 배관과 환풍기 위치는 해체 뒤에 정확히 드러나므로 실측 때 함께 확인합니다. 미장 질감 마감은 방수층 위에 전용 자재로 올려야 물때와 균열을 줄일 수 있습니다.',
    '현관': '현관은 신발과 우산, 택배가 동시에 몰리는 곳이라 수납 동선을 먼저 정합니다. 벤치를 둘 때는 앉는 하중을 받칠 구조와 몰딩 두께를 확인하고, 바닥은 미끄럼 저항이 있는 타일로 고르는 것이 안전합니다. 센서 조명은 배선 위치를 미리 잡아 두면 마감 뒤 선이 보이지 않습니다.',
    '서재': '서재는 책과 장비의 무게를 버티는 수납 설계가 핵심입니다. 책장 선반의 지지점과 벽 고정 위치를 정하고, 책상 앞 의자 통로와 창가 빛 방향을 함께 봅니다. 콘센트와 인터넷 선은 가구 배치보다 먼저 자리를 잡아야 나중에 선을 드러내지 않습니다.',
    '아이방': '아이방은 아이가 자라면서 수납 높이와 가구 배치가 바뀌는 공간입니다. 성장형 모듈 수납은 고정 방식을 바꿀 수 있는지, 책상과 침대 위치를 옮길 여유가 있는지를 실측으로 확인합니다. 벽지와 바닥재는 오염과 마모에 강한 쪽을 고르고, 가구 모서리와 콘센트 높이도 함께 살펴 안전한 동선을 만듭니다.',
    '드레스룸': '드레스룸은 옷 종류별 수납 길이와 습기 관리가 함께 필요합니다. 긴 옷과 짧은 옷, 서랍을 놓을 칸을 나누고 문 무게에 맞는 경첩과 바탕 고정을 확인합니다. 유리장 도어는 열었을 때 통로가 남는지, 간접 조명 배선과 환기 계획까지 한 번에 정해 두는 것이 좋습니다.',
}
SPACE_NOTE_DEFAULT = '공간의 동선과 수납량, 바닥과 벽의 바탕 상태를 실측으로 먼저 확인한 뒤 스타일과 자재를 정합니다.'
COMMON_NOTE = ('위 안내는 일반적인 인테리어 기준을 정리한 것이고, 실제 우리 집의 범위는 현장 상태에 따라 달라집니다. '
               '만물인테리어는 대전·세종·충남 지역에서 무료 방문 실측으로 벽체와 바닥 상태, 배관과 전기 위치, 철거 범위를 확인한 뒤 자재와 치수를 정하고 정식 견적으로 금액을 확정합니다. '
               '이 시안의 사진은 실제 현장과 다를 수 있으니, 우리 집 구조에 맞는 배치는 상담과 실측에서 함께 정합니다.')
outdir = os.path.join(ROOT, 'designs')
os.makedirs(outdir, exist_ok=True)

made = []
for sp, (_k, x) in best.items():
    slug = x['id']
    url = f'{BASE}/designs/{slug}.html'
    title = f"{x['title']} — 대전 {sp} 인테리어 디자인 | 만물인테리어"
    desc = (f"{x.get('area','')}평형 {sp} · {x.get('style','')} 스타일 디자인 참고 시안. "
            f"주요 자재: {', '.join((x.get('materials') or [])[:3])}. "
            "무료 방문 실측으로 우리 집 기준 견적을 받아보세요. 대전·세종·충남 만물인테리어.")
    alt = x.get('imageAlt') or x['title']
    pal = ''.join(f'<span style="background:{E(c)}" aria-label="{E(c)}"></span>' for c in (x.get('palette') or [])[:4])
    mats = ''.join(f'<li>{E(m)}</li>' for m in (x.get('materials') or []))
    specs = []
    if x.get('area'): specs.append(('기준 주택', f"{x['area']}평형"))
    if x.get('structure'): specs.append(('구조', x['structure']))
    if x.get('style'): specs.append(('스타일', x['style']))
    if x.get('budget'): specs.append(('예산대(전체공사 기준)', x['budget']))
    spec_html = ''.join(f'<div><dt>{E(a)}</dt><dd>{E(b)}</dd></div>' for a, b in specs)
    tip = f'<p class="dp-tip">💡 {E(x["tip"])}</p>' if x.get('tip') else ''

    page = f'''<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{E(title)}</title>
  <link rel="icon" href="../assets/site/favicon.svg" type="image/svg+xml" />
  <link rel="icon" href="../assets/site/favicon-32.png" sizes="32x32" type="image/png" />
  <link rel="apple-touch-icon" href="../assets/site/apple-touch-icon.png" />
  <meta name="description" content="{E(desc)}" />
  <link rel="canonical" href="{url}" />
  <meta name="theme-color" content="#b8895a" />
  <meta property="og:type" content="article" />
  <meta property="og:title" content="{E(x['title'])} — {E(sp)} 인테리어 디자인" />
  <meta property="og:description" content="{E(desc)}" />
  <meta property="og:image" content="{BASE}/{E((x.get('photo') or '').split('?')[0])}" />
  <link rel="stylesheet" href="../css/styles.css?v=20260823-brand1" />
  <link rel="stylesheet" href="../css/brand-system.css?v=20260823-brand1" />
</head>
<body class="design-page">
  <header class="site-header" id="siteHeader">
    <div class="container header-inner">
      <a href="../index.html#top" class="logo" aria-label="만물인테리어 홈">
        <span class="logo-mark">萬</span>
        <span class="logo-text"><strong>만물인테리어</strong><em>인테리어·누수 전문</em></span>
      </a>
      <nav class="main-nav" id="mainNav" aria-label="주요 메뉴">
        <a href="../index.html">인테리어</a>
        <a href="../leak.html">누수·배관</a>
        <a href="../blog.html">실제 사례</a>
        <a href="../office.html">관리사무소</a>
        <a href="../index.html#process">진행 순서</a>
        <a href="../index.html#inquiry">상담</a>
      </nav>
      <a href="../index.html#inquiry" class="btn btn-primary btn-sm header-cta">상담 신청</a>
      <button class="nav-toggle" id="navToggle" type="button" aria-label="메뉴 열기" aria-expanded="false"><span></span><span></span><span></span></button>
    </div>
  </header>
  <main id="top">
    <article class="section">
      <div class="container office-wrap">
        <span class="eyebrow">{E(sp)} · 디자인 참고 시안</span>
        <h1 class="dp-title">{E(x['title'])}</h1>
        <p class="digital-reference-note"><b>디지털 참고 시안 · 실제 완공 사진 아님</b><br />고객님 댁을 촬영하거나 합성한 이미지가 아니며 실제 구조와 자재에 따라 달라집니다.</p>
        <img class="dp-photo" src="../{E(x.get('photo') or '')}" alt="{E(alt)}" />
        <dl class="dp-specs">{spec_html}</dl>
        {f'<div class="dp-pal" aria-hidden="true">{pal}</div>' if pal else ''}
        {f'<h2 class="dp-h2">주요 자재</h2><ul class="dp-mats">{mats}</ul>' if mats else ''}
        {tip}
        <h2 class="dp-h2">이 공간, 시공 전에 확인할 점</h2>
        <p class="dp-note">{E(SPACE_NOTES.get(sp, SPACE_NOTE_DEFAULT))}</p>
        <h2 class="dp-h2">실측에서 확정하는 것</h2>
        <p class="dp-note">{E(COMMON_NOTE)}</p>
        <p class="of-small">예상비용은 이 페이지에서 계산하지 않습니다 — 홈 카탈로그에서 같은 시안을 열면 공간 면적 기준 예상 범위를 볼 수 있고, 정확한 금액은 무료 방문 실측 후 정식 견적서로 확정됩니다.</p>
        <div class="bc-cta">
          <a class="btn btn-primary" href="../index.html#design={E(slug)}">홈에서 이 시안 자세히 보기</a>
          <a class="btn btn-ghost" href="../index.html#inquiry">무료 방문 실측 신청</a>
        </div>
      </div>
    </article>
  </main>
  <footer class="site-footer">
    <div class="container footer-inner">
      <p class="footer-note">만물인테리어 · 대표 전병덕 · 사업자등록번호 895-48-01132 · <a href="tel:01023978629">010-2397-8629</a> · <a href="../privacy.html">개인정보처리방침</a> · 대전·세종·충남</p>
    </div>
  </footer>
  <script>
  (function () {{
    var t = document.getElementById('navToggle'), n = document.getElementById('mainNav');
    if (!t || !n) return;
    t.addEventListener('click', function () {{ var open = n.classList.toggle('open'); t.setAttribute('aria-expanded', String(open)); }});
  }})();
  </script>
</body>
</html>
'''
    with open(os.path.join(outdir, slug + '.html'), 'w', encoding='utf-8') as f:
        f.write(page)
    made.append((sp, slug))
    print('생성:', f'designs/{slug}.html', f'({sp})')

print('완료 ·', len(made), '건 — sitemap 에 designs/*.html 이 있는지는 ensure-site-integrity 가 확인한다')


# ---------------------------------------------------------------------------
# 홈(#portfolio) 안 '공간별 대표 참고 시안' 링크 — designs/ 8쪽이 고아 페이지가 되지 않게 한다.
#
# 왜: 홈 카탈로그 300장은 JS 가 그려서 크롤러 눈에는 링크가 없고, designs/*.html 은
#     어느 정적 페이지에서도 링크되지 않아 sitemap 으로만 발견됐다(2026-12 SEO 진단:
#     '고아 페이지는 크롤 우선순위가 떨어지고 AI 인용에도 불구하다').
#     대표 8쪽으로 가는 정적 링크를 홈에 둔다. 정본은 위에서 고른 대표(best)뿐이다.
# ---------------------------------------------------------------------------
SPACE_ORDER = ['거실', '침실', '주방', '욕실', '현관', '서재', '아이방', '드레스룸']
HUB_START = '<!-- design-hub:start'
HUB_END = '<!-- design-hub:end'


def write_index_hub():
    path = os.path.join(ROOT, 'index.html')
    with open(path, encoding='utf-8') as f:
        src = f.read()
    start = src.find(HUB_START)
    end = src.find(HUB_END, start + 1) if start >= 0 else -1
    if start < 0 or end < 0:
        print('건너뜀: index.html 에서 design-hub 표지를 찾지 못했습니다')
        return False
    rows = sorted(best.items(), key=lambda kv: SPACE_ORDER.index(kv[0]) if kv[0] in SPACE_ORDER else 99)
    links = ' · '.join(
        f'<a href="designs/{E(x["id"])}.html">{E(sp)} · {E(x["title"])}</a>' for sp, (_k, x) in rows)
    block = (HUB_START + ' (scripts/prerender-designs.py 가 만든다 — 손으로 고치지 않는다) -->\n'
             f'        <p class="design-hub-links"><b>공간별 대표 참고 시안</b> · {links}</p>\n'
             '        ' + HUB_END)
    new = src[:start] + block + src[end + len(HUB_END):]
    if new == src:
        return False
    with open(path, 'w', encoding='utf-8') as f:
        f.write(new)
    print('생성: index.html design-hub 링크', len(rows), '건')
    return True


write_index_hub()
