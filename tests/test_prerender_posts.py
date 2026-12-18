import importlib.util
from html.parser import HTMLParser
import pathlib
import html
import unittest


ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    'manmool_prerender_posts',
    ROOT / 'scripts' / 'prerender-posts.py',
)
PRERENDER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(PRERENDER)


class ArticleServiceTests(unittest.TestCase):
    def test_explicit_supported_service_wins(self):
        self.assertEqual(
            PRERENDER.article_service({'service': 'interior', 'category': '방수·설비'}),
            'interior',
        )
        self.assertEqual(
            PRERENDER.article_service({'service': 'leak', 'category': '인테리어'}),
            'leak',
        )

    def test_category_fallback_is_only_for_missing_service(self):
        self.assertEqual(PRERENDER.article_service({'category': '방수·설비'}), 'leak')
        self.assertEqual(
            PRERENDER.article_service({'service': '', 'category': '방수·설비'}),
            'interior',
        )
        self.assertEqual(
            PRERENDER.article_service({'service': 'unsupported', 'category': '누수탐지·수리'}),
            'interior',
        )


class ParagraphTests(unittest.TestCase):
    def test_blank_lines_are_semantic_paragraphs(self):
        self.assertEqual(PRERENDER.render_paragraphs(' 첫 문단\n두 줄\n\n다음 문단 '),
                         '<p>첫 문단<br>두 줄</p><p>다음 문단</p>')

    def test_crlf_whitespace_and_empty_paragraphs(self):
        self.assertEqual(PRERENDER.render_paragraphs('\r\nA\r\n \t\r\n\r\nB\r\n'),
                         '<p>A</p><p>B</p>')
        self.assertEqual(PRERENDER.render_paragraphs(' \n\n '), '')
        self.assertEqual(PRERENDER.render_paragraphs(None), '')

    def test_text_cannot_inject_markup(self):
        self.assertEqual(PRERENDER.render_paragraphs('<img onerror="bad()"> &\n\n끝'),
                         '<p>&lt;img onerror=&quot;bad()&quot;&gt; &amp;</p><p>끝</p>')


class PostExtrasTests(unittest.TestCase):
    """2026-11-22 글 끝 관련 검색어·네이버 블로그 링크(scripts/post-extras.json)."""

    def test_keywords_are_trimmed_deduped_and_capped(self):
        extras = {'a': {'keywords': [' 대전  누수 ', '대전 누수', ''] + [f'키워드{i}' for i in range(12)]}}
        keywords, blog = PRERENDER.post_extras('a', extras)
        self.assertEqual(keywords[0], '대전 누수')
        self.assertEqual(len(keywords), PRERENDER.MAX_KEYWORDS)
        self.assertEqual(len(set(keywords)), len(keywords))
        self.assertEqual(blog, '')

    def test_only_owner_blog_urls_render(self):
        ok = {'a': {'keywords': ['우수관 누수'], 'naverBlog': 'https://blog.naver.com/1dncjf/224481519632'}}
        self.assertEqual(PRERENDER.post_extras('a', ok)[1], 'https://blog.naver.com/1dncjf/224481519632')
        for bad in ('https://blog.naver.com/manmool4436/224339177021', 'http://blog.naver.com/1dncjf/224481519632',
                    'https://blog.naver.com/1dncjf/224481519632?x=1', 'javascript:alert(1)'):
            self.assertEqual(PRERENDER.post_extras('a', {'a': {'naverBlog': bad}})[1], '', bad)
        self.assertEqual(PRERENDER.post_extras('missing', ok), ([], ''))

    def test_markup_escapes_and_is_empty_without_data(self):
        self.assertEqual(PRERENDER.extras_markup([], ''), '')
        markup = PRERENDER.extras_markup(['<b>누수</b> & 방수'], 'https://blog.naver.com/1dncjf/224481519632')
        self.assertIn('<li>&lt;b&gt;누수&lt;/b&gt; &amp; 방수</li>', markup)
        self.assertIn('class="pk-blog" href="https://blog.naver.com/1dncjf/224481519632" target="_blank" rel="noopener"', markup)
        self.assertTrue(markup.startswith('<aside class="post-keywords" aria-label="관련 검색어">'))

    def test_article_gets_meta_and_structured_keywords(self):
        article = {'slug': 'x', 'title': '제목', 'excerpt': '요약', 'category': '방수·설비', 'date': '2026-11-22',
                   'readMin': 1, 'body': [{'h': '소제목', 'p': '본문'}]}
        extras = {'x': {'keywords': ['우수관 누수', '대전 누수'], 'naverBlog': 'https://blog.naver.com/1dncjf/224481519632'}}
        page = PRERENDER.article_html(article, [article], extras=extras)
        self.assertIn('<meta name="keywords" content="우수관 누수, 대전 누수" />', page)
        self.assertIn('"keywords": "우수관 누수, 대전 누수"', page)
        self.assertLess(page.index('<div class="post-body">'), page.index('<aside class="post-keywords"'))
        self.assertLess(page.index('<aside class="post-keywords"'), page.index('<div class="post-cta">'))
        plain = PRERENDER.article_html(article, [article], extras={})
        self.assertNotIn('post-keywords', plain)
        self.assertNotIn('name="keywords"', plain)


class CaseReaderTests(unittest.TestCase):
    def test_consultation_requires_both_fields_and_escapes_markup(self):
        self.assertEqual(PRERENDER.consultation_markup({}), '')
        self.assertEqual(PRERENDER.consultation_markup({'consultation': {'photos': '사진'}}), '')
        self.assertEqual(PRERENDER.consultation_markup({'consultation': []}), '')
        markup = PRERENDER.consultation_markup({'consultation': {'photos': '<img onerror="x">', 'scope': '관 & 부속'}})
        self.assertIn('&lt;img onerror=&quot;x&quot;&gt;', markup)
        self.assertIn('관 &amp; 부속', markup)
        self.assertNotIn('<img', markup)

    def test_related_ignores_self_duplicate_missing_hidden_and_cross_service(self):
        current = {'slug': 'self', 'service': 'leak', 'relatedSlugs': ['self', 'missing', 'preferred', 'preferred', 'hidden', 'interior']}
        items = [current, {'slug': 'new', 'service': 'leak'}, {'slug': 'preferred', 'service': 'leak'},
                 {'slug': 'hidden', 'service': 'leak', 'published': False},
                 {'slug': 'older', 'service': 'leak'}, {'slug': 'interior', 'service': 'interior'}]
        self.assertEqual([x['slug'] for x in PRERENDER.select_related(current, items)], ['preferred', 'new', 'older'])
        current['relatedSlugs'] = 'not-an-array'
        self.assertEqual([x['slug'] for x in PRERENDER.select_related(current, items)], ['new', 'preferred', 'older'])
        self.assertEqual(PRERENDER.select_related(current, [current]), [])


class ListCardParser(HTMLParser):
    def __init__(self, markup):
        super().__init__()
        self.cards = []
        self.images = []
        self.groups = []
        self.group_cards = {}
        self.current_group = None
        self.feed(markup)

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == 'img' and attributes.get('class') == 'ic-image':
            self.images.append(attributes)
        if tag == 'section' and 'data-case-group' in attributes:
            self.current_group = attributes['data-case-group']
            self.groups.append((self.current_group, 'hidden' in attributes))
            self.group_cards[self.current_group] = []
        if tag == 'a' and attributes.get('class') in ('insight-featured', 'insight-card'):
            self.cards.append((attributes['class'], attributes['href'], attributes['data-group']))
            if self.current_group:
                self.group_cards[self.current_group].append(attributes['data-group'])

    def handle_endtag(self, tag):
        if tag == 'section':
            self.current_group = None


