import { getApiBases } from './config'
import { ensureTurnstile, resetTurnstile } from './turnstile'

const K_JWT = 'jwt_token'
const K_TS_TOKEN = 'turnstile_token'
const K_TS_VERIFIED = 'turnstile_verified'
const REDIRECT_GUARD = 'hellas_login_redirect_at'

export class HttpError extends Error {
  constructor(status, message) {
    super(message || `HTTP ${status}`)
    this.status = status
  }
}

let turnstileEnabled = false
export function setTurnstileEnabled(v) { turnstileEnabled = v === true }

function headers(json) {
  const h = {}
  if (json) h['Content-Type'] = 'application/json'
  const jwt = localStorage.getItem(K_JWT)
  if (jwt) h.Authorization = 'Bearer ' + jwt
  if (turnstileEnabled) {
    const verified = localStorage.getItem(K_TS_VERIFIED)
    const token = localStorage.getItem(K_TS_TOKEN)
    if (verified) h['X-Turnstile-Verified'] = verified
    else if (token) h['X-Turnstile-Token'] = token
  }
  return h
}

export function redirectToLogin() {
  // One redirect per 15 s at most, so a misconfigured site can never loop.
  const last = Number(sessionStorage.getItem(REDIRECT_GUARD) || 0)
  if (Date.now() - last < 15000) return false
  sessionStorage.setItem(REDIRECT_GUARD, String(Date.now()))
  window.location.assign('/admin#/admin')
  return true
}

async function raw(method, path, { base, body, redirectOn401 = true, retried = false } = {}) {
  const url = (base || getApiBases()[0]) + path
  const res = await fetch(url, {
    method,
    headers: headers(body != null),
    body: body != null ? JSON.stringify(body) : undefined,
    credentials: 'include'
  })
  if (res.status === 401) {
    localStorage.removeItem(K_JWT)
    if (redirectOn401) redirectToLogin()
    throw new HttpError(401, 'unauthorized')
  }
  if (res.status === 403 && turnstileEnabled && !retried) {
    // Turnstile credential rejected: clear it, verify once more, retry once.
    resetTurnstile()
    await ensureTurnstile(true)
    return raw(method, path, { base, body, redirectOn401, retried: true })
  }
  let data = null
  try { data = await res.json() } catch (_) { data = null }
  if (!res.ok) {
    throw new HttpError(res.status, (data && (data.error || data.message)) || `HTTP ${res.status}`)
  }
  if (data && typeof data === 'object' && data.turnstile_verified) {
    localStorage.setItem(K_TS_VERIFIED, data.turnstile_verified)
    localStorage.removeItem(K_TS_TOKEN)
  }
  return data
}

export const http = {
  get: (path, opts) => raw('GET', path, opts),
  post: (path, body, opts) => raw('POST', path, { ...opts, body })
}

// Only the endpoints a theme may use.
export const api = {
  config: (base) => http.get('/api/config', { base, redirectOn401: false }),
  servers: (base) => http.get('/api/servers', { base }),
  server: (id, base) => http.get('/api/server?id=' + encodeURIComponent(id), { base }),
  history: (id, hours, base) => http.get(`/api/history/all?id=${encodeURIComponent(id)}&hours=${hours}`, { base }),
  saveThemeOptions: (themeOptions, base) => http.post('/api/theme_options', { theme_options: themeOptions }, { base })
}
