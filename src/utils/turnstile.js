// Minimal Turnstile flow: render once when the site requires it, cache the
// server-issued `turnstile_verified` credential and reuse it afterwards.
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js'
let siteKey = ''
let pending = null
let configRefetch = null

export function setupTurnstile(key, refetchConfig) {
  siteKey = String(key || '').trim()
  configRefetch = refetchConfig
}

export function resetTurnstile() {
  localStorage.removeItem('turnstile_token')
  localStorage.removeItem('turnstile_verified')
}

function loadScript() {
  if (window.turnstile) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SRC + '?render=explicit'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('turnstile script failed to load'))
    document.head.appendChild(s)
  })
}

function showWidget() {
  return new Promise((resolve, reject) => {
    const wrap = document.createElement('div')
    wrap.className = 'ts-overlay'
    wrap.innerHTML = '<div class="ts-card"><div class="ts-label">ΦΥΛΑΞ · 人机验证</div><div class="ts-slot"></div></div>'
    document.body.appendChild(wrap)
    window.turnstile.render(wrap.querySelector('.ts-slot'), {
      sitekey: siteKey,
      callback: (token) => { wrap.remove(); resolve(token) },
      'error-callback': () => { wrap.remove(); reject(new Error('turnstile failed')) }
    })
  })
}

export async function ensureTurnstile(force = false) {
  if (!siteKey) return
  if (!force && localStorage.getItem('turnstile_verified')) return
  if (pending) return pending
  pending = (async () => {
    await loadScript()
    const token = await showWidget()
    localStorage.setItem('turnstile_token', token)
    // Exchange the one-time token for the reusable credential via /api/config.
    if (configRefetch) await configRefetch()
  })().finally(() => { pending = null })
  return pending
}