class FeaturedCaseTests(unittest.TestCase):
    def test_first_rendered_image_has_priority_not_newer_interior_featured(self):
        items = [
            {'slug': 'interior', 'category': '인테리어', 'image': 'interior.jpg',
             'caseSummary': {'work': '새 실제 사례'}},
            {'slug': 'leak', 'category': '방수·설비', 'image': 'leak.jpg'},
            {'slug': 'guide', 'category': '계약', 'image': 'guide.jpg'},
        ]
        images = ListCardParser(PRERENDER.list_markup(items)).images
        self.assertEqual([i['src'] for i in images], ['leak.jpg', 'interior.jpg', 'guide.jpg'])
        self.assertEqual(images[0]['loading'], 'eager')
        self.assertEqual(images[0]['fetchpriority'], 'high')
        for image in images[1:]:
            self.assertEqual(image['loading'], 'lazy')
            self.assertNotIn('fetchpriority', image)

    def test_first_photo_skips_imageless_cards_and_featured(self):
        items = [
            {'slug': 'featured', 'category': '방수·설비', 'caseSummary': {'work': '확인된 작업'}},
            {'slug': 'plain', 'category': '방수·설비'},
            {'slug': 'photo', 'category': '인테리어', 'image': 'first.jpg'},
            {'slug': 'guide', 'category': '계약', 'image': 'second.jpg'},
        ]
        images = ListCardParser(PRERENDER.list_markup(items)).images
        self.assertEqual(images[0]['src'], 'first.jpg')
        self.assertEqual(images[0]['loading'], 'eager')
        self.assertEqual(images[0]['fetchpriority'], 'high')
        self.assertEqual(images[1]['loading'], 'lazy')
        self.assertNotIn('fetchpriority', images[1])
        featured_only = dict(items[0], image='featured.jpg')
        images = ListCardParser(PRERENDER.list_markup([featured_only])).images
        self.assertEqual(images[0]['loading'], 'eager')
        self.assertEqual(images[0]['fetchpriority'], 'high')
        self.assertEqual(ListCardParser(PRERENDER.list_markup(items[:2])).images, [])

    def test_newer_guide_stays_a_card_and_latest_actual_work_is_featured(self):
        guide = {'slug': 'guide', 'date': '2026-09-09', 'category': '견적·계약 가이드',
                 'caseSummary': {'work': '정보 글은 작업 요약이 있어도 대표 시공이 아님'}}
        case = {'slug': 'actual-work', 'date': '2026-09-08', 'category': '방수·설비',
                'caseSummary': {'work': '실제 방수 작업'}}
        older = {'slug': 'older-work', 'date': '2026-09-07', 'category': '인테리어',
                 'caseSummary': {'work': '이전 실제 작업'}}
        insights = [guide, case, older]
        self.assertEqual(ListCardParser(PRERENDER.list_markup(insights)).cards, [
            ('insight-featured', 'posts/actual-work.html', 'leak'),
            ('insight-card', 'posts/older-work.html', 'interior'),
            ('insight-card', 'posts/guide.html', 'info'),
        ])
        self.assertEqual([a['slug'] for a in insights], ['guide', 'actual-work', 'older-work'])

    def test_guides_only_have_no_featured_label_and_keep_every_card(self):
        insights = [
            {'slug': 'new-guide', 'category': '계약', 'caseSummary': {'work': '정보 설명'}},
            {'slug': 'old-guide', 'category': '보증'},
        ]
        markup = PRERENDER.list_markup(insights)
        self.assertNotIn('FEATURED CASE', markup)
        self.assertNotIn('최신 현장 ·', markup)
        self.assertEqual(ListCardParser(markup).cards, [
            ('insight-card', 'posts/new-guide.html', 'info'),
            ('insight-card', 'posts/old-guide.html', 'info'),
        ])

    def test_article_without_work_summary_is_not_featured(self):
        markup = PRERENDER.list_markup([{'slug': 'interior-guide', 'category': '인테리어'}])
        self.assertNotIn('FEATURED CASE', markup)
        self.assertEqual(ListCardParser(markup).cards,
                         [('insight-card', 'posts/interior-guide.html', 'interior')])

    def test_all_groups_contain_only_their_cards_and_report_counts(self):
        markup = PRERENDER.list_markup([
            {'slug': 'guide', 'category': '인테리어 공정 가이드'},
            {'slug': 'interior', 'category': '인테리어'},
            {'slug': 'leak-a', 'category': '방수·설비'},
            {'slug': 'leak-b', 'category': '방수·설비'},
        ])
        parsed = ListCardParser(markup)
        self.assertEqual(parsed.groups, [('leak', False), ('interior', False), ('info', False)])
        self.assertEqual(parsed.group_cards, {'leak': ['leak', 'leak'], 'interior': ['interior'], 'info': ['info']})
        for group, label, count in [('leak', '누수·배관', 2), ('interior', '인테리어', 1), ('info', '정보', 1)]:
            self.assertIn(f'id="caseGroup-{group}">{label} <span data-case-group-count>{count}건</span>', markup)

    def test_empty_groups_stay_hidden_without_javascript(self):
        parsed = ListCardParser(PRERENDER.list_markup([{'slug': 'guide', 'category': '계약'}]))
        self.assertEqual(parsed.groups, [('leak', True), ('interior', True), ('info', False)])
        self.assertEqual(len(parsed.cards), 1)


class LeakReviewTests(unittest.TestCase):
    """2026-11-25 — leak.html 누수 후기 칸. 손님 글은 escape, 누수 후기만, 0건이면 숨김."""

    def test_no_leak_reviews_keeps_section_hidden_and_empty(self):
        for reviews in ([], None, [{'service': 'interior', 'rating': 5, 'name': '가○○', 'text': '인테리어 후기 본문입니다'}]):
            markup = PRERENDER.leak_reviews_markup(reviews)
            self.assertIn('id="leakReviews" aria-labelledby="leak-reviews-title" hidden>', markup)
            self.assertNotIn('<article', markup)
            self.assertTrue(markup.startswith(PRERENDER.LEAK_REVIEWS_START))
            self.assertTrue(markup.endswith(PRERENDER.LEAK_REVIEWS_END))

    def test_only_leak_reviews_are_rendered_and_text_is_escaped(self):
        markup = PRERENDER.leak_reviews_markup([
            {'service': 'leak', 'rating': 5, 'name': '가○○', 'space': '가상구 <b>가상</b>아파트',
             'text': '"</p><script>alert(1)</script>', 'date': '2026-11-25'},
            {'service': 'interior', 'rating': 4, 'name': '나○○', 'text': '인테리어 후기라 누수 칸에 안 나온다'},
            {'service': 'leak', 'rating': '5" onmouseover="x', 'name': '다○', 'text': '별점이 이상하면 별을 안 그린다'},
            {'service': 'leak', 'rating': 5, 'name': '', 'text': '이름이 비면 뺀다'},
        ])
        self.assertNotIn(' hidden>', markup)
        self.assertEqual(markup.count('<article class="leak-review">'), 2)
        self.assertNotIn('<script>', markup)
        self.assertNotIn('<b>가상</b>', markup)
        self.assertIn('&lt;script&gt;', markup)
        self.assertIn('가상구 &lt;b&gt;가상&lt;/b&gt;아파트 · 2026-11-25', markup)
        self.assertIn('aria-label="별점 5점">★★★★★</div>', markup)
        self.assertNotIn('onmouseover', markup)
        self.assertNotIn('인테리어 후기라', markup)
        self.assertNotIn('이름이 비면', markup)


