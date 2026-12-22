// node tests/limits.mjs (Node 22.13+). No network traffic or real keys.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { reserve } from '../sanjose/limits.js'

const sql = new DatabaseSync(':memory:')
sql.exec(`CREATE TABLE twin_budget (
  sku TEXT PRIMARY KEY NOT NULL, month TEXT NOT NULL, day TEXT NOT NULL,
  monthly INTEGER NOT NULL, daily INTEGER NOT NULL, clients TEXT NOT NULL
)`)
const queries = new Map()
const db = {
  prepare(statement) {
    if (!queries.has(statement)) queries.set(statement, sql.prepare(statement))
    const q = queries.get(statement)
    return {bind: (...args) => ({run: async () => ({success:true, meta:q.run(...args)})})}
  }
}
const row = sku => sql.prepare('SELECT * FROM twin_budget WHERE sku = ?').get(sku)
const request = n => new Request('https://test.invalid/', {headers:{'CF-Connecting-IP':'192.0.2.' + n}})
const before = '2026-07-01T06:59:59.000Z' // June 30 PDT
const after = '2026-07-01T07:00:00.000Z'  // July 1 PDT
const use = (action, n=1, time=before) => reserve(db, action, request(n), new Date(time), 'test')
const passes = async (count, action, client) =>
  (await Promise.all(Array.from({length:count}, (_,i) => use(action,client(i))))).filter(Boolean).length

for (const bad of ['__proto__','constructor','toString','', 'other', ['maps3d'], null]) {
  assert.equal(await use(bad),false)
}
assert.equal(sql.prepare('SELECT count(*) AS n FROM twin_budget').get().n,0)
assert.equal(await passes(150,'maps3d', i=>i),120)
assert.equal(await passes(25,'maps3d', ()=>1),0)
assert.equal(row('maps3d').daily,120)
assert.equal(row('maps3d').month,'2026-06')
assert.equal(Object.keys(JSON.parse(row('maps3d').clients)).length,120)
assert.ok(!row('maps3d').clients.includes('192.0.2.'))
const june = row('maps3d')
assert.equal(await use('maps3d',1,after),true)
assert.equal(row('maps3d').monthly,1)
assert.equal(row('maps3d').daily,1)
assert.equal(Object.keys(JSON.parse(row('maps3d').clients)).length,1)
assert.ok(!june.clients.includes(Object.keys(JSON.parse(row('maps3d').clients))[0]))
assert.equal(await use('maps3d',1,before),false)
assert.equal(row('maps3d').monthly,1)

assert.equal(await passes(40,'route',()=>1),8)
assert.equal(await passes(50,'route',i=>i+2),12)
assert.equal(row('route').daily,20)
assert.equal(await use('route',2,after),true)
assert.equal(await passes(50,'optimize',i=>i),15)
assert.equal(row('optimize').daily,75)
for (const [sku,alias] of [['air','airTile'],['geocode','reverse']]) {
  assert.equal(await passes(23,sku,()=>1),23)
  assert.equal(await use(alias),true)
  assert.equal(await use(alias),false)
  assert.equal(await use(sku),false)
  assert.equal(row(sku).daily,24)
  assert.equal(row(alias),undefined)
  assert.equal(await use(alias,1,'2026-12-01T07:59:59Z'),true)
  assert.equal(row(sku).day,'2026-11-30') // winter PST
  assert.equal(await use(alias,1,'2026-12-01T08:00:00Z'),true)
  assert.equal(row(sku).day,'2026-12-01')
}

// Exercise a real monthly stop with room left in the day's allowance.
assert.equal(await use('aerial'),true)
sql.exec("UPDATE twin_budget SET monthly=1499 WHERE sku='aerial'")
assert.equal(await use('aerial'),true)
assert.equal(await use('aerial',2),false)
assert.equal(row('aerial').monthly,1500)
assert.equal(await use('aerial',2,after),true)
assert.equal(await use('aerial',2,'2026-07-02T07:00:00Z'),true)
assert.equal(row('aerial').daily,1)
assert.equal(row('aerial').monthly,2)
for (const other of ['city','street','weather','pollen','solar','elevation','timezone','roads','places','geolocate','tiles']) {
  assert.equal(await use(other),true)
}
assert.equal(sql.prepare('SELECT count(*) AS n FROM twin_budget').get().n,17)
await assert.rejects(reserve(null,'city',request(1)))
const failed = {prepare:()=>({bind:()=>({run:()=>({success:false, meta:{changes:1}})})})}
await assert.rejects(reserve(failed,'city',request(1)))
assert.equal(await passes(8,'photo3d',()=>1),4)
assert.equal(await passes(40,'photo3d',i=>i+2),20)
assert.equal(row('photo3d').daily,24)
sql.exec("UPDATE twin_budget SET monthly=649,daily=0 WHERE sku='photo3d'")
assert.equal(await use('photo3d',91),true)
assert.equal(await use('photo3d',92),false)
assert.equal(await use('photo3d',92,after),true)
sql.close()
console.log('PASS D1 limits: concurrent admissions, monthly/daily/IP caps, aliases, DST, stale requests, failures')
