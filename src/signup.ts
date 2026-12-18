declare const __TURNSTILE_KEY__: string
declare const turnstile: {
  render(node: HTMLElement, options: Record<string,unknown>): string
  remove(id:string): void
}

let widget: string | undefined
async function verify() {
  if (typeof turnstile === 'undefined') {
    await new Promise<void>((resolve,reject)=>{
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.onload = () => resolve()
      script.onerror = reject
      setTimeout(reject,15000)
      document.head.append(script)
    })
  }
  return new Promise<string>((resolve,reject)=>{
    const timeout = setTimeout(reject,120000)
    widget = turnstile.render(document.querySelector('#challenge')!,{
      // The page is always dark, so the check must not follow a light system theme.
      sitekey:__TURNSTILE_KEY__, action:'waitlist', appearance:'interaction-only',size:'flexible',
      theme:'dark', language:'en',
      callback:(token:string)=>{clearTimeout(timeout);resolve(token)},
      'error-callback':()=>{clearTimeout(timeout);reject();return true},
    })
  })
}

declare const __WAITLIST_ENDPOINT__: string

export function setupSignup() {
  const form = document.querySelector<HTMLFormElement>('.signup')!
  const field = form.querySelector('input')!
  const button = form.querySelector('button')!
  const message = form.querySelector<HTMLElement>('#status')!
  const label = button.querySelector('span')!
  button.disabled = false

  document.querySelector<HTMLAnchorElement>('.closing a')!.addEventListener('click', () => {
    if (form.dataset.state !== 'sent') setTimeout(() => field.focus({ preventScroll: true }), 0)
  })
  field.oninput = () => {
    field.removeAttribute('aria-invalid')
    message.textContent = ''
  }
  form.onsubmit = async event => {
    event.preventDefault()
    if (button.disabled) return
    const email = field.value.trim()
    if (!field.validity.valid || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      message.textContent = 'Enter a valid email address, like you@example.com.'
      field.setAttribute('aria-invalid', 'true')
      field.focus()
      return
    }
    if (!__WAITLIST_ENDPOINT__) {
      message.textContent = 'Local preview. Email sign-up is not connected. Nothing was sent.'
      return
    }
    message.textContent = ''
    button.disabled = true
    field.readOnly = true
    label.textContent = 'Sending…'
    try {
      label.textContent = 'Checking…'
      const token = await verify()
      label.textContent = 'Sending…'
      const res = await fetch(__WAITLIST_ENDPOINT__, {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, token, consent:'beta-v1' }),
        signal: AbortSignal.timeout(12000),
      })
      if (res.status === 429) {
        message.textContent = 'Too many requests. Wait a minute and try again.'
        return
      }
      if (res.status === 400) {
        message.textContent = 'Check your email address and try again.'
        return
      }
      if (res.status !== 200 || (await res.json()).status !== 'accepted') throw Error()
      form.dataset.state = 'sent'
      field.value = ''
      form.querySelector<HTMLElement>('.entry')!.hidden = true
      message.textContent = 'Request received. We’ll email you if a beta spot opens up.'
      message.tabIndex = -1
      message.focus({ preventScroll: true })
    } catch {
      message.textContent = 'We couldn’t confirm your request. Check your connection and try again.'
    } finally {
      if (widget !== undefined) {
        turnstile.remove(widget)
        widget = undefined
      }
      if (form.dataset.state !== 'sent') {
        button.disabled = false
        field.readOnly = false
        label.textContent = 'Join waitlist'
      }
    }
  }
}