class AreaPageTests(unittest.TestCase):
    """2026-11-25 — 대전 구별 현장 기록 쪽. 사례 3건 이상인 구만, 그 구 사례만, 손님 글은 escape."""

    @staticmethod
    def case(slug, date, category='방수·설비', title=None):
        return {'slug': slug, 'date': date, 'category': category, 'title': title or f'가상 사례 {slug}',
                'excerpt': '가상 소개', 'readMin': 2, 'caseSummary': {'site': '가상', 'issue': '가상', 'work': '가상', 'result': '가상'}}

    def setUp(self):
        self.insights = [
            self.case('seo-a', '2026-11-03'), self.case('seo-b', '2026-11-02', '바닥·미장'), self.case('seo-c', '2026-11-01'),
            self.case('jung-a', '2026-10-30'), self.case('jung-b', '2026-10-29'),
            {'slug': 'guide', 'date': '2026-11-04', 'category': '계약 가이드', 'title': '가이드', 'readMin': 1},
        ]
        self.areas = {'seo-a': {'gu': '서구', 'dong': '가상동'}, 'seo-b': {'gu': '서구'}, 'seo-c': {'gu': '서구', 'dong': '가상동'},
                      'jung-a': {'gu': '중구'}, 'jung-b': {'gu': '중구'}, 'guide': {'gu': '서구'}}

    def test_only_gu_with_three_real_cases_gets_a_page(self):
        pages = PRERENDER.area_pages_for(self.insights, self.areas)
        self.assertEqual([(gu, slug, [a['slug'] for a in items]) for gu, slug, items in pages],
                         [('서구', 'daejeon-seo-gu', ['seo-a', 'seo-b', 'seo-c'])])
        hidden = [dict(a, published=False) if a['slug'] == 'seo-c' else a for a in self.insights]
        self.assertEqual(PRERENDER.area_pages_for(hidden, self.areas), [])
        self.assertEqual(PRERENDER.area_lastmod(pages[0][2]), '2026-11-03')

    def test_area_page_lists_only_its_cases_with_facts_and_escapes_text(self):
        insights = [dict(self.insights[0], title='<b>가상</b> 제목')] + self.insights[1:]
        pages = PRERENDER.area_pages_for(insights, self.areas)
        gu, slug, items = pages[0]
        markup = PRERENDER.area_html(gu, slug, items, pages, self.areas)
        self.assertEqual([c[1] for c in ListCardParser(markup).cards],
                         ['../posts/seo-a.html', '../posts/seo-b.html', '../posts/seo-c.html'])
        self.assertNotIn('jung-a', markup)
        self.assertNotIn('<b>가상</b>', markup)
        self.assertIn('&lt;b&gt;가상&lt;/b&gt; 제목', markup)
        self.assertIn('"name": "\\u003cb\\u003e가상\\u003c/b\\u003e 제목"', markup, 'JSON-LD 안의 제목도 script 를 닫지 못하게')
        self.assertIn('<h1>대전 서구 현장 기록</h1>', markup)
        self.assertIn('<title>대전 서구 현장 기록 3건 · 만물인테리어</title>', markup)
        self.assertIn('<link rel="canonical" href="https://01023978629.github.io/manmool/area/daejeon-seo-gu.html" />', markup)
        self.assertIn('href="tel:01023978629"', markup)
        # 동이 없는 글은 세지 않는다 — '동 이름 없이' 라고 쓰면 '신탄진' 처럼 동네를 적은 글을 틀리게 말한다(2026-11-25 검토).
        self.assertIn('<p class="area-dongs">글에 동 이름이 적힌 기록: 가상동 2건</p>', markup)
        self.assertNotIn('동 이름 없이', markup)
        no_dong = {slug: {'gu': v['gu']} for slug, v in self.areas.items()}
        self.assertNotIn('area-dongs', PRERENDER.area_html(gu, slug, items, pages, no_dong), '동이 하나도 없으면 줄을 두지 않는다')
        self.assertIn('<div><dt>누수·배관</dt><dd>2건</dd></div><div><dt>인테리어</dt><dd>1건</dd></div>', markup)
        self.assertNotIn('area-others', markup, '다른 구 쪽이 없으면 다른 구 목록도 없다')

    def test_blog_list_links_area_pages_only_when_there_are_some(self):
        pages = PRERENDER.area_pages_for(self.insights, self.areas)
        with_nav = PRERENDER.list_markup(self.insights, pages)
        self.assertIn('<a href="area/daejeon-seo-gu.html">대전 서구 <small>3건</small></a>', with_nav)
        self.assertNotIn('case-area-links', PRERENDER.list_markup(self.insights))
        self.assertEqual(ListCardParser(with_nav).cards, ListCardParser(PRERENDER.list_markup(self.insights)).cards)
        self.assertNotIn('\n      </div>', with_nav.split('case-area-links')[1].split('</nav>')[0],
                         'blog.html 목록 끝 표시(6칸 </div>)가 구별 링크 안에 생기면 생성기가 목록을 잘못 자른다')

    def test_post_links_back_to_its_area_page_only_when_given(self):
        a = self.insights[0]
        self.assertIn('href="../area/daejeon-seo-gu.html">대전 서구 현장 기록 모아 보기',
                      PRERENDER.article_html(a, self.insights, ('서구', 'daejeon-seo-gu')))
        self.assertNotIn('../area/', PRERENDER.article_html(a, self.insights))


