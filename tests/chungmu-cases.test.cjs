// 두 공정(녹물 배출·분배기 교체) 사례 글 검사. 2026-11-29: 이 글 밖 글 묶음 고정(건수·해시)과 site.json 나머지 데이터 고정은 은퇴 — 장부(tests/fixtures/published-posts.json: 글마다 entryHash·photosHash, siteRestHash)와 tests/published-posts.test.cjs 가 맡는다.
const {test}=require('node:test');
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'..');
const slugs=['chungmu-heating-rust-water-flushing-20260930','chungmu-heating-manifold-installation-20260930'];
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const T=require('../scripts/lib/post-titles.cjs');
test('동일 현장의 두 공정: 사진 3장/4장 분리·분류·발견 경로·개인정보',()=>{
  const all=JSON.parse(read('data/site.json')).insights;
  const photos=[];
  slugs.forEach((slug,i)=>{
    const matches=all.filter(a=>a.slug===slug);assert.equal(matches.length,1);
    const a=matches[0];assert.equal(a.service,'leak');assert.equal(a.published,true);
    assert.equal(a.body.length,i?4:3);assert.equal(a.date,'2026-10-01');
    assert.match(JSON.stringify(a),/같은 현장/);assert.match(JSON.stringify(a),/2026-09-30/);
    // 공개 업체 대표번호만 허용하고 고객 연락처는 계속 차단한다.
    const companyPhone=JSON.parse(read('data/site.json')).company.phone;
    assert.equal(companyPhone,'010-2397-8629');
    assert.doesNotMatch(JSON.stringify(a).replaceAll(companyPhone,''),/92번길|고객명|driveId|sourcePath|GPS|010[- ]/);
    a.body.forEach((b,n)=>{
      assert.equal(b.img,`assets/cases/chungmu-${i?'manifold':'flushing'}-20260930-${String(n+1).padStart(2,'0')}.jpg`);
      assert.ok(b.imgAlt&&b.imgCaption);photos.push(b.img);
      for(const file of [b.img,b.img.replace('cases/','cases/resized/').replace('.jpg','-480w.jpg'),b.img.replace('cases/','cases/resized/').replace('.jpg','-960w.jpg')]){
        const bytes=fs.readFileSync(path.join(root,file));assert.ok(bytes.length>1000);assert.equal(bytes.indexOf(Buffer.from('Exif\0\0')), -1);
      }
    });
    for(const file of ['blog.html','leak.html','sitemap.xml','rss.xml','data/leak-case-index.json'])assert.ok(read(file).includes(slug),file);
    const html=read(`posts/${slug}.html`);assert.ok(html.includes(T.displayTitle(a))&&html.includes(T.seoTitle(a)));a.body.forEach(b=>assert.ok(html.includes('../'+b.img)));
    assert.match(read('blog.html'),new RegExp('href="posts/'+slug+'\\.html"[^>]*data-group="leak"'));
  });
  assert.equal(new Set(photos).size,7);
});
test('웹 사례 원고: 짧은 문단·관리 팁·별도 상담 안내, 과장 없는 작업 범위',()=>{
  const cases=JSON.parse(read('data/site.json')).insights.filter(a=>slugs.includes(a.slug));
  for(const a of cases){
    const prose=a.body.map(b=>b.p).join('\n');
    assert.ok(prose.length>=700&&prose.length<=1800);
    assert.ok(a.body.flatMap(b=>b.p.split(/\n\n/)).every(p=>p.length<=220));
    assert.match(prose,/같은 현장/);
    assert.match(prose,/직접.*(?:풀지|조이기보다)/);
    assert.ok(a.consultation.photos.length>20&&a.consultation.scope.length>20);
    assert.ok(a.relatedSlugs.includes(slugs.find(slug=>slug!==a.slug)));
    assert.doesNotMatch(prose,/#[가-힣]+|010-2397-8629/); // 실제 전화 링크를 상담 영역에 한 번 제공
    assert.doesNotMatch(prose,/최저가|100%|평생 보증|고객님께서.*만족/);
  }
  assert.match(cases[0].body.map(b=>b.p).join('\n'),/수질 측정값/);
  assert.match(cases[1].body.map(b=>b.p).join('\n'),/특정 누수 원인을 확정할 수는 없습니다/);
});
