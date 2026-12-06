<template>
  <div class="detail">
    <SiteHeader :ws-state="wsState" />

    <div class="wrap">
      <router-link to="/" class="back label">← {{ t.back }}</router-link>
    </div>

    <div v-if="notFound" class="wrap notice">{{ t.detail.notFound }}</div>
    <div v-else-if="loadError" class="wrap notice">{{ loadError }}</div>

    <template v-else-if="server">
      <section class="wrap hero">
        <Capital :width="capWidth" class="cap" />
        <div class="numeral">{{ numeral }}</div>
        <h1 class="name">{{ server.name || id }}</h1>
        <div class="sub">
          <span class="status" :class="online ? 'is-on' : 'is-off'"><i class="state-dot" :class="online ? 'on' : 'off'"></i>{{ online ? t.online : t.offline }}</span>
          <span class="sep">·</span>
          <img v-if="flag" class="flag" :src="`/flags/${flag}.svg`" alt="" />
          <span class="num">{{ String(server.region || '').toUpperCase() }}</span>
          <span class="sep">·</span>
          <span class="num">{{ t.uptime }} {{ uptimeText }}</span>
        </div>
      </section>

      <section class="wrap"><div class="gauges">
        <div v-for="g in gauges" :key="g.key" class="gauge">
          <span class="label-cjk">{{ g.label }}</span>
          <span class="g-val num">{{ g.pct.toFixed(1) }}<small>%</small></span>
          <span class="g-track"><span class="g-fill" :class="{ hot: g.pct >= 80 }" :style="{ width: g.pct + '%' }"></span></span>
          <span class="g-sub num">{{ g.sub }}</span>
        </div>
        <div class="gauge" :class="{ wide: gauges.length % 2 === 0 }">
          <span class="label-cjk">{{ t.down }} / {{ t.up }}</span>
          <span class="g-val num g-speed">{{ speed(server.net_in_speed) }}</span>
          <span class="g-track plain"></span>
          <span class="g-sub num">↑ {{ speed(server.net_out_speed) }}</span>
        </div>
      </div></section>

      <section class="wrap facts-wrap">
        <dl class="facts">
          <div v-for="f in facts" :key="f.k"><dt>{{ f.k }}</dt><dd :class="{ num: f.mono }">{{ f.v }}</dd></div>
        </dl>
      </section>

      <div class="wrap divider"><Meander :size="16" accent /></div>

      <section class="wrap history">
        <div class="hist-head">
          <h2 class="h2">{{ t.detail.history }}</h2>
          <nav class="ranges" :aria-label="t.detail.range">
            <button v-for="r in rangeOptions" :key="r" class="range num" :class="{ cur: r === hours }" @click="setRange(r)">{{ t.ranges[r] }}</button>
          </nav>
        </div>
        <div class="plates" :class="{ busy: histLoading }">
          <LineChart :title="t.detail.cpuChart" :series="cpuSeries" :format="fmtPct" :max="100" :t0="t0" :t1="t1" :empty-text="t.detail.noData" :timeout-text="t.timeout" />
          <LineChart :title="t.detail.ramChart" :series="ramSeries" :format="fmtPct" :max="100" :t0="t0" :t1="t1" :empty-text="t.detail.noData" :timeout-text="t.timeout" />
          <LineChart :title="t.detail.netChart" :series="netSeries" :format="speed" :axis-format="speedAxis" :t0="t0" :t1="t1" :empty-text="t.detail.noData" :timeout-text="t.timeout" />
          <LineChart v-if="hasDisk" :title="t.detail.diskChart" :series="diskSeries" :format="speed" :axis-format="speedAxis" :t0="t0" :t1="t1" :empty-text="t.detail.noData" :timeout-text="t.timeout" />
          <LineChart v-if="pingSeries.length" :title="t.detail.pingChart" :series="pingSeries" :format="fmtMs" :t0="t0" :t1="t1" :empty-text="t.detail.noData" :timeout-text="t.timeout" />
          <LineChart v-if="lossSeries.length" :title="t.detail.lossChart" :series="lossSeries" :format="fmtLoss" :t0="t0" :t1="t1" :empty-text="t.detail.noData" :timeout-text="t.timeout" />
          <LineChart :title="t.detail.connChart" :series="connSeries" :format="fmtInt" :t0="t0" :t1="t1" :empty-text="t.detail.noData" :timeout-text="t.timeout" />
        </div>
      </section>
    </template>

    <div v-else class="wrap notice">{{ t.loading }}</div>
  </div>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import SiteHeader from '../components/SiteHeader.vue'