class TopicPageTests(unittest.TestCase):
    """2026-12-11 — 주제별 현장 기록 쪽(topic/). 제목(장소)에 낱말이 글자로 있는 실제 사례만, 3건 이상인 주제만."""

    @staticmethod
    def case(slug, date, title, place=None, category='방수·설비'):
        a = {'slug': slug, 'date': date, 'category': category, 'title': title, 'excerpt': '가상 소개', 'readMin': 2,
             'caseSummary': {'site': '가상', 'issue': '가상', 'work': '가상', 'result': '가상'}}
        if place:
            a['place'] = {'name': place}
        return a

    def setUp(self):
        self.topics = {
            'rain-pipe': {'label': '우수관', 'word': '우수관', 'in': ['title'], 'kind': 'work'},
            'waterproof': {'label': '방수', 'word': '방수', 'in': ['title'], 'kind': 'work'},
            'sejong': {'label': '세종', 'word': '세종', 'in': ['title', 'place'], 'kind': 'place'},
        }
        self.insights = [
            self.case('pipe-a', '2026-11-05', '가상동 우수관 보수', category='바닥·미장'),
            self.case('pipe-b', '2026-11-04', '가상동 베란다 우수관 방수'),
            self.case('pipe-c', '2026-11-03', '가상동 세탁실 우수관 교체'),
            self.case('water-a', '2026-11-02', '가상동 욕실 방수'),
            self.case('sejong-a', '2026-10-03', '세종 가상마을 욕실 미장'),
            self.case('sejong-b', '2026-10-02', '가상마을 욕실 타일', place='세종 가상마을아파트'),
            self.case('sejong-c', '2026-10-01', '세종 가상 상가 바닥'),
            self.case('body-only', '2026-09-01', '가상동 배관 교체', place='대전 가상동'),
            {'slug': 'guide', 'date': '2026-11-06', 'category': '계약 가이드', 'title': '우수관 방수 세종 안내', 'readMin': 1},
        ]
        self.insights[7]['body'] = [{'h': '우수관', 'p': '본문에만 우수관·방수·세종 이 나온다'}]

    def pages(self, insights=None):
        return PRERENDER.topic_pages_for(self.insights if insights is None else insights, self.topics)

    def test_only_topics_with_three_real_cases_whose_title_or_place_has_the_word(self):
        self.assertEqual([(slug, [a['slug'] for a in items]) for slug, _, items in self.pages()],
                         [('rain-pipe', ['pipe-a', 'pipe-b', 'pipe-c']), ('sejong', ['sejong-a', 'sejong-b', 'sejong-c'])],
                         '방수는 제목 2건뿐이라 쪽이 없다 · 안내 글과 본문에만 나오는 글은 세지 않는다 · 세종은 장소 이름도 본다')
        hidden = [dict(a, published=False) if a['slug'] == 'pipe-c' else a for a in self.insights]
        self.assertEqual([slug for slug, _, _ in self.pages(hidden)], ['sejong'])
        title_only = dict(self.topics, sejong=dict(self.topics['sejong'], **{'in': ['title']}))
        self.assertEqual([slug for slug, _, _ in PRERENDER.topic_pages_for(self.insights, title_only)], ['rain-pipe'])
        self.assertEqual(PRERENDER.topic_lastmod(self.pages()[0][2]), '2026-11-05')
        for bad in ({'Rain Pipe': self.topics['rain-pipe']}, {'x': dict(self.topics['rain-pipe'], kind='guess')},
                    {'x': dict(self.topics['rain-pipe'], word=' ')}, {'x': '우수관'}):
            with self.assertRaises(SystemExit):
                PRERENDER.topic_pages_for(self.insights, bad)

    def test_topic_page_lists_only_its_cases_with_facts_and_escapes_text(self):
        insights = [dict(self.insights[0], title='<b>가상</b> 우수관 보수')] + self.insights[1:]
        pages = self.pages(insights)
        slug, topic, items = pages[0]
        markup = PRERENDER.topic_html(slug, topic, items, pages)
        self.assertEqual([c[1] for c in ListCardParser(markup).cards],
                         ['../posts/pipe-a.html', '../posts/pipe-b.html', '../posts/pipe-c.html'])
        self.assertNotIn('water-a', markup)
        self.assertNotIn('<b>가상</b>', markup)
        # 2026-12-14: 카드 제목은 화면 제목(15자 이내)이다 — 이스케이프는 그대로 지켜야 한다.
        self.assertIn('&lt;b&gt;가상&lt;/b&gt;', markup)
        self.assertIn(html.escape(PRERENDER.display_title(items[0]), quote=True), markup)
        self.assertIn('"name": "\\u003cb\\u003e가상\\u003c/b\\u003e 우수관 보수"', markup, 'JSON-LD 안의 제목도 script 를 닫지 못하게')
        self.assertIn('<h1>우수관 현장 기록</h1>', markup)
        self.assertIn('<title>우수관 현장 기록 3건 · 만물인테리어</title>', markup)
        self.assertIn('<link rel="canonical" href="https://01023978629.github.io/manmool/topic/rain-pipe.html" />', markup)
        self.assertIn('href="tel:01023978629"', markup)
        self.assertIn('제목에 &#x27;우수관&#x27;이 들어간 3건을 최신순으로 모았습니다.', markup)
        self.assertIn('<div><dt>누수·배관</dt><dd>2건</dd></div><div><dt>인테리어</dt><dd>1건</dd></div>', markup)
        self.assertIn('<li><a href="sejong.html">세종 <small>3건</small></a></li>', markup)
        self.assertNotIn('area-dongs', markup)
        place = PRERENDER.topic_html(*pages[1], pages)
        self.assertIn('<p class="area-lead">만물인테리어가 세종에서 작업한 현장 기록 3건을 최신순으로 모았습니다.', place)
        self.assertIn('"about": {"@type": "Place", "name": "세종"}', place)
        self.assertNotIn('area-others', PRERENDER.topic_html(slug, topic, items, pages[:1]), '다른 쪽이 없으면 다른 모아 보기도 없다')

    def test_subject_particle_follows_the_final_consonant(self):
        self.assertEqual([PRERENDER.subject_particle(w) for w in ('우수관', '방수', '세종', 'PVC', '')], ['이', '가', '이', '이(가)', '이(가)'])

    def test_blog_list_links_topic_pages_after_the_area_links(self):
        pages = self.pages()
        area = [('서구', 'daejeon-seo-gu', self.insights[:3])]
        with_nav = PRERENDER.list_markup(self.insights, area, pages)
        self.assertIn('<a href="topic/rain-pipe.html">우수관 <small>3건</small></a>', with_nav)
        self.assertIn('<a href="topic/sejong.html">세종 <small>3건</small></a>', with_nav)
        self.assertLess(with_nav.index('area/daejeon-seo-gu.html'), with_nav.index('topic/rain-pipe.html'))
        self.assertNotIn('case-topic-links', PRERENDER.list_markup(self.insights, area))
        self.assertNotIn('case-topic-links', PRERENDER.list_markup(self.insights, area, []))
        self.assertEqual(ListCardParser(with_nav).cards, ListCardParser(PRERENDER.list_markup(self.insights)).cards)
        self.assertNotIn('\n      </div>', with_nav.split('case-topic-links')[1].split('</nav>')[0],
                         'blog.html 목록 끝 표시(6칸 </div>)가 주제별 링크 안에 생기면 생성기가 목록을 잘못 자른다')

    def test_post_links_to_the_topic_pages_it_is_in_and_to_no_other(self):
        # 2026-12-12: 글 끝 '공정·지역 모아 보기' 줄 — 그 글이 든 쪽만, 표에 적힌 순서, 쪽 이름('○○ 현장 기록') 그대로.
        topics = dict(self.topics, waterproof=dict(self.topics['waterproof'], label='방수 <b>'))
        insights = self.insights + [self.case('water-b', '2026-10-30', '가상동 옥상 방수')]
        pages = PRERENDER.topic_pages_for(insights, topics)
        links = PRERENDER.topic_links_by_slug(pages)
        self.assertEqual(links['pipe-b'], [('rain-pipe', '우수관'), ('waterproof', '방수 <b>')], '두 쪽에 든 글은 표 순서대로 둘 다')
        self.assertEqual(links['pipe-a'], [('rain-pipe', '우수관')])
        self.assertEqual(links['sejong-b'], [('sejong', '세종')], '장소 이름으로 든 글도 길이 있다')
        self.assertNotIn('body-only', links, '어느 쪽에도 없는 글은 길이 없다')
        self.assertNotIn('guide', links, '안내 글은 쪽에 들지 않으니 길도 없다')
        self.assertEqual(PRERENDER.topic_links_by_slug([]), {})
        by_slug = {a['slug']: a for a in insights}
        page = PRERENDER.article_html(by_slug['pipe-b'], insights, ('서구', 'daejeon-seo-gu'), topic_links=links['pipe-b'])
        line = ('<p class="post-area-link post-topic-links">공정·지역 모아 보기: '
                '<a href="../topic/rain-pipe.html">우수관 현장 기록</a> · '
                '<a href="../topic/waterproof.html">방수 &lt;b&gt; 현장 기록</a></p>')
        self.assertEqual(page.count(line), 1)
        self.assertEqual(page.count('../topic/'), 2)
        self.assertLess(page.index('<div class="post-cta">'), page.index('../area/daejeon-seo-gu.html'))
        self.assertLess(page.index('../area/daejeon-seo-gu.html'), page.index('post-topic-links'), '구별 링크 바로 아래')
        self.assertLess(page.index('post-topic-links'), page.index('</article>'))
        alone = PRERENDER.article_html(by_slug['pipe-a'], insights, topic_links=links['pipe-a'])
        self.assertIn('공정·지역 모아 보기: <a href="../topic/rain-pipe.html">우수관 현장 기록</a></p>', alone)
        self.assertNotIn('../area/', alone)
        for plain in (PRERENDER.article_html(by_slug['pipe-a'], insights), PRERENDER.article_html(by_slug['pipe-a'], insights, topic_links=[])):
            self.assertNotIn('post-topic-links', plain)
            self.assertNotIn('../topic/', plain)

    def test_current_repository_topic_pages_are_already_up_to_date(self):
        site = __import__('json').loads((ROOT / 'data' / 'site.json').read_text(encoding='utf-8'))
        insights = sorted([a for a in site['insights'] if a.get('published', True) is not False],
                          key=lambda a: str(a.get('date') or ''), reverse=True)
        pages = PRERENDER.topic_pages_for(insights, PRERENDER.load_post_topics())
        self.assertEqual(sorted(p.name for p in (ROOT / 'topic').glob('*.html')), sorted(f'{slug}.html' for slug, _, _ in pages))
        for slug, topic, items in pages:
            self.assertEqual((ROOT / 'topic' / f'{slug}.html').read_text(encoding='utf-8'), PRERENDER.topic_html(slug, topic, items, pages),
                             f'topic/{slug}.html 이 생성기 결과와 다르다 — python3 scripts/prerender-posts.py')
        # 2026-12-12: 글의 '공정·지역 모아 보기' 줄도 생성기 결과와 같은지(글 쪽 전체 비교는 워크플로의 생성물 비교가 한다).
        links = PRERENDER.topic_links_by_slug(pages)
        self.assertGreater(len(links), 0)
        for a in insights:
            page = (ROOT / 'posts' / f"{a['slug']}.html").read_text(encoding='utf-8')
            want = links.get(a['slug'], [])
            self.assertEqual(__import__('re').findall(r'href="\.\./topic/([a-z0-9-]+)\.html"', page), [slug for slug, _ in want],
                             f"posts/{a['slug']}.html 의 모아 보기 줄이 주제별 쪽과 다르다 — python3 scripts/prerender-posts.py")


