import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { handle, type Env } from '../worker/index.ts'

const origin = 'https://gravisapp.github.io'
const url = 'https://worker.invalid/waitlist'
const allow = { limit: async () => ({success:true}) }
const block = { limit: async () => ({success:false}) }
const db = new DatabaseSync(':memory:')
db.exec(readFileSync('worker/schema.sql','utf8'))
const env: Env = {
  SITE_URL:origin+'/', TURNSTILE_SECRET:'test', BY_IP:allow, BY_ADDRESS:allow,
  DB:{prepare:sql=>({bind:(...args)=>({run:async()=>{
    db.prepare(sql).run(...args)
    return {success:true}
  }})})},
}
const request = (email=' Test@example.org ',o=origin,method='POST')=>new Request(url,{
  method,headers:{Origin:o,'Content-Type':'application/json'},
  body:method==='POST'?JSON.stringify({email,token:'mock',consent:'beta-v1'}):null,
})
const verify = async()=>Response.json({success:true,hostname:'gravisapp.github.io',action:'waitlist'})
test('CORS and method',async()=>{
  assert.equal((await handle(request('',origin,'OPTIONS'),env)).status,204)
  assert.equal((await handle(request('',origin,'GET'),env)).status,405)
  assert.equal((await handle(request('',origin+'.evil'),env)).status,403)
})
test('invalid emails, rate limits and missing credentials',async()=>{
  for(const email of ['a@b','user @example.org','a..b@example.org','x'.repeat(4200)]) {
    assert.equal((await handle(request(email),env,verify)).status,400)
  }
  for(const binding of [{BY_IP:block},{BY_ADDRESS:block}]) {
    assert.equal((await handle(request(),{...env,...binding},verify)).status,429)
  }
  assert.equal((await handle(request(),{...env,TURNSTILE_SECRET:''},verify)).status,503)
})
test('reject forged, expired or wrong-site challenges',async()=>{
  for(const verdict of [{success:false},{success:true,hostname:'bad',action:'waitlist'},{success:true,hostname:'gravisapp.github.io',action:'other'}]){
    assert.equal((await handle(request(),env,async()=>Response.json(verdict))).status,403)
  }
  // The Workers runtime throws on redirect:'error', so siteverify must use 'manual' and treat a
  // redirect as a failure instead of following it.
  let init: RequestInit | undefined
  const redirected = async(_:unknown,options?:RequestInit)=>{init=options;return new Response(null,{status:302,headers:{Location:'https://evil.example/'}})}
  assert.equal((await handle(request(),env,redirected as typeof fetch)).status,503)
  assert.equal(init?.redirect,'manual')
  assert.equal(db.prepare('SELECT * FROM waitlist').all().length,0)
})
test('insert once in SQLite, preserve withdrawals, remove by address',async()=>{
  for(const email of [' Test@example.org ','test@EXAMPLE.org']) {
    const result = await handle(request(email),env,verify)
    assert.deepEqual(await result.json(),{status:'accepted'})
  }
  const rows = db.prepare('SELECT * FROM waitlist').all()
  assert.equal(rows.length,1)
  assert.equal(rows[0]?.email,'test@example.org')
  assert.equal(rows[0]?.consent_version,'beta-v1')
  assert.equal(rows[0]?.status,'unverified')
  db.exec("UPDATE waitlist SET status='withdrawn'")
  await handle(request(),env,verify)
  assert.equal(db.prepare('SELECT status FROM waitlist').get()?.status,'withdrawn')
  assert.equal(db.prepare('DELETE FROM waitlist WHERE email=?').run('test@example.org').changes,1)
})
