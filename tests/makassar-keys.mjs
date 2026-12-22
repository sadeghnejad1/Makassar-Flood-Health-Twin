import assert from 'node:assert/strict';
import {onRequestPost} from '../functions/api/makassar.js';
import {DatabaseSync} from 'node:sqlite';
const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE twin_budget(sku TEXT PRIMARY KEY, month TEXT, day TEXT, monthly INTEGER, daily INTEGER, clients TEXT)');
const env={MAKASSAR_BROWSER_KEY:'client',MAKASSAR_WEATHER_KEY:'private',BUDGET_SALT:'test',
 TWIN_USAGE:{prepare:q=>({bind:(...args)=>({run:async()=>({success:true,meta:db.prepare(q).run(...args)})})})}};
const origin='https://mikegeoai.com';
async function check(mode,source=origin,vars=env){
 const request=new Request(origin+'/api/makassar?mode='+mode,{method:'POST',headers:{Origin:source,'Sec-Fetch-Site':'same-origin','X-Field-Map':'1'}});
 const r=await onRequestPost({request,env:vars});
 const body=await r.text();
 assert(!body.includes('private'));assert.match(r.headers.get('cache-control'),/no-store/);
 return [r.status,JSON.parse(body)];
}
assert.equal((await check('config'))[0],400);
assert.equal((await check('traffic','https://other.test'))[0],403);
assert.equal((await check('traffic',origin,{}))[0],503);
assert.equal((await check('traffic',origin,{...env,MAKASSAR_BROWSER_KEY:'private'}))[0],503);
let upstream=0;
globalThis.fetch=async()=>{upstream++;throw Error('unexpected')};
for(const [mode,sku,cap] of [['tiles','photo3d',650],['traffic','city',3500],['conditions','weather',3500]]){
 for(const change of [{TWIN_USAGE:null},{TWIN_USAGE:{}},{BUDGET_SALT:''},{GOOGLE_PAUSED:'1'}])
   assert.deepEqual(await check(mode,origin,{...env,...change}),[503,{}]);
 if(mode!=='conditions')assert.deepEqual(await check(mode),[200,{key:'client'}]);
 else {
   const {reserve}=await import('../sanjose/limits.js');
   await reserve(env.TWIN_USAGE,'weather',new Request(origin),new Date(),'test');
 }
 assert.equal(db.prepare('UPDATE twin_budget SET monthly=? WHERE sku=?').run(cap,sku).changes,1);
 assert.deepEqual(await check(mode),[429,{error:'limit'}]);
}
assert.equal(upstream,0);
db.exec('DELETE FROM twin_budget');
assert.equal((await check('conditions&location=elsewhere'))[0],400);
globalThis.fetch=async(url,init)=>{
 assert.equal(init.headers['X-Goog-Api-Key'],'private');
 assert.equal(init.redirect,'manual');
 assert.ok(init.signal instanceof AbortSignal);
 assert(!url.includes('private'));assert(url.startsWith('https://weather.googleapis.com/'));
 return Response.json({temperature:{degrees:27},currentTime:'2026-12-21T12:00:00Z',other:'private'});
};
assert.deepEqual(await check('conditions'),[200,{temperature:27,weatherTime:'2026-12-21T12:00:00Z'}]);
globalThis.fetch=async()=>new Response('private',{status:429});
assert.deepEqual(await check('conditions'),[429,{}]);
globalThis.fetch=async()=>new Response('private',{status:403});
assert.deepEqual(await check('conditions'),[502,{error:'provider',status:403}]);
globalThis.fetch=async()=>{throw Error('private')};
assert.deepEqual(await check('conditions'),[503,{error:'transport'}]);
console.log('Makassar key isolation and error handling passed');
