#!/usr/bin/env python3
"""인사이트 글별 정적 페이지 생성기.

왜: blog.html?post=<slug>는 서버 HTML의 canonical이 목록을 가리키고 본문이
비어 있어, JS 렌더링이 불안정한 네이버 크롤러가 글을 개별 색인하지 못한다.
이 스크립트가 data/site.json의 insights를 읽어 posts/<slug>.html 정적
페이지(본문·canonical·OG·BlogPosting 포함), RSS, 누수 접수용 경량 사례 색인을
만들어 그 문제를 해소한다.
2026-11-25: leak.html 의 누수 후기 칸(leak-reviews 표시 사이)도 site.json reviews 로 그린다.
2026-11-28: 공개한 뒤 내린 글의 옛 주소는 scripts/post-redirects.json 대로 새 글로 보내는 작은 쪽(noindex)으로 남긴다.
2026-11-29: leak.html 의 #cases 카드 칸(scripts/leak-cards.json + site.json)과 sitemap.xml 의 글·목록·구별 쪽 줄도
맞춘다 — 사례를 올릴 때 손으로 고치는 생성물이 없게(scripts/add-case.mjs 가 이 스크립트를 부른다).
2026-12-11: index.html(홈) #realWork 의 '최근 현장 기록' 카드 칸(home-latest-cases 표시 사이)과 sitemap.xml 의 홈 줄 lastmod 도
맞춘다 — 새 인테리어 현장 기록을 올리면 홈 카드가 같이 바뀐다.
2026-12-11: 주제별 현장 기록 쪽(topic/<slug>.html — scripts/post-topics.json 의 우수관·방수·세종)과 blog.html 목록 머리의 그 링크,
sitemap.xml 의 그 줄도 만든다 — 제목에 그 낱말이 적힌 사례를 올리면 쪽이 같이 바뀐다.

사용: data/site.json의 insights·reviews를 수정할 때마다 실행 후 posts/·rss.xml·
data/leak-case-index.json·leak.html·index.html·area/·topic/·sitemap.xml을 함께 커밋한다.
  python3 scripts/prerender-posts.py
"""
import html
import json
import re
from urllib.parse import quote
import os
from datetime import datetime, timezone, timedelta
from email.utils import format_datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://01023978629.github.io/manmool'
V = '20261002-editorial'  # 공개 화면의 에디토리얼 디자인 레이어
# css/site-polish.css 만 따로 올린다(2026-11-25 — 구별 기록·글의 모아 보기 링크 스타일). styles.css·brand-system.css 는 그대로라 V 를 둔다.
V_POLISH = '20261125-reviews1'
# 2026-11-22 글 끝 '관련 검색어'·네이버 블로그 링크. site.json insights 는 기존 글 고정 검사(recent-cases-* 해시)가
# 많아 손대지 않고, 이 파일에 slug 별로 따로 둔다 — {slug: {"keywords": [...최대 10], "naverBlog": "https://blog.naver.com/1dncjf/…"}}.
# 공개 산출물(data/ 허용목록)에는 들어가지 않는 생성 입력이다. scripts/ensure-post-extras.mjs 가 지킨다.
EXTRAS_PATH = os.path.join(ROOT, 'scripts', 'post-extras.json')
NAVER_BLOG_RE = re.compile(r'^https://blog\.naver\.com/1dncjf/\d{6,}$')
MAX_KEYWORDS = 10

# 화면에 보이는 사례 제목(2026-12-14) — 글의 title 은 네이버 검색용으로 두고(지역·세부 공정),
# 화면(<h1>·목록 카드·관련 글·누수 쪽 카드·홈 카드)에는 15자 이내 제목을 쓴다.
# 표는 scripts/post-short-titles.json {slug: '15자 이내 제목'} 이고, 글에 shortTitle·seoTitle 이 있으면 그 값이 먼저다.
# 표에 없는 새 글은 생성기가 글 제목에서 줄여 쓴다(사례 올리기가 검사에서 막히지 않게 — scripts/ensure-naver-seo.mjs 가 한계를 지킨다).
SHORT_TITLES_PATH = os.path.join(ROOT, 'scripts', 'post-short-titles.json')
DISPLAY_TITLE_MAX = 15   # 화면 제목 한계(공백 포함)
SEO_TITLE_MAX = 41       # '<seo 제목> · 만물인테리어' 가 50자 안에 들어오는 값
TITLE_BREAK = '｜'       # 글 제목에서 앞(무엇을 했나)·뒤(어떻게)를 가르는 표식

# 전체 업체 엔티티(2026-12-19) — index.html 의 HomeAndConstructionBusiness @id. 글·목록의 구조화 데이터가
# 모두 이 @id 를 가리켜야 검색엔진·AI 가 같은 업체로 묶는다.
BUSINESS_ID = BASE + '/#business'
SITE_URL = BASE + '/'
BLOG_JSONLD_START = '  <!-- blog-jsonld:start -->'
BLOG_JSONLD_END = '  <!-- blog-jsonld:end -->'


def esc(s):
    return html.escape(str(s or ''), quote=True)


def script_json(obj):
    """JSON-LD 로 넣을 JSON — '<'·'>'·'&' 를 \\u 꼴로 바꿔 script 를 닫지 못하게 한다(JSON 값은 같다)."""
    return (json.dumps(obj, ensure_ascii=False)
            .replace('&', '\\u0026').replace('<', '\\u003c').replace('>', '\\u003e'))


def load_extras(path=EXTRAS_PATH):
    try:
        with open(path, encoding='utf-8') as f:
            data = json.load(f)
    except FileNotFoundError:
        return {}
    return data if isinstance(data, dict) else {}


EXTRAS = load_extras()


def load_short_titles(path=SHORT_TITLES_PATH):
    """{slug: '화면 제목'} — '_' 로 시작하는 키는 설명이라 건너뛴다."""
    try:
        with open(path, encoding='utf-8') as f:
            data = json.load(f)
    except FileNotFoundError:
        return {}
    if not isinstance(data, dict):
        return {}
    out = {}
    for slug, value in data.items():
        if str(slug).startswith('_') or not isinstance(value, str):
            continue
        value = re.sub(r'\s+', ' ', value).strip()
        if value:
            out[slug] = value
    return out


SHORT_TITLES = load_short_titles()


def load_seo_titles(path=SHORT_TITLES_PATH):
    """{slug: '검색 제목'} — 표의 '_seo' 칸. 글 제목의 '｜' 앞이 다른 글과 같아 검색 제목이 겹치는 글만 넣는다(2026-12-17)."""
    try:
        with open(path, encoding='utf-8') as f:
            data = json.load(f)
    except FileNotFoundError:
        return {}
    data = data.get('_seo') if isinstance(data, dict) else None
    if not isinstance(data, dict):
        return {}
    out = {}
    for slug, value in data.items():
        if str(slug).startswith('_') or not isinstance(value, str):
            continue
        value = re.sub(r'\s+', ' ', value).strip()
        if value:
            out[slug] = value
    return out


SEO_TITLES = load_seo_titles()

# 제목에서 지역 꼬리표를 떼고 줄일 때 쓰는 앞머리 — '대전 중구 오류동 …' → '오류동 …'
REGION_HEAD_RE = re.compile(
    r'^(?:대전광역시|대전|세종특별자치시|세종|충청남도|충남|충청북도|충북)\s+')
DISTRICT_HEAD_RE = re.compile(r'^[가-힣]+(?:구|군)\s+')
DONG_HEAD_RE = re.compile(r'^[가-힣0-9]+(?:동|읍|면)\s+')


def title_head(title):
    """글 제목의 '｜' 앞 — 무엇을 했는지가 먼저 오는 자리."""
    return str(title or '').split(TITLE_BREAK)[0].strip()


def clip_title(value, limit):
    """낱말 경계에서 limit 자 이내로 줄인다(낱말 하나가 넘게 길면 그 낱말을 자른다).
    화면 제목이 낱말 중간에서 끊기지 않게 하려는 것이고, 빈 값이 되면 첫 limit 자를 쓴다."""
    text = re.sub(r'\s+', ' ', str(value or '')).strip()
    if len(text) <= limit:
        return text
    cut = text[:limit]
    if ' ' in cut:
        cut = cut.rsplit(' ', 1)[0]
    return cut.strip() or text[:limit].strip()


def display_title(a, titles=None):
    """화면에 보이는 제목 — 글의 shortTitle → 표 → 글 제목에서 줄인 값."""
    given = str(a.get('shortTitle') or (SHORT_TITLES if titles is None else titles).get(a.get('slug'), '') or '').strip()
    if given:
        return clip_title(given, DISPLAY_TITLE_MAX)
    # 안내 글(견적·계약·보증·공정 설명)은 15자 규칙 대상이 아니다 — 물음·설명 문장이 제목이라 줄이면 뜻이 상한다.
    if not a.get('caseSummary'):
        return re.sub(r'\s+', ' ', str(a.get('title') or '')).strip()
    head = title_head(a.get('title')) or str(a.get('title') or '').strip()
    for pattern in (REGION_HEAD_RE, DISTRICT_HEAD_RE, DONG_HEAD_RE):
        stripped = pattern.sub('', head, count=1)
        if stripped and len(stripped) < len(head):
            head = stripped.strip()
    return clip_title(head, DISPLAY_TITLE_MAX)


def seo_title(a, titles=None):
    """검색에 보이는 제목 — 글의 seoTitle → 표의 '_seo' 칸 → 글 제목의 '｜' 앞(41자 이내면) → 줄인 값.
    글 제목 전체가 41자 이내면 그대로 쓴다(지역·세부 공정이 다 들어 있다)."""
    given = str(a.get('seoTitle') or SEO_TITLES.get(a.get('slug'), '') or '').strip()
    if given:
        return clip_title(given, SEO_TITLE_MAX)
    full = re.sub(r'\s+', ' ', str(a.get('title') or '')).strip()
    if len(full) <= SEO_TITLE_MAX:
        return full
    head = title_head(full)
    if head and len(head) <= SEO_TITLE_MAX:
        return head
    return clip_title(full, SEO_TITLE_MAX)


def post_extras(slug, extras=None):
    """slug 의 관련 검색어(공백 정리·중복 제거·최대 10개)와 블로그 주소(꼴이 맞을 때만)."""
    item = (EXTRAS if extras is None else extras).get(slug) or {}
    keywords = []
    for k in item.get('keywords') or []:
        k = re.sub(r'\s+', ' ', str(k or '')).strip()
        if k and k not in keywords:
            keywords.append(k)
    blog = str(item.get('naverBlog') or '').strip()
    return keywords[:MAX_KEYWORDS], (blog if NAVER_BLOG_RE.match(blog) else '')


def extras_markup(keywords, blog):
    """본문 아래 '관련 검색어' 칩과 네이버 블로그 글 링크. 둘 다 없으면 빈 문자열."""
    if not keywords and not blog:
        return ''
    label = '관련 검색어' if keywords else '블로그 글'
    out = f'<aside class="post-keywords" aria-label="{label}">'
    if keywords:
        out += ('<p class="pk-label">관련 검색어</p><ul class="pk-list">'
                + ''.join(f'<li>{esc(k)}</li>' for k in keywords) + '</ul>')
    if blog:
        out += (f'<a class="pk-blog" href="{esc(blog)}" target="_blank" rel="noopener">'
                '네이버 블로그 글로 보기</a>')
    return out + '</aside>'


def render_paragraphs(value):
    """Plain-text blank lines become paragraphs; never interpret source HTML."""
    text = str(value or '').replace('\r\n', '\n').replace('\r', '\n')
    paragraphs = re.split(r'\n[\t ]*\n+', text.strip())
    return ''.join('<p>' + esc(p.strip()).replace('\n', '<br>') + '</p>'
                   for p in paragraphs if p.strip())


def shade_cover(hexv):
    return hexv or '#d8c3a5'


def consultation_markup(article):
    """Optional case-specific preparation. Source fields remain plain text."""
    guide = article.get('consultation')
    if not isinstance(guide, dict) or not all(
            isinstance(guide.get(key), str) and guide[key].strip() for key in ('photos', 'scope')):
        return ''
    return ('<h2>비슷한 작업을 상담하고 싶다면</h2>'
            f'<p class="post-cta-prep"><strong>준비할 사진과 증상</strong>{esc(guide["photos"])}</p>'
            f'<p class="post-cta-scope"><strong>견적에서 확인할 범위</strong>{esc(guide["scope"])}</p>')


def select_related(article, insights):
    others = [x for x in insights if x.get('published') is not False and x['slug'] != article['slug']]
    same = [x for x in others if article_service(x) == article_service(article)]
    other = [x for x in others if article_service(x) != article_service(article)]
    requested = article.get('relatedSlugs')
    requested = requested if isinstance(requested, list) else []
    by_slug = {x['slug']: x for x in same}
    chosen, seen = [], set()
    # Explicitly related same-service cases first; malformed/self/hidden links are ignored.
    for candidate in [by_slug[s] for s in requested if isinstance(s, str) and s in by_slug] + same + other:
        if candidate['slug'] not in seen:
            chosen.append(candidate)
            seen.add(candidate['slug'])
    return chosen[:3]