import Capital from '../components/Capital.vue'
import Meander from '../components/Meander.vue'
import LineChart from '../components/LineChart.vue'
import { site, t, lang, probeName, PROBE_KEYS } from '../composables/site'
import { api } from '../utils/http'
import { getApiBases } from '../utils/config'
import { LiveSocket, mergeSamples } from '../utils/live'
import { bytes, speed, mb, ratio, roman, uptime, probe, isOnline, flagCode, num, tsMs, dayClock } from '../utils/format'

const props = defineProps({ id: String })
const HOURS = ['0.167', '0.5', '1', '6', '12', '24', '48', '96', '168']

const server = ref(null)
const rows = shallowRef([])       // history rows + live samples (short ranges)
const hours = ref('0.167')
const histLoading = ref(false)
const notFound = ref(false)
const loadError = ref('')
const wsState = ref('idle')
const now = ref(Date.now())
let sock = null
let flushTimer = null
let tickTimer = null
let hiddenAt = 0
let histSeq = 0
const pendingPatch = {}
let pendingRows = []
let bucket = []                   // live samples averaged into ~10 s steps for the chart
const BUCKET_MS = 10000
const AVG_KEYS = ['cpu', 'ram_used', 'swap_used', 'net_in_speed', 'net_out_speed']
function closeBucket() {
  if (!bucket.length) return null
  const row = Object.assign({}, ...bucket)
  for (const k of AVG_KEYS) {
    const vals = bucket.map(r => Number(r[k])).filter(Number.isFinite)
    if (vals.length) row[k] = vals.reduce((a, b) => a + b, 0) / vals.length
  }
  row.timestamp = bucket[bucket.length - 1].timestamp
  bucket = []
  return row
}

const base = getApiBases()[0]
const id = computed(() => props.id)

const numeral = computed(() => {
  try {
    const map = JSON.parse(sessionStorage.getItem('hellas_numerals') || '{}')
    if (map[props.id]) return roman(map[props.id])
  } catch (_) {}
  const so = Number(server.value?.sort_order)
  return Number.isFinite(so) && so >= 0 ? roman(so + 1) : '·'
})
const online = computed(() => server.value && isOnline(server.value, now.value))
const flag = computed(() => flagCode(server.value?.region))
const uptimeText = computed(() => uptime(server.value?.boot_time, now.value, lang.value))
const capWidth = computed(() => (window.innerWidth < 720 ? 170 : 230))

const rangeOptions = computed(() => site.config.authorization === true ? HOURS : HOURS.filter(h => Number(h) <= 24))
const isShort = computed(() => Number(hours.value) <= 1)
const t1 = computed(() => now.value)
const t0 = computed(() => now.value - Number(hours.value) * 3600e3)

const gauges = computed(() => {
  const s = server.value || {}
  const out = [
    { key: 'cpu', label: t.value.cpu, pct: Math.max(0, Math.min(100, num(s.cpu))), sub: `${t.value.load} ${String(s.load_avg || '—')}` },
    { key: 'ram', label: t.value.ram, pct: ratio(s.ram_used, s.ram_total), sub: `${mb(s.ram_used)} / ${mb(s.ram_total)}` },
    { key: 'disk', label: t.value.disk, pct: ratio(s.disk_used, s.disk_total), sub: `${mb(s.disk_used)} / ${mb(s.disk_total)}` }
  ]
  if (num(s.swap_total) > 0) out.push({ key: 'swap', label: t.value.swap, pct: ratio(s.swap_used, s.swap_total), sub: `${mb(s.swap_used)} / ${mb(s.swap_total)}` })
  return out
})

