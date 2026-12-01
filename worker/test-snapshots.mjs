import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const API=process.env.API_URL||'http://127.0.0.1:8787';
if(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API))throw new Error('Local D1 fixtures only');
const admin=process.env.ADMIN_TOKEN||'dev-admin';
let ip=100;
async function request(p,body,token){
 const r=await fetch(API+p,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-Admin-Token':admin,'CF-Connecting-IP':'203.0.113.'+(ip++),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:r.status,data:await r.json()};
}
const fixtures=[];
async function fixture(){
 const c=(await request('/api/admin/codes',{orderNo:'SNAP-'+crypto.randomUUID(),maxRuns:2})).data.codes[0];
 fixtures.push(c);
 const t=(await request('/api/redeem',{code:c.code})).data.token;
 const run=(await request('/api/runs',{},t)).data.run;
 return {c,t,run};
}
function sql(query){
 execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--command',query],
 {cwd:new URL('.',import.meta.url),stdio:'pipe',windowsHide:true});
}
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url),'utf8'));
try{
 const current=await fixture(),legacy=await fixture();
 const snap={quiz:read('../site/shared/quiz.json'),content:read('src/content.json')};
 snap.quiz.version='fixture-frozen';
 snap.quiz.questions[0].title='Frozen question before an update';
 snap.content.version='fixture-frozen-copy';
 snap.content.RESULTS['M-T'].advice='Frozen advice before an update';
 const literal=JSON.stringify(snap).replaceAll("'","''");
 sql("UPDATE runs SET snapshot='"+literal+"' WHERE id='"+current.run.id+"'; UPDATE runs SET snapshot=NULL, version='v2.0' WHERE id='"+legacy.run.id+"';");
 let me=(await request('/api/me',undefined,current.t)).data;
 assert.equal(me.activeRun.version,'fixture-frozen');
 assert.equal(me.activeRun.questions[0].title,'Frozen question before an update');
 const result=(await request('/api/runs/'+current.run.id+'/complete',{answers:Array(16).fill(0),revision:0},current.t)).data.result;
 assert.equal(result.version,'fixture-frozen');
 assert.equal(result.presentation.version,'fixture-frozen-copy');
 assert.equal(result.presentation.copy.advice,'Frozen advice before an update');
 assert.equal(result.evidence[0].question,'Frozen question before an update');
 console.log('PASS active run uses saved questions, scoring version, result copy and evidence');
 me=(await request('/api/me',undefined,legacy.t)).data;
 const oldQuiz=read('legacy/quiz-v2.0.json'),oldContent=read('legacy/content-v4.json');
 assert.equal(me.activeRun.questions[0].title,oldQuiz.questions[0].title);
 const oldResult=(await request('/api/runs/'+legacy.run.id+'/complete',{answers:Array(16).fill(0)},legacy.t)).data.result;
 assert.equal(oldResult.version,'v2.0');
 assert.equal(oldResult.presentation.version,oldContent.version);
 assert.deepEqual(oldResult.presentation.copy,oldContent.RESULTS['M-T']);
 console.log('PASS pre-migration active run retains v2.0 questions and v4 stories');
 // Emulate a completed result persisted by the old implementation.
 sql("UPDATE runs SET result=json_remove(result,'$.presentation','$.evidence') WHERE id='"+legacy.run.id+"'; UPDATE tokens SET last_seen=0 WHERE code_id='"+current.c.id+"';");
 const restored=(await request('/api/me',undefined,legacy.t)).data.result;
 assert.deepEqual(restored.presentation.copy,oldContent.RESULTS['M-T']);
 console.log('PASS pre-migration completed result is hydrated without replacing its story');
 assert.equal((await request('/api/me',undefined,current.t)).status,401);
 const redeemed=await request('/api/redeem',{code:current.c.code});
 assert.equal(redeemed.status,200);assert.equal(redeemed.data.result.id,current.run.id);
 console.log('PASS inactive token expires after 30 days and code restores the saved result');
 assert.equal((await request('/api/runs',{},redeemed.data.token)).data.run.version,'v2.1');
 console.log('PASS a new run uses the current version');
}finally{
 for(const c of fixtures)await request('/api/admin/codes/'+c.id+'/erase',{confirmId:c.id});
}