# 사례 사진 축소본 srcset — scripts/build-image-variants.py 가 만드는
# assets/cases/resized/<이름>-480w·960w.jpg 를 쓴다. 원본(최대 1800px·480KB)을
# 그대로 내보내면 휴대폰 LTE에서 LCP가 5초를 넘는다(종합평가 ⑤).
# 칸 폭: 목록 카드 356px(3열), 본문 칼럼 712px — js/main.js·blog.js 와 같은 값.
SIZES_CARD = '(max-width: 720px) 94vw, (max-width: 1130px) 46vw, 356px'
SIZES_POST = '(max-width: 800px) 94vw, 712px'
CASE_RE = re.compile(r'^assets/cases/([A-Za-z0-9._-]+)\.jpg$')
IMAGE_SIZE_CACHE = {}
JPEG_SOF_MARKERS = {
    0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7,
    0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF,
}


def image_dimensions(src):
    """사례 JPEG의 실제 치수를 외부 라이브러리 없이 읽는다.

    CI에 Pillow를 추가하지 않고도 img·OG 메타의 치수를 원본과 맞춘다.
    읽을 수 없는 파일은 추측하지 않고 None으로 닫는다.
    """
    value = str(src or '')
    if value in IMAGE_SIZE_CACHE:
        return IMAGE_SIZE_CACHE[value]
    if not CASE_RE.match(value):
        IMAGE_SIZE_CACHE[value] = None
        return None
    path = os.path.join(ROOT, *value.split('/'))
    result = None
    try:
        with open(path, 'rb') as image:
            if image.read(2) != b'\xff\xd8':
                IMAGE_SIZE_CACHE[value] = None
                return None
            while True:
                prefix = image.read(1)
                if not prefix:
                    break
                if prefix != b'\xff':
                    continue
                marker_byte = image.read(1)
                while marker_byte == b'\xff':
                    marker_byte = image.read(1)
                if not marker_byte:
                    break
                marker = marker_byte[0]
                if marker in (0xD8, 0xD9):
                    continue
                if marker == 0xDA:
                    break
                raw_length = image.read(2)
                if len(raw_length) != 2:
                    break
                segment_length = int.from_bytes(raw_length, 'big')
                if segment_length < 2:
                    break
                if marker in JPEG_SOF_MARKERS:
                    payload = image.read(5)
                    if len(payload) == 5:
                        height = int.from_bytes(payload[1:3], 'big')
                        width = int.from_bytes(payload[3:5], 'big')
                        if width > 0 and height > 0:
                            result = (width, height)
                    break
                image.seek(segment_length - 2, os.SEEK_CUR)
    except (OSError, ValueError):
        result = None
    IMAGE_SIZE_CACHE[value] = result
    return result


def case_extra(src, sizes, prefix=''):
    m = CASE_RE.match(str(src or ''))
    if not m:
        return ''
    p = f'{prefix}assets/cases/resized/{m.group(1)}'
    size = image_dimensions(src)
    dimensions = f' width="{size[0]}" height="{size[1]}"' if size else ''
    return f'{dimensions} srcset="{p}-480w.jpg 480w, {p}-960w.jpg 960w" sizes="{sizes}"'


def article_service(a):
    """방수·설비 기록은 누수 전용 접수, 나머지는 인테리어 접수로 보낸다.

    새 누수 사례는 명시적 service를 쓰고, 기존 글은 category로 하위 호환한다.
    제목 키워드 추측은 하지 않으므로 일반 보증·계약 글을 누수로 잘못 보내지 않는다.
    """
    if 'service' in a:
        explicit = a.get('service')
        # service 키가 있으면 그 값을 우선한다. 오타·빈 값을
        # category로 누수 접수에 보내지 않고 안전한 기본값으로 보낸다.
        return explicit if explicit in ('leak', 'interior') else 'interior'
    return 'leak' if a.get('category') in ('방수·설비', '누수탐지·수리') else 'interior'


def case_group(a):
    """사례 목록의 고객용 필터 그룹. 원문 category는 그대로 보존한다."""
    if article_service(a) == 'leak':
        return 'leak'
    category = str(a.get('category') or '')
    # '가이드'를 2026-09-19에 더했다. 공정 설명 글 8편이 '인테리어 공정 가이드'로
    # 들어오는데, 이 목록의 '인테리어' 필터는 실제로 한 작업의 기록이다.
    # 설명 글을 거기 섞으면 손님이 시공 실적으로 읽는다 — 정보 칸이 제자리다.
    # 기존 40편 중 '가이드'가 든 category는 모두 '견적'·'계약'도 함께 들어 있어
    # 이 낱말을 더해도 기존 글의 분류는 하나도 바뀌지 않는다.
    if any(word in category for word in ('견적', '계약', '보증', '관리', '브랜드', '가이드')):
        return 'info'
    return 'interior'


def parse_rss_day(value):
    if not isinstance(value, str):
        return None
    try:
        return datetime.strptime(value.strip(), '%Y-%m-%d')
    except ValueError:
        return None


def article_iso_date(article):
    """유효한 수정일을 우선하고, 없으면 발행일을 정규화된 ISO 날짜로 돌려준다."""
    for value in (article.get('updated'), article.get('date')):
        day = parse_rss_day(value)
        if day is not None:
            return day.date().isoformat()
    return None


def article_modified_date(article):
    """글의 최신 시점(dateModified) — 수정일이 있으면 그 값, 없으면 발행일. 둘 다 없으면 None.

    2026-12-14: dateModified 가 수정일 있는 글에만 붙어, 나머지 70편은 구조화 데이터에 최신 시점이 없었다.
    검색엔진·AI 가 '언제 마지막으로 정리된 기록인지' 글 단위로 읽을 수 있게 발행일로도 채운다.
    """
    return article.get('updated') or article.get('date') or None


def rss_date(value):
    """site.json 날짜를 RSS 2.0이 요구하는 RFC 2822 날짜로 바꾼다."""
    kst = timezone(timedelta(hours=9))
    day = parse_rss_day(value)
    return format_datetime(day.replace(tzinfo=kst) if day is not None else datetime.now(kst))


def latest_article_date(insights):
    """공개 글의 수정일(없으면 발행일) 중 가장 최근의 유효한 ISO 날짜를 고른다."""
    values = []
    for article in insights:
        day = article_iso_date(article)
        if day:
            values.append(day)
    return max(values) if values else None


def rss_markup(insights):
    """네이버가 새 인사이트 글을 발견할 수 있도록 RSS 2.0 XML 문자열을 만든다."""
    items = []
    # Keep the public archive discoverable as new cases arrive; callers pass only published entries.
    for a in insights:
        url = f'{BASE}/posts/{a["slug"]}.html'
        items.append(
            '    <item>\n'
            f'      <title>{esc(a.get("title"))}</title>\n'
            f'      <link>{url}</link>\n'
            f'      <guid isPermaLink="true">{url}</guid>\n'
            f'      <description>{esc(a.get("excerpt"))}</description>\n'
            f'      <pubDate>{rss_date(a.get("date"))}</pubDate>\n'
            '    </item>')
    freshness = latest_article_date(insights)
    built = rss_date(freshness)
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>만물인테리어 인사이트</title>
    <link>{BASE}/blog.html</link>
    <description>대전 만물인테리어의 시공 사례와 견적·계약·보증 안내</description>
    <language>ko-KR</language>
    <lastBuildDate>{built}</lastBuildDate>
    <atom:link href="{BASE}/rss.xml" rel="self" type="application/rss+xml" />
{chr(10).join(items)}
  </channel>
