// API base resolution: same-origin by default; static deployments may set
// <meta name="apiBase" content="https://a,https://b">.
const strip = (s) => String(s || '').trim().replace(/\/+$/, '')

let bases = null

export function getApiBases() {
  if (bases) return bases
  const meta = document.querySelector('meta[name="apiBase"]')?.content || ''
  const list = meta.split(',').map(strip).filter(Boolean)
  bases = list.length ? list : [strip(window.location.origin)]
  return bases
}

export function wsUrlFor(base, subscribe) {
  const u = new URL('/api/ws', base)
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'
  u.searchParams.set('subscribe', subscribe)
  // Same-origin: browser sends the cfsm_auth cookie. Cross-origin: token in URL.
  if (u.host !== window.location.host) {
    const token = localStorage.getItem('jwt_token')
    if (token) u.searchParams.set('token', token)
  }
  return u.toString()
}