class PostRedirectTests(unittest.TestCase):
    """2026-11-28: 공개한 뒤 내린 글의 옛 주소(scripts/post-redirects.json)."""

    insights = [
        {'slug': 'new-a', 'title': '새 글 A & 첫 번째', 'published': True},
        {'slug': 'new-b', 'title': '새 글 B', 'published': True},
    ]

    def test_redirect_page_is_noindex_and_points_at_the_new_post(self):
        markup = PRERENDER.redirect_html('old-post', {'to': 'new-a', 'also': ['new-b']}, self.insights)
        self.assertIn('<meta name="robots" content="noindex, follow" />', markup)
        self.assertIn('<link rel="canonical" href="https://01023978629.github.io/manmool/posts/new-a.html" />', markup)
        self.assertIn('<meta http-equiv="refresh" content="0; url=new-a.html" />', markup)
        self.assertIn('<a href="new-a.html">새 글 A &amp; 첫 번째</a>', markup)
        self.assertIn('<a href="new-b.html">새 글 B</a>', markup)
        self.assertNotIn('<script', markup)
        self.assertNotIn('old-post', markup)

    def test_bad_redirect_tables_stop_the_build(self):
        PRERENDER.check_post_redirects({'old-post': {'to': 'new-a', 'also': ['new-b']}}, self.insights)
        for table in ({'new-a': {'to': 'new-b'}},                 # 옛 주소가 아직 공개 글
                      {'old-post': {'to': 'missing'}},            # 없는 글로 보냄
                      {'old-post': {'to': 'new-a', 'also': ['missing']}},
                      {'Old Post': {'to': 'new-a'}},              # slug 형식
                      {'old-post': 'new-a'}):                     # 형식
            with self.assertRaises(SystemExit, msg=table):
                PRERENDER.check_post_redirects(table, self.insights)


class LeakCardTests(unittest.TestCase):
    """2026-11-29: leak.html #cases 카드 칸은 생성물(scripts/leak-cards.json + site.json)."""

    def article(self, slug, date, **extra):
        a = {'slug': slug, 'date': date, 'service': 'leak', 'title': f'{slug} 제목', 'excerpt': '소개 & 설명',
             'image': f'assets/cases/{slug}-02.jpg', 'imageAlt': '표지 "설명"', 'caseSummary': {'site': 's'},
             'place': {'name': '대전 중구 시험동 합성아파트'},
             'body': [{'h': '1. 작업 전', 'p': 'p', 'img': f'assets/cases/{slug}-01.jpg'},
                      {'h': '2. 작업 뒤 — 1번 사진과 같은 자리', 'p': 'p', 'img': f'assets/cases/{slug}-02.jpg'}]}
        a.update(extra)
        return a

    def test_plan_keeps_legacy_order_and_inserts_new_posts_by_date(self):
        insights = [self.article('new-a', '2026-11-28'), self.article('old-1', '2026-11-27'),
                    self.article('new-b', '2026-11-26'), self.article('old-2', '2026-11-20'),
                    self.article('skip', '2026-11-19'), self.article('interior', '2026-11-19', service='interior')]
        data = {'order': ['old-1', 'old-2', 'gone'], 'noCard': {'skip': '옛 글'}}
        self.assertEqual([a['slug'] for a in PRERENDER.leak_card_plan(insights, data)], ['new-a', 'old-1', 'new-b', 'old-2'])

    def test_new_card_uses_the_cover_heading_place_and_escapes_text(self):
        card = PRERENDER.leak_card_html(self.article('new-a', '2026-11-28'))
        self.assertIn('<figcaption>작업 뒤</figcaption>', card)
        self.assertIn('<small>대전 중구 시험동 합성아파트 · 2026-11-28 기록</small>', card)
        self.assertIn('alt="표지 &quot;설명&quot;"', card)
        self.assertIn('<p>소개 &amp; 설명</p>', card)
        self.assertIn('>현장 기록 보기<svg', card)
        self.assertEqual(card.count('href="posts/new-a.html"'), 2)
        guide = PRERENDER.leak_card_html(self.article('guide', '2026-11-28', caseSummary=None))
        self.assertIn('누수·배관 안내 글 · 2026-11-28', guide)
        self.assertNotIn('현장 기록 보기', guide)
        override = PRERENDER.leak_card_html(self.article('new-a', '2026-11-28'), {'caption': '짧은 말', 'small': '위치 · 2026-11-24·28 촬영'})
        self.assertIn('<figcaption>짧은 말</figcaption>', override)
        self.assertIn('<small>위치 · 2026-11-24·28 촬영</small>', override)
        self.assertEqual(PRERENDER.leak_card_html({}, {'html': ['  <article>', '  </article>']}), '  <article>\n  </article>\n')