function parseGpu(v) {
  if (Array.isArray(v)) return v
  if (typeof v === 'string' && v.trim().startsWith('[')) { try { return JSON.parse(v) } catch (_) { return [] } }
  return []
}

const facts = computed(() => {
  const s = server.value || {}
  const d = t.value.detail
  const list = [
    { k: d.system, v: s.os || '—' },
    { k: d.arch, v: s.arch || '—', mono: true },
    { k: d.kernel, v: s.kernel_version || '—', mono: true },
    { k: d.cpuModel, v: [s.cpu_info, s.cpu_cores ? `${s.cpu_cores} ${t.value.cores}` : ''].filter(Boolean).join(' · ') || '—' },
    { k: d.ip, v: [String(s.ip_v4) === '1' ? 'IPv4' : '', String(s.ip_v6) === '1' ? 'IPv6' : ''].filter(Boolean).join(' / ') || '—', mono: true },
    { k: d.processes, v: s.processes != null ? String(s.processes) : '—', mono: true },
    { k: d.conns, v: `TCP ${num(s.tcp_conn)} · UDP ${num(s.udp_conn)}`, mono: true },
    { k: t.value.month, v: `↓ ${bytes(s.net_rx_monthly)}  ↑ ${bytes(s.net_tx_monthly)}`, mono: true },
    { k: t.value.sum, v: `↓ ${bytes(s.net_rx)}  ↑ ${bytes(s.net_tx)}`, mono: true },
    { k: d.bootAt, v: tsMs(s.boot_time) ? dayClock(tsMs(s.boot_time)) : '—', mono: true },
    { k: d.agent, v: s.agent_version || '—', mono: true }
  ]
  const gpus = parseGpu(s.gpu_info)
  if (gpus.length) list.push({ k: d.gpu, v: gpus.map(g => `${g.name}${g.info != null ? ' · ' + Number(g.info).toFixed(1) + '%' : ''}`).join('；') })
  return list
})

// ---------- series ----------
const rowTs = (r) => tsMs(r.timestamp ?? r.ts ?? r.sample_timestamp ?? r.last_updated)
function build(getter) {
  const out = []
  for (const r of rows.value) {
    const v = getter(r)
    if (v === undefined || v === false) continue
    const ts = rowTs(r)
    if (!ts) continue
    out.push([ts, v === null ? null : Number(v)])
  }
  return out
}
const numOrU = (v) => (v === undefined || v === null || v === '' ? undefined : (Number.isFinite(Number(v)) ? Number(v) : undefined))

