import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle, type Env } from '../worker/index.ts'

const origin = 'https://gravisapp.github.io'
const url = 'https://worker.invalid/waitlist'
const allow = { limit: async () => ({success: true}) }
const block = { limit: async () => ({success: false}) }
const env: Env = {
  SITE_URL: origin + '/gravis-web/', BREVO_API_KEY: 'unit-only', BREVO_TEMPLATE_ID: '2', BREVO_LIST_ID: '3',
  BY_ADDRESS: allow, BY_IP: allow,
}
const request = (body = '{"email":"Alice@EXAMPLE.COM "}', o = origin, method = 'POST') =>
  new Request(url, {method, headers: {Origin: o, 'Content-Type': 'application/json'}, body: method === 'POST' ? body : null})

test('only the authorized site can read the POST response', async () => {
  const response = await handle(request('', origin, 'OPTIONS'), env)
  assert.equal(response.status, 204)
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin)
  assert.equal((await handle(request('', origin, 'GET'), env)).status, 405)
  const foreign = await handle(request('', origin + '.other.test'), env)
  assert.equal(foreign.status, 403)
  assert.ok(!foreign.headers.has('Access-Control-Allow-Origin'))
})

test('reject invalid input, absent credentials, and throttled requests before contacting Brevo', async () => {
  let requests = 0
  const unexpected = async () => { requests++; return new Response(null, {status:201}) }
  for (const body of ['{}', 'broken', '{"email":"a@b"}', '{"email":"a@b.cd","list":4}', ' '.repeat(1100)]) {
    assert.equal((await handle(request(body), env, unexpected)).status, 400)
  }
  assert.equal((await handle(request(), {...env, BREVO_LIST_ID:'0'}, unexpected)).status, 503)
  assert.equal((await handle(request(), {...env, BREVO_API_KEY:''}, unexpected)).status, 503)
  assert.equal((await handle(request(), {...env, BY_ADDRESS:block}, unexpected)).status, 429)
  assert.equal((await handle(request(), {...env, BY_IP:block}, unexpected)).status, 429)
  assert.equal(requests, 0)
})

test('only the server sets Brevo DOI template, redirect and destination list', async () => {
  const res = await handle(request(), env, async (input, init) => {
    assert.equal(input, 'https://api.brevo.com/v3/contacts/doubleOptinConfirmation')
    assert.equal(new Headers(init?.headers).get('api-key'), env.BREVO_API_KEY)
    assert.deepEqual(JSON.parse(String(init?.body)), {
      email:'alice@example.com', includeListIds:[3], templateId:2, redirectionUrl:origin+'/gravis-web/welcome.html',
    })
    return new Response(null, { status: 201 })
  })
  assert.equal(res.status, 202)
  assert.deepEqual(await res.json(), {status:'pending'})
})

test('duplicate, provider errors and network failures do not leak personal data', async () => {
  const mock = (status: number, code = 'failure') => async () => Response.json({code, message: 'private'}, {status})
  const duplicate = await handle(request(), env, mock(400, 'duplicate_parameter'))
  assert.equal(duplicate.status, 202)
  assert.deepEqual(await duplicate.json(), {status:'pending'})
  for (const status of [400, 401, 429, 500]) {
    const result = await handle(request(), env, mock(status))
    assert.equal(result.status, status === 429 ? 429 : 502)
    assert.equal(await result.text(), '')
  }
  assert.equal((await handle(request(), env, async () => { throw Error('offline') })).status, 503)
})
