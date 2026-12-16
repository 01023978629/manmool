// Public content only. GET-only local preview; no customer submissions.
require('./helpers/e2e-offline.cjs');
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const T=require('../scripts/lib/post-titles.cjs');
const ROOT=path.resolve(__dirname,'..'), site=JSON.parse(fs.readFileSync(path.join(ROOT,'data/site.json'),'utf8'));
// 기존 57건(2026-10-02 보완 범위)의 순서·186개 사진 지문을 같은 기준으로 보호한다.
// 2026-11-29: 예전에는 '새 글 제외 목록'에 사례를 올릴 때마다 slug 를 더했다. 이제 옛 글 57건을 그대로 적은 포함 목록이라 새 글이 늘어도 고치지 않는다
// (새 글·모든 글의 문구·사진은 tests/fixtures/published-posts.json 장부와 tests/published-posts.test.cjs 가 고정한다).
const LEGACY_SLUGS=["chungmu-heating-rust-water-flushing-20260930","chungmu-heating-manifold-installation-20260930","seonbi-boiler-pipe-leak-repair-20260929","doan-central-bathroom-pipe-waterproof-20260923","samho-apartment-rain-pipe-repair-202609","samho-apartment-rain-pipe-repair-second-home-202609","jinjam-town-rain-pipe-repair-202609","samsung-balcony-rain-pipe-repair-202609","pyeonghaneul-apartment-leak-repair-20260909","interior-quote-contract-comparison","wallpaper-silk-paper","flooring-lifestyle","kitchen-countertop-under-sink","bathroom-tile-grout-slope","carpentry-storage-partition-molding","electrical-before-wallpaper","renovation-while-occupied","renovation-process-sequence","buyeo-buyeong-balcony-waterproofing","daejeon-geumho-hansarang-balcony-floor-screed","daejeon-jung-gu-heating-pipe-leak-repair","daejeon-jung-gu-yard-water-valve-leak","apartment-balcony-rain-pipe-replacement","apartment-upper-lower-rain-pipe-repair","apartment-basement-cast-iron-pipe-repair","eunhasu-bathroom-waterproof","mugunghwa-pipe-replacement","yeolmae-waterproof-screed","yeolmae-extension-floor-screed","geumseong-basement-pipe-valve","seonbi-pipe-replacement","taesan-rain-pipe-replacement","beomjigi-bathroom-waterproof","gaon-bathroom-waterproof","doram-waterproof-heating","sejong-cafe-waterproof","mokdong-trench-drain","daejeon-church-canopy","taesan-lexan-frame","nonsan-fire-door","daejayeon-bathroom-fixtures","daejeon-cafe-restroom-remodel","dodam-floor-screed","samsung-apartment-drain-pipe-replacement","hanbat-drain-replacement","leak-insurance-guide","apt-office-repair-partner","rainy-season-waterproof-check","apt-office-construction-notice","budget-guide-34py","warranty-5-checks","contract-checklist","ai-operated-interior","bathroom-waterproof-signs","partial-vs-full-remodel","warranty-periods-by-work","extra-work-dispute-prevention"];
const legacyInsights=site.insights.filter(a=>LEGACY_SLUGS.includes(a.slug));
const targets=["samho-apartment-rain-pipe-repair-202609","samho-apartment-rain-pipe-repair-second-home-202609","samsung-balcony-rain-pipe-repair-202609","pyeonghaneul-apartment-leak-repair-20260909","buyeo-buyeong-balcony-waterproofing","daejeon-geumho-hansarang-balcony-floor-screed","daejeon-jung-gu-heating-pipe-leak-repair","daejeon-jung-gu-yard-water-valve-leak","apartment-balcony-rain-pipe-replacement","apartment-upper-lower-rain-pipe-repair","apartment-basement-cast-iron-pipe-repair","eunhasu-bathroom-waterproof","mugunghwa-pipe-replacement","yeolmae-waterproof-screed","geumseong-basement-pipe-valve","seonbi-pipe-replacement","taesan-rain-pipe-replacement","beomjigi-bathroom-waterproof","gaon-bathroom-waterproof","doram-waterproof-heating","sejong-cafe-waterproof","mokdong-trench-drain","daejeon-church-canopy","taesan-lexan-frame","nonsan-fire-door","daejayeon-bathroom-fixtures","daejeon-cafe-restroom-remodel","dodam-floor-screed","samsung-apartment-drain-pipe-replacement","hanbat-drain-replacement"];
// 2026-11-28(요금 문구): 정보글 'rainy-season-waterproof-check'·'bathroom-waterproof-signs'의 '점검과 방문 실측은 무료이니' 한 문장을 FAQ 정본(1차 방문 실측 무료, 누수탐지는 장비 탐지 착수부터 유료)에 맞춰 조건형으로 고쳤다(PR #231) — 기존 글이 바뀐 것이라 개수는 그대로 두고 해시만 다시 고정.
// 두 글의 그 문장 말고는 글·순서·사진 어느 것도 바뀌지 않았다(origin/main 9d3cb6c 의 site.json 으로 같은 선택식을 돌려 종전 고정값이 나오는 것을 먼저 확인). 조건 없는 '무료'는 scripts/ensure-fee-honesty.mjs 가 막는다.
// 2026-11-30(신뢰·정합성 정리, 대표 승인): 정보글 'warranty-5-checks' body[3] 의 '고객 전용 링크에서 바로 A/S를 접수' 한 문장을 실제 접수 경로(홈페이지 상담 A/S·하자·전화·문자)로 고쳤다 — 개수는 그대로, 해시만 다시 고정(origin/main ce3df31 의 site.json 으로 종전값 3b55dbde… 확인, 바뀐 글 객체는 이 글 하나).
// 2026-12-11(검색 키워드, 대표 요청): 11월 블로그 조회수 10회 미만 글에 맞춰 이 묶음의 5개 글(충무로 분배기·선비마을 보일러 배관·도안센트럴 욕실·진잠타운 우수관 9월·견적서 비교)의
// 제목·소개글(title·excerpt)만 고쳤다 — 본문·사진·장소·날짜·updated 는 그대로, 개수도 그대로라 해시만 다시 고정(origin/main b9c79a9 의 site.json 으로 종전값 3e629ab3… 확인, 바뀐 글 객체는 이 5개뿐).
// 2026-12-11(검색 키워드 2차, 대표 요청 '본문도 다듬어줘'): 같은 5개 글의 본문 소제목(h)·첫 문장(p)만 검색어에 맞춰 다듬었다 — 사진·사진 설명·요약·상담 칸·장소·날짜·updated 는 그대로, 문단 수도 그대로.
// 개수는 그대로라 해시만 다시 고정(origin/main 77a3447 의 site.json 으로 종전값 dcb73970… 확인, 바뀐 글 객체는 이 5개뿐).
// 2026-12-13(만물웹 사례 손보기, 대표 요청): 이 묶음 4개 글(목동 트렌치·오류동 삼성아파트 욕실 천장·문화동 마당 수도·평화로운아파트)의 사진 설명(imageAlt·첫 사진 imgAlt)에서
// 사진에 보이지 않는 지역·단지 이름만 뺐다 — 사진 파일·순서·캡션·장소·날짜는 그대로라 facts 해시만 다시 고정(origin/main d696d10 의 site.json 으로 종전값 ab1077b6… 확인).
// 2026-12-13(만물웹 전체 손보기, 대표 요청 '만물웹 모든 것을 수정해줘'): 정보글 4개만 고쳤다 — '견적서 비교' 첫 문단 인사말을 빼고 첫 문장을 바로 답하게, 'bathroom-waterproof-signs' 표지 사진 설명에서 '꼼꼼하게' 빼기,
// 'leak-insurance-guide'·'partial-vs-full-remodel' 제목의 '—'를 '｜'로. 사진·순서·장소·날짜·updated 는 그대로라 protected 해시만 다시 고정(origin/main d696d10 의 site.json 으로 종전값 84b312f6… 확인, 이 묶음에서 바뀐 글 객체는 이 4개뿐).
// 2026-12-13(지역 표기, 대표 확인 '1.맞아 2.동 구는 괜찮아 3.맞아'): 9/25 삼호아파트 두 세대 글의 장소를 '대전 대덕구 법동 삼호아파트'로, 6/24·8/15 태산그린 두 글의 장소를
// 11/13 글과 같은 '충북 청주시 상당구 용암동 태산그린아파트'로 바로잡았다 — 사진·순서·사진 설명·날짜는 그대로라 facts 해시만 다시 고정(origin/main 2265175 의 site.json 으로 종전값 919fa4ac… 확인, 바뀐 글 객체는 이 4개뿐).
// 2026-12-16(12월 사례 SEO 보강·연결, 대표 요청 '연결 시킬 꺼는 연결 하고'): 9월 진잠타운 우수관 글(jinjam-town-rain-pipe-repair-202609)의 관련 글(relatedSlugs) 첫 칸에
// 같은 단지 12월 1일 글(베란다 우수관·육가 교체)을 넣었다 — 제목·본문·사진·장소·날짜·updated 는 그대로라 protected 해시만 다시 고정(origin/main df1136f 의 site.json 으로 종전값 b87953ff… 확인, 이 묶음에서 바뀐 글 객체는 이 글 하나, 바뀐 키는 relatedSlugs 뿐).
const protectedSlugs=["chungmu-heating-rust-water-flushing-20260930","chungmu-heating-manifold-installation-20260930","seonbi-boiler-pipe-leak-repair-20260929","doan-central-bathroom-pipe-waterproof-20260923","jinjam-town-rain-pipe-repair-202609","interior-quote-contract-comparison","wallpaper-silk-paper","flooring-lifestyle","kitchen-countertop-under-sink","bathroom-tile-grout-slope","carpentry-storage-partition-molding","electrical-before-wallpaper","renovation-while-occupied","renovation-process-sequence","leak-insurance-guide","apt-office-repair-partner","rainy-season-waterproof-check","apt-office-construction-notice","budget-guide-34py","warranty-5-checks","contract-checklist","ai-operated-interior","bathroom-waterproof-signs","partial-vs-full-remodel","warranty-periods-by-work","extra-work-dispute-prevention"];
const splitSlug='yeolmae-extension-floor-screed';
const hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const service=a=>a.service||(['방수·설비','누수탐지·수리'].includes(a.category)?'leak':'interior');
const facts=items=>targets.map(slug=>{
  const a=items.find(x=>x.slug===slug);
  const body=slug==='yeolmae-waterproof-screed'?[...a.body,...(items.find(x=>x.slug===splitSlug)?.body||[])]:a.body;
  return {slug:a.slug,date:a.date,category:a.category,service:a.service,place:a.place,published:a.published,image:a.image,imageAlt:a.imageAlt,
    media:body.filter(b=>b.img||b.video).map(({h,p,...b})=>b)};
});
const cases=targets.concat(splitSlug).map(slug=>site.insights.find(a=>a.slug===slug));
test('승인 범위: 기존 5개·안내 21개·카탈로그·기존 URL 순서·사진 설명·영상 보존',()=>{
  assert.equal(legacyInsights.length,57);
  assert.equal(hash(site.insights.filter(a=>protectedSlugs.includes(a.slug))),'d89829d1617ce8c1ceb41f92e38f70b210dd1d459874097993669884ff45cfb8');
  // site.json 의 insights 밖(회사·FAQ…) 고정은 장부 siteRestHash 로 옮겼다(2026-11-29).
  assert.equal(hash(legacyInsights.filter(a=>a.slug!==splitSlug).map(a=>a.slug)),'0366b289dad2cdc3a506f0e3c7c0c87a2e8c85921bdde330c8dfc8caf519dfdd');
  assert.equal(hash(facts(site.insights)),'2014e50267ea11f543ded11f3cad516e4174b9b1ffe53a079786a5eb90488d7d');
  const mutated=structuredClone(site.insights);mutated.find(a=>a.slug===targets[0]).body.reverse();
  assert.notEqual(hash(facts(mutated)),'2014e50267ea11f543ded11f3cad516e4174b9b1ffe53a079786a5eb90488d7d');
  const altered=structuredClone(site.insights);altered.find(a=>a.slug===protectedSlugs[0]).title+='변이';
  assert.notEqual(hash(altered.filter(a=>protectedSlugs.includes(a.slug))),'d89829d1617ce8c1ceb41f92e38f70b210dd1d459874097993669884ff45cfb8');
});
test('공개 원본 사진·동영상 186개 파일 내용 보존',()=>{
  const files=[...new Set(legacyInsights.flatMap(a=>[a.image,...a.body.flatMap(b=>[b.img,b.video,b.videoPoster])]).filter(Boolean).map(p=>p.split('?')[0]))].sort();
  assert.equal(files.length,186);
  const fingerprints=files.map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT,p))).digest('hex')]);
  // 11/25 PR 229: 사진 3장(평화로운아파트 표지 벽 손글씨 동·호수 · 교회 간판 · 계량기 봉인 번호)만 가림 — 파일 수·경로는 그대로
  assert.equal(hash(fingerprints),'c0fc9672d5b19c030bd666ae61dc5fb88abcc2117efb0545963cc92b68faf8a4');
});
test('31개 글의 요약·상담·관련 글과 사실성 경계',()=>{
  for(const a of cases){
    assert.ok(a);assert.equal(a.updated,'2026-10-02');
    for(const key of ['site','issue','work','result'])assert.ok(a.caseSummary[key].trim(),a.slug+key);
    assert.ok(a.consultation.photos.length>20&&a.consultation.scope.length>20);
    assert.match(a.consultation.scope,/최종 범위·금액은 현장 확인 후/);
    assert.equal(a.relatedSlugs.length,2);assert.equal(new Set(a.relatedSlugs).size,2);
    for(const slug of a.relatedSlugs){const b=site.insights.find(x=>x.slug===slug);assert.ok(b&&b.published!==false&&slug!==a.slug);assert.equal(service(b),service(a));}
    assert.doesNotMatch(JSON.stringify(a).replaceAll(site.company.phone,''),/100%|최저가|평생 보증|고객님께서.*만족|sourcePath|driveId|GPS|010[- ]/);
  }
  const old=site.insights.find(a=>a.slug==='yeolmae-waterproof-screed'),fresh=site.insights.find(a=>a.slug===splitSlug);
  assert.ok(!old.body.some(b=>b.img));assert.equal(fresh.body.filter(b=>b.img).length,2);
  assert.match(old.title,/욕실/);assert.match(fresh.title,/확장부/);
  assert.equal(fresh.date,old.date);assert.deepEqual(fresh.place,old.place);
  assert.ok(old.relatedSlugs.includes(fresh.slug)&&fresh.relatedSlugs.includes(old.slug));
  assert.match(JSON.stringify(site.insights.find(a=>a.slug==='beomjigi-bathroom-waterproof')),/사진별 세대|세대.*확정할 수 없어/);
  for(const slug of ['taesan-rain-pipe-replacement','nonsan-fire-door']){
    const a=site.insights.find(a=>a.slug===slug);assert.ok(!a.image&&!a.body.some(b=>b.img));
  }
});
let server,browser,origin;
before(async()=>{
  server=http.createServer((req,res)=>{
    if(req.method!=='GET')return res.writeHead(405).end();
    let file;try{file=path.resolve(ROOT,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));}catch{return res.writeHead(400).end();}
    if(!file.startsWith(ROOT+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
    const type={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.mp4':'video/mp4'}[path.extname(file)]||'application/octet-stream';
    res.writeHead(200,{'content-type':type+(type.startsWith('text/')?'; charset=utf-8':'')});fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true});
});
after(async()=>{if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));});
async function contextFor(t,options={}){
  const context=await browser.newContext({viewport:{width:1280,height:850},...options}),errors=[];
  await context.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.fallback():r.abort());
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  t.after(async()=>{await context.close();assert.deepEqual(errors,[]);});return context;
}
// 스타일시트와 글꼴이 실제로 적용된 뒤에 잰다.
// 2026-12-10: 게이트 실패(run 48074993185 · 이 파일 104행 — 320px·JavaScript 꺼짐)를 재현해 보니
// 31개 글 모두 스타일이 붙으면 scrollWidth=320(=innerWidth)으로 넘침이 없다. 화면은 여백 없이 정확히 320 에 맞춰 놓여 있어
// (가장 긴 제목 낱말이 254~270px, 쓸 수 있는 폭 약 272px) 글꼴이 늦게/다른 판으로 그려진 순간을 재면 1~2px 넘침이 날 수 있다.
// 그래서 넘침을 재기 전에 스타일시트 적용과 글꼴 준비(document.fonts.ready)를 기다린다. 넘침 기준(innerWidth+1)은 그대로다.
async function waitStylesApplied(page){
  for(let i=0;i<400;i++){
    let ok=true;try{ok=await page.evaluate(()=>{
      const links=[...document.querySelectorAll('link[rel="stylesheet"]')],sheets=[...document.styleSheets];
      return sheets.length>=links.length&&sheets.every(s=>{try{return s.cssRules.length>0;}catch(_){return true;}});
    });}catch(_){ok=false;}
    if(ok)break;
    if(i===399)throw new Error('스타일시트가 10초 안에 적용되지 않았습니다');
    await new Promise(r=>setTimeout(r,25));
  }
  try{await page.evaluate(()=>document.fonts&&document.fonts.ready?document.fonts.ready.then(()=>true):true);}catch(_){}
}
async function check(page,a){
  await page.locator('.post-title').waitFor();await waitStylesApplied(page);assert.equal(await page.locator('.post-title').innerText(),T.displayTitle(a),a.slug);
  assert.equal(await page.locator('.post-summary').count(),1);
  assert.ok((await page.locator('.post-cta-prep').innerText()).includes(a.consultation.photos));
  assert.ok((await page.locator('.post-cta-scope').innerText()).includes(a.consultation.scope));
  const href=(await page.locator('.post-cta .btn-primary').getAttribute('href')).replace(/^\.\.\//,'');
  assert.equal(href,service(a)==='leak'?'leak.html?case='+a.slug+'#leakInquiry':'index.html#estimator');
  const related=await page.locator('.post-related .insight-card').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href').split('/').pop().replace('.html','')));
  assert.deepEqual(related.slice(0,2),a.relatedSlugs);assert.equal(new Set(related).size,3);
  const photos=await page.locator('.post-body figure img').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('src').replace(/^\.\.\//,'')));
  assert.deepEqual(photos,a.body.filter(b=>b.img).map(b=>b.img));
  assert.equal(await page.locator('.post-body video').count(),a.body.filter(b=>b.video).length);
  // 가로 넘침 — 넘칠 때만 넘친 요소를 함께 남긴다(다음에 같은 자리에서 실패하면 어느 요소인지 바로 보이게).
  const overflow=await page.evaluate(()=>{
    const w=innerWidth;
    if(document.documentElement.scrollWidth<=w+1)return null;
    const wide=[...document.querySelectorAll('body *')].map(el=>({el,box:el.getBoundingClientRect()}))
      .filter(x=>x.box.width>0&&x.box.right>w+1).sort((a,b)=>b.box.right-a.box.right).slice(0,4)
      .map(x=>({tag:x.el.tagName.toLowerCase(),cls:String(x.el.className||'').slice(0,40),right:Math.round(x.box.right),width:Math.round(x.box.width)}));
    return {scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth,innerWidth:w,wide};
  });
  assert.equal(overflow,null,a.slug+' 가로 넘침: '+JSON.stringify(overflow));
}
test('31개 사례의 정적·동적 62경로: 요약·상담·관련 글·사진·영상',{timeout:180000},async t=>{
  const context=await contextFor(t),page=await context.newPage();
  for(const a of cases)for(const route of ['posts/'+a.slug+'.html','blog.html?post='+a.slug]){
    await page.goto(origin+'/'+route,{waitUntil:'domcontentloaded'});await check(page,a);
  }
});
test('320px·JavaScript 꺼짐: 31개 사례의 상담 안내·링크·사진 유지',{timeout:120000},async t=>{
  const context=await contextFor(t,{viewport:{width:320,height:740},javaScriptEnabled:false}),page=await context.newPage();
  for(const a of cases){await page.goto(origin+'/posts/'+a.slug+'.html',{waitUntil:'domcontentloaded'});await check(page,a);}
});
test('인테리어 동적 글도 상담 문구를 HTML로 실행하지 않는다',async t=>{
  const context=await contextFor(t),page=await context.newPage(),fixture=structuredClone(site);
  const a=fixture.insights.find(a=>a.slug===splitSlug);a.consultation.photos='<img src=x onerror="window.injected=true">';
  await context.route('**/data/site.json*',r=>r.fulfill({json:fixture}));
  await page.goto(origin+'/blog.html?post='+splitSlug);await page.locator('.post-cta-prep').waitFor();
  assert.ok((await page.locator('.post-cta-prep').innerText()).includes(a.consultation.photos));
  assert.equal(await page.locator('.post-cta-prep img').count(),0);assert.equal(await page.evaluate(()=>window.injected),undefined);
});