const cpuSeries = computed(() => [{ key: 'cpu', label: t.value.cpu, tone: 'accent', points: build(r => numOrU(r.cpu)) }])
const ramSeries = computed(() => {
  const total = (r) => num(r.ram_total) || num(server.value?.ram_total)
  const s = [{ key: 'ram', label: t.value.ram, tone: 'accent', points: build(r => (r.ram_used == null || !total(r) ? undefined : (num(r.ram_used) / total(r)) * 100)) }]
  if (num(server.value?.swap_total) > 0) {
    s.push({ key: 'swap', label: t.value.swap, tone: 'ink', dash: '4 3', points: build(r => (r.swap_used == null || !num(r.swap_total || server.value.swap_total) ? undefined : (num(r.swap_used) / num(r.swap_total || server.value.swap_total)) * 100)) })
  }
  return s
})
const netSeries = computed(() => [
  { key: 'in', label: t.value.down, tone: 'accent', points: build(r => numOrU(r.net_in_speed)) },
  { key: 'out', label: t.value.up, tone: 'ink', points: build(r => numOrU(r.net_out_speed)) }
])
const hasDisk = computed(() => rows.value.some(r => r.disk && typeof r.disk === 'object'))
const diskSeries = computed(() => [
  { key: 'r', label: t.value.detail.read, tone: 'accent', points: build(r => (r.disk && typeof r.disk === 'object' ? numOrU(r.disk.read_bps) : undefined)) },
  { key: 'w', label: t.value.detail.write, tone: 'ink', points: build(r => (r.disk && typeof r.disk === 'object' ? numOrU(r.disk.write_bps) : undefined)) }
])
const TONES = [
  { tone: 'accent' }, { tone: 'ink' }, { tone: 'ink', dash: '4 3' }, { tone: 'muted' },
  { tone: 'muted', dash: '4 3' }, { tone: 'muted', dash: '1 3' }, { tone: 'ink', dash: '1 3' }, { tone: 'accent', dash: '4 3' }
]
function probeSeries(prefix) {
  const out = []
  PROBE_KEYS.forEach((k, i) => {
    const field = `${prefix}_${k}`
    const points = build(r => (field in r ? probe(r[field]) : undefined))
    if (points.length) out.push({ key: k, label: probeName(k), ...TONES[i], points })
  })
  return out
}
const pingSeries = computed(() => probeSeries('ping'))
const lossSeries = computed(() => probeSeries('loss'))
const connSeries = computed(() => [
  { key: 'tcp', label: 'TCP', tone: 'accent', points: build(r => numOrU(r.tcp_conn)) },
  { key: 'udp', label: 'UDP', tone: 'ink', points: build(r => numOrU(r.udp_conn)) }
])

const fmtPct = (v) => `${Number(v).toFixed(v >= 10 || v === 0 ? 0 : 1)}%`
const fmtMs = (v) => `${Math.round(v)} ms`
const fmtLoss = (v) => `${Number.isInteger(v) ? v : Number(v).toFixed(1)}%`
const fmtInt = (v) => String(Math.round(v))
const speedAxis = (v) => {
  if (v <= 0) return '0'
  const u = ['B', 'K', 'M', 'G']
  let i = 0, x = v
  while (x >= 1024 && i < u.length - 1) { x /= 1024; i++ }
  return `${x >= 10 ? Math.round(x) : x.toFixed(1)}${u[i]}`
}

// ---------- data ----------
function samplesToRows(samples) {
  const out = []
  for (const s of samples || []) {
    const d = s && (s.data || s.payload || s.metrics)
    if (!d) continue
    out.push({ ...d, timestamp: tsMs(s.ts || d.sample_timestamp || d.last_updated) })
  }
  return out
}

async function loadServer() {
  try {
    const data = await api.server(props.id, base)
    if (!data || data.error) { notFound.value = true; return false }
    const live = { ...data }
    for (const u of data.latestReportUpdates || []) mergeSamples(live, u.samples)
    server.value = live
    return true
  } catch (e) {
    if (e.status === 404 || e.status === 400) notFound.value = true
    else if (e.status !== 401) loadError.value = e.message
    return false
  }
}

async function loadHistory() {
  const seq = ++histSeq
  histLoading.value = true
  try {
    const data = await api.history(props.id, hours.value, base)
    if (seq !== histSeq) return
    let list = Array.isArray(data) ? data.slice() : []
    list.sort((a, b) => rowTs(a) - rowTs(b))
    if (isShort.value && server.value) {
      // Stitch the replay buffer after the last stored row so the line reaches "now".
      const lastTs = list.length ? rowTs(list[list.length - 1]) : 0
      const extra = []
      for (const u of server.value.latestReportUpdates || []) extra.push(...samplesToRows(u.samples).filter(r => r.timestamp > lastTs))
      extra.sort((a, b) => a.timestamp - b.timestamp)
      bucket = []
      const merged = []
      for (const r of extra) {
        if (bucket.length && r.timestamp - bucket[0].timestamp >= BUCKET_MS) merged.push(closeBucket())
        bucket.push(r)
        if ('ping_ct' in r || 'disk_used' in r) merged.push(closeBucket())
      }
      const tail = closeBucket()
      if (tail) merged.push(tail)
      list = list.concat(merged)
    }
    rows.value = list
  } catch (e) {
    if (seq === histSeq && e.status !== 401) rows.value = []
  } finally {
    if (seq === histSeq) histLoading.value = false
  }
}

