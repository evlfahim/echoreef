import './style.css'
import {
  createGame, tick, repelCurrent, braceShelters, upgrade, UPGRADES, upgradeCost,
  totalStress, healthStatus, tideWindow, growthRates, applyOffline,
  serializeGame, loadGame, HELP_TOPICS, clearEvents,
  type GameState, type OfflineSummary,
} from './core/index'

const SAVE_KEY = 'echoreef-save-v1'

// --- State ---
function loadInitial(): { state: GameState; offline: OfflineSummary | null } {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (raw) {
      const res = loadGame(raw)
      if (res.ok && res.state) {
        const parsed = JSON.parse(raw)
        const savedAt = typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now()
        const elapsed = Math.max(0, (Date.now() - savedAt) / 1000)
        const { state, summary } = applyOffline(res.state, elapsed)
        return { state, offline: summary }
      }
    }
  } catch { /* ignore */ }
  return { state: createGame(Date.now() & 0xffffffff), offline: null }
}

let { state: game, offline } = loadInitial()
let lastTs = performance.now()

// --- DOM ---
const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <header class="topbar">
    <h1>EchoReef</h1>
    <div class="topbar-right">
      <button id="btn-help" class="btn btn-small" aria-haspopup="dialog">? Help</button>
      <div class="clock" id="clock">0:00</div>
    </div>
  </header>
  <main class="layout">
    <section class="panel" id="reef-panel">
      <canvas id="reef-canvas" width="640" height="360" aria-label="Reef visualization"></canvas>
      <div class="status-row">
        <div class="status-item" title="Tide phase: low, high or surge"><span class="label">Tide</span><span id="tide-phase">low</span></div>
        <div class="status-item" title="Harvest window at high tide, brace window at surge"><span class="label">Window</span><span id="tide-window">calm</span></div>
        <div class="status-item" title="Active current surge strength"><span class="label">Current</span><span id="current-status">calm</span></div>
        <div class="status-item" title="Total stress (environmental + current)"><span class="label">Stress</span><span id="stress-val">0</span></div>
      </div>
    </section>
    <section class="panel" id="vitals-panel">
      <h2>Reef Health</h2>
      <div class="health-bar" title="Reef health: drains under stress/surge, regenerates when calm"><div id="health-fill" class="health-fill"></div></div>
      <div class="health-meta"><span id="health-val">100</span><span id="health-status">thriving</span></div>
      <h2>Resources</h2>
      <ul class="res-list" id="res-list"></ul>
      <div class="total-earned">Total earned: <span id="total-earned">0</span></div>
    </section>
    <section class="panel" id="actions-panel">
      <h2>Actions</h2>
      <button id="btn-repel" class="btn">Repel Current <small>(5 plankton)</small></button>
      <button id="btn-brace" class="btn">Brace Shelters <small>(8 algae, surge only)</small></button>
      <h2>Upgrades</h2>
      <ul class="upgrade-list" id="upgrade-list"></ul>
    </section>
  </main>
  <section class="panel" id="log-panel">
    <h2>Event Log</h2>
    <ul id="event-log" class="event-log" aria-live="polite"></ul>
  </section>
  <div id="help-modal" class="modal hidden" role="dialog" aria-label="Help">
    <div class="modal-card help-card">
      <h2>Help</h2>
      <div id="help-body"></div>
      <button id="help-close" class="btn">Close</button>
    </div>
  </div>
  <div id="offline-modal" class="modal hidden" role="dialog" aria-label="Offline progress">
    <div class="modal-card">
      <h2>While you were away</h2>
      <div id="offline-body"></div>
      <button id="offline-ok" class="btn">Continue</button>
    </div>
  </div>
