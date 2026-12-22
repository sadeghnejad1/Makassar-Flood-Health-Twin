import assert from 'node:assert/strict';
import {onRequestPost} from '../functions/api/makassar.js';
const env={MAKASSAR_BROWSER_KEY:'client',MAKASSAR_WEATHER_KEY:'private'};
const origin='https://mikegeoai.com';
async function check(mode,source=origin,vars=env){
 const request=new Request(origin+'/api/makassar?mode='+mode,{method:'POST',headers:{Origin:source,'Sec-Fetch-Site':'same-origin','X-Field-Map':'1'}});
 const r=await onRequestPost({request,env:vars});
 const body=await r.text();
 assert(!body.includes('private'));assert.match(r.headers.get('cache-control'),/no-store/);
 return [r.status,JSON.parse(body)];
}
assert.deepEqual(await check('config'),[200,{key:'client'}]);
assert.equal((await check('config','https://other.test'))[0],403);
assert.equal((await check('config',origin,{}))[0],503);
assert.equal((await check('config',origin,{...env,MAKASSAR_BROWSER_KEY:'private'}))[0],503);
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