function setRange(r) {
  if (r === hours.value) return
  hours.value = r
  bucket = []
  loadHistory()
}

function onBatch(updates) {
  for (const u of updates) {
    if (!u || u.serverId !== props.id) continue
    mergeSamples(pendingPatch, u.samples)
    pendingRows.push(...samplesToRows(u.samples))
  }
  if (!flushTimer) flushTimer = setTimeout(flush, 1000)
}

function flush() {
  flushTimer = null
  now.value = Date.now()
  if (server.value && Object.keys(pendingPatch).length) {
    server.value = Object.assign({}, server.value, pendingPatch)
    for (const k of Object.keys(pendingPatch)) delete pendingPatch[k]
  }
  if (pendingRows.length) {
    if (isShort.value && !histLoading.value) {
      const lastTs = rows.value.length ? rowTs(rows.value[rows.value.length - 1]) : 0
      const fresh = []
      for (const r of pendingRows) {
        if (r.timestamp <= lastTs) continue
        if (bucket.length && r.timestamp - bucket[0].timestamp >= BUCKET_MS) fresh.push(closeBucket())
        bucket.push(r)
        // report-level rows (ping/loss/disk) close the bucket so those points land on time
        if ('ping_ct' in r || 'disk_used' in r) fresh.push(closeBucket())
      }
      if (fresh.length) {
        const cutoff = Date.now() - Number(hours.value) * 3600e3
        rows.value = rows.value.concat(fresh).filter(r => rowTs(r) >= cutoff - 60000)
      }
    }
    pendingRows = []
  }
}

function scheduleTick() {
  clearTimeout(tickTimer)
  tickTimer = setTimeout(() => { now.value = Date.now(); scheduleTick() }, 30000)
}

function connect() {
  if (sock) sock.stop()
  sock = new LiveSocket({
    base,
    subscribe: props.id,
    timeoutMinutes: Number(site.config.frontend_ws_timeout_minutes) || 0,
    onBatch,
    onState: (s) => { wsState.value = s },
    onTimeout: () => { site.wsPaused = true }
  })
  sock.start()
}
function disconnect() {
  if (sock) { sock.stop(); sock = null }
  wsState.value = 'idle'
}

async function onVisibility() {
  if (document.hidden) { hiddenAt = Date.now(); disconnect(); return }
  if (!hiddenAt || site.wsPaused) return
  const away = Date.now() - hiddenAt
  hiddenAt = 0
  if (await loadServer()) {
    if (isShort.value && away > 30000) await loadHistory()
    connect()
  }
}

async function init() {
  disconnect()
  notFound.value = false
  loadError.value = ''
  server.value = null
  rows.value = []
  hours.value = '0.167'
  if (await loadServer()) {
    await loadHistory()
    connect()
  }
}

watch(() => props.id, () => init())

onMounted(() => {
  site.resumeFns = [() => { if (!document.hidden) connect() }]
  document.addEventListener('visibilitychange', onVisibility)
  scheduleTick()
  init()
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibility)
  disconnect()
  clearTimeout(flushTimer)
  clearTimeout(tickTimer)
  site.resumeFns = []
})
</script>

<style scoped>
.back { display: inline-block; margin-top: 22px; color: var(--ink-2); letter-spacing: .2em; }
.back:hover { color: var(--accent); }
.notice { text-align: center; font-family: var(--serif); font-style: italic; color: var(--ink-3); padding: 120px 0; font-size: 18px; }