class HomeLatestTests(unittest.TestCase):
    """2026-12-11: index.html #realWork 의 '최근 현장 기록' 칸은 생성물(site.json 의 최근 인테리어 현장 기록)."""

    def article(self, slug, date, **extra):
        a = {'slug': slug, 'date': date, 'service': 'interior', 'category': '욕실', 'title': f'{slug} 제목｜한 줄 & 요약',
             'excerpt': '소개 글', 'image': f'assets/cases/{slug}-01.jpg', 'imageAlt': '표지 "설명"',
             'caseSummary': {'site': 's'}, 'place': {'name': f'{slug} 장소'}}
        a.update(extra)
        return a

    def test_plan_takes_the_latest_interior_case_per_place(self):
        same = {'name': '대전 서구 시험동 합성아파트'}
        insights = [
            self.article('leak', '2026-12-11', service='leak'),
            self.article('guide', '2026-12-11', category='인테리어 공정 가이드'),
            self.article('no-summary', '2026-12-11', caseSummary=None),
            self.article('no-photo', '2026-12-11', image=''),
            self.article('svg-cover', '2026-12-11', image='assets/img/cover.svg'),
            self.article('a-3', '2026-12-10', place=same),
            self.article('a-2', '2026-12-09', place=same),
            self.article('b-1', '2026-12-07'),
            self.article('no-place', '2026-12-05', place=None),
            self.article('a-1', '2026-12-04', place=same),
            self.article('c-1', '2026-12-01'),
        ]
        self.assertEqual([a['slug'] for a in PRERENDER.home_latest_plan(insights)], ['a-3', 'b-1', 'no-place'])
        self.assertEqual([a['slug'] for a in PRERENDER.home_latest_plan(insights[:8])], ['a-3', 'b-1'])
        self.assertEqual(PRERENDER.home_latest_plan(insights[:5]), [])
        self.assertEqual(PRERENDER.HOME_LATEST_COUNT, 3)

    def test_card_uses_only_words_from_the_post_and_escapes_them(self):
        card = PRERENDER.home_latest_card_html(self.article('new-a', '2026-12-10'))
        self.assertTrue(card.startswith('            <a class="real-work-card" href="posts/new-a.html">\n'))
        self.assertIn('<img src="assets/cases/new-a-01.jpg"', card)
        self.assertIn(' alt="표지 &quot;설명&quot;" />', card)
        self.assertIn('<em>실제 현장 · 2026-12-10</em>', card)
        self.assertIn('<strong>new-a 제목</strong><small>한 줄 &amp; 요약</small><b>현장 기록 보기 →</b>', card)
        plain = PRERENDER.home_latest_card_html(self.article('new-b', '2026-12-10', title='칸 없는 제목'))
        self.assertIn('<strong>칸 없는 제목</strong><small>소개 글</small>', plain)
        self.assertEqual(PRERENDER.home_latest_fields({'title': '앞｜가운데｜뒤'}), {'title': '앞', 'desc': '가운데｜뒤'})

    def test_markup_wraps_cards_between_markers_and_hides_an_empty_block(self):
        plan = [self.article('new-a', '2026-12-10'), self.article('new-b', '2026-12-07')]
        html = PRERENDER.home_latest_markup(plan)
        self.assertTrue(html.startswith(PRERENDER.HOME_LATEST_START))
        self.assertTrue(html.endswith(PRERENDER.HOME_LATEST_END))
        self.assertEqual(html.count('class="real-work-card"'), 2)
        self.assertEqual(html.count('class="real-work-photo"'), html.count('실제 현장 ·'))  # scripts/ensure-promo-pages.mjs 가 세는 짝
        self.assertLess(html.index('posts/new-a.html'), html.index('posts/new-b.html'))
        self.assertIn('<div class="real-work-latest" id="latestCases">', html)
        self.assertIn('href="blog.html?category=interior"', html)
        empty = PRERENDER.home_latest_markup([])
        self.assertIn('<div class="real-work-latest" id="latestCases" hidden>', empty)
        self.assertNotIn('real-work-card', empty)

    def test_current_repository_home_block_is_already_up_to_date(self):
        site = __import__('json').loads((ROOT / 'data' / 'site.json').read_text(encoding='utf-8'))
        insights = sorted([a for a in site['insights'] if a.get('published', True) is not False],
                          key=lambda a: str(a.get('date') or ''), reverse=True)
        src = (ROOT / 'index.html').read_text(encoding='utf-8')
        start = src.find(PRERENDER.HOME_LATEST_START)
        end = src.find(PRERENDER.HOME_LATEST_END, start)
        self.assertTrue(0 <= start < end)
        self.assertEqual(src.count(PRERENDER.HOME_LATEST_START), 1)
        self.assertEqual(src[start:end + len(PRERENDER.HOME_LATEST_END)], PRERENDER.home_latest_markup(PRERENDER.home_latest_plan(insights)))
        self.assertLess(src.find('id="realWork"'), start)
        self.assertLess(end, src.find('id="actualWorkGrid"'))


class BlogJsonLdTests(unittest.TestCase):
    """2026-12-19: blog.html 머리의 CollectionPage + BreadcrumbList, 글 저자·발행처 @id 연결."""

    BASE = PRERENDER.BASE

    @staticmethod
    def scripts(markup):
        import json as jsonlib, re
        return [jsonlib.loads(x) for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', markup, re.S)]

    def test_blog_jsonld_has_collection_page_and_breadcrumb(self):
        insights = [{'slug': 'case-a', 'title': '<b>가상</b> 사례'}, {'slug': 'case-b', 'title': '가상 사례 둘'}]
        markup = PRERENDER.blog_jsonld_markup(insights)
        self.assertNotIn('<b>', markup, 'JSON-LD 안의 제목이 script 를 닫지 못하게')
        nodes = self.scripts(markup)
        collection = next(n for n in nodes if n['@type'] == 'CollectionPage')
        self.assertEqual(collection['url'], self.BASE + '/blog.html')
        self.assertEqual(collection['publisher'], {'@id': PRERENDER.BUSINESS_ID})
        self.assertEqual(collection['mainEntity']['@type'], 'ItemList')
        self.assertEqual(collection['mainEntity']['numberOfItems'], 2)
        self.assertEqual([x['url'] for x in collection['mainEntity']['itemListElement']],
                         [self.BASE + '/posts/case-a.html', self.BASE + '/posts/case-b.html'])
        self.assertEqual(collection['mainEntity']['itemListElement'][0]['name'], '<b>가상</b> 사례')
        crumbs = next(n for n in nodes if n['@type'] == 'BreadcrumbList')
        self.assertEqual([(x['position'], x['name'], x['item']) for x in crumbs['itemListElement']],
                         [(1, '만물인테리어', self.BASE + '/'), (2, '현장 기록', self.BASE + '/blog.html')])

    def test_apply_blog_jsonld_replaces_markers_and_inserts_when_missing(self):
        insights = [{'slug': 'case-a', 'title': '가상'}]
        marked = '<head>\n' + PRERENDER.BLOG_JSONLD_START + '\n  <script>old</script>\n' + PRERENDER.BLOG_JSONLD_END + '\n</head>'
        out = PRERENDER.apply_blog_jsonld(marked, insights)
        self.assertNotIn('<script>old</script>', out)
        self.assertIn('"@type": "CollectionPage"', out)
        self.assertEqual(PRERENDER.apply_blog_jsonld(out, insights), out, '다시 돌려도 같다')
        inserted = PRERENDER.apply_blog_jsonld('<head>\n</head>', insights)
        self.assertIn('"@type": "BreadcrumbList"', inserted.split('</head>')[0])
        self.assertTrue(inserted.endswith('</head>'))

    def test_article_author_and_publisher_tie_to_business_entity(self):
        article = {'slug': 'x', 'title': '제목', 'excerpt': '요약', 'category': '방수·설비', 'date': '2026-12-19',
                   'readMin': 1, 'body': [{'h': '소제목', 'p': '본문'}]}
        page = PRERENDER.article_html(article, [article])
        import json as jsonlib, re
        script = next(x for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)
                      if '"BlogPosting"' in x)
        node = jsonlib.loads(script)
        for role in ('author', 'publisher'):
            self.assertEqual(node[role]['@id'], PRERENDER.BUSINESS_ID)
            self.assertEqual(node[role]['url'], self.BASE + '/')
        self.assertIn('"@type": "BreadcrumbList"', page)

    def test_current_repository_blog_jsonld_is_up_to_date(self):
        import json as jsonlib
        site = jsonlib.loads((ROOT / 'data' / 'site.json').read_text(encoding='utf-8'))
        insights = sorted([a for a in site['insights'] if a.get('published', True) is not False],
                          key=lambda a: str(a.get('date') or ''), reverse=True)
        src = (ROOT / 'blog.html').read_text(encoding='utf-8')
        self.assertEqual(PRERENDER.apply_blog_jsonld(src, insights, PRERENDER.load_short_titles()), src,
                         'blog.html 구조화 데이터가 생성기 결과와 다르다 — python3 scripts/prerender-posts.py')
        self.assertIn('"@type": "CollectionPage"', src)
        self.assertIn('"@type": "BreadcrumbList"', src)