</rss>
'''


def write_rss(insights):
    """네이버가 새 인사이트 글을 발견할 수 있도록 RSS 2.0 피드를 만든다."""
    feed = rss_markup(insights)
    path = os.path.join(ROOT, 'rss.xml')
    with open(path, 'w', encoding='utf-8') as f:
        f.write(feed)
    print('생성: rss.xml(%d건)' % len(insights))


def article_html(a, insights, area_link=None, extras=None, titles=None, topic_links=None):
    url = f'{BASE}/posts/{a["slug"]}.html'
    shown = display_title(a, titles)          # 화면(<h1>·관련 글) — 15자 이내
    searched = seo_title(a, titles)           # 검색(<title>·OG·구조화 데이터) — 지역·세부 공정
    keywords, naver_blog = post_extras(a['slug'], extras)
    keywords_meta = f'\n  <meta name="keywords" content="{esc(", ".join(keywords))}" />' if keywords else ''
    extras_slot = extras_markup(keywords, naver_blog)
    extras_slot = f'\n          {extras_slot}' if extras_slot else ''
    img_abs = f'{BASE}/{a["image"]}' if a.get('image') else f'{BASE}/og-image.png'
    img_alt = a.get('imageAlt') or a['title']
    img_size = image_dimensions(a.get('image'))
    image_dimension_meta = (
        f'\n  <meta property="og:image:width" content="{img_size[0]}" />'
        f'\n  <meta property="og:image:height" content="{img_size[1]}" />'
        if img_size else ''
    )
    cover_img = (
        f'<img class="post-cover-image" src="../{esc(a["image"])}"{case_extra(a.get("image"), SIZES_POST, "../")} alt="{esc(a.get("imageAlt") or a["title"])}" loading="eager" fetchpriority="high" decoding="async">'
        if a.get('image') else '')
    # 문단마다 사진을 한 장 붙일 수 있다(선택). 표지 한 장만으로는 '무엇을 갈았는지'가
    # 안 보이는 현장 기록이 있어서, 해당 문단 바로 아래에 근거 사진을 둔다.
    def section_html(s):
        out = f'<h2>{esc(s.get("h"))}</h2>' + render_paragraphs(s.get('p'))
        if s.get('img'):
            cap = f'<figcaption>{esc(s["imgCaption"])}</figcaption>' if s.get('imgCaption') else ''
            out += (f'<figure class="post-figure"><img src="../{esc(s["img"])}"{case_extra(s.get("img"), SIZES_POST, "../")} '
                    f'alt="{esc(s.get("imgAlt") or s.get("h"))}" loading="lazy" decoding="async">{cap}</figure>')
        # 현장 동영상(선택). 누르기 전에는 포스터만 내려받는다(preload=none) — 폰 데이터를 아낀다.
        # 세로 촬영이면 videoOrientation:"portrait" 로 표시해 세로 상자로 그린다(css .post-figure video).
        if s.get('video'):
            vcap = f'<figcaption>{esc(s["videoCaption"])}</figcaption>' if s.get('videoCaption') else ''
            poster = f' poster="../{esc(s["videoPoster"])}"' if s.get('videoPoster') else ''
            orient = f' data-orientation="{esc(s["videoOrientation"])}"' if s.get('videoOrientation') else ''
            out += (f'<figure class="post-figure post-figure-video"><video controls preload="none" playsinline{poster}{orient} '
                    f'aria-label="{esc(s.get("videoAlt") or s.get("videoCaption") or s.get("h"))}">'
                    f'<source src="../{esc(s["video"])}" type="video/mp4">브라우저가 동영상 재생을 지원하지 않습니다.</video>{vcap}</figure>')
        return out

    body = '\n'.join(section_html(s) for s in (a.get('body') or []))

    summary_labels = (
        ('site', '현장'),
        ('issue', '문제'),
        ('work', '작업'),
        ('result', '결과'),
    )
    summary = a.get('caseSummary') or {}
    summary_html = ''
    if isinstance(summary, dict) and all(str(summary.get(key) or '').strip() for key, _ in summary_labels):
        summary_items = ''.join(
            '<div class="post-summary-item">'
            f'<dt>{label}</dt><dd>{esc(summary[key]).replace(chr(10), "<br>")}</dd>'
            '</div>'
            for key, label in summary_labels
        )
        summary_html = (
            '<section class="post-summary" aria-labelledby="caseSummaryTitle">'
            '<div class="post-summary-head">'
            '<span class="post-summary-kicker">작업 핵심</span>'
            '<h2 id="caseSummaryTitle">현장 작업 한눈에 보기</h2>'
            '</div>'
            f'<dl class="post-summary-grid">{summary_items}</dl>'
            '</section>'
        )
    summary_slot = f'\n          {summary_html}' if summary_html else ''

    # 현장 위치 — 단지 단위까지만 적는다. 동·호수는 고객 집을 특정하므로 넣지 않는다.
    # 지도 링크는 대표가 넣은 값을 그대로 쓰고, 없으면 단지명으로 네이버 지도 검색을
    # 걸어 준다(좌표를 지어내지 않는다).
    place = a.get('place') or {}
    place_html = ''
    if place.get('name'):
        map_url = place.get('mapUrl') or (
            'https://map.naver.com/p/search/' + quote(place['name'] if place.get('address')
                                                      else place['name']))
        place_html = (
            '<aside class="post-place">'
            f'<div class="pp-body"><span class="pp-label">현장 위치</span>'
            f'<b>{esc(place["name"])}</b>'
            + (f'<span class="pp-addr">{esc(place["address"])}</span>' if place.get('address') else '')
            + f'<span class="pp-note">{esc(place.get("note") or "단지 위치까지만 표기합니다. 동·호수와 고객 정보는 공개하지 않습니다.")}</span>'
            '</div>'
            f'<a class="pp-map" href="{esc(map_url)}" target="_blank" rel="noopener">네이버 지도에서 보기</a>'
            '</aside>')
        body = place_html + body
    service = article_service(a)
    related = select_related(a, insights)
    related_html = '\n'.join(f'''          <a class="insight-card" href="{esc(x['slug'])}.html">
            <span class="ic-cover" style="background:{shade_cover(x.get('cover'))}">{f'<img class="ic-image" src="../{esc(x["image"])}"{case_extra(x.get("image"), SIZES_CARD, "../")} alt="{esc(x.get("imageAlt") or x["title"])}" loading="lazy" decoding="async">' if x.get('image') else ''}<span class="ic-cat">{esc(x.get('category'))}</span></span>
            <span class="ic-body"><b>{esc(display_title(x, titles))}</b><span class="ic-meta">{esc(x.get('date'))} · {esc(x.get('readMin'))}분 읽기</span></span>
          </a>''' for x in related)
    ld_obj = {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        'headline': searched,
        'description': a.get('excerpt', ''),
        'articleSection': a.get('category', ''),
        'datePublished': a.get('date', ''),
        'image': img_abs,
        'author': {'@type': 'Organization', '@id': BUSINESS_ID, 'name': '만물인테리어', 'url': SITE_URL},
        'publisher': {'@type': 'Organization', '@id': BUSINESS_ID, 'name': '만물인테리어', 'url': SITE_URL},
        'mainEntityOfPage': url,
    }
    modified = article_modified_date(a)
    if modified:
        ld_obj['dateModified'] = modified
    if keywords:
        ld_obj['keywords'] = ', '.join(keywords)
    if place.get('name'):
        # 좌표는 확인된 값이 있을 때만 넣는다. 지어낸 좌표는 엉뚱한 곳으로 안내한다.
        loc = {'@type': 'Place', 'name': place['name']}
        if place.get('address'):
            loc['address'] = {'@type': 'PostalAddress', 'streetAddress': place['address'],
                              'addressCountry': 'KR'}
        ld_obj['contentLocation'] = loc
    ld = json.dumps(ld_obj, ensure_ascii=False)
    # 검색 결과의 경로 표시(홈 › 현장 기록 › 글). 글 하나가 어느 회사·어느 목록의 것인지 크롤러가 읽는다.
    # 주소는 canonical 과 같은 절대주소만 쓴다 — 상대주소는 검색엔진이 다른 페이지로 푼다.
    crumbs = json.dumps({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': '만물인테리어', 'item': BASE + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': '현장 기록', 'item': BASE + '/blog.html'},
            {'@type': 'ListItem', 'position': 3, 'name': searched, 'item': url},
        ],
    }, ensure_ascii=False)
    sources = a.get('sources') or []
    sources_html = ''
    if sources:
        items = ''.join(
            f'<li><a href="{esc(source.get("url"))}" target="_blank" rel="noopener noreferrer">'
            f'{esc(source.get("title") or source.get("url"))}</a></li>'
            for source in sources if source.get('url'))
        sources_html = (
            '\n            <aside class="post-sources" aria-label="공식 출처">'
            '<h2>공식 출처</h2>'
            f'<p>확인일 {esc(a.get("sourcesChecked"))}</p>'
            f'<ul>{items}</ul>'
            '</aside>')
    if service == 'leak':
        case_query = quote(str(a['slug']), safe='')
        cta_html = f'''<div class="post-cta">{consultation_markup(a)}
            <p data-service="leak">누수 원인과 필요한 공사 범위는 현장 확인 후 안내합니다.</p>
            <a href="../leak.html?case={case_query}#leakInquiry" class="btn btn-primary">누수 증상 남기기</a>
            <a href="tel:01023978629" class="btn btn-ghost">전화 상담</a>
          </div>'''
    else:
        cta_html = f'''<div class="post-cta">{consultation_markup(a)}
            <p data-service="interior">예상 범위는 참고용이며, 최종 범위·금액은 실측 후 확정됩니다.</p>
            <a href="../index.html#estimator" class="btn btn-primary">예상 범위 확인</a>
            <a href="../index.html#inquiry" class="btn btn-ghost">인테리어 상담</a>
          </div>'''
    # 이 글이 대전 구별 현장 기록 쪽(area/)에 들어 있으면 그 쪽으로 가는 길을 둔다(2026-11-25).
    if area_link:
        cta_html += (f'\n          <p class="post-area-link"><a href="../area/{esc(area_link[1])}.html">'
                     f'대전 {esc(area_link[0])} 현장 기록 모아 보기 →</a></p>')
    # 이 글이 주제별 현장 기록 쪽(topic/)에 들어 있으면 그 쪽들로 가는 길을 한 줄로 둔다(2026-12-12).
    # 구별 링크와 같은 CSS(.post-area-link)를 쓴다 — 새 CSS 없음. 이름은 쪽 제목('○○ 현장 기록') 그대로, 건수는 적지 않는다
    # (건수를 적으면 사례를 하나 올릴 때마다 같은 주제의 옛 글이 전부 바뀐다).
    if topic_links:
        cta_html += ('\n          <p class="post-area-link post-topic-links">공정·지역 모아 보기: '
                     + ' · '.join(f'<a href="../topic/{esc(slug)}.html">{esc(label)} 현장 기록</a>'
                                  for slug, label in topic_links)
                     + '</p>')

    return f'''<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{esc(searched)} · 만물인테리어</title>
  <meta name="description" content="{esc(a.get('excerpt'))}" />{keywords_meta}
  <meta name="theme-color" content="#b8895a" />
  <link rel="canonical" href="{url}" />
  <meta property="og:type" content="article" />
  <meta property="og:locale" content="ko_KR" />
  <meta property="og:site_name" content="만물인테리어" />
  <meta property="og:url" content="{url}" />
  <meta property="og:title" content="{esc(searched)} · 만물인테리어" />
  <meta property="og:description" content="{esc(a.get('excerpt'))}" />
  <meta property="og:image" content="{img_abs}" />{image_dimension_meta}
  <meta property="og:image:alt" content="{esc(img_alt)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{esc(searched)} · 만물인테리어" />
  <meta name="twitter:description" content="{esc(a.get('excerpt'))}" />
  <meta name="twitter:image" content="{img_abs}" />
  <meta name="twitter:image:alt" content="{esc(img_alt)}" />
  <link rel="icon" href="../assets/site/favicon.svg" type="image/svg+xml" />
  <link rel="icon" href="../assets/site/favicon-32.png" sizes="32x32" type="image/png" />
  <link rel="apple-touch-icon" href="../assets/site/apple-touch-icon.png" />
  <link rel="stylesheet" href="../css/styles.css?v={V}" />
  <link rel="stylesheet" href="../css/brand-system.css?v={V}" />
  <link rel="stylesheet" href="../css/site-polish.css?v={V_POLISH}" />
  <script type="application/ld+json">{ld}</script>
  <script type="application/ld+json">{crumbs}</script>
</head>
<body class="story-page">
  <a class="skip-link" href="#main">본문으로 건너뛰기</a>
  <header class="site-header" id="siteHeader">
    <div class="container header-inner">
      <a href="../index.html#top" class="logo" aria-label="만물인테리어 홈">
        <span class="logo-mark">萬</span>
        <span class="logo-text"><strong>만물인테리어</strong><em>인테리어·누수 전문</em></span>
      </a>
      <nav class="main-nav" id="mainNav" aria-label="주요 메뉴">
        <a href="../index.html">인테리어</a>
        <a href="../leak.html">누수·배관</a>
        <a href="../blog.html" aria-current="page">실제 사례</a>
        <a href="../office.html">관리사무소</a>
        <a href="../index.html#process">진행 순서</a>
        <a href="../index.html#inquiry">상담</a>
      </nav>
      <a href="../index.html#inquiry" class="btn btn-primary btn-sm header-cta">상담 신청</a>
      <button class="nav-toggle" id="navToggle" aria-label="메뉴 열기" aria-expanded="false" aria-controls="mainNav">
        <span></span><span></span><span></span>
      </button>
    </div>
  </header>

  <main id="main">
    <section class="section">
      <div class="container">
        <article class="post">
          <a class="post-back" href="../blog.html">← 인사이트 목록</a>
          <span class="post-cat">{esc(a.get('category'))}</span>
          <h1 class="post-title">{esc(shown)}</h1>
          <p class="post-meta">{esc(a.get('date'))} · {esc(a.get('readMin'))}분 읽기{(' · 수정 ' + esc(a['updated'])) if a.get('updated') and a['updated'] != a.get('date') else ''}</p>
          <div class="post-cover" style="background:{shade_cover(a.get('cover'))}">{cover_img}</div>{summary_slot}
          <div class="post-body">
            <p class="post-excerpt">{esc(a.get('excerpt'))}</p>
            {body}{sources_html}
          </div>{extras_slot}
          {cta_html}
        </article>
        <div class="post-related">
          <h3>다른 인사이트</h3>
          <div class="insights-grid">
{related_html}
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="container footer-inner">
      <span>© 만물인테리어 · 인테리어·누수 전문</span>
      <a href="../index.html">홈으로</a>
    </div>
  </footer>

  <nav class="mobile-service-dock" aria-label="빠른 상담">
    <a class="dock-leak" href="../leak.html#leakInquiry">💧 누수</a>
    <a href="../index.html#inquiry">🏠 인테리어</a>
    <a class="dock-call" href="tel:01023978629">📞 전화</a>
  </nav>

  <script>
  (function () {{
    var t = document.getElementById('navToggle'), n = document.getElementById('mainNav');
    if (!t || !n) return;
    t.addEventListener('click', function () {{
      var open = n.classList.toggle('open');
      t.setAttribute('aria-expanded', open);
    }});
  }})();
  </script>
