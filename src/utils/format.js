export const num = (v) => {
  const n = Number.parseFloat(v)
  return Number.isFinite(n) ? n : 0
}

export function bytes(v, digits = 1) {
  let b = num(v)
  if (b <= 0) return '0 B'
  const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  let i = Math.min(u.length - 1, Math.floor(Math.log(b) / Math.log(1024)))
  i = Math.max(0, i)
  const val = b / Math.pow(1024, i)
  return `${val.toFixed(i === 0 ? 0 : digits)} ${u[i]}`
}
export const speed = (v) => bytes(v) + '/s'
export const mb = (v) => bytes(num(v) * 1024 * 1024)

export function pct(v, digits = 1) {
  const n = Number(v)
  if (!Number.isFinite(n)) return '—'
  return n.toFixed(digits)
}

export function clamp(v) {
  const n = Number(v)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(100, n))
}

export function ratio(used, total) {
  const t = num(total)
  return t > 0 ? clamp((num(used) / t) * 100) : 0
}

const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
export function roman(n) {
  let x = Math.floor(Number(n))
  if (!Number.isFinite(x) || x <= 0) return '·'
  let out = ''
  for (const [v, s] of ROMAN) while (x >= v) { out += s; x -= v }
  return out
}

export function tsMs(v) {
  const n = Number(v)
  if (!Number.isFinite(n) || n <= 0) return 0
  return n < 1e11 ? n * 1000 : n
}

export function uptime(bootTime, now, lang) {
  const b = tsMs(bootTime)
  if (!b) return '—'
  const s = Math.max(0, (now - b) / 1000)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (lang === 'zh') {
    if (d > 0) return `${d} 天 ${h} 时`
    if (h > 0) return `${h} 时 ${m} 分`
    return `${m} 分`
  }
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

// Probe metric tri-state: false/undefined = not configured (hide),
// null = timeout (show "timeout"), number (incl. 0) = valid.
export function probe(v) {
  if (v === false || v === 'false' || v === undefined) return false
  if (v === null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export function isOnline(server, now = Date.now()) {
  const t = tsMs(server?.last_updated)
  return !!t && now - t < 300000
}

export function flagCode(region) {
  const c = String(region || '').trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(c)) return ''
  return c === 'TW' ? 'cn' : c.toLowerCase()
}

export function clock(ts, withSeconds = false) {
  const d = new Date(ts)
  const p = (x) => String(x).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}${withSeconds ? ':' + p(d.getSeconds()) : ''}`
}
export function dayClock(ts) {
  const d = new Date(ts)
  const p = (x) => String(x).padStart(2, '0')
  return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function trafficUsed(s) {
  const rx = num(s.net_rx_monthly)
  const tx = num(s.net_tx_monthly)
  switch (s.traffic_calc_type) {
    case 'dl': return rx
    case 'ul': return tx
    case 'max': return Math.max(rx, tx)
    default: return rx + tx
  }
}

export function priceText(s, lang) {
  const p = String(s.price ?? '').trim()
  if (!p) return ''
  if (p === '0' || p === '-1') return lang === 'zh' ? '免费' : 'Free'
  const cycles = { month: ['月', 'mo'], quarter: ['季', 'qtr'], half_year: ['半年', '6mo'], year: ['年', 'yr'], two_years: ['两年', '2yr'], three_years: ['三年', '3yr'], four_years: ['四年', '4yr'], five_years: ['五年', '5yr'] }
  const c = cycles[s.billing_cycle]
  const cur = String(s.currency || '').replace('JPY', '')
  return `${cur}${p}${c ? ' / ' + (lang === 'zh' ? c[0] : c[1]) : ''}`
}

export function daysLeft(expire, now) {
  const raw = String(expire || '').trim()
  if (!raw) return null
  const t = new Date(raw.length === 10 ? raw + 'T00:00:00' : raw).getTime()
  if (!Number.isFinite(t)) return null
  return Math.ceil((t - now) / 86400000)
}
