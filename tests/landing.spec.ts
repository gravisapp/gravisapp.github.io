import { test, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { handle } from '../worker/index.ts'

const endpoint = 'https://gravis-mock.example.org/waitlist'
test.beforeEach(async ({page}) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    return url.hostname === '127.0.0.1' ? route.continue() : route.abort()
  })
  await page.route('https://challenges.cloudflare.com/**', r=>r.fulfill({
    contentType:'text/javascript',body:"window.turnstile={render(el,opts){window.turnstileOptions=opts;opts.callback('mock');return '1'},remove(){}}",
  }))
  await page.goto('/')
})

test('hero, dates, exercises and button fit phones, tablets and desktop', async ({page}) => {
  for (const width of [320, 366, 390, 768, 801, 1024, 1440]) {
    await page.setViewportSize({width, height:850})
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await expect(page.locator('.entry button')).toBeInViewport()
    expect(await page.locator('.calendar').evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy()
  }
  await page.evaluate(async () => {
    await Promise.all([...document.images].map(img => {img.loading = 'eager'; return img.decode()}))
  })
  await page.getByRole('link',{name:'Privacy'}).first().click()
  await expect(page.locator('h1')).toHaveText('Waitlist privacy')
  await page.getByText('Back to Gravis').click()
  await expect(page.locator('h1')).toBeVisible()
})

test('switch outcomes with keyboard, filter exercise library and select a day', async ({page}) => {
  await page.locator('[value=done]').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('#number')).toHaveText('22')
  await expect(page.locator('#total')).toHaveText('105 reps')
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('#total')).toHaveText('106 reps')
  await expect(page.locator('#number')).toHaveText('23')
  await page.getByRole('button', {name:'Core'}).click()
  await expect(page.locator('.library li:visible')).toHaveText(['Plank'])
  await page.getByRole('button', {name:'All', exact:true}).click()
  await expect(page.locator('.library li:visible')).toHaveCount(8)
  await page.getByRole('button', {name:'June 11'}).click()
  await expect(page.locator('#record')).toContainText('75 reps')
  await page.locator('.closing a').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#email')).toBeFocused()
})

test('the rest timer pauses, fills to the top and resets', async ({page}) => {
  const timer = page.getByRole('timer')
  await page.locator('#start').click()
  await expect(timer).toHaveText('0:09')
  await page.locator('#start').click()
  await expect(page.locator('#start')).toHaveText('Resume')
  await page.locator('#start').click()
  await expect(timer).toHaveText('0:00', {timeout:13000})
  await expect(page.locator('#wave path')).toHaveAttribute('d', /^M0 0 /)
  await page.locator('#reset').click()
  await expect(timer).toHaveText('0:10')
})

test('email only, retry on database outage and persist through the worker', async ({page}) => {
  const sent: string[] = []
  const allow = { limit: async () => ({success:true}) }
  await page.route(endpoint, async route => {
    const request = route.request()
    const req = new Request(endpoint, { method:request.method(), headers: {
      Origin:'https://gravisapp.github.io', 'Content-Type':'application/json',
    },body:request.postData()})
    const resp = await handle(req, {SITE_URL:'https://gravisapp.github.io/', TURNSTILE_SECRET:'mock',
      BY_IP:allow, BY_ADDRESS:allow,
      DB:{prepare:()=>({bind:(email)=>({run:async()=>{
        sent.push(email)
        return {success:sent.length > 1}
      }})})},
    },async()=>Response.json({success:true,hostname:'gravisapp.github.io',action:'waitlist'}))
    await route.fulfill({status:resp.status,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:await resp.text()})
  })
  const input = page.locator('#email')
  const status = page.locator('#status')
  await input.fill('invalid')
  await input.press('Enter')
  await expect(input).toBeFocused()
  await expect(status).toContainText('valid email')
  expect(sent).toHaveLength(0)
  await input.fill('tester@example.com')
  await input.press('Enter')
  await expect(status).toContainText('try again')
  await expect(input).toHaveValue('tester@example.com')
  await page.locator('.entry button').click()
  await expect(status).toContainText('Request received')
  await expect(input).toHaveValue('')
  expect(sent[1]).toBe('tester@example.com')
  expect(sent).toHaveLength(2)
  expect(page.url()).not.toContain('tester')
  // A light check would flash white on the dark page.
  expect(await page.evaluate(() => (window as any).turnstileOptions?.theme)).toBe('dark')
})

test('no fake confirmation on throttling, malformed response or disconnect', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  const input = page.locator('#email')
  await input.fill('tester@example.com')
  for (const code of [429, 200, 0]) {
    await page.route(endpoint, r => code ? r.fulfill({status:code,body:'bad'}) : r.abort(), {times:1})
    await page.locator('.entry button').click()
    await expect(page.locator('#status')).toContainText(code === 429 ? 'minute' : 'your connection')
    await expect(input).toHaveValue('tester@example.com')
  }
})

test('accessibility checks', async ({page}) => {
  const results = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
  expect(results.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([])
})

test('without JavaScript there is no submission or broken demo controls', async ({browser}) => {
  const page = await browser.newPage({javaScriptEnabled:false})
  await page.goto('http://127.0.0.1:4198/')
  await expect(page.locator('.entry button')).toBeDisabled()
  await expect(page.locator('#total')).toHaveText('106 reps')
  await expect(page.locator('.filters')).toBeHidden()
  await page.close()
})