</body>
</html>
'''


def case_search_text(a):
    """목록에 공개한 정보와 요약만 검색한다. 원본 현장 기록은 포함하지 않는다."""
    summary = a.get('caseSummary') or {}
    return ' '.join(str(value or '') for value in [
        a.get('title'), a.get('excerpt'), a.get('category'),
        *[summary.get(key) for key in ('site', 'issue', 'work', 'result')],
    ])


def title_map_markup(insights, titles=None):
    """blog.html 안에 두는 작은 제목 표 — js/blog.js 의 옛 글 보기(blog.html?post=)가 같은 화면 제목·검색 제목을 쓴다.
    표(scripts/post-short-titles.json)는 공개 산출물이 아니라서(scripts/ 는 공개하지 않는다) 화면에 필요한 값만 함께 굽는다."""
    table = {}
    for a in insights:
        shown = display_title(a, titles)
        searched = seo_title(a, titles)
        if shown != str(a.get('title') or '').strip() or searched != str(a.get('title') or '').strip():
            table[str(a.get('slug') or '')] = {'short': shown, 'seo': searched}
    return ('        <script type="application/json" id="caseTitleMap">'
            + json.dumps(table, ensure_ascii=False, separators=(',', ':')) + '</script>\n')


def blog_jsonld_markup(insights, titles=None):
    """blog.html 머리의 구조화 데이터 — CollectionPage + BreadcrumbList(홈 › 현장 기록).

    area/·topic/ 쪽에는 CollectionPage + BreadcrumbList 가 있는데 상위 허브인 blog.html 에만 없었다(2026-12-19).
    목록(ItemList)은 area/·topic/ 쪽과 같은 꼴로 공개 글 전체를 싣는다. 업체 노드는 index.html 의 @id 참조다.
    """
    url = f'{BASE}/blog.html'
    collection = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        '@id': url + '#webpage',
        'name': '대전 누수·배관·인테리어 현장 기록',
        'url': url,
        'description': '대전 누수·배관·욕실방수·미장 현장 기록과 인테리어 공정·견적·보증 안내. 동·호수와 고객 정보는 공개하지 않습니다.',
        'inLanguage': 'ko-KR',
        'publisher': {'@id': BUSINESS_ID},
        'breadcrumb': {'@id': url + '#breadcrumb'},
        'mainEntity': {
            '@type': 'ItemList',
            'numberOfItems': len(insights),
            'itemListElement': [
                {'@type': 'ListItem', 'position': i + 1, 'url': f'{BASE}/posts/{a["slug"]}.html', 'name': a.get('title')}
                for i, a in enumerate(insights)],
        },
    }
    crumbs = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        '@id': url + '#breadcrumb',
        'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': '만물인테리어', 'item': SITE_URL},
            {'@type': 'ListItem', 'position': 2, 'name': '현장 기록', 'item': url},
        ],
    }
    return ('  <script type="application/ld+json">' + script_json(collection) + '</script>\n'
            + '  <script type="application/ld+json">' + script_json(crumbs) + '</script>\n')


def apply_blog_jsonld(html_src, insights, titles=None):
    """blog.html 글자에서 blog-jsonld 표시 사이를 구조화 데이터로 바꾼다(표시가 없으면 </head> 앞에 넣는다)."""
    inner = BLOG_JSONLD_START + '\n' + blog_jsonld_markup(insights, titles) + BLOG_JSONLD_END
    start = html_src.find(BLOG_JSONLD_START)
    end = html_src.find(BLOG_JSONLD_END, start + len(BLOG_JSONLD_START)) if start >= 0 else -1
    if start >= 0 and end >= 0:
        return html_src[:start] + inner + html_src[end + len(BLOG_JSONLD_END):]
    at = html_src.find('</head>')
    if at < 0:
        return html_src
    return html_src[:at] + inner + '\n' + html_src[at:]


def write_blog_jsonld(insights, titles=None):
    path = os.path.join(ROOT, 'blog.html')
    with open(path, encoding='utf-8') as f:
        html_src = f.read()
    new = apply_blog_jsonld(html_src, insights, titles)
    if new == html_src:
        print('blog.html 구조화 데이터 변경 없음')
        return False
    with open(path, 'w', encoding='utf-8') as f:
        f.write(new)
    print('생성: blog.html 구조화 데이터(CollectionPage·BreadcrumbList)')
    return True


def list_markup(insights, area_pages=None, topic_pages=None, titles=None):
    """js/blog.js 의 renderList 와 **같은 구조**의 목록 마크업.

    area_pages(선택, 2026-11-25): [(구, 쪽 slug, 사례 글 목록)] — 머리 아래에 대전 구별 현장 기록 링크를 둔다.
    topic_pages(선택, 2026-12-11): [(쪽 slug, 주제, 사례 글 목록)] — 구별 링크 아래에 주제별 현장 기록 링크를 둔다.

    왜 정적으로 만드나: blog.html 은 서버 HTML 에 <h1>도 글 링크도 없고
    '불러오는 중…' 한 줄뿐이라, JS 를 안 돌리는 크롤러에게는 빈 페이지다.
    sitemap 에 홈 다음 순위(priority 0.8)로 올려두고도 8편으로 가는 내부 링크가
    JS 실행 후에만 생겨, 개별 글로 넘어갈 경로 자체가 없었다.

    blog.js 검색은 이 정적 카드와 대표 선택을 그대로 읽어 필터·정렬한다.
    전체도 분야별로 묶는다. 대표는 실제 작업으로 유지하고 분야 안에서 최신순이다.
    """
    # 최신 정보 글을 실제 시공으로 소개하지 않는다. 날짜 정렬은 호출자가
    # 유지하고, 확인된 작업 요약이 있는 첫 실제 사례만 대표로 분리한다.
    featured = next((a for a in insights
                     if a.get('caseSummary') and case_group(a) != 'info'), None)
    groups = [('leak', '누수·배관'), ('interior', '인테리어'), ('info', '정보')]
    # 최신 대표 사례가 인테리어여도 화면은 누수 분야부터 나온다.
    # 날짜나 대표 여부가 아니라 실제 렌더 순서의 첫 사진을 우선 로딩한다.
    display_order = []
    for key, _ in groups:
        if featured and case_group(featured) == key:
            display_order.append(featured)
        display_order.extend(a for a in insights if a is not featured and case_group(a) == key)
    priority_article = next((a for a in display_order if a.get('image')), None)
    featured_html = ''
    if featured:
        featured_image = ''
        if featured.get('image'):
            priority = (' loading="eager" fetchpriority="high"'
                        if featured is priority_article else ' loading="lazy"')
            featured_image = ('<img class="ic-image" src="%s"%s alt="%s"%s decoding="async">'
                              % (esc(featured['image']),
                                 case_extra(featured.get('image'), '(max-width: 1160px) 94vw, 1112px'),
                                 esc(featured.get('imageAlt') or featured.get('title')), priority))
        featured_html = (
            '        <a class="insight-featured" href="posts/%s.html" data-group="%s" data-date="%s" data-search="%s">\n'
            '          <span class="ic-cover" style="background:%s">%s<span class="ic-cat">최신 현장 · %s</span></span>\n'
            '          <span class="ic-body"><span class="eyebrow">FEATURED CASE</span><b>%s</b>'
            '<span class="ic-excerpt">%s</span><span class="ic-meta">%s · %s분 읽기</span>'
            '<span class="ic-readmore" aria-hidden="true">현장 기록 보기 ↗</span></span>\n'
            '        </a>' % (
                esc(featured.get('slug')), case_group(featured), esc(featured.get('date')), esc(case_search_text(featured)),
                shade_cover(featured.get('cover') or '#d8c3a5'),
                featured_image, esc(featured.get('category')), esc(display_title(featured, titles)), esc(featured.get('excerpt')),
                esc(featured.get('date')), esc(featured.get('readMin'))))

    cards = {key: [] for key, _ in groups}
    for a in insights:
        if a is featured:
            continue
        img = ''
        if a.get('image'):
            priority = (' loading="eager" fetchpriority="high"'
                        if a is priority_article else ' loading="lazy"')
            img = ('<img class="ic-image" src="%s"%s alt="%s"%s decoding="async">'
                   % (esc(a['image']), case_extra(a.get('image'), SIZES_CARD),
                      esc(a.get('imageAlt') or a.get('title')), priority))
        cards[case_group(a)].append(
            '          <a class="insight-card" href="posts/%s.html" data-group="%s" data-date="%s" data-search="%s">\n'
            '            <span class="ic-cover" style="background:%s">%s<span class="ic-cat">%s</span></span>\n'
            '            <span class="ic-body">\n'
            '              <b>%s</b>\n'
            '              <span class="ic-excerpt">%s</span>\n'
            '              <span class="ic-meta"><span>%s · %s분 읽기</span><span class="ic-readmore" aria-hidden="true">기록 읽기 ↗</span></span>\n'
            '            </span>\n'
            '          </a>' % (
                esc(a.get('slug')), case_group(a), esc(a.get('date')), esc(case_search_text(a)),
                shade_cover(a.get('cover') or '#d8c3a5'), img,
                esc(a.get('category')), esc(display_title(a, titles)), esc(a.get('excerpt')),
                esc(a.get('date')), esc(a.get('readMin'))))
    grouped_html = ''
    descriptions = {
        'leak': '원인 확인부터 배관·방수 보수까지, 현장에서 진행한 작업을 살펴보세요.',
        'interior': '공간을 만드는 공정과 자재·마감의 변화를 사진으로 확인하세요.',
        'info': '견적·계약·보증, 공사를 시작하기 전에 알아둘 내용을 모았습니다.',
    }
    for key, label in groups:
        count = sum(1 for a in insights if case_group(a) == key)
        slot = ('        <div id="caseFeaturedSlot">\n' + featured_html + '\n        </div>\n'
                if featured and case_group(featured) == key else '')
        grouped_html += (
            f'        <section class="case-category-section" data-case-group="{key}" aria-labelledby="caseGroup-{key}"'
            + (' hidden' if not count else '') + '>\n'
            f'          <h2 class="case-category-heading" id="caseGroup-{key}">{label} <span data-case-group-count>{count}건</span></h2>\n'
            f'          <p class="case-category-description">{descriptions[key]}</p>\n'
            + slot + '          <div class="insights-grid">\n' + '\n'.join(cards[key])
            + '\n          </div>\n        </section>\n')
    return (
        '      <div class="container" id="blogRoot">\n'
        + title_map_markup(insights, titles) +
        '        <div class="case-editorial-header">\n'
        '        <div class="section-head">\n'
        '          <span class="eyebrow">ACTUAL WORK</span>\n'
        '          <h1>대전 누수·배관·인테리어 — 현장에서 한 일을 사진과 함께 기록합니다</h1>\n'
        '          <p class="section-sub">대전 누수·배관 실제 현장과 인테리어 공정, 견적·보증 안내를 분야별로 확인하세요.</p>\n'
        '        </div>\n'
        '        <aside class="case-archive-summary" aria-label="공개 기록 분야별 편수">\n'
        '          <p>시공 사례와 공사 안내 · 공개 기록</p><dl>\n'
        + ''.join(f'            <div><dt>{label}</dt><dd>{sum(1 for a in insights if case_group(a) == key)}<small>편</small></dd></div>\n'
                  for key, label in groups) +
        '          </dl>\n'
        '        </aside>\n'
        '        </div>\n'
        + area_nav_markup(area_pages) + topic_nav_markup(topic_pages) +
        '        <form class="case-finder" id="caseFinder" role="search" aria-label="시공 사례 검색" hidden>\n'
        '          <div class="case-finder-fields">\n'
        '            <div class="case-search-field"><label for="caseSearch">어떤 현장을 찾으세요?</label>\n'
        '              <input id="caseSearch" type="search" maxlength="120" placeholder="아파트명·지역·작업명 검색" aria-describedby="caseSearchHint" autocomplete="off">\n'
        '              <p id="caseSearchHint">예: 금호한사랑, 중구 난방관, 지하실 배관</p></div>\n'
        '            <div class="case-sort-field"><label for="caseSort">정렬</label><select id="caseSort"><option value="newest">최신순</option><option value="oldest">오래된순</option></select></div>\n'
        '          </div>\n'
        '        <div class="case-filter-bar" role="group" aria-label="사례 분야 선택">\n'
        '          <button type="button" class="case-filter" data-case-filter="all" aria-pressed="true">전체</button>\n'
        '          <button type="button" class="case-filter" data-case-filter="leak" aria-pressed="false">누수·배관</button>\n'
        '          <button type="button" class="case-filter" data-case-filter="interior" aria-pressed="false">인테리어</button>\n'
        '          <button type="button" class="case-filter" data-case-filter="info" aria-pressed="false">정보</button>\n'
        '        </div>\n'
        '          <div class="case-finder-footer"><span>전체는 분야별로 묶고, 각 분야 안에서 정렬합니다.</span><button type="button" class="case-reset" data-case-reset>전체 보기</button></div>\n'
        '        </form>\n'
        f'        <p class="case-filter-status" id="caseFilterStatus" aria-live="polite">전체 {len(insights)}건</p>\n'
        '        <section class="case-empty" id="caseEmpty" aria-labelledby="caseEmptyTitle" hidden><h2 id="caseEmptyTitle">조건에 맞는 사례가 없습니다</h2><p>아파트명이나 작업명을 짧게 입력하거나, 다른 분야를 선택해 보세요.</p><div class="case-empty-actions"><button type="button" class="btn btn-primary" data-case-reset>전체 사례 다시 보기</button><a class="btn btn-ghost" id="caseEmptyInquiry" href="leak.html#leakInquiry">누수·배관 상담</a></div></section>\n'
        + grouped_html +
        '      </div>')


def write_blog_list(insights, area_pages=None, topic_pages=None, titles=None):
    """blog.html 의 #blogRoot 블록을 정적 목록으로 교체한다."""
    path = os.path.join(ROOT, 'blog.html')
    with open(path, encoding='utf-8') as f:
        html_src = f.read()
    start = html_src.find('      <div class="container" id="blogRoot">')
    if start < 0:
        print('건너뜀: blog.html 에서 #blogRoot 블록을 찾지 못했습니다')
        return False
    # 줄 시작에 앵커한다. 그냥 find('      </div>')는 부분문자열 검색이라
    # 8칸 들여쓴 '        </div>' 안의 6칸 패턴에 먼저 걸린다 — 그 결과
    # 실행할 때마다 옛 목록 한 벌이 컨테이너 밖에 남아 페이지에 쌓였다
    # (실제로 4벌까지 쌓인 채 배포돼 있었다).
    end = html_src.find('\n      </div>', start)
    if end < 0:
        print('건너뜀: #blogRoot 닫는 태그를 찾지 못했습니다')
        return False
    end += len('\n      </div>')
    new = html_src[:start] + list_markup(insights, area_pages, topic_pages, titles) + html_src[end:]
    if new == html_src:
        print('blog.html 변경 없음')
        return False
    with open(path, 'w', encoding='utf-8') as f:
        f.write(new)
    print('생성: blog.html 목록(%d건 정적)' % len(insights))
    return True


# ---------------------------------------------------------------------------
# 대전 구별 현장 기록 쪽(area/daejeon-<구>.html) — 2026-11-25
#
# 정본은 scripts/post-areas.json {slug: {gu, dong?}} 이다(insights 를 고치면 기존 글 고정 검사가 줄줄이 깨지므로
# 옆 파일로 둔다). 구는 글의 제목·소개·장소·요약·본문에 '○구' 또는 그 구의 동이 분명히 적힌 사례만 넣는다 —
# 짐작 금지, 대전 밖·불확실은 넣지 않는다(scripts/ensure-area-pages.mjs 가 글자로 다시 확인).
# 쪽은 실제 사례(caseSummary 있는 공개 글)가 AREA_MIN_CASES 건 이상인 구만 만든다(얇은 지역 쪽 방지).
# 쪽 내용은 사실만: 그 구의 사례 목록(제목·소개·날짜·공정)·기록에 적힌 동네·서비스 링크·연락처. 지어낸 문장 금지.
# sitemap.xml 은 손으로(각 쪽 lastmod = 그 구 사례의 최신 수정일), ensure-area-pages 가 맞는지 본다.
# ---------------------------------------------------------------------------
AREA_GU = (('중구', 'jung-gu'), ('서구', 'seo-gu'), ('유성구', 'yuseong-gu'), ('대덕구', 'daedeok-gu'), ('동구', 'dong-gu'))
AREA_MIN_CASES = 3


def load_post_areas():
    path = os.path.join(ROOT, 'scripts', 'post-areas.json')
    if not os.path.exists(path):
        return {}
    with open(path, encoding='utf-8') as f:
        data = json.load(f)
    return data if isinstance(data, dict) else {}


REDIRECT_SLUG = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*$')


def load_post_redirects():
    """옮긴 글 주소(2026-11-28) — scripts/post-redirects.json 의 {옛 slug: {to, also?, since?}}.
    '_' 로 시작하는 키는 설명이다. 파일이 없으면 빈 표."""
    path = os.path.join(ROOT, 'scripts', 'post-redirects.json')
    if not os.path.exists(path):
        return {}
    with open(path, encoding='utf-8') as f:
        data = json.load(f)
    if not isinstance(data, dict):
        return {}
    return {k: v for k, v in data.items() if not k.startswith('_')}


def check_post_redirects(redirects, insights):
    """옛 주소는 공개 글이 아니어야 하고, 이동할 글은 공개 글이어야 한다. 어긋나면 생성을 멈춘다."""
    live = {a['slug'] for a in insights}
    for old, r in redirects.items():
        targets = [r.get('to') if isinstance(r, dict) else None, *((r.get('also') or []) if isinstance(r, dict) else [])]
        if not REDIRECT_SLUG.match(old) or not all(isinstance(t, str) and REDIRECT_SLUG.match(t) for t in targets):
            raise SystemExit(f'post-redirects.json: slug 형식이 잘못됐다 — {old}')
        if old in live:
            raise SystemExit(f'post-redirects.json: {old} 는 아직 공개 글이다 — 옮긴 주소 표에서 빼라')
        missing = [t for t in targets if t not in live]
        if missing:
            raise SystemExit(f'post-redirects.json: {old} 가 가리키는 글이 공개 글이 아니다 — {", ".join(missing)}')


def redirect_html(old, r, insights):
    """옛 글 주소에 남기는 작은 이동 쪽 — 검색 제외(noindex)·canonical 은 새 글·곧바로 이동(meta refresh).
    자바스크립트·추적 없이 동작하고, 이동이 막힌 브라우저를 위해 새 글 링크를 함께 둔다."""
    by_slug = {a['slug']: a for a in insights}
    to = by_slug[r['to']]
    links = '\n'.join(
        f'      <li><a href="{esc(s)}.html">{esc(by_slug[s]["title"])}</a></li>'
        for s in [r['to'], *(r.get('also') or [])])
    return f'''<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, follow" />
  <title>글 주소가 바뀌었습니다 · 만물인테리어</title>
  <link rel="canonical" href="{BASE}/posts/{esc(to['slug'])}.html" />
  <meta http-equiv="refresh" content="0; url={esc(to['slug'])}.html" />
  <link rel="icon" href="../assets/site/favicon.svg" type="image/svg+xml" />
  <link rel="icon" href="../assets/site/favicon-32.png" sizes="32x32" type="image/png" />
  <link rel="apple-touch-icon" href="../assets/site/apple-touch-icon.png" />