class SitemapTests(unittest.TestCase):
    """2026-11-29: sitemap.xml 의 글·목록·구별 쪽 줄은 생성기가 맞춘다(다른 줄은 그대로)."""

    BASE = PRERENDER.BASE

    def block(self, rel, lastmod, priority='0.7'):
        return PRERENDER.sitemap_block(rel, lastmod, 'monthly', priority)

    def test_updates_lastmods_inserts_new_posts_and_drops_unpublished(self):
        src = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
               + self.block('privacy.html', '2026-01-01', '0.2') + self.block('blog.html', '2026-11-01', '0.8')
               + self.block('area/daejeon-jung-gu.html', '2026-11-01', '0.6')
               + self.block('posts/old-b.html', '2026-11-10') + self.block('posts/retired.html', '2026-11-05')
               + self.block('posts/old-c.html', '2026-08-09') + '</urlset>\n')
        insights = [{'slug': 'new-a', 'date': '2026-11-28'}, {'slug': 'old-b', 'date': '2026-11-10', 'updated': '2026-11-25'},
                    {'slug': 'new-c', 'date': '2026-11-01'}, {'slug': 'old-c', 'date': '2026-07-01'}]
        area_pages = [('중구', 'daejeon-jung-gu', [insights[1]]), ('서구', 'daejeon-seo-gu', [insights[0]])]
        out = PRERENDER.update_sitemap(src, insights, area_pages, carded=[insights[1]])
        locs = [line.strip()[len('<loc>') + len(self.BASE) + 1:-len('</loc>')] for line in out.splitlines() if '<loc>' in line]
        self.assertEqual(locs, ['privacy.html', 'blog.html', 'area/daejeon-jung-gu.html', 'area/daejeon-seo-gu.html',
                                'posts/new-a.html', 'posts/old-b.html', 'posts/new-c.html', 'posts/old-c.html'])
        self.assertIn(f'<loc>{self.BASE}/blog.html</loc>\n    <lastmod>2026-11-28</lastmod>', out)
        self.assertIn(f'<loc>{self.BASE}/posts/old-b.html</loc>\n    <lastmod>2026-11-25</lastmod>', out)
        self.assertIn(f'<loc>{self.BASE}/posts/old-c.html</loc>\n    <lastmod>2026-08-09</lastmod>', out)  # 더 늦은 값은 그대로
        self.assertIn(f'<loc>{self.BASE}/area/daejeon-jung-gu.html</loc>\n    <lastmod>2026-11-25</lastmod>', out)
        self.assertIn(f'<loc>{self.BASE}/privacy.html</loc>\n    <lastmod>2026-01-01</lastmod>', out)
        self.assertNotIn('retired', out)
        self.assertEqual(PRERENDER.update_sitemap(out, insights, area_pages, [insights[1]]), out)  # 다시 돌려도 같다

    def test_home_line_follows_the_latest_home_card_but_never_moves_back(self):
        def src(day):
            return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                    + self.block('', day, '1.0') + self.block('blog.html', '2026-11-01', '0.8')
                    + self.block('posts/old-b.html', '2026-11-10') + '</urlset>\n')
        insights = [{'slug': 'old-b', 'date': '2026-11-10', 'updated': '2026-11-25'}]
        home_line = lambda out: out.split(f'<loc>{self.BASE}/</loc>\n    <lastmod>')[1][:10]
        self.assertEqual(home_line(PRERENDER.update_sitemap(src('2026-08-10'), insights, [], [], home=insights)), '2026-11-25')
        self.assertEqual(home_line(PRERENDER.update_sitemap(src('2026-12-01'), insights, [], [], home=insights)), '2026-12-01')  # 더 늦은 값은 그대로
        self.assertEqual(home_line(PRERENDER.update_sitemap(src('2026-08-10'), insights, [], [], home=[])), '2026-08-10')  # 카드가 없으면 그대로
        self.assertEqual(home_line(PRERENDER.update_sitemap(src('2026-08-10'), insights, [], [])), '2026-08-10')

    def test_topic_lines_follow_their_cases_and_new_ones_go_after_the_area_lines(self):
        head = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        src = (head + self.block('blog.html', '2026-11-01', '0.8') + self.block('area/daejeon-jung-gu.html', '2026-11-01', '0.6')
               + self.block('posts/old-b.html', '2026-11-10') + '</urlset>\n')
        insights = [{'slug': 'old-b', 'date': '2026-11-10', 'updated': '2026-11-25'}]
        area_pages = [('중구', 'daejeon-jung-gu', insights)]
        topic_pages = [('rain-pipe', {'label': '우수관'}, insights), ('sejong', {'label': '세종'}, [{'slug': 'x', 'date': '2026-10-02'}])]
        out = PRERENDER.update_sitemap(src, insights, area_pages, [], topic_pages=topic_pages)
        locs = [line.strip()[len('<loc>') + len(self.BASE) + 1:-len('</loc>')] for line in out.splitlines() if '<loc>' in line]
        self.assertEqual(locs, ['blog.html', 'area/daejeon-jung-gu.html', 'topic/rain-pipe.html', 'topic/sejong.html', 'posts/old-b.html'])
        self.assertIn(f'<loc>{self.BASE}/topic/rain-pipe.html</loc>\n    <lastmod>2026-11-25</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.6</priority>', out)
        self.assertIn(f'<loc>{self.BASE}/topic/sejong.html</loc>\n    <lastmod>2026-10-02</lastmod>', out)
        self.assertEqual(PRERENDER.update_sitemap(out, insights, area_pages, [], topic_pages=topic_pages), out)  # 다시 돌려도 같다
        newer = [dict(insights[0], updated='2026-12-01')]
        moved = PRERENDER.update_sitemap(out, newer, area_pages, [], topic_pages=[('rain-pipe', {'label': '우수관'}, newer), topic_pages[1]])
        self.assertIn(f'<loc>{self.BASE}/topic/rain-pipe.html</loc>\n    <lastmod>2026-12-01</lastmod>', moved)
        no_area = head + self.block('blog.html', '2026-11-01', '0.8') + self.block('posts/old-b.html', '2026-11-10') + '</urlset>\n'
        self.assertIn(f'blog.html</loc>', PRERENDER.update_sitemap(no_area, insights, [], [], topic_pages=topic_pages).split('topic/rain-pipe.html')[0].split('<url>')[-2])
        self.assertEqual(PRERENDER.update_sitemap(src, insights, area_pages, []), PRERENDER.update_sitemap(src, insights, area_pages, [], topic_pages=[]))

    def test_current_repository_sitemap_is_already_up_to_date(self):
        site = __import__('json').loads((ROOT / 'data' / 'site.json').read_text(encoding='utf-8'))
        insights = sorted([a for a in site['insights'] if a.get('published', True) is not False],
                          key=lambda a: str(a.get('date') or ''), reverse=True)
        areas = PRERENDER.load_post_areas()
        pages = PRERENDER.area_pages_for(insights, areas)
        carded = PRERENDER.leak_card_plan(insights, PRERENDER.load_leak_cards())
        src = (ROOT / 'sitemap.xml').read_text(encoding='utf-8')
        home = PRERENDER.home_latest_plan(insights)
        topic_pages = PRERENDER.topic_pages_for(insights, PRERENDER.load_post_topics())
        self.assertEqual(PRERENDER.update_sitemap(src, insights, pages, carded, home, topic_pages), src)


