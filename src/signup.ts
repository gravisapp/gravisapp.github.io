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
      const res = await fetch(__WAITLIST_ENDPOINT__, {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }),
        signal: AbortSignal.timeout(12000),
      })
      if (res.status === 429) {
        message.textContent = 'Too many requests. Wait a minute and try again.'
        return
      }
      if (res.status !== 202 || (await res.json()).status !== 'pending') throw Error()
      form.dataset.state = 'sent'
      field.value = ''
      form.querySelector<HTMLElement>('.entry')!.hidden = true
      message.textContent = 'Check your inbox for a confirmation link. If you’ve already confirmed, you’re all set.'
      message.tabIndex = -1
      message.focus({ preventScroll: true })
    } catch {
      message.textContent = 'We couldn’t confirm your request. Check your connection and try again.'
    } finally {
      if (form.dataset.state !== 'sent') {
        button.disabled = false
        field.readOnly = false
        label.textContent = 'Join waitlist'
      }
    }
  }
}