.hero { text-align: center; padding-top: 28px; }
.cap { margin: 0 auto; }
.numeral { font-family: var(--display); color: var(--accent); font-size: 20px; letter-spacing: .06em; margin-top: 18px; }
.name { margin: 6px 0 10px; font-family: var(--serif); font-weight: 500; font-size: clamp(32px, 5vw, 52px); line-height: 1.1; letter-spacing: .02em; overflow-wrap: anywhere; }
.sub { display: inline-flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px; font-family: var(--mono); font-size: 12px; color: var(--ink-2); letter-spacing: .06em; }
.sub .sep { color: var(--ink-3); }
.status { display: inline-flex; align-items: center; gap: 7px; font-family: var(--cjk); letter-spacing: .2em; }
.status.is-on { color: var(--accent); }
.flag { width: 16px; height: 11px; object-fit: cover; filter: saturate(.55); outline: 1px solid var(--rule); }

.gauges { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); margin-top: 48px; border-top: 1px solid var(--ink-line); border-bottom: 1px solid var(--ink-line); }
.gauge { display: grid; gap: 6px; padding: 20px 22px; border-left: 1px solid var(--rule); min-width: 0; }
.gauge:first-child { border-left: 0; }
.g-val { font-size: 30px; line-height: 1.1; white-space: nowrap; }
.g-val small { font-size: 13px; color: var(--ink-3); margin-left: 2px; }
.g-speed { font-size: 22px; line-height: 1.5; }
.g-track { position: relative; height: 3px; display: block; }
.g-track::before { content: ''; position: absolute; left: 0; right: 0; top: 1px; height: 1px; background: var(--ink-line); }
.g-track.plain::before { background: var(--rule); }
.g-fill { position: absolute; left: 0; top: 0; height: 3px; background: var(--ink); min-width: 1px; transition: width .6s ease; }
.g-fill.hot { background: var(--accent); }
.g-sub { font-size: 11px; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.facts-wrap { margin-top: 36px; }
.facts { margin: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 0 40px; }
.facts div { display: grid; grid-template-columns: var(--dt-w, 4.6em) 1fr; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--rule); align-items: baseline; min-width: 0; }
.facts dt { font-family: var(--cjk); font-size: 12px; letter-spacing: .18em; color: var(--ink-3); }
.facts dd { margin: 0; font-size: 13px; color: var(--ink); overflow-wrap: anywhere; }
.facts dd.num { font-size: 12px; }

.divider { margin: 56px auto 36px; }

.hist-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 14px; margin-bottom: 22px; }
.h2 { margin: 0; font-family: var(--cjk); font-weight: 500; font-size: 22px; letter-spacing: .3em; }
.ranges { display: flex; flex-wrap: wrap; gap: 2px 4px; }
.range { font-size: 11.5px; padding: 4px 8px; color: var(--ink-3); border-bottom: 1px solid transparent; letter-spacing: .04em; }
.range:hover { color: var(--ink); }
.range.cur { color: var(--accent); border-bottom-color: var(--accent); }

.plates { display: grid; grid-template-columns: 1fr 1fr; gap: 36px 48px; transition: opacity .2s; }
.plates.busy { opacity: .5; }

@media (max-width: 1000px) {
  .facts { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 720px) {
  .gauges { grid-template-columns: 1fr 1fr; margin-top: 34px; }
  .gauge { padding: 16px 0 16px 16px; }
  .gauge:nth-child(odd) { border-left: 0; padding-left: 0; }
  .gauge:nth-child(n + 3) { border-top: 1px solid var(--rule); }
  .gauge.wide { grid-column: 1 / -1; border-left: 0; padding-left: 0; }
  .ranges { flex-wrap: nowrap; overflow-x: auto; width: 100%; scrollbar-width: none; }
  .range { flex: none; }
  .g-val { font-size: 24px; }
  .facts { grid-template-columns: 1fr; }
  .plates { grid-template-columns: 1fr; gap: 30px; }
  .divider { margin: 40px auto 28px; }
}
</style>
