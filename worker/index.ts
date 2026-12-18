type Limiter = { limit(options: { key: string }): Promise<{ success: boolean }> }
export type Env = {
  SITE_URL: string
  BREVO_API_KEY: string
  BREVO_LIST_ID: string
  BREVO_TEMPLATE_ID: string
  BY_IP: Limiter
  BY_ADDRESS: Limiter
}

async function parseEmail(req: Request) {
  const maxBytes = 1024
  if (Number(req.headers.get('Content-Length')) > maxBytes || !req.body) return null
  const reader = req.body.getReader()
  const text = new TextDecoder()
  let payload = ''
  let size = 0
  while (true) {
    const {done, value} = await reader.read()
    if (done) break
    size += value.length
    if (size > maxBytes) {
      await reader.cancel()
      return null
    }
    payload += text.decode(value, { stream: true })
  }
  const obj: unknown = JSON.parse(payload + text.decode())
  if (!obj || typeof obj !== 'object' || !('email' in obj) ||
      Object.keys(obj).length !== 1 || typeof obj.email !== 'string') return null
  const address = obj.email.trim().toLowerCase()
  if (address.length > 254 || !/^[^\s@<>\x00-\x1f]+@[^\s@<>\x00-\x1f]+\.[^\s@<>\x00-\x1f]+$/.test(address)) return null
  return address
}

export async function handle(req: Request, env: Env, send: typeof fetch = fetch) {
  const site = URL.parse(env.SITE_URL)
  if (new URL(req.url).pathname !== '/waitlist') return new Response(null, {status:404})
  if (!site || site.protocol !== 'https:' || !site.pathname.endsWith('/') ||
      req.headers.get('Origin') !== site.origin) return new Response(null, {status:403})

  const headers = {
    'Access-Control-Allow-Origin': site.origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
    'Cache-Control': 'no-store',
  }
  const reply = (status: number) => new Response(null, {status, headers})
  const pending = () => Response.json({ status: 'pending' }, { status: 202, headers })
  if (req.method === 'OPTIONS') return reply(204)
  if (req.method !== 'POST') return reply(405)
  if (req.headers.get('Content-Type')?.split(';')[0]?.trim() !== 'application/json') return reply(415)
  const list = Number(env.BREVO_LIST_ID)
  const template = Number(env.BREVO_TEMPLATE_ID)
  if (!env.BREVO_API_KEY || ![list, template].every(id => Number.isSafeInteger(id) && id > 0)) return reply(503)
  try {
    const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown'
    if (!(await env.BY_IP.limit({key:ip})).success) return reply(429)
    const email = await parseEmail(req).catch(() => null)
    if (!email) return reply(400)
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email))
    const key = Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('')
    if (!(await env.BY_ADDRESS.limit({key})).success) return reply(429)

    const upstream = await send('https://api.brevo.com/v3/contacts/doubleOptinConfirmation', {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        email,
        includeListIds: [list],
        templateId: template,
        redirectionUrl: new URL('welcome.html', site).href,
      }),
    })
    if (upstream.status === 201) return pending()
    if (upstream.status === 400) {
      const body = await upstream.json() as { code?: string }
      // Do not disclose an existing subscription to the caller.
      if (body.code === 'duplicate_parameter') return pending()
    }
    return reply(upstream.status === 429 ? 429 : 502)
  } catch {
    // Never log email addresses, tokens, or the provider's response.
    return reply(503)
  }
}

export default {
  fetch(req: Request, env: Env) { return handle(req, env) },
}
