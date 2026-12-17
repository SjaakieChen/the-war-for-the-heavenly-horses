// Isolated browser storage, stub publisher and local files only.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const desk='https://yoga-jiaqi.taile0df21.ts.net:8447',site='https://sjaakiechen.github.io';
const publisher=require('../assets/writer-core');
let cloud={drafts:[],deleted:[],revision:0},sent=[],failAck=false;
const pages={posts:[],pages:[]},errors=[];
const load=name=>fs.readFileSync(path.join(root,name),'utf8').replace(/^---[\s\S]*?---\s*/,'').replace(/\{\{\s*'([^']*)'\s*\|\s*relative_url\s*\}\}/g,'$1').replace(/\?v=\{\{[^}]*\}\}/g,'');
const green=p=>p.waitForSelector('#connect-github[data-connected="true"]');
const select=async(p,a,b)=>p.evaluate(([a,b])=>{
  const body=document.querySelector('#body');body.focus();
  const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);
  const position=offset=>{walker.currentNode=body;let n;while(n=walker.nextNode()){if(offset<=n.length)return [n,offset];offset-=n.length;}throw Error('offset');};
  getSelection().setBaseAndExtent(...position(a),...position(b));
  return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
},[a,b]);
async function setup(browser,width){
 const context=await browser.newContext({viewport:{width,height:844}});
 context.setDefaultTimeout(7500);
 context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await context.route('**/*',async r=>{
  const req=r.request(),{pathname,origin}=new URL(req.url());
  const json=data=>r.fulfill({json:data});
  if(pathname==='/write/'){
   let body=load('write.html');
   if(origin===desk)body=body.replace('<body class="writer"','<body data-private-desk="true" class="writer"');
   return r.fulfill({body,contentType:'text/html'});
  }
  if(pathname==='/writing-index.json')return json(pages);
  if(pathname==='/assets/evidence/media.json')return json({});
  if(pathname==='/api/session')return json({connected:true});
  if(pathname==='/api/drafts'){
   if(req.method()==='POST'){
    const next=req.postDataJSON();
    if(failAck)return json({...next,drafts:[]});
    if(next.revision!==cloud.revision)return r.fulfill({status:409,json:{error:'Stale'}});
    cloud={...next,revision:cloud.revision+1};
   }
   return json(cloud);
  }
  if(pathname==='/api/publish'){
    const data=req.postDataJSON();sent.push(data);
    const sha='a'.repeat(40),time=new Date().toISOString();
    pages.posts=[{kind:'post',title:'Example',path:data.path,sourceSha:sha,publishedAt:time,date:time,html:data.content.split('---\n')[2]}];
    return json({sha,time});
  }
  if(pathname==='/api/delete'){pages.posts=[];return json({});}
  if(pathname==='/'){
    const article=id=>'<article id="'+id+'" class="post"><h1><a class="post-title" href="/posts/'+id+'/">'+id+'</a></h1><div class="post-body" data-post-preview>'+('<p>Example paragraph</p>'.repeat(26))+'</div><button hidden class="show-more">Show more</button></article>';
    return r.fulfill({contentType:'text/html',body:load('_layouts/default.html').replace(/\{%[^%]*%\}/g,'').replace(' empty-book','').replace(/<nav[\s\S]*?<\/nav>/,'<nav><a href="#Two" data-feed-navigation>Two</a></nav>').replace('{{ content }}',article('One')+article('Two')+'<script src="/assets/feed.js" defer></script>')});
  }
  if(pathname.startsWith('/posts/'))return r.fulfill({contentType:'text/html',body:'<p>One</p>'});
  if(pathname.startsWith('/assets/') || pathname==='/styles.css')return r.fulfill({path:path.join(root,pathname)});
  return r.fulfill({status:404,body:''});
 });
 return context;
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
  const ctx=await setup(browser,390),p=await ctx.newPage();
  const shot=name=>process.env.DESK_SCREENSHOTS?p.screenshot({path:path.join(require('os').tmpdir(),'horses-'+name+'.png')}):null;
  await p.goto(site+'/write/');await green(p);
  assert.equal(await p.locator('#connect-github').textContent(),'Refresh');
  assert.equal(await p.locator('#add-reference,#add-note,#restore').count(),0);
  await p.click('#highlight');await p.waitForSelector('#desk-message');
  await p.fill('#body','First line. Second sentence.');
  await p.click('#new-draft');assert.equal(await p.locator('#body').textContent(),'');
  await p.click('#draft-toggle');await p.locator('#writing-nav button').filter({hasText:'First line.'}).click();
  assert.equal(await p.locator('#body').textContent(),'First line. Second sentence.');
  await p.fill('#title','Example');
  await select(p,0,5);await p.click('[data-command=bold]');
  await select(p,0,10);await p.click('#highlight');await p.fill('#comment-text','Check historical source');
  await shot('mark');await p.keyboard.press('Enter');
  await p.reload();await green(p);
  const marks=p.locator('#body [style*="background-color"]');
  assert.equal((await marks.allTextContents()).join(''),'First line');
  await marks.first().click();assert.equal(await p.inputValue('#comment-text'),'Check historical source');
  await p.click('#remove-highlight');await p.reload();await green(p);
  assert.equal(await marks.count(),0);assert.equal(await p.locator('#body').innerText(),'First line. Second sentence.');
  await select(p,12,18);await p.click('#highlight');await p.fill('#comment-text','Check another source');await p.click('#comment-panel .primary');
  await p.keyboard.type('x');await p.keyboard.press('Backspace');
  await p.click('#delete-draft');assert.match(await p.locator('#delete-detail').innerText(),/only this browser/);await p.click('#cancel-delete');
  await shot('local');
  const [privatePage]=await Promise.all([ctx.waitForEvent('page'),p.click('#publish')]);
  await privatePage.waitForFunction(()=>document.querySelector('#title')?.textContent==='Example');await green(privatePage);
  assert.equal(sent.length,0);assert.equal(cloud.drafts.filter(d=>d.title).length,1);
  const draft=cloud.drafts.find(d=>d.title==='Example');
  const run=draft.doc.flatMap(b=>b.runs).find(r=>r.highlightId);
  assert.equal(run.text,'Second');assert.equal(draft.highlightComments[run.highlightId],'Check another source');
  assert.doesNotMatch(publisher.prepare(draft).content,/highlight|Check another|background-color/);
  console.log('PASS: untitled drafts, formatting, comments, removal, reload, browser transfer and private metadata');
  await privatePage.setViewportSize({width:320,height:670});
  assert.ok(await privatePage.evaluate(()=>document.querySelector('.main').scrollWidth<=document.querySelector('.main').clientWidth));
  await privatePage.setViewportSize({width:390,height:844});
  const fresh=await setup(browser,1300),q=await fresh.newPage();
  await q.goto(desk+'/write/');await green(q);
  await q.getByRole('button',{name:'Example',exact:true}).click();
  await q.locator('#body [style*="background-color"]').first().click();assert.equal(await q.inputValue('#comment-text'),'Check another source');
  await q.fill('#comment-text','Amended private comment');await q.click('#comment-panel .primary');await green(q);
  await q.click('#connect-github');await green(q);
  failAck=true;
  await q.fill('#quote','Example epigraph');await q.waitForSelector('#connect-github[data-state="Retry"]');
  assert.equal(await q.locator('#connect-github').getAttribute('data-connected'),'false');
  failAck=false;await q.click('#connect-github');await green(q);
  assert.equal(cloud.drafts.find(d=>d.title==='Example').quote,'Example epigraph');
  await q.click('#publish');await q.waitForSelector('#view-published');await green(q);
  assert.equal(sent.length,1);assert.doesNotMatch(sent[0].content,/highlight|comment|background-color|Check another/);
  await q.click('#delete-post');await q.click('#cancel-delete');assert.equal(pages.posts.length,1);
  await q.click('#delete-post');await q.click('#confirm-delete');await green(q);assert.equal(pages.posts.length,0);
  console.log('PASS: fresh session, edit comment, false acknowledgement, retry, publish, cancel and delete');
  await p.goto(site+'/');await p.click('.sidebar-toggle');await p.click('a[data-feed-navigation]');
  assert.equal(await p.locator('#site-sidebar').isVisible(),false);await p.locator('#Two .show-more').click();
  assert.equal(await p.locator('#Two .show-more').innerText(),'Show less');await p.locator('#Two .show-more').click();
  await p.locator('#One .post-title').click();await p.waitForURL(site+'/posts/One/');assert.deepEqual(errors,[]);
  console.log('PASS: reader contents, expand, collapse, permalink');
 } finally {await browser.close();}
})().catch(err=>{console.error(err,errors);process.exitCode=1;});

