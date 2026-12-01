import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const quiz = JSON.parse(fs.readFileSync(new URL('../site/shared/quiz.json', import.meta.url),'utf8'));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const API = process.env.API_URL || 'http://127.0.0.1:8787';
const SITE = process.env.SITE_URL || 'http://127.0.0.1:5173';
if (![API,SITE].every(u=>/^http:\/\/(127\.0\.0\.1|localhost):/.test(u))) throw new Error('Local fixtures only');
const out = path.resolve(process.env.QA_OUTPUT || 'test-results');
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'msedge',headless:true});
const fixtures=[], errors=[], results=[];
let address=40;
const subnet=Math.floor(Math.random()*200)+1;
async function api(url,body,token) {
 const r=await fetch(API+url,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-Admin-Token':process.env.ADMIN_TOKEN||'dev-admin','CF-Connecting-IP':'192.0.2.'+(address++),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:r.status,data:await r.json()};
}
async function code(maxRuns=2){
 const r=await api('/api/admin/codes',{orderNo:'E2E-'+crypto.randomUUID(),maxRuns});
 assert.equal(r.status,201);fixtures.push(r.data.codes[0]);return r.data.codes[0];
}
async function context(width=390){
 const c=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
 const localIp='192.0.'+subnet+'.'+(address++);
 // Inject only at transport level, after browser CORS checks. Local Wrangler fixtures only.
 await c.route(API+'/api/**',r=>r.continue({headers:{...r.request().headers(),'CF-Connecting-IP':localIp}}));
 c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 return c;
}
async function check(name,fn){
 if(process.env.QA_FILTER && !name.includes(process.env.QA_FILTER))return;
 await fn();results.push(name);console.log('PASS '+name);
}
async function redeem(page,c){
 const btn=page.locator('#resultCode');
 if(await btn.isVisible())await btn.click();else await page.locator('#codeLink').click();
 await page.locator('#codeInput').fill(c.code);
 await page.locator('#codeSubmit').click();
 await page.waitForSelector('#screen-quiz.active');
}
async function pick(page,i){
 await page.waitForFunction(()=>!state.locked && document.querySelector('#screen-quiz.active') && !state.progressConflict);
 const old=await page.evaluate(()=>state.index);
 await page.locator('#options .opt').nth(i).click();
 await page.waitForFunction(old=>state.index!==old||state.progressConflict||document.querySelector('#screen-result.active')||document.querySelector('#screen-error.active'),old);
}
async function sync(page){await page.waitForFunction(()=>!state.saving && !state.pendingProgress);}
async function card(page,name){
 await page.locator('#saveBtn').click();await page.waitForSelector('#cardModal:not([hidden])');
 const img=page.locator('#cardImg');
 await page.waitForFunction(()=>document.querySelector('#cardImg').naturalWidth===1080);
 const data=await img.getAttribute('src');
 fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data.split(',')[1],'base64'));
 assert.deepEqual(await img.evaluate(el=>[el.naturalWidth,el.naturalHeight]),[1080,1440]);
 await page.locator('#cardModal [data-close]').click();return data;
}
try {
 const c=await context(), page=await c.newPage();
 await page.goto(SITE);
 await check('未开售状态、空码和无效码提示',async()=>{
  assert.match(await page.locator('#saleStatus').innerText(),/暂未开售/);
  assert.equal(await page.locator('#purchaseLink').isVisible(),false);
  await page.locator('#startBtn').click();await page.locator('#codeSubmit').click();
  assert.match(await page.locator('#codeErr').innerText(),/请先输入/);
  await page.locator('#codeInput').fill('PF-INVALID-CODE');
  await page.locator('#codeSubmit').click();await page.waitForFunction(()=>!document.querySelector('#codeErr').hidden);
  assert.match(await page.locator('#codeErr').innerText(),/无效/);
  await page.locator('#codeModal [data-close]').click();
 });
 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:844});
  await page.screenshot({path:path.join(out,'首页-'+width+'.png'),fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }
 await page.setViewportSize({width:390,height:844});
 await check('公开示例标记及兑换后刷新仍为真实结果',async()=>{
  await page.locator('#sampleBtn').click();await page.waitForSelector('#screen-result.active');
  assert.match(await page.locator('#resultBody').innerText(),/示例结果/);
  await card(page,'示例卡');
  const first=await code(2);await redeem(page,first);
  assert.equal(new URL(page.url()).searchParams.has('sample'),false);
 });
 await check('答题返回修改与暂存后继续',async()=>{
  await pick(page,0);await sync(page);
  await page.locator('#backBtn').click();await page.waitForFunction(()=>state.index===0);
  await pick(page,1);await sync(page);
  assert.equal(await page.evaluate(()=>state.answers[0]),1);
  await page.locator('#quizHome').click();await page.locator('#startBtn').click();
  await page.screenshot({path:path.join(out,'答题-390.png'),fullPage:true});
 });
 await check('接口断连后刷新恢复本机草稿，联网后同步',async()=>{
  await c.route('**/api/**',r=>r.abort());
  await pick(page,2);await page.waitForFunction(()=>!state.saving);
  const answers=await page.evaluate(()=>state.answers);
  await page.reload();await page.waitForSelector('#screen-quiz.active');
  assert.deepEqual(await page.evaluate(()=>state.answers),answers);
  await c.unroute('**/api/**');
  await page.locator('#retrySync').click();await sync(page);
  assert.match(await page.locator('#syncStatus').innerText(),/已同步/);
 });
 await check('完成16题并生成结果、证据和1080×1440卡片',async()=>{
  while(!await page.locator('#screen-result').evaluate(el=>el.classList.contains('active'))){
   await pick(page,0);
  }
  assert.match(await page.locator('#resultBody').innerText(),/虚构的示例故事/);
  assert.doesNotMatch(await page.locator('#resultBody').innerText(),/示例结果 · 不是你的测试结果/);
  await page.locator('.evidence summary').click();
  assert.ok(await page.locator('.evidence li').count()>0);
  await page.screenshot({path:path.join(out,'真实结果-390.png'),fullPage:true});
  const oldCard=await card(page,'第一次结果卡');
  await page.reload();await page.waitForSelector('#screen-result.active');
  assert.equal(await page.evaluate(()=>state.preview),false);
  await page.locator('#againBtn').click();await page.waitForSelector('#screen-quiz.active');
  assert.equal(await page.evaluate(()=>state.index),0);
  while(!await page.locator('#screen-result').evaluate(el=>el.classList.contains('active')))await pick(page,1);
  assert.notEqual(await card(page,'第二次结果卡'),oldCard);
  assert.equal(await page.locator('#againBtn').count(),0);
  assert.match(await page.locator('.resfoot').innerText(),/已完成 2 次/);
 });
 await check('换码后卡片更新，已用次数不串码',async()=>{
  const old=await page.evaluate(()=>state.result.id);
  const other=await code(1);await redeem(page,other);
  for(let i=0;i<16;i++)await pick(page,3);
  assert.notEqual(await page.evaluate(()=>state.result.id),old);
  await card(page,'换码结果卡');
  assert.match(await page.locator('.resfoot').innerText(),/已完成 1 次/);
 });
 await check('两个设备进度冲突，分别选择云端和本机',async()=>{
  const shared=await code(1);
  const ca=await context(),cb=await context(),a=await ca.newPage(),b=await cb.newPage();
  await a.goto(SITE);await b.goto(SITE);await redeem(a,shared);await redeem(b,shared);
  await pick(a,0);await sync(a);await pick(b,1);
  await b.waitForSelector('#syncConflict:not([hidden])');
  const localBefore=await b.evaluate(()=>state.answers);
  await b.locator('#useCloud').click();await sync(b);
  assert.equal(await b.evaluate(()=>state.answers[0]),0);
  await pick(a,2);await a.waitForSelector('#syncConflict:not([hidden])');
  const wanted=await a.evaluate(()=>state.answers);
  await a.reload();await a.waitForSelector('#screen-landing.active');await a.locator('#startBtn').click();
  await a.waitForSelector('#syncConflict:not([hidden])');
  await a.locator('#useLocal').click();await sync(a);
  assert.deepEqual(await a.evaluate(()=>state.answers),wanted);
  assert.notDeepEqual(localBefore,wanted);
  await ca.close();await cb.close();
 });
 await check('高高、低低分值不会被写成无消耗或心理诊断',async()=>{
  for(const [e,d]of [[100,100],[0,0],[100,0],[0,100]]){
   await page.goto(SITE+'/?preview=result&e='+e+'&d='+d);await page.waitForSelector('#screen-result.active');
   const text=await page.locator('#resultBody').innerText();
   assert.doesNotMatch(text,/你没有在演，也没有在忍/);
   if(d===0)assert.match(text,/消耗信号较少/);
   if(e===d)assert.match(text,/可能都高，也可能都低/);
  }
 });
 await check('16组分享卡完整生成',async()=>{
  for(const p of ['J','M','G','F'])for(const b of ['T','P','C','O']){
   const fixture=await code(1);
   const token=(await api('/api/redeem',{code:fixture.code})).data.token;
   const run=(await api('/api/runs',{},token)).data.run;
   const answers=quiz.questions.map(q=>q.options.findIndex(o=>o.type===(q.group==='persona'?p:b)));
   assert.equal((await api('/api/runs/'+run.id+'/complete',{answers,revision:0},token)).status,200);
   const cx=await context(),pp=await cx.newPage();await pp.goto(SITE);
   await pp.locator('#codeLink').click();await pp.locator('#codeInput').fill(fixture.code);
   await pp.locator('#codeSubmit').click();await pp.waitForSelector('#screen-result.active');
   assert.equal(await pp.evaluate(()=>state.result.persona+state.result.burnout),p+b);
   await card(pp,'卡-'+p+b);await cx.close();
  }
 });
 await check('生产域名不接受任意preview参数',async()=>{
  const prod=await context(), pp=await prod.newPage();
  await prod.route('https://release.test/**',async r=>{
   const u=new URL(r.request().url());
   const local=await fetch(SITE+u.pathname+u.search);
   await r.fulfill({status:local.status,headers:{'content-type':local.headers.get('content-type')||'text/plain'},body:Buffer.from(await local.arrayBuffer())});
  });
  await pp.goto('https://release.test/?preview=result&p=J&b=P');
  await pp.waitForSelector('#screen-landing.active');
  assert.equal(await pp.locator('#screen-result').isVisible(),false);
  await prod.close();
 });
 await check('使用说明与清除本机数据',async()=>{
  await page.goto(SITE+'/info.html');
  page.once('dialog',d=>d.accept()); await page.locator('#clearLocal').click();
  assert.match(await page.locator('#clearStatus').innerText(),/已清除/);
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('pf_')).length),0);
  await page.screenshot({path:path.join(out,'使用说明-390.png'),fullPage:true});
 });
 await check('延迟返回的旧开测请求不会覆盖新兑换码',async()=>{
  const one=await code(1),two=await code(1),cx=await context(),p=await cx.newPage();
  let release,held=false;
  await cx.route(API+'/api/runs',async r=>{
   if(r.request().method()!=='POST'){await r.continue();return;}
   if(held){await r.continue();return;}
   held=true;
   const response=await r.fetch();
   await new Promise(resolve=>{release=resolve;});
   await r.fulfill({response});
  });
  await p.goto(SITE+'/?c='+one.code);
  await p.waitForFunction(()=>state.starting);
  while(!release)await new Promise(resolve=>setTimeout(resolve,20));
  await redeem(p,two);
  const run=await p.evaluate(()=>state.run.id);
  const arrived=p.waitForResponse(r=>r.url()===API+'/api/runs' && r.request().method()==='POST');
  release();await arrived;await p.waitForTimeout(100);
  assert.equal(await p.evaluate(()=>state.run.id),run);
  assert.equal(await p.evaluate(()=>state.me.code.hint),two.codeHint);
  for(const width of [390,768,1440]){
   await p.setViewportSize({width,height:844});
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await p.screenshot({path:path.join(out,'答题-'+width+'.png'),fullPage:true});
  }
  await cx.close();
 });
 await check('结果页在390、768、1440宽度无横向溢出',async()=>{
  await page.goto(SITE+'/?sample=1');await page.waitForSelector('#screen-result.active');
  for(const width of [390,768,1440]){
   await page.setViewportSize({width,height:844});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.screenshot({path:path.join(out,'示例结果-'+width+'.png'),fullPage:true});
  }
 });
 assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(out,'e2e-results.json'),JSON.stringify({passed:results,errors},null,2));
 console.log(results.length+' browser groups passed; zero page errors');
} finally {
 for(const f of fixtures)await api('/api/admin/codes/'+f.id+'/erase',{confirmId:f.id});
 await browser.close();
}
