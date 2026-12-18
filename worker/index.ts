type Limiter = { limit(options: {key:string}): Promise<{success:boolean}> }
export type Env = {
  SITE_URL: string
  TURNSTILE_SECRET: string
  DB: { prepare(sql:string): {bind(...args:string[]):{run(): Promise<{success:boolean}>}} }
  BY_IP: Limiter
  BY_ADDRESS: Limiter
}

async function parse(req: Request) {
  const max = 4096
  if (Number(req.headers.get('Content-Length')) > max || !req.body) return null
  const reader = req.body.getReader()
  const decoder = new TextDecoder()
  let payload = ''
  let size = 0
  while (true) {
    const {done, value} = await reader.read()
    if (done) break
    size += value.length
    if (size > max) {
      await reader.cancel()
      return null
    }
    payload += decoder.decode(value, { stream: true })
  }
  const data = JSON.parse(payload + decoder.decode())
  if (typeof data?.email !== 'string' || typeof data.token !== 'string' ||
      !data.token || data.token.length > 2048 || data.consent !== 'beta-v1' ||
      Object.keys(data).length !== 3) return null
  const email = data.email.trim().toLowerCase()
  const [local,host] = email.split('@')
  if (email.length > 254 || !local || local.length > 64 || !host || !host.includes('.') ||
      !/^[a-z0-9.!#$%&'*+\/=?^_{}|~-]+$/.test(local) ||
      local.startsWith('.') || local.endsWith('.') || local.includes('..') ||
      email.split('@').length !== 2 ||
      !host.split('.').every((part:string) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(part))) return null
  return {email, token:data.token as string}
}

export async function handle(req: Request, env: Env, send: typeof fetch = fetch) {
  const site = URL.parse(env.SITE_URL)
  if (new URL(req.url).pathname !== '/waitlist') return new Response(null,{status:404})
  if (!site || site.protocol !== 'https:' || req.headers.get('Origin') !== site.origin)
    return new Response(null,{status:403})
  const headers = {
    'Access-Control-Allow-Origin': site.origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
    'Cache-Control': 'no-store',
  }
  const reply = (status: number) => new Response(null, {status, headers})
  if (req.method === 'OPTIONS') return reply(204)
  if (req.method !== 'POST') return reply(405)
  if (req.headers.get('Content-Type')?.split(';')[0]?.trim() !== 'application/json') return reply(415)
  if (!env.DB || !env.TURNSTILE_SECRET) return reply(503)
  try {
    const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown'
    if (!(await env.BY_IP.limit({key:ip})).success) return reply(429)
    const data = await parse(req).catch(() => null)
    if (!data) return reply(400)
    const {email,token} = data
    const proof = await send('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method:'POST', body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:token}),
      // Workers reject redirect:'error'; with 'manual' a redirect is not ok and fails closed below.
      redirect:'manual',signal:AbortSignal.timeout(7000),
    })
    if (!proof.ok) return reply(503)
    const verdict = await proof.json() as {success:boolean,hostname:string,action:string}
    if (verdict.success !== true || verdict.hostname !== site.hostname || verdict.action !== 'waitlist') return reply(403)
    const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email))
    const key = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2,'0')).join('')
    if (!(await env.BY_ADDRESS.limit({key})).success) return reply(429)
    const result = await env.DB.prepare(
      'INSERT INTO waitlist(email, consent_version) VALUES (?, ?) ON CONFLICT(email) DO NOTHING'
    ).bind(email,'beta-v1').run()
    if (!result.success) return reply(503)
    return Response.json({status:'accepted'},{status:200,headers})
  } catch {
    return reply(503)
  }
}
export default {fetch(req:Request, env:Env) {return handle(req,env)}}
