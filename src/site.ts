import { setupSignup } from './signup'

const get = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

function progression() {
  const choices = get('.choices')
  choices.hidden = false
  function update() {
    const achieved = get<HTMLInputElement>('input[name=outcome]:checked').value === 'done'
    const num = get('#number')
    num.textContent = achieved ? '23' : '22'
    num.classList.toggle('same', !achieved)
    get('#total').textContent = achieved ? '106 reps' : '105 reps'
    get('#result').textContent = achieved
      ? 'All five sets complete, rated 4 out of 5. Gravis adds one rep to the first set.'
      : 'One set was skipped. The next plan stays at 105 reps.'
    if (!reduced.matches) num.animate([{ transform: 'translateY(5px)', opacity: .3 }, {}], 180)
  }
  choices.addEventListener('change', update)
  window.addEventListener('pageshow', update)
}

function library() {
  get('.filters').hidden = false
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-group]')
  for (const button of buttons) {
    button.onclick = () => {
      for (const item of buttons) item.setAttribute('aria-pressed', String(item === button))
      for (const tile of document.querySelectorAll<HTMLElement>('[data-muscles]')) {
        tile.hidden = button.dataset.group !== 'all' && tile.dataset.muscles !== button.dataset.group
      }
    }
  }
}

function timer() {
  get('.controls').hidden = false
  const start = get('#start')
  const path = document.querySelector('#wave path')!
  const clocks = document.querySelectorAll('.clock strong')
  const duration = 10_000
  let left = duration
  let end = 0
  let frame = 0
  let lastSecond = -1

  function draw(time: number) {
    const seconds = Math.ceil(time / 1000)
    if (seconds !== lastSecond) {
      for (const clock of clocks) clock.textContent = '0:' + String(seconds).padStart(2, '0')
      lastSecond = seconds
    }
    // A single clip path cuts through the matching black and white timer text.
    const y = (reduced.matches ? seconds * 1000 : time) / duration
    const amplitude = Math.min(.085, y, 1 - y)
    const x = reduced.matches ? .5 : .5 + .16 * Math.sin(y * Math.PI * 3)
    path.setAttribute('d', 'M0 ' + y + ' Q' + x/2 + ' ' + (y-amplitude) + ' ' + x + ' ' + y +
      ' Q' + (1+x)/2 + ' ' + (y+amplitude) + ' 1 ' + y + ' V1 H0Z')
  }
  function tick() {
    left = Math.max(0, end - performance.now())
    draw(left)
    if (left) frame = requestAnimationFrame(tick)
    else {
      frame = 0
      start.textContent = 'Replay'
    }
  }
  start.onclick = () => {
    if (frame) {
      cancelAnimationFrame(frame)
      frame = 0
      start.textContent = 'Resume'
    } else {
      if (!left) left = duration
      end = performance.now() + left
      start.textContent = 'Pause'
      tick()
    }
  }
  get('#reset').onclick = () => {
    cancelAnimationFrame(frame)
    frame = 0
    left = duration
    start.textContent = 'Start'
    draw(duration)
  }
}

function journal() {
  const days = new Map<number, [number, string, number]>([
    [1, [16, 'Squats', 70]], [3, [19, 'Push-ups', 98]], [6, [15, 'Lunges', 60]],
    [9, [18, 'Push-ups', 100]], [11, [16, 'Squats', 75]], [13, [12, 'Pull-ups', 20]],
    [17, [18, 'Push-ups', 102]], [20, [17, 'Squats', 78]], [23, [19, 'Push-ups', 104]],
    [26, [18, 'Push-ups', 105]],
  ])
  const calendar = get('.calendar')
  for (let day = 1; day <= 30; day++) {
    const session = days.get(day)
    const tile = document.createElement(session ? 'button' : 'span')
    tile.textContent = String(day)
    calendar.append(tile)
    if (!session) continue
    tile.setAttribute('aria-label', 'June ' + day)
    tile.setAttribute('aria-pressed', String(day === 26))
    tile.onclick = () => {
      calendar.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false')
      tile.setAttribute('aria-pressed', 'true')
      const [minutes, name, reps] = session
      get('#record h4').textContent = 'June ' + day + ' · ' + minutes + ' min'
      const value = document.createElement('b')
      value.textContent = reps + ' reps'
      get('#record p').replaceChildren(name + ' ', value)
    }
  }
  calendar.hidden = false
}

if (document.querySelector('.signup')) setupSignup()
progression()
library()
timer()
journal()
