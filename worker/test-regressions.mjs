import assert from 'node:assert/strict';
const API = process.env.API_URL || 'http://127.0.0.1:8787';
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API)) throw new Error('Regression tests create and erase fixtures; local API only');
const ADMIN = process.env.ADMIN_TOKEN || 'dev-admin';
let count = 0, ip = 20;
const fixtures = [];
async function req(path, { method='GET', body, token, admin=false, address }={}) {
  const res = await fetch(API+path, {method, headers:{
    'Content-Type':'application/json', 'CF-Connecting-IP':address || ('198.51.100.' + (ip++ % 230 + 1)),
    ...(token ? {Authorization:'Bearer '+token} : {}), ...(admin ? {'X-Admin-Token':ADMIN} : {})
  }, body:body===undefined?undefined:JSON.stringify(body)});
  return {status:res.status, data:await res.json()};
}
async function check(name, fn) { await fn(); count++; console.log('PASS '+name); }
async function create(maxRuns=2, orderNo='REG-'+crypto.randomUUID()) {
  const r=await req('/api/admin/codes',{method:'POST',admin:true,body:{count:1,maxRuns,orderNo}});
  assert.equal(r.status,201); fixtures.push(r.data.codes[0]); return r.data.codes[0];
}
try {
  await check('fractional, string, null and out-of-range quantities rejected',async()=>{
    for(const body of [{count:1.5},{count:0},{count:'1'},{count:null},{maxRuns:false},{maxRuns:1.5},{maxRuns:11},null,[],{orderNo:'x',count:2}])
      assert.equal((await req('/api/admin/codes',{method:'POST',admin:true,body})).status,400);
  });
  const order='REG-'+crypto.randomUUID(), c=await create(2,order);
  await check('same order retries and concurrent retries return the same code',async()=>{
    const results=await Promise.all(Array.from({length:5},()=>req('/api/admin/codes',{method:'POST',admin:true,body:{orderNo:order,count:1,maxRuns:2}})));
    for(const r of results){ assert.equal(r.status,201); assert.equal(r.data.codes[0].code,c.code); assert.equal(r.data.codes[0].replayed,true); }
    assert.equal((await req('/api/admin/codes',{method:'POST',admin:true,body:{orderNo:order,maxRuns:1}})).status,409);
  });
  await check('simultaneous first issuance produces one order and one code',async()=>{
    const orderNo='REG-'+crypto.randomUUID();
    const rs=await Promise.all(Array.from({length:4},()=>req('/api/admin/codes',{method:'POST',admin:true,body:{orderNo}})));
    for(const r of rs){assert.equal(r.status,201);assert.equal(r.data.codes[0].code,rs[0].data.codes[0].code);}
    fixtures.push(rs[0].data.codes[0]);
  });
  const token=(await req('/api/redeem',{method:'POST',body:{code:c.code}})).data.token;
  const start=await req('/api/runs',{method:'POST',token}), run=start.data.run;
  await check('run includes the versioned questions',async()=>{assert.equal(run.version,'v2.1');assert.equal(run.questions.length,16);assert.equal(run.revision,0);});
  await check('concurrent starts reuse the active run',async()=>{
    const rs=await Promise.all(Array.from({length:4},()=>req('/api/runs',{method:'POST',token})));
    for(const r of rs)assert.equal(r.data.run.id,run.id);
  });
  const answers=Array(16).fill(null); answers[0]=2;
  await check('out-of-order progress cannot overwrite newer progress',async()=>{
    const body={index:1,answers,revision:0};
    assert.equal((await req('/api/runs/'+run.id+'/progress',{method:'PUT',token,body})).status,200);
    const stale=await req('/api/runs/'+run.id+'/progress',{method:'PUT',token,body:{...body,answers:Array(16).fill(1)}});
    assert.equal(stale.status,409);assert.equal(stale.data.activeRun.answers[0],2);assert.equal(stale.data.activeRun.revision,1);
    assert.equal((await req('/api/runs/'+run.id+'/complete',{method:'POST',token,body:{answers:Array(16).fill(0),revision:0}})).status,409);
  });
  let first;
  await check('complete stores copy, evidence and version snapshots',async()=>{
    const r=await req('/api/runs/'+run.id+'/complete',{method:'POST',token,body:{answers:Array(16).fill(0),revision:1}});
    assert.equal(r.status,200);first=r.data.result;assert.equal(first.id,run.id);assert.equal(first.presentation.version,'v5.0');assert.equal(first.evidence.length,16);
  });
  const second=(await req('/api/runs',{method:'POST',token})).data.run;
  await check('second run is active even when first result exists',async()=>{
    const me=(await req('/api/me',{token})).data;
    assert.equal(me.activeRun.id,second.id);assert.equal(me.result.id,first.id);
  });
  await req('/api/runs/'+second.id+'/complete',{method:'POST',token,body:{answers:Array(16).fill(1),revision:0}});
  await check('old completion retry returns original result, not latest result',async()=>{
    const r=await req('/api/runs/'+run.id+'/complete',{method:'POST',token,body:{answers:Array(16).fill(3)}});
    assert.equal(r.data.result.id,first.id);assert.equal(r.data.result.serial,first.serial);
    assert.equal((await req('/api/runs',{method:'POST',token})).status,409);
  });
  const other=await create(), t2=(await req('/api/redeem',{method:'POST',body:{code:other.code}})).data.token;
  const r2=(await req('/api/runs',{method:'POST',token:t2})).data.run;
  await check('one code cannot read or change another code run',async()=>{
    const r=await req('/api/runs/'+r2.id+'/progress',{method:'PUT',token,body:{index:0,answers,revision:0}});assert.equal(r.status,404);
  });
  await check('disabled code refuses progress and completion',async()=>{
    assert.equal((await req('/api/admin/codes/'+other.id+'/disable',{method:'POST',admin:true})).status,200);
    assert.equal((await req('/api/runs/'+r2.id+'/progress',{method:'PUT',token:t2,body:{index:0,answers,revision:0}})).status,403);
    assert.equal((await req('/api/runs/'+r2.id+'/complete',{method:'POST',token:t2,body:{answers:Array(16).fill(0)}})).status,403);
  });
  await check('erasure requires matching ID and removes access',async()=>{
    assert.equal((await req('/api/admin/codes/'+other.id+'/erase',{method:'POST',admin:true,body:{confirmId:'wrong'}})).status,400);
    assert.equal((await req('/api/admin/codes/'+other.id+'/erase',{method:'POST',admin:true,body:{confirmId:other.id}})).status,200);
    assert.equal((await req('/api/me',{token:t2})).status,401);
  });
  await check('statistics return numeric starts and completions',async()=>{
    const r=await req('/api/admin/stats',{admin:true});assert.equal(r.status,200);assert.equal(typeof r.data.started,'number');assert.equal(typeof r.data.completed,'number');
  });
} finally {
  for(const f of fixtures) await req('/api/admin/codes/'+f.id+'/erase',{method:'POST',admin:true,body:{confirmId:f.id}});
}
console.log(count+' regression groups passed');
