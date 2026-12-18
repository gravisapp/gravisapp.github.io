import { defineConfig } from 'vite'
import { resolve } from 'node:path'

export default defineConfig(({ mode }) => {
  const endpoint = process.env.WAITLIST_ENDPOINT?.trim() ?? ''
  const closed = mode === 'public' && process.env.WAITLIST_CLOSED === '1' && !endpoint
  const sitekey = process.env.TURNSTILE_SITE_KEY?.trim() ?? ''
  if (endpoint && !sitekey) throw Error('TURNSTILE_SITE_KEY required')
  if (endpoint || (mode === 'public' && !closed)) {
    const url = URL.parse(endpoint)
    if (!url || url.protocol !== 'https:' || url.origin + '/waitlist' !== endpoint ||
        /(^|\.)(localhost|test|invalid|example|example\.com)$/.test(url.hostname) ||
        (mode === 'public' && /(^|\.)example\.(org|net)$/.test(url.hostname))) {
      throw Error('Set WAITLIST_ENDPOINT to your public HTTPS worker URL ending in /waitlist')
    }
  }
  return {
    plugins: closed ? [{
      name: 'closed-beta',
      transformIndexHtml(html, ctx) {
        if (ctx.path === '/privacy.html') return html.replace(/<h2>What you share[\s\S]*?(?=<p><a href="\.\/")/, '<p>Registration is currently closed. This site collects no waitlist addresses. GitHub Pages processes technical requests to serve this site.</p>')
        return html
          .replaceAll('Join the closed beta waitlist.', 'Closed beta registration opens soon.')
          .replace(/<form class="signup"[\s\S]*?<\/form>/, '<a class="ts-button" href="#progression"><span>Try the demo</span></a><p style="font-size:15px;margin-top:16px">Beta registration opens soon.</p>')
          .replace('You can join the same waitlist', 'We’ll use the same waitlist')
          .replace('What happens after I sign up?', 'How will registration work?')
          .replace('Try Gravis early', 'Beta sign-up opens soon')
          .replace('href="#waitlist" class="ts-button"><span>Join waitlist', 'href="#main" class="ts-button"><span>Back to top')
      },
    }] : [],
    base: './',
    define: { __TURNSTILE_KEY__: JSON.stringify(sitekey), __WAITLIST_ENDPOINT__: JSON.stringify(endpoint) },
    build: {
      rolldownOptions: {
        input: {
          index: resolve('index.html'),
          privacy: resolve('privacy.html'),

        },
      },
    },
  }
})