</head>
<body>
  <main>
    <h1>글 주소가 바뀌었습니다</h1>
    <p>이 사례는 세대별 글로 나눠 다시 올렸습니다. 잠시 뒤 새 글로 이동합니다.</p>
    <ul>
{links}
    </ul>
    <p><a href="../blog.html">실제 사례 목록 보기</a></p>
  </main>
</body>
</html>
'''


def area_pages_for(insights, areas):
    """[(구, 쪽 slug, [글])] — 사례 AREA_MIN_CASES 건 이상인 구만, 구 순서 고정, 글은 insights 순서(최신순)."""
    pages = []
    for gu, key in AREA_GU:
        items = [a for a in insights
                 if isinstance(areas.get(a.get('slug')), dict) and areas[a['slug']].get('gu') == gu
                 and a.get('caseSummary') and a.get('published', True) is not False]
        if len(items) >= AREA_MIN_CASES:
            pages.append((gu, 'daejeon-' + key, items))
    return pages


def area_lastmod(items):
    """그 구 사례 글의 최신 수정일(없으면 작업일) — sitemap lastmod 와 같은 값."""
    return latest_article_date(items)


def area_nav_markup(area_pages):
    if not area_pages:
        return ''
    links = ''.join(
        f'          <a href="area/{esc(slug)}.html">대전 {esc(gu)} <small>{len(items)}건</small></a>\n'
        for gu, slug, items in area_pages)
    return ('        <nav class="case-area-links" aria-label="대전 구별 현장 기록">\n'
            '          <span>대전 구별 기록</span>\n' + links +
            '        </nav>\n')


def area_dong_summary(items, areas):
    """post-areas.json 에 동이 적힌 글만 동별로 센다. 동이 없는 글은 세지 않는다 —
    '동 이름 없이 구만' 이라고 쓰면 '신탄진' 처럼 동네 이름을 적은 글을 틀리게 말하게 된다(2026-11-25 검토)."""
    counts = {}
    for a in items:
        dong = str((areas.get(a['slug']) or {}).get('dong') or '').strip()
        if dong:
            counts[dong] = counts.get(dong, 0) + 1
    return ' · '.join(f'{dong} {n}건' for dong, n in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0])))


def collection_groups(items):
    """[(묶음 키, 이름, 건수)] — 건수가 있는 묶음만(누수·배관 / 인테리어 / 정보)."""
    groups = [(key, label, sum(1 for a in items if case_group(a) == key))
              for key, label in (('leak', '누수·배관'), ('interior', '인테리어'), ('info', '정보'))]
    return [g for g in groups if g[2]]


def collection_page_html(*, url, title, name, desc, lead, eyebrow, about, items, meta_of, extra_line='', others_html='',
                         body_class='stories-page area-page', titles=None):
    """사례 글 묶음 쪽 한 장 — 대전 구별 쪽(area/)과 주제별 쪽(topic/)이 같이 쓴다(2026-12-11 에 area_html 에서 떼어 냄, 구별 쪽 글자는 그대로).
    name = h1·구조화 데이터 이름, lead = 머리 아래 한 문단(사실만), meta_of(글) = 카드 아래 줄(날짜 등), extra_line = 사례 목록 위에 두는 한 줄(HTML)."""
    n = len(items)
    groups = collection_groups(items)
    days = sorted(str(a.get('date') or '') for a in items)
    first_day, last_day = days[0], days[-1]
    lead_image = next((a for a in items if a.get('image')), None)
    img_abs = f'{BASE}/{lead_image["image"]}' if lead_image else f'{BASE}/og-image.png'
    img_alt = (lead_image.get('imageAlt') or lead_image.get('title')) if lead_image else '만물인테리어'
    img_size = image_dimensions(lead_image.get('image')) if lead_image else (1200, 630)
    image_dimension_meta = (
        f'\n  <meta property="og:image:width" content="{img_size[0]}" />'
        f'\n  <meta property="og:image:height" content="{img_size[1]}" />'
        if img_size else '')
    cards = []
    for i, a in enumerate(items):
        img = ''
        if a.get('image'):
            loading = ' loading="eager"' if i == 0 else ' loading="lazy"'
            img = (f'<img class="ic-image" src="../{esc(a["image"])}"{case_extra(a.get("image"), SIZES_CARD, "../")} '
                   f'alt="{esc(a.get("imageAlt") or a.get("title"))}"{loading} decoding="async">')
        cards.append(
            f'          <a class="insight-card" href="../posts/{esc(a["slug"])}.html" data-group="{case_group(a)}">\n'
            f'            <span class="ic-cover" style="background:{shade_cover(a.get("cover") or "#d8c3a5")}">{img}<span class="ic-cat">{esc(a.get("category"))}</span></span>\n'
            '            <span class="ic-body">\n'
            f'              <b>{esc(display_title(a, titles))}</b>\n'
            f'              <span class="ic-excerpt">{esc(a.get("excerpt"))}</span>\n'
            f'              <span class="ic-meta"><span>{meta_of(a)}</span><span class="ic-readmore" aria-hidden="true">기록 읽기 ↗</span></span>\n'
            '            </span>\n'
            '          </a>')
    facts = ''.join(f'<div><dt>{label}</dt><dd>{count}건</dd></div>' for _, label, count in groups)
    has_leak = any(case_group(a) == 'leak' for a in items)
    has_interior = any(case_group(a) != 'leak' for a in items)
    cta_lines = ''
    if has_leak:
        cta_lines += '\n            <p data-service="leak">누수 원인과 필요한 공사 범위는 현장 확인 후 안내합니다.</p>'
    if has_interior:
        cta_lines += '\n            <p data-service="interior">예상 범위는 참고용이며, 최종 범위·금액은 실측 후 확정됩니다.</p>'
    collection = json.dumps({
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        'name': name,
        'url': url,
        'description': desc,
        'about': about,
        'mainEntity': {
            '@type': 'ItemList',
            'numberOfItems': n,
            'itemListElement': [
                {'@type': 'ListItem', 'position': i + 1, 'url': f'{BASE}/posts/{a["slug"]}.html', 'name': a.get('title')}
                for i, a in enumerate(items)],
        },
    }, ensure_ascii=False)
    crumbs = json.dumps({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': '만물인테리어', 'item': BASE + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': '현장 기록', 'item': BASE + '/blog.html'},
            {'@type': 'ListItem', 'position': 3, 'name': name, 'item': url},
        ],
    }, ensure_ascii=False)
    # 글 제목이 <script> 안의 JSON-LD 로 들어간다 — '<'·'>'·'&' 를 \\u 꼴로 바꿔 script 를 닫지 못하게 한다(JSON 값은 같다).
    collection = collection.replace('&', '\\u0026').replace('<', '\\u003c').replace('>', '\\u003e')
    crumbs = crumbs.replace('&', '\\u0026').replace('<', '\\u003c').replace('>', '\\u003e')
    card_html = '\n'.join(cards)
    return f'''<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{esc(title)} · 만물인테리어</title>
  <meta name="description" content="{esc(desc)}" />
  <meta name="theme-color" content="#b8895a" />
  <link rel="canonical" href="{url}" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="ko_KR" />
  <meta property="og:site_name" content="만물인테리어" />
  <meta property="og:url" content="{url}" />
  <meta property="og:title" content="{esc(title)} · 만물인테리어" />
  <meta property="og:description" content="{esc(desc)}" />
  <meta property="og:image" content="{img_abs}" />{image_dimension_meta}
  <meta property="og:image:alt" content="{esc(img_alt)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{esc(title)} · 만물인테리어" />
  <meta name="twitter:description" content="{esc(desc)}" />
  <meta name="twitter:image" content="{img_abs}" />
  <meta name="twitter:image:alt" content="{esc(img_alt)}" />
  <link rel="icon" href="../assets/site/favicon.svg" type="image/svg+xml" />
  <link rel="icon" href="../assets/site/favicon-32.png" sizes="32x32" type="image/png" />
  <link rel="apple-touch-icon" href="../assets/site/apple-touch-icon.png" />
  <link rel="stylesheet" href="../css/styles.css?v={V}" />
  <link rel="stylesheet" href="../css/brand-system.css?v={V}" />
  <link rel="stylesheet" href="../css/site-polish.css?v={V_POLISH}" />
  <link rel="alternate" type="application/rss+xml" title="만물인테리어 현장 기록" href="../rss.xml" />
  <script type="application/ld+json">{collection}</script>
  <script type="application/ld+json">{crumbs}</script>
</head>
<body class="{body_class}">
  <a class="skip-link" href="#main">본문으로 건너뛰기</a>
  <header class="site-header" id="siteHeader">
    <div class="container header-inner">
      <a href="../index.html#top" class="logo" aria-label="만물인테리어 홈">
        <span class="logo-mark">萬</span>
        <span class="logo-text"><strong>만물인테리어</strong><em>인테리어·누수 전문</em></span>
      </a>
      <nav class="main-nav" id="mainNav" aria-label="주요 메뉴">
        <a href="../index.html">인테리어</a>
        <a href="../leak.html">누수·배관</a>
        <a href="../blog.html" aria-current="page">실제 사례</a>
        <a href="../office.html">관리사무소</a>
        <a href="../index.html#process">진행 순서</a>
        <a href="../index.html#inquiry">상담</a>
      </nav>
      <a href="../index.html#inquiry" class="btn btn-primary btn-sm header-cta">상담 신청</a>
      <button class="nav-toggle" id="navToggle" aria-label="메뉴 열기" aria-expanded="false" aria-controls="mainNav">
        <span></span><span></span><span></span>
      </button>
    </div>
  </header>

  <main id="main">
    <section class="section">
      <div class="container">
        <a class="post-back" href="../blog.html">← 현장 기록 목록</a>
        <div class="area-head">
          <span class="eyebrow">{esc(eyebrow)}</span>
          <h1>{esc(name)}</h1>
          <p class="area-lead">{esc(lead)}</p>
        </div>
        <dl class="area-facts"><div><dt>기록</dt><dd>{n}건</dd></div>{facts}<div><dt>기록 날짜</dt><dd>{esc(first_day)} ~ {esc(last_day)}</dd></div></dl>
{extra_line}        <div class="insights-grid area-case-grid">
{card_html}
        </div>
        <div class="post-cta area-cta">{cta_lines}
            <a href="../leak.html#leakInquiry" class="btn btn-primary">누수 증상 남기기</a>
            <a href="../index.html#inquiry" class="btn btn-ghost">인테리어 상담</a>
            <a href="tel:01023978629" class="btn btn-ghost">전화 010-2397-8629</a>
        </div>{others_html}
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="container footer-inner">
      <span>© 만물인테리어 · 인테리어·누수 전문</span>
      <a href="../index.html">홈으로</a>
    </div>
  </footer>

  <nav class="mobile-service-dock" aria-label="빠른 상담">
    <a class="dock-leak" href="../leak.html#leakInquiry">💧 누수</a>
    <a href="../index.html#inquiry">🏠 인테리어</a>
    <a class="dock-call" href="tel:01023978629">📞 전화</a>
  </nav>

  <script>
  (function () {{
    var t = document.getElementById('navToggle'), n = document.getElementById('mainNav');
    if (!t || !n) return;
    t.addEventListener('click', function () {{
      var open = n.classList.toggle('open');
      t.setAttribute('aria-expanded', open);
    }});
  }})();
  </script>