class RssDateTests(unittest.TestCase):
    """RSS 날짜 선택: 잘못된 updated 는 건너뛰고 유효한 date 를 쓰며, 정규화된 ISO 로 비교한다."""

    def test_malformed_updated_falls_back_to_valid_date(self):
        article = {
            'slug': 'case-a',
            'title': '제목 A',
            'excerpt': '요약 A',
            'date': '2026-11-20',
            'updated': '2026-02-30',
        }
        other = {
            'slug': 'case-b',
            'title': '제목 B',
            'excerpt': '요약 B',
            'date': '2026-11-10',
            'updated': 'not-a-date',
        }
        self.assertEqual(PRERENDER.article_iso_date(article), '2026-11-20')
        self.assertEqual(PRERENDER.article_iso_date(other), '2026-11-10')
        self.assertEqual(PRERENDER.latest_article_date([article, other]), '2026-11-20')
        feed = PRERENDER.rss_markup([article, other])
        self.assertIn('<lastBuildDate>Fri, 20 Nov 2026 00:00:00 +0900</lastBuildDate>', feed)
        self.assertIn('<pubDate>Fri, 20 Nov 2026 00:00:00 +0900</pubDate>', feed)
        self.assertIn('<pubDate>Tue, 10 Nov 2026 00:00:00 +0900</pubDate>', feed)

    def test_valid_updated_outranks_date_and_compares_normalized_iso(self):
        updated_case = {
            'slug': 'old-updated',
            'title': '수정 글',
            'excerpt': '요약',
            'date': '2026-11-01',
            'updated': '2026-11-25',
        }
        unpadded_case = {
            'slug': 'unpadded',
            'title': '한 자리 월일',
            'excerpt': '요약',
            'date': ' 2026-9-5 ',
        }
        newer_case = {
            'slug': 'newer',
            'title': '최신 발행',
            'excerpt': '요약',
            'date': '2026-11-10',
        }
        self.assertEqual(PRERENDER.article_iso_date(updated_case), '2026-11-25')
        self.assertEqual(PRERENDER.article_iso_date(unpadded_case), '2026-09-05')
        self.assertEqual(PRERENDER.latest_article_date([unpadded_case, newer_case]), '2026-11-10')
        self.assertEqual(PRERENDER.latest_article_date([newer_case, updated_case, unpadded_case]), '2026-11-25')
        feed = PRERENDER.rss_markup([newer_case, updated_case, unpadded_case])
        self.assertIn('<lastBuildDate>Wed, 25 Nov 2026 00:00:00 +0900</lastBuildDate>', feed)
        self.assertIn('<pubDate>Sun, 01 Nov 2026 00:00:00 +0900</pubDate>', feed)
        self.assertIn('<pubDate>Tue, 10 Nov 2026 00:00:00 +0900</pubDate>', feed)
        self.assertIn('<pubDate>Sat, 05 Sep 2026 00:00:00 +0900</pubDate>', feed)

    def test_invalid_dates_do_not_override_latest_valid_day(self):
        articles = [
            {'date': '2026-12-32', 'updated': 20261231},
            {'date': '2026-9-5', 'updated': '2026-10-2'},
            {'date': '2026-10-11', 'updated': None},
        ]
        self.assertIsNone(PRERENDER.article_iso_date(articles[0]))
        self.assertIsNone(PRERENDER.latest_article_date(articles[:1]))
        self.assertEqual(PRERENDER.latest_article_date(articles), '2026-10-11')


class ArticleModifiedDateTests(unittest.TestCase):
    """2026-12-14: 사례 글 JSON-LD 의 dateModified — 수정일이 없으면 발행일로 채운다.

    dateModified 가 빠진 글은 검색엔진·AI 가 '이 기록이 언제 것인가'를 구조화 데이터로 읽지 못한다.
    생성기가 두 날짜를 한 곳에서 쓰는지, 저장소의 공개 글이 이미 그렇게 생성돼 있는지를 함께 본다.
    """

    LD = __import__('re').compile(r'<script type="application/ld\+json">(.*?)</script>', __import__('re').S)

    def test_current_published_posts_have_date_modified_matching_updated_or_date(self):
        import json as jsonlib
        site = jsonlib.loads((ROOT / 'data' / 'site.json').read_text(encoding='utf-8'))
        published = [a for a in site['insights'] if a.get('published', True) is not False]
        self.assertTrue(published, '공개 글이 하나도 없다')
        checked = 0
        for a in published:
            path = ROOT / 'posts' / f"{a['slug']}.html"
            if not path.exists():
                continue
            script = next((m.group(1) for m in self.LD.finditer(path.read_text(encoding='utf-8'))
                           if '"BlogPosting"' in m.group(1)), None)
            self.assertIsNotNone(script, f"posts/{a['slug']}.html 에 BlogPosting 구조화 데이터가 없다")
            node = jsonlib.loads(script)
            expected = a.get('updated') or a.get('date')
            self.assertEqual(node.get('dateModified'), expected,
                             f"posts/{a['slug']}.html 의 dateModified 가 {expected} 가 아니다 — python3 scripts/prerender-posts.py")
            checked += 1
        self.assertGreater(checked, 0)

    def test_date_modified_falls_back_to_published_day(self):
        self.assertEqual(PRERENDER.article_modified_date({'date': '2026-12-01'}), '2026-12-01')
        self.assertEqual(PRERENDER.article_modified_date({'date': '2026-12-01', 'updated': '2026-12-09'}), '2026-12-09')
        self.assertIsNone(PRERENDER.article_modified_date({'date': ''}))


if __name__ == '__main__':
    unittest.main()