`

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = el<HTMLCanvasElement>('reef-canvas')
const ctx = canvas.getContext('2d')!

// --- Rendering ---
function fmt(n: number): string {
  if (n >= 10000) return (n / 1000).toFixed(1) + 'k'
  return n.toFixed(1)
}
function fmtTime(t: number): string {
  const m = Math.floor(t / 60), s = Math.floor(t % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

function drawReef() {
  const w = canvas.width, h = canvas.height
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#0a3a4d'); g.addColorStop(1, '#04202c')
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)

  // light rays
  ctx.save()
  ctx.globalAlpha = 0.08
  ctx.fillStyle = '#9ff5e8'
  for (let i = 0; i < 4; i++) {
    const x = 60 + i * 160 + Math.sin(game.time * 0.3 + i) * 20
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 60, 0); ctx.lineTo(x + 140, h); ctx.lineTo(x + 20, h); ctx.closePath(); ctx.fill()
  }
  ctx.restore()

  // sand floor
  ctx.fillStyle = '#1d3a3a'
  ctx.beginPath(); ctx.moveTo(0, h - 40)
  for (let x = 0; x <= w; x += 40) ctx.lineTo(x, h - 40 + Math.sin(x * 0.05 + game.time * 0.5) * 6)
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill()

  // corals (count-ish, capped)
  const coralN = Math.min(14, Math.floor(game.resources.coral / 8))
  for (let i = 0; i < coralN; i++) {
    const x = 40 + (i * 43) % (w - 80)
    const y = h - 42
    const sway = Math.sin(game.time * 1.2 + i) * 4
    ctx.strokeStyle = i % 2 ? '#ff7b9c' : '#ffb36b'
    ctx.lineWidth = 5
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sway, y - 30, x + sway * 1.5, y - 46 - (i % 3) * 8); ctx.stroke()
  }

  // algae patches
  const algaeN = Math.min(10, Math.floor(game.resources.algae / 10))
  ctx.fillStyle = '#3ddc84'
  for (let i = 0; i < algaeN; i++) {
    const x = 30 + (i * 67) % (w - 60)
    const y = h - 38
    ctx.beginPath(); ctx.ellipse(x, y, 16, 6 + (i % 3) * 3, 0, 0, Math.PI * 2); ctx.fill()
  }

  // shelters
  const shelterN = Math.min(6, Math.floor(game.resources.shelters))
  for (let i = 0; i < shelterN; i++) {
    const x = 60 + i * 110
    const y = h - 40
    ctx.fillStyle = '#8a6f4d'
    ctx.fillRect(x, y - 26, 34, 26)
    ctx.fillStyle = '#c9a86a'
    ctx.beginPath(); ctx.moveTo(x - 4, y - 26); ctx.lineTo(x + 17, y - 44); ctx.lineTo(x + 38, y - 26); ctx.closePath(); ctx.fill()
  }

  // plankton particles
  const planktonN = Math.min(40, Math.floor(game.resources.plankton / 3))
  ctx.fillStyle = 'rgba(180,255,230,0.8)'
  for (let i = 0; i < planktonN; i++) {
    const px = (i * 97 + game.time * 22) % w
    const py = 30 + ((i * 53 + game.time * 14) % (h - 90))
    ctx.beginPath(); ctx.arc(px, py, 1.6, 0, Math.PI * 2); ctx.fill()
  }

  // current streaks
  if (game.current.active) {
    ctx.strokeStyle = 'rgba(140,220,255,0.5)'
    ctx.lineWidth = 2
    for (let i = 0; i < 6; i++) {
      const y = 40 + i * 45
      const off = (game.time * 120 + i * 60) % (w + 200) - 100
      ctx.beginPath(); ctx.moveTo(off - 80, y); ctx.lineTo(off, y); ctx.stroke()
    }
  }

  // surge tint
  if (game.tide.phase === 'surge') {
    ctx.fillStyle = 'rgba(255,80,80,0.12)'
    ctx.fillRect(0, 0, w, h)
  }
}

function render() {
  el('clock').textContent = fmtTime(game.time)
  el('tide-phase').textContent = game.tide.phase
  el('tide-window').textContent = tideWindow(game.tide.phase)
  el('current-status').textContent = game.current.active ? `surge ${game.current.strength.toFixed(1)}` : 'calm'
  el('stress-val').textContent = totalStress(game).toFixed(0)

  const hp = Math.max(0, Math.min(100, game.health))
  el('health-fill').style.width = hp + '%'
  el('health-fill').style.background = hp > 60 ? '#3ddc84' : hp > 25 ? '#ffc857' : '#ff5d5d'
  el('health-val').textContent = hp.toFixed(0)
  el('health-status').textContent = healthStatus(hp)
  el('health-status').title = 'Health band: critical <=25, low <=60, stable <=85, thriving >85'

  const rates = growthRates(game)
  const resList = el('res-list')
  resList.innerHTML = ''
  const res = [
    ['Coral', game.resources.coral, rates.coral],
    ['Algae', game.resources.algae, rates.algae],
    ['Plankton', game.resources.plankton, rates.plankton],
    ['Shelters', game.resources.shelters, rates.shelters],
  ] as const
  for (const [name, val, rate] of res) {
    const li = document.createElement('li')
    li.innerHTML = `<span class="res-name">${name}</span><span class="res-val">${fmt(val)}</span><span class="res-rate">+${rate.toFixed(2)}/s</span>`
    const tip = HELP_TOPICS.find(t => t.id === name.toLowerCase())
    if (tip) li.title = tip.body
    resList.appendChild(li)
  }
  el('total-earned').textContent = fmt(game.totalEarned)

  // upgrades
  const ul = el('upgrade-list')
  ul.innerHTML = ''
  for (const def of UPGRADES) {
    const lvl = game.upgrades[def.id] ?? 0
    const cost = upgradeCost(def, lvl)
    const maxed = lvl >= def.maxLevel
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.className = 'upgrade-btn'
    btn.disabled = maxed || game.resources.coral < cost
    btn.innerHTML = `<span class="up-name">${def.name} <span class="up-lvl">Lv ${lvl}${maxed ? ' (max)' : ''}</span></span><span class="up-cost">${maxed ? '—' : `${cost} coral`}</span>`
    btn.title = def.description
    btn.addEventListener('click', () => {
      const r = upgrade(game, def.id)
      if (r.ok) game = r.state
      render()
    })
    li.appendChild(btn)
    ul.appendChild(li)
  }

  // actions
  el<HTMLButtonElement>('btn-repel').disabled = !game.current.active || game.resources.plankton < 5
  el<HTMLButtonElement>('btn-brace').disabled = game.tide.phase !== 'surge' || game.resources.algae < 8

  // event log
  const log = el('event-log')
  log.innerHTML = ''
  for (const ev of [...game.events].slice(-12).reverse()) {
    const li = document.createElement('li')
    li.className = `ev-${ev.kind}`
    li.textContent = `[${fmtTime(ev.t)}] ${ev.message}`
    log.appendChild(li)
  }

  drawReef()
}

// --- Loop ---
function loop(ts: number) {
  const dt = Math.min(0.5, (ts - lastTs) / 1000)
  lastTs = ts
  game = tick(game, dt).state
  render()
  requestAnimationFrame(loop)
}

// --- Actions ---
el<HTMLButtonElement>('btn-repel').addEventListener('click', () => {
  const r = repelCurrent(game)
  if (r.ok) game = r.state
  render()
})
el<HTMLButtonElement>('btn-brace').addEventListener('click', () => {
  const r = braceShelters(game)
  if (r.ok) game = r.state
  render()
})

// --- Save ---
function save() {
  try {
    const env = JSON.parse(serializeGame(game))
    env.savedAt = Date.now()
    localStorage.setItem(SAVE_KEY, JSON.stringify(env))
  } catch { /* ignore */ }
}
setInterval(save, 5000)
window.addEventListener('beforeunload', save)

// --- Help modal ---
const helpBody = el('help-body')
helpBody.innerHTML = HELP_TOPICS.map(t => `<h3>${t.title}</h3><p>${t.body}</p>`).join('')
el<HTMLButtonElement>('btn-help').addEventListener('click', () => el('help-modal').classList.remove('hidden'))
el<HTMLButtonElement>('help-close').addEventListener('click', () => el('help-modal').classList.add('hidden'))
el('help-modal').addEventListener('click', (e) => { if (e.target === el('help-modal')) el('help-modal').classList.add('hidden') })

// --- Clear event log ---
el<HTMLButtonElement>('btn-clear-log').addEventListener('click', () => { game = clearEvents(game); render() })

// --- Offline modal ---
if (offline && offline.timeAdvanced > 1) {
  const modal = el('offline-modal')
  modal.classList.remove('hidden')
  el('offline-body').innerHTML = `
    <p>${Math.round(offline.elapsed)}s away${offline.capped ? ' (capped at 8h)' : ''}</p>
    <ul>
      <li>Coral +${offline.resourcesGained.coral.toFixed(1)}</li>
      <li>Algae +${offline.resourcesGained.algae.toFixed(1)}</li>
      <li>Plankton +${offline.resourcesGained.plankton.toFixed(1)}</li>
      <li>Shelters +${offline.resourcesGained.shelters.toFixed(1)}</li>
      <li>Health ${offline.healthDelta >= 0 ? '+' : ''}${offline.healthDelta.toFixed(1)}</li>
    </ul>`
  el<HTMLButtonElement>('offline-ok').addEventListener('click', () => modal.classList.add('hidden'))
}

render()
requestAnimationFrame(loop)