</body>
</html>
'''


def area_html(gu, page_slug, items, area_pages, areas, titles=None):
    url = f'{BASE}/area/{page_slug}.html'
    n = len(items)
    groups = collection_groups(items)
    days = sorted(str(a.get('date') or '') for a in items)
    first_day, last_day = days[0], days[-1]
    title = f'대전 {gu} 현장 기록 {n}건'
    desc = (f'만물인테리어가 대전 {gu}에서 작업한 현장 기록 {n}건({first_day}~{last_day})을 모았습니다. '
            + ', '.join(f'{label} {count}건' for _, label, count in groups) + '.')

    def meta_of(a):
        dong = str((areas.get(a['slug']) or {}).get('dong') or '').strip()
        return esc(a.get('date')) + (f' · {esc(dong)}' if dong else '')
    others = ''.join(
        f'<li><a href="{esc(slug)}.html">대전 {esc(other_gu)} <small>{len(other_items)}건</small></a></li>'
        for other_gu, slug, other_items in area_pages if slug != page_slug)
    others_html = (f'\n        <nav class="area-others" aria-label="대전 다른 구 현장 기록"><h2>대전 다른 구 현장 기록</h2><ul>{others}</ul></nav>'
                   if others else '')
    dong_summary = area_dong_summary(items, areas)
    dong_line = (f'        <p class="area-dongs">글에 동 이름이 적힌 기록: {esc(dong_summary)}</p>\n'
                 if dong_summary else '')
    return collection_page_html(
        url=url, title=title, name=f'대전 {gu} 현장 기록', desc=desc,
        lead=(f'만물인테리어가 대전 {gu}에서 작업한 현장 기록 {n}건을 최신순으로 모았습니다. '
              '각 기록에 적힌 동네·단지와 작업 내용 그대로이며, 동·호수와 고객 정보는 공개하지 않습니다.'),
        eyebrow='DAEJEON AREA RECORD', about={'@type': 'Place', 'name': f'대전광역시 {gu}'},
        items=items, meta_of=meta_of, extra_line=dong_line, others_html=others_html, titles=titles)


def write_area_pages(area_pages, areas, titles=None):
    """area/daejeon-<구>.html 을 만든다. 대상이 아닌 남은 쪽은 지우지 않고 알린다(ensure-area-pages 가 막는다)."""
    outdir = os.path.join(ROOT, 'area')
    os.makedirs(outdir, exist_ok=True)
    known = set()
    for gu, slug, items in area_pages:
        path = os.path.join(outdir, slug + '.html')
        with open(path, 'w', encoding='utf-8') as f:
            f.write(area_html(gu, slug, items, area_pages, areas, titles))
        known.add(slug + '.html')
        print('생성: area/%s.html(대전 %s 사례 %d건, lastmod %s)' % (slug, gu, len(items), area_lastmod(items)))
    for fn in sorted(os.listdir(outdir)):
        if fn.endswith('.html') and fn not in known:
            print('확인 필요: area/%s 은 생성 대상이 아니다(사례 %d건 미만) — 지우지 않았다. 대표 확인 뒤 옮기거나 정리하세요' % (fn, AREA_MIN_CASES))

# ---------------------------------------------------------------------------
# 주제별 현장 기록 쪽(topic/<slug>.html) — 2026-12-11
#
# 정본은 scripts/post-topics.json {slug: {label, word, in, kind}} 이다('_' 로 시작하는 키는 설명).
# 글을 고르는 규칙은 '글자'뿐이다 — 공개된 실제 사례(caseSummary 있는 글) 가운데 제목(in 에 "place" 가 있으면 장소 이름도)에
# word 가 그대로 적힌 글만 넣는다. 본문에 한 번 스친 낱말이나 분류('방수·설비')로는 넣지 않는다(짐작 금지 —
# scripts/ensure-topic-pages.mjs 가 글자로 다시 확인). kind 는 "work"(공정 낱말)·"place"(지역 이름) 둘이고 머리 문장만 다르다.
# 쪽은 사례가 TOPIC_MIN_CASES 건 이상인 주제만 만든다(얇은 쪽 방지). 쪽 내용은 사실만: 사례 목록(제목·소개·날짜·공정)·
# 서비스 링크·연락처. 꼴과 CSS 는 구별 쪽(area/)과 같은 것을 쓴다(collection_page_html — 새 CSS 없음).
# 길: blog.html 목록 머리(구별 기록 링크 아래)·sitemap.xml·그 쪽에 든 사례 글 끝의 '공정·지역 모아 보기' 줄(2026-12-12,
# article_html 의 topic_links — 구별 '모아 보기' 링크 바로 아래).
# ---------------------------------------------------------------------------
TOPIC_MIN_CASES = 3
TOPIC_SLUG = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
TOPIC_KINDS = ('work', 'place')


def load_post_topics():
    path = os.path.join(ROOT, 'scripts', 'post-topics.json')
    if not os.path.exists(path):
        return {}
    with open(path, encoding='utf-8') as f:
        data = json.load(f)
    if not isinstance(data, dict):
        return {}
    return {k: v for k, v in data.items() if not k.startswith('_')}


def topic_matches(a, topic):
    """제목(주제가 장소 이름도 보라고 하면 장소 이름도)에 주제 낱말이 글자 그대로 있는가."""
    word = str(topic.get('word') or '')
    if not word:
        return False
    texts = [str(a.get('title') or '')]
    if 'place' in (topic.get('in') or ()):
        texts.append(str((a.get('place') or {}).get('name') or ''))
    return any(word in text for text in texts)


def topic_pages_for(insights, topics):
    """[(쪽 slug, 주제, [글])] — 사례 TOPIC_MIN_CASES 건 이상인 주제만, 표에 적힌 순서, 글은 insights 순서(최신순)."""
    pages = []
    for slug, topic in topics.items():
        if (not TOPIC_SLUG.match(slug) or not isinstance(topic, dict) or topic.get('kind') not in TOPIC_KINDS
                or not str(topic.get('label') or '').strip() or not str(topic.get('word') or '').strip()):
            raise SystemExit(f'post-topics.json: 주제 꼴이 잘못됐다 — {slug}')
        items = [a for a in insights
                 if a.get('caseSummary') and a.get('published', True) is not False and topic_matches(a, topic)]
        if len(items) >= TOPIC_MIN_CASES:
            pages.append((slug, topic, items))
    return pages


def topic_links_by_slug(topic_pages):
    """{글 slug: [(쪽 slug, 주제 이름)]} — 글이 들어 있는 주제별 쪽만, 표에 적힌 순서. 글 끝 '모아 보기' 줄이 쓴다."""
    links = {}
    for slug, topic, items in topic_pages:
        for a in items:
            links.setdefault(a['slug'], []).append((slug, str(topic['label']).strip()))
    return links


def topic_lastmod(items):
    """그 주제 사례 글의 최신 수정일(없으면 작업일) — sitemap lastmod 와 같은 값."""
    return latest_article_date(items)


def subject_particle(word):
    """받침이 있으면 '이', 없으면 '가'(한글로 끝나지 않으면 '이(가)')."""
    last = word[-1:] if word else ''
    if not ('가' <= last <= '힣'):
        return '이(가)'
    return '이' if (ord(last) - 0xAC00) % 28 else '가'


def topic_nav_markup(topic_pages):
    if not topic_pages:
        return ''
    links = ''.join(
        f'          <a href="topic/{esc(slug)}.html">{esc(topic["label"])} <small>{len(items)}건</small></a>\n'
        for slug, topic, items in topic_pages)
    return ('        <nav class="case-area-links case-topic-links" aria-label="공정·지역별 현장 기록">\n'
            '          <span>공정·지역 모아 보기</span>\n' + links +
            '        </nav>\n')


def topic_html(page_slug, topic, items, topic_pages, titles=None):
    url = f'{BASE}/topic/{page_slug}.html'
    n = len(items)
    label = str(topic['label']).strip()
    word = str(topic['word']).strip()
    groups = collection_groups(items)
    days = sorted(str(a.get('date') or '') for a in items)
    first_day, last_day = days[0], days[-1]
    name = f'{label} 현장 기록'
    if topic.get('kind') == 'place':
        head = f'만물인테리어가 {label}에서 작업한 현장 기록 {n}건'
        about = {'@type': 'Place', 'name': label}
        eyebrow = 'AREA RECORD'
    else:
        head = f"만물인테리어의 현장 기록 가운데 제목에 '{word}'{subject_particle(word)} 들어간 {n}건"
        about = {'@type': 'Thing', 'name': label}
        eyebrow = 'WORK RECORD'
    desc = (f'{head}({first_day}~{last_day})을 모았습니다. '
            + ', '.join(f'{group_label} {count}건' for _, group_label, count in groups) + '.')
    others = ''.join(
        f'<li><a href="{esc(slug)}.html">{esc(other["label"])} <small>{len(other_items)}건</small></a></li>'
        for slug, other, other_items in topic_pages if slug != page_slug)
    others_html = (f'\n        <nav class="area-others" aria-label="다른 모아 보기"><h2>다른 모아 보기</h2><ul>{others}</ul></nav>'
                   if others else '')
    return collection_page_html(
        url=url, title=f'{name} {n}건', name=name, desc=desc,
        lead=f'{head}을 최신순으로 모았습니다. 각 기록에 적힌 동네·단지와 작업 내용 그대로이며, 동·호수와 고객 정보는 공개하지 않습니다.',
        eyebrow=eyebrow, about=about, items=items, meta_of=lambda a: esc(a.get('date')),
        others_html=others_html, body_class='stories-page area-page topic-page', titles=titles)


def write_topic_pages(topic_pages, titles=None):
    """topic/<slug>.html 을 만든다. 대상이 아닌 남은 쪽은 지우지 않고 알린다(ensure-topic-pages 가 막는다)."""
    outdir = os.path.join(ROOT, 'topic')
    if not topic_pages and not os.path.isdir(outdir):
        return
    os.makedirs(outdir, exist_ok=True)
    known = set()
    for slug, topic, items in topic_pages:
        path = os.path.join(outdir, slug + '.html')
        with open(path, 'w', encoding='utf-8') as f:
            f.write(topic_html(slug, topic, items, topic_pages, titles))
        known.add(slug + '.html')
        print('생성: topic/%s.html(%s 사례 %d건, lastmod %s)' % (slug, topic['label'], len(items), topic_lastmod(items)))
    for fn in sorted(os.listdir(outdir)):
        if fn.endswith('.html') and fn not in known:
            print('확인 필요: topic/%s 은 생성 대상이 아니다(사례 %d건 미만이거나 표에 없음) — 지우지 않았다. 대표 확인 뒤 옮기거나 정리하세요' % (fn, TOPIC_MIN_CASES))


LEAK_REVIEWS_START = '  <!-- leak-reviews:start'
LEAK_REVIEWS_END = '  <!-- leak-reviews:end -->'


def leak_review_cards(reviews):
    """site.json reviews 중 누수 후기(service "leak")만 카드로 만든다.

    후기 글·이름·현장은 손님이 쓴 글이라 전부 escape 한다. 별점은 1~5 정수일 때만 그린다.
    이름은 scripts/new-review.mjs 가 성+○○ 로 가린 값이고, ensure-review-intake 가 다시 본다.
    """
    cards = []
    for r in reviews or []:
        if not isinstance(r, dict) or r.get('service') != 'leak':
            continue
        text = str(r.get('text') or '').strip()
        name = str(r.get('name') or '').strip()
        if not text or not name:
            continue
        rating = r.get('rating')
        stars = ''
        if isinstance(rating, int) and not isinstance(rating, bool) and 1 <= rating <= 5:
            stars = ('<div class="leak-review-stars" aria-label="별점 %d점">%s%s</div>'
                     % (rating, '★' * rating, '☆' * (5 - rating)))
        who = ' · '.join(x for x in (str(r.get('space') or '').strip(), str(r.get('date') or '').strip()) if x)
        cards.append('      <article class="leak-review">' + stars
                     + f'<p>“{esc(text)}”</p><div class="leak-review-who"><b>{esc(name)}</b>'
                     + (f'<small>{esc(who)}</small>' if who else '') + '</div></article>')
    return cards


def leak_reviews_markup(reviews):
    """leak.html 의 누수 후기 칸 한 벌(시작·끝 표시 포함). 누수 후기가 0건이면 hidden 으로 숨긴다."""
    cards = leak_review_cards(reviews)
    hidden = '' if cards else ' hidden'
    return (
        LEAK_REVIEWS_START + ' — scripts/prerender-posts.py 가 data/site.json reviews 중 service "leak" 만 그린다. 손으로 고치지 마라(0건이면 hidden). -->\n'
        f'  <section class="section leak-reviews-section" id="leakReviews" aria-labelledby="leak-reviews-title"{hidden}>\n'
        '    <div class="section-heading centered-heading"><div class="section-kicker">REVIEWS</div>'
        '<h2 id="leak-reviews-title">누수·배관 공사 <em>고객 후기</em></h2></div>\n'
        '    <div class="leak-review-grid">\n'
        + ''.join(card + '\n' for card in cards) +
        '    </div>\n'
        '    <p class="leak-review-note">대표가 확인한 실제 후기만 올리고, 이름은 성만 보이게 가립니다. <a href="review.html">후기 남기기</a></p>\n'
        '  </section>\n'
        + LEAK_REVIEWS_END)


def write_leak_reviews(reviews):
    """leak.html 의 leak-reviews 표시 사이를 site.json reviews 로 다시 그린다(2026-11-25).

    leak.html 은 손으로 고치는 페이지지만 이 칸만 생성물이다 — 누수 페이지는 500KB 가 넘는
    site.json 을 받지 않으므로(누수 접수 색인과 같은 이유) 후기를 정적으로 박아 둔다.
    """
    path = os.path.join(ROOT, 'leak.html')
    with open(path, encoding='utf-8') as f:
        src = f.read()
    start = src.find(LEAK_REVIEWS_START)
    end = src.find(LEAK_REVIEWS_END, start)
    if start < 0 or end < 0:
        print('건너뜀: leak.html 에서 leak-reviews 표시를 찾지 못했습니다')
        return False
    new = src[:start] + leak_reviews_markup(reviews) + src[end + len(LEAK_REVIEWS_END):]
    if new == src:
        print('leak.html 후기 칸 변경 없음')
        return False
    with open(path, 'w', encoding='utf-8') as f:
        f.write(new)
    print('생성: leak.html 후기 칸(누수 후기 %d건)' % len(leak_review_cards(reviews)))
    return True


# ---------------------------------------------------------------------------
# 누수 쪽(leak.html #cases '실제 현장 기록') 카드 — 2026-11-29 부터 생성물
#
# 예전에는 사례를 올릴 때마다 카드를 손으로 한 장 넣고 ensure-promo-pages 의 카드 수 핀을 올렸다. 이제 정본은
# scripts/leak-cards.json(옛 카드 순서·카드 없는 옛 글·글별 칸) + data/site.json 이고, 이 함수가 카드 칸을 다시 그린다.
# 규칙: 모든 공개 누수 글에 카드 한 장(noCard 의 옛 글만 뺀다). order 의 옛 카드는 그 순서 그대로, 그 밖의 글은
# 목록 순서(날짜 내림차순)로 하나씩 '이 날짜보다 오래된 첫 카드 앞'에 끼운다 — scripts/lib/case-checks.cjs leakCardPlan 과 같다.
# 새 카드의 짧은 말(caption)은 표지 사진 문단 제목, 위치 줄(small)은 '장소 · 날짜 기록'(안내 글은 '누수·배관 안내 글 · 날짜').
# ---------------------------------------------------------------------------
LEAK_CARDS_PATH = os.path.join(ROOT, 'scripts', 'leak-cards.json')
LEAK_CARD_BUTTON_CASE = '현장 기록 보기'
LEAK_CARD_BUTTON_GUIDE = '안내 글 읽기'
LEAK_CARD_ARROW = ('<svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="m7.5 4.5 5 5.5-5 5.5" '
                   'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>')
SIZES_LEAK_CARD = '(max-width: 720px) 94vw, 300px'
LEAK_CASES_SECTION = '<section class="section cases-section" id="cases">'
LEAK_CASES_GRID = '<div class="case-grid">\n'
LEAK_CASES_GRID_END = '    </div>\n    <div class="case-actions">'


def load_leak_cards(path=LEAK_CARDS_PATH):
    try:
        with open(path, encoding='utf-8') as f:
            data = json.load(f)
    except FileNotFoundError:
        return {}
    return data if isinstance(data, dict) else {}


def leak_card_plan(insights, data):
    """카드를 붙일 글 목록(순서대로). insights 는 생성기 목록 순서(공개 글·날짜 내림차순)."""
    by_slug = {a['slug']: a for a in insights}
    no_card = data.get('noCard') or {}
    plan = [by_slug[s] for s in (data.get('order') or []) if s in by_slug and article_service(by_slug[s]) == 'leak']
    legacy = {a['slug'] for a in plan}
    for a in insights:
        if article_service(a) != 'leak' or a['slug'] in legacy or a['slug'] in no_card:
            continue
        at = next((i for i, x in enumerate(plan) if str(x.get('date') or '') < str(a.get('date') or '')), len(plan))
        plan.insert(at, a)
    return plan


def leak_card_defaults(a):
    """새 카드의 기본 칸 — 지어내지 않고 글에 있는 말만 쓴다."""
    cover = next((s for s in (a.get('body') or []) if s.get('img') and s.get('img') == a.get('image')), None)
    head = re.sub(r'^\d+\.\s*', '', str((cover or {}).get('h') or '')).split(' — ')[0].strip()
    caption = head or str(a.get('imageAlt') or '').split(' — ')[0].strip() or str(a.get('title') or '')
    place = str((a.get('place') or {}).get('name') or '').strip()
    if a.get('caseSummary'):
        return {'caption': caption, 'small': f"{place or '실제 현장'} · {a.get('date')} 기록", 'button': LEAK_CARD_BUTTON_CASE}
    return {'caption': caption, 'small': f"누수·배관 안내 글 · {a.get('date')}", 'button': LEAK_CARD_BUTTON_GUIDE}


def leak_card_html(a, fields=None, titles=None):
    """카드 한 장. fields = scripts/leak-cards.json cards[slug] — html 이면 그 줄 그대로(옛 카드), 아니면 틀에 칸을 채운다."""
    fields = fields or {}
    if fields.get('html'):
        return '\n'.join(fields['html']) + '\n'
    f = leak_card_defaults(a)
    f.update({k: fields[k] for k in ('caption', 'small', 'button') if fields.get(k)})
    img = str(a.get('image') or '')
    m = CASE_RE.match(img)
    srcset = (f' srcset="assets/cases/resized/{m.group(1)}-480w.jpg 480w, assets/cases/resized/{m.group(1)}-960w.jpg 960w"'
              f' sizes="{SIZES_LEAK_CARD}"') if m else ''
    size = image_dimensions(img)
    dims = f' width="{size[0]}" height="{size[1]}"' if size else ''
    slug = esc(a['slug'])
    label = '사례 읽기' if a.get('caseSummary') else '안내 글 읽기'
    return (
        '          <article class="case-card registered-case">\n'
        f'            <a class="case-photo-pair" href="posts/{slug}.html" aria-label="{esc(a.get("title"))} {label}">\n'
        f'              <figure><img src="{esc(img)}"{srcset}{dims} loading="lazy" decoding="async" alt="{esc(a.get("imageAlt") or a.get("title"))}" />'
        f'<figcaption>{esc(f["caption"])}</figcaption></figure>\n'
        '            </a>\n'
        '            <div class="case-copy">\n'
        f'              <small>{esc(f["small"])}</small>\n'
        f'              <h3>{esc(display_title(a, titles))}</h3>\n'
        f'              <p>{esc(a.get("excerpt"))}</p>\n'
        f'              <a class="text-button" href="posts/{slug}.html">{esc(f["button"])}{LEAK_CARD_ARROW}</a>\n'
        '            </div>\n'
        '          </article>\n')


def write_leak_cards(insights, titles=None):
    """leak.html #cases 카드 칸을 다시 그린다. 카드를 붙인 글 목록을 돌려준다(누수 쪽 sitemap lastmod 에 쓴다)."""
    data = load_leak_cards()
    plan = leak_card_plan(insights, data)
    cards = data.get('cards') or {}
    path = os.path.join(ROOT, 'leak.html')
    with open(path, encoding='utf-8') as f:
        src = f.read()
    section = src.find(LEAK_CASES_SECTION)
    grid = src.find(LEAK_CASES_GRID, section)
    end = src.find(LEAK_CASES_GRID_END, grid)
    if section < 0 or grid < 0 or end < 0:
        print('건너뜀: leak.html 에서 #cases 카드 칸을 찾지 못했습니다')
        return plan
    grid += len(LEAK_CASES_GRID)
    markup = ''.join(leak_card_html(a, cards.get(a['slug']), titles) for a in plan)
    new = src[:grid] + markup + src[end:]
    if new == src:
        print('leak.html 카드 칸 변경 없음(%d장)' % len(plan))
        return plan
    with open(path, 'w', encoding='utf-8') as f:
        f.write(new)
    print('생성: leak.html 카드 칸(%d장)' % len(plan))
    return plan


# ---------------------------------------------------------------------------
# 홈(index.html #realWork '최근 현장 기록') 카드 — 2026-12-11 부터 생성물
#
# 왜: 홈의 실제 사례는 손으로 적은 글 링크 3건과 옛 카드 3장뿐이라, 새 사례를 올려도 홈은 그대로였다(12월 글 9편이 홈에 없었다).
# 규칙: 공개 글 가운데 인테리어 현장 기록(사례 요약 있음 · 목록 묶음 'interior' · 표지가 assets/cases/*.jpg)을 목록 순서(날짜 내림차순)로 보며
#   같은 장소(place.name)는 가장 최근 글 한 편만, HOME_LATEST_COUNT 장을 고른다 — scripts/lib/case-checks.cjs homeLatestPlan 과 같다.
#   누수 글은 누수 쪽(leak.html #cases)에 카드가 있으므로 홈 칸에는 넣지 않는다. 장소 이름이 없는 글은 그 글 하나를 한 장소로 본다.
# 카드 말: 굵은 줄 = 제목의 '｜' 앞, 작은 줄 = '｜' 뒤(없으면 소개글), 사진 꼬리표 = '실제 현장 · 날짜' — 지어내지 않고 글에 있는 말만 쓴다.
# index.html 은 손으로 고치는 페이지지만 home-latest-cases 표시 사이만 생성물이다(표시가 없으면 건너뛴다 — tests/published-posts.test.cjs 가 잡는다).
# ---------------------------------------------------------------------------
HOME_LATEST_COUNT = 3
HOME_LATEST_START = '        <!-- home-latest-cases:start'
HOME_LATEST_END = '        <!-- home-latest-cases:end -->'
HOME_LATEST_BUTTON = '현장 기록 보기'


def home_latest_plan(insights):
    """홈 '최근 현장 기록' 카드를 붙일 글 목록(순서대로). insights 는 생성기 목록 순서(공개 글·날짜 내림차순)."""
    plan, seen = [], set()
    for a in insights:
        summary = a.get('caseSummary')
        if not (isinstance(summary, dict) and summary) or case_group(a) != 'interior':
            continue
        if not CASE_RE.match(str(a.get('image') or '')):
            continue
        name = str((a.get('place') or {}).get('name') or '').strip()
        key = 'place:' + name if name else 'slug:' + str(a.get('slug'))
        if key in seen:
            continue
        seen.add(key)
        plan.append(a)
        if len(plan) == HOME_LATEST_COUNT:
            break
    return plan


def home_latest_fields(a, titles=None):
    """카드의 굵은 줄·작은 줄 — 굵은 줄은 화면 제목(15자 이내), 작은 줄은 글 제목의 '｜' 뒤(없으면 소개글)."""
    title = str(a.get('title') or '').strip()
    head, _, tail = title.partition(TITLE_BREAK)
    head, tail = head.strip(), tail.strip()
    # 홈 카드 자격은 사례 글뿐이다 — 그 밖(안내 글)이면 '｜' 앞을 그대로 쓴다.
    shown = display_title(a, titles) if a.get('caseSummary') else ''
    return {'title': shown or head or title, 'desc': tail or str(a.get('excerpt') or '').strip()}


def home_latest_card_html(a, titles=None):
    f = home_latest_fields(a, titles)
    img = str(a.get('image') or '')
    slug = esc(a['slug'])
    return (
        f'            <a class="real-work-card" href="posts/{slug}.html">\n'
        f'              <span class="real-work-photo"><img src="{esc(img)}"{case_extra(img, SIZES_CARD)} loading="lazy" decoding="async"'
        f' alt="{esc(a.get("imageAlt") or a.get("title"))}" /><em>실제 현장 · {esc(a.get("date"))}</em></span>\n'
        f'              <span class="real-work-copy"><strong>{esc(f["title"])}</strong><small>{esc(f["desc"])}</small><b>{HOME_LATEST_BUTTON} →</b></span>\n'
        '            </a>\n')


def home_latest_markup(plan, titles=None):
    """index.html 의 '최근 현장 기록' 칸 한 벌(시작·끝 표시 포함). 붙일 글이 없으면 hidden 으로 숨긴다."""
    hidden = '' if plan else ' hidden'
    return (
        HOME_LATEST_START + ' — scripts/prerender-posts.py 가 data/site.json 의 최근 인테리어 현장 기록으로 그린다(같은 장소는 최근 글 한 편). 손으로 고치지 마라. -->\n'
        f'        <div class="real-work-latest" id="latestCases"{hidden}>\n'
        '          <div class="real-work-latest-head">\n'
        '            <h3 id="latestCasesTitle">최근 현장 기록</h3>\n'
        '            <a class="service-case-link" href="blog.html?category=interior">인테리어 사례 모아보기 →</a>\n'
        '          </div>\n'
        '          <div class="real-work-grid" id="latestCasesGrid">\n'
        + ''.join(home_latest_card_html(a, titles) for a in plan) +
        '          </div>\n'
        '        </div>\n'
        + HOME_LATEST_END)


def write_home_latest(insights, titles=None):
    """index.html 의 home-latest-cases 표시 사이를 다시 그린다. 카드를 붙인 글 목록을 돌려준다(홈 sitemap lastmod 에 쓴다).

    칸을 그리지 못했으면(파일·표시 없음) 빈 목록 — 홈에 없는 카드 때문에 sitemap 홈 줄 날짜를 올리지 않는다.
    """
    plan = home_latest_plan(insights)
    path = os.path.join(ROOT, 'index.html')
    try:
        with open(path, encoding='utf-8') as f:
            src = f.read()
    except FileNotFoundError:
        print('건너뜀: index.html 이 없습니다')
        return []
    start = src.find(HOME_LATEST_START)
    end = src.find(HOME_LATEST_END, start)
    if start < 0 or end < 0:
        print('건너뜀: index.html 에서 home-latest-cases 표시를 찾지 못했습니다')
        return []
    new = src[:start] + home_latest_markup(plan, titles) + src[end + len(HOME_LATEST_END):]
    if new == src:
        print('index.html 최근 현장 기록 칸 변경 없음(%d장)' % len(plan))
        return plan
    with open(path, 'w', encoding='utf-8') as f:
        f.write(new)
    print('생성: index.html 최근 현장 기록 칸(%d장)' % len(plan))
    return plan


# ---------------------------------------------------------------------------
# sitemap.xml — 2026-11-29 부터 이 함수가 글·목록·구별 쪽 줄을 맞춘다(그 밖의 줄은 손대지 않는다)
#   blog.html lastmod = 공개 글의 최신 수정일(없으면 작업일), leak.html = 누수 쪽 카드 글의 최신 수정일,
#   홈(맨 위 줄) = 홈 '최근 현장 기록' 카드 글의 최신 수정일(2026-12-11 — 지금 값이 더 늦으면 그대로 둔다. 홈은 손으로도 고치는 페이지다),
#   area/<구>.html = 그 구 사례의 최신 수정일, posts/<slug>.html = 수정일(없으면 작업일) — 지금 값이 더 늦으면 그대로 둔다(옛 글 몇 편은
#   사이트 전체 손질 날짜가 적혀 있다). 공개 글이 아닌 posts/ 줄은 뺀다. 새 글 줄은 목록 순서로 다음 글 줄 바로 앞에 넣는다.
#   새 구별 쪽 줄은 구 순서대로 구별 쪽 줄들 사이(없으면 blog.html 줄 뒤)에 넣는다.
#   topic/<slug>.html(2026-12-11) = 그 주제 사례의 최신 수정일. 새 주제별 쪽 줄은 주제별 쪽 줄들 뒤(없으면 구별 쪽 줄들 뒤, 그것도 없으면 blog.html 줄 뒤)에 넣는다.
# ---------------------------------------------------------------------------
SITEMAP_URL_BLOCK = re.compile(r'  <url>\n(?:    [^\n]*\n)*?  </url>\n')


def sitemap_block(rel, lastmod, changefreq, priority):
    return (f'  <url>\n    <loc>{BASE}/{rel}</loc>\n    <lastmod>{lastmod}</lastmod>\n'
            f'    <changefreq>{changefreq}</changefreq>\n    <priority>{priority}</priority>\n  </url>\n')


def update_sitemap(src, insights, area_pages, carded, home=None, topic_pages=None):
    """sitemap.xml 글자를 받아 새 글자를 돌려준다(쓰지 않는다 — 시험하기 쉽게). home = 홈 '최근 현장 기록' 카드 글 목록,
    topic_pages = 주제별 현장 기록 쪽 목록."""
    first = src.find('  <url>\n')
    tail = src.rfind('</urlset>')
    if first < 0 or tail < 0:
        return src
    blocks = SITEMAP_URL_BLOCK.findall(src, first, tail)
    if src[:first] + ''.join(blocks) + src[tail:] != src:
        print('건너뜀: sitemap.xml 의 <url> 줄 꼴이 예상과 다릅니다')
        return src
    rel_of = lambda block: (re.search(r'<loc>' + re.escape(BASE) + r'/([^<]*)</loc>', block) or [None, None])[1]

    def set_lastmod(block, day, keep_later=False):
        old = (re.search(r'<lastmod>([^<]*)</lastmod>', block) or [None, ''])[1]
        if not day or (keep_later and re.match(r'^\d{4}-\d{2}-\d{2}$', old) and old > day):
            return block
        return re.sub(r'<lastmod>[^<]*</lastmod>', f'<lastmod>{day}</lastmod>', block, count=1)

    published = {a['slug']: a for a in insights}
    area_days = {f'area/{slug}.html': area_lastmod(items) for _, slug, items in area_pages}
    topic_days = {f'topic/{slug}.html': topic_lastmod(items) for slug, _, items in (topic_pages or [])}
    page_days = {'blog.html': latest_article_date(insights), 'leak.html': latest_article_date(carded)}
    home_day = latest_article_date(home or [])
    out = []
    for block in blocks:
        rel = rel_of(block)
        if rel in page_days:
            block = set_lastmod(block, page_days[rel])
        elif rel == '':
            block = set_lastmod(block, home_day, keep_later=True)
        elif rel in area_days:
            block = set_lastmod(block, area_days[rel])
        elif rel in topic_days:
            block = set_lastmod(block, topic_days[rel])
        elif rel and rel.startswith('posts/') and rel.endswith('.html'):
            a = published.get(rel[len('posts/'):-len('.html')])
            if not a:
                continue
            block = set_lastmod(block, str(a.get('updated') or a.get('date') or ''), keep_later=True)
        out.append(block)
    # 새 글 — 목록 순서로 다음 글 줄 바로 앞(다음 글이 없으면 마지막 글 줄 뒤)
    for k, a in enumerate(insights):
        rel = f"posts/{a['slug']}.html"
        if any(rel_of(b) == rel for b in out):
            continue
        new_block = sitemap_block(rel, str(a.get('updated') or a.get('date')), 'monthly', '0.7')
        at = None
        for later in insights[k + 1:]:
            hit = next((i for i, b in enumerate(out) if rel_of(b) == f"posts/{later['slug']}.html"), None)
            if hit is not None:
                at = hit
                break
        if at is None:
            post_rows = [i for i, b in enumerate(out) if (rel_of(b) or '').startswith('posts/')]
            at = post_rows[-1] + 1 if post_rows else len(out)
        out.insert(at, new_block)
    # 새 구별 쪽 — 구 순서(AREA_GU)대로 구별 쪽 줄들 사이, 구별 쪽 줄이 없으면 blog.html 줄 뒤
    gu_rank = {'daejeon-' + key: i for i, (_, key) in enumerate(AREA_GU)}

    def area_slug(block):
        rel = rel_of(block) or ''
        return rel[len('area/'):-len('.html')] if rel.startswith('area/') and rel.endswith('.html') else None
    for _, slug, items in area_pages:
        if any(area_slug(b) == slug for b in out):
            continue
        later = [i for i, b in enumerate(out) if area_slug(b) in gu_rank and gu_rank[area_slug(b)] > gu_rank[slug]]
        areas = [i for i, b in enumerate(out) if area_slug(b)]
        blog = next((i for i, b in enumerate(out) if rel_of(b) == 'blog.html'), len(out) - 1)
        at = later[0] if later else (areas[-1] + 1 if areas else blog + 1)
        out.insert(at, sitemap_block(f'area/{slug}.html', area_lastmod(items), 'monthly', '0.6'))
    # 새 주제별 쪽 — 표에 적힌 순서대로 주제별 쪽 줄들 뒤, 없으면 구별 쪽 줄들 뒤, 그것도 없으면 blog.html 줄 뒤
    for rel, day in topic_days.items():
        if any(rel_of(b) == rel for b in out):
            continue
        topics = [i for i, b in enumerate(out) if (rel_of(b) or '').startswith('topic/')]
        areas = [i for i, b in enumerate(out) if area_slug(b)]
        blog = next((i for i, b in enumerate(out) if rel_of(b) == 'blog.html'), len(out) - 1)
        at = (topics[-1] if topics else areas[-1] if areas else blog) + 1
        out.insert(at, sitemap_block(rel, day, 'monthly', '0.6'))
    return src[:first] + ''.join(out) + src[tail:]


def write_sitemap(insights, area_pages, carded, home=None, topic_pages=None):
    path = os.path.join(ROOT, 'sitemap.xml')
    with open(path, encoding='utf-8') as f:
        src = f.read()
    new = update_sitemap(src, insights, area_pages, carded, home, topic_pages)
    if new == src:
        print('sitemap.xml 변경 없음')
        return False
    with open(path, 'w', encoding='utf-8') as f:
        f.write(new)
    print('생성: sitemap.xml(글·목록·구별 쪽·주제별 쪽 줄)')
    return True


def write_leak_case_index(insights):
    """누수 접수 폼이 500KB가 넘는 site.json 전체를 받지 않도록
    공개 누수 사례의 식별자와 제목만 따로 제공한다.
    """
    leak_cases = [a for a in insights if article_service(a) == 'leak']
    # Python의 안정 정렬로 동일 날짜에서는 slug 오름차순,
    # 날짜는 최신순으로 고정해 재생성해도 파일이 바뀌지 않게 한다.
    leak_cases.sort(key=lambda a: str(a.get('slug') or ''))
    leak_cases.sort(key=lambda a: str(a.get('date') or ''), reverse=True)
    payload = {
        'version': 1,
        'cases': [
            {
                'slug': str(a.get('slug') or ''),
                'title': str(a.get('title') or ''),
                'service': 'leak',
                'published': True,
            }
            for a in leak_cases
        ],
    }
    path = os.path.join(ROOT, 'data', 'leak-case-index.json')
    # 2026-11-12: 들여쓰기 없이 한 줄로 쓴다. 누수 사례 49건에서 들여쓰기본이 10,900바이트가 되어
    # ensure-leak-case-index 의 10KB 예산(접수 폼이 받는 작은 색인)을 넘었다 — 키·순서·내용은 그대로.
    # 2026-11-18: 52건에서 한 줄본도 10KB 를 넘어 예산을 16KB 로 올렸다(ensure-leak-case-index).
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    print('생성: data/leak-case-index.json(%d건)' % len(leak_cases))


def main():
    with open(os.path.join(ROOT, 'data', 'site.json'), encoding='utf-8') as f:
        site = json.load(f)
    insights = site.get('insights', [])
    reviews = site.get('reviews', [])
    # 초안은 공개 data/site.json 안에 있어도 목록·정적 글로 만들지 않는다.
    # published 가 없던 기존 글은 하위 호환으로 공개 상태다.
    insights = [a for a in insights if a.get('published', True) is not False]
    insights = sorted(insights, key=lambda a: str(a.get('date') or ''), reverse=True)
    areas = load_post_areas()
    area_pages = area_pages_for(insights, areas)
    area_link_by_slug = {a['slug']: (gu, slug) for gu, slug, items in area_pages for a in items}
    topic_pages = topic_pages_for(insights, load_post_topics())
    titles = load_short_titles()
    topic_links = topic_links_by_slug(topic_pages)
    outdir = os.path.join(ROOT, 'posts')
    os.makedirs(outdir, exist_ok=True)
    known = set()
    for a in insights:
        path = os.path.join(outdir, a['slug'] + '.html')
        with open(path, 'w', encoding='utf-8') as f:
            f.write(article_html(a, insights, area_link_by_slug.get(a['slug']), titles=titles, topic_links=topic_links.get(a['slug'])))
        known.add(a['slug'] + '.html')
        print('생성:', os.path.relpath(path, ROOT))
    # 2026-11-28: 공개한 뒤 내린 글의 옛 주소는 새 글로 보내는 작은 쪽으로 남긴다(scripts/post-redirects.json).
    redirects = load_post_redirects()
    check_post_redirects(redirects, insights)
    for old, r in redirects.items():
        path = os.path.join(outdir, old + '.html')
        with open(path, 'w', encoding='utf-8') as f:
            f.write(redirect_html(old, r, insights))
        known.add(old + '.html')
        print('생성(옮긴 주소):', os.path.relpath(path, ROOT), '→', r['to'])
    # 삭제된 글의 잔여 페이지 정리
    for fn in os.listdir(outdir):
        if fn.endswith('.html') and fn not in known:
            os.remove(os.path.join(outdir, fn))
            print('삭제(글 없음):', 'posts/' + fn)
    write_blog_list(insights, area_pages, topic_pages, titles)
    write_blog_jsonld(insights, titles)
    write_rss(insights)
    write_leak_case_index(insights)
    write_leak_reviews(reviews)
    carded = write_leak_cards(insights, titles)
    home = write_home_latest(insights, titles)
    write_area_pages(area_pages, areas, titles)
    write_topic_pages(topic_pages, titles)
    write_sitemap(insights, area_pages, carded, home, topic_pages)
    print(f'완료 · {len(insights)}건')


if __name__ == '__main__':
    main()
