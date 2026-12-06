<template>
  <div class="home">
    <SiteHeader :ws-state="wsState" />

    <section class="wrap masthead">
      <div class="label motto">{{ t.motto }}</div>
      <h1 class="title">{{ title }}</h1>
      <div class="date label">{{ romanDate }}</div>
    </section>

    <section class="wrap"><div class="ledger">
      <div class="cell">
        <span class="label-cjk">{{ t.online }}</span>
        <span class="big"><span class="num">{{ onlineCount }}</span><span class="of num">/ {{ totalCount }}</span></span>
        <span class="label">{{ onlineCount === totalCount && totalCount ? t.allOnline : totalCount - onlineCount + ' ' + t.offline }}</span>
      </div>
      <div class="cell">
        <span class="label-cjk">{{ t.liveDown }}</span>
        <span class="big num">{{ speed(liveIn) }}</span>
      </div>
      <div class="cell">
        <span class="label-cjk">{{ t.liveUp }}</span>
        <span class="big num">{{ speed(liveOut) }}</span>
      </div>
      <div class="cell">
        <span class="label-cjk">{{ t.trafficTotal }}</span>
        <span class="big num">{{ bytes(totalTraffic) }}</span>
        <span class="subnum num">↓ {{ bytes(totalRx) }} · ↑ {{ bytes(totalTx) }}</span>
      </div>
    </div></section>

    <div class="wrap divider"><Meander :size="16" accent /></div>

    <section class="wrap">
      <div v-if="loadError" class="notice">{{ loadError }}</div>
      <div v-else-if="loaded && !servers.length" class="notice">{{ t.empty }}</div>
      <template v-for="g in groups" :key="g.name">
        <div v-if="groups.length > 1" class="group-head">
          <span class="label-cjk">{{ g.name }}</span>
          <span class="rule"></span>
          <span class="label num">{{ roman(g.items.length) }}</span>
        </div>
        <div class="grid" :class="{ single: g.items.length === 1 }">
          <ServerCard v-for="item in g.items" :key="item.server._key" :server="item.server" :index="item.index" :now="now" :sys="sysOf(item.server)" />
        </div>
      </template>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, reactive, ref } from 'vue'
import SiteHeader from '../components/SiteHeader.vue'
import ServerCard from '../components/ServerCard.vue'
import Meander from '../components/Meander.vue'
import { site, t, lang } from '../composables/site'
import { api } from '../utils/http'
import { getApiBases } from '../utils/config'
import { LiveSocket, mergeSamples } from '../utils/live'
import { bytes, speed, roman, isOnline, num } from '../utils/format'

const servers = reactive([])          // rendered state, updated at most once per second
const sysByBase = reactive({})
const loaded = ref(false)
const loadError = ref('')
const now = ref(Date.now())
const wsState = ref('idle')
const sockets = []
const pending = new Map()             // key -> merged patch awaiting flush
let flushTimer = null
let tickTimer = null
let hiddenAt = 0

const title = computed(() => site.config.site_title || document.title || 'CF Server Monitor')

const romanDate = computed(() => {
  const d = new Date(now.value)
  return `${roman(d.getFullYear())} · ${roman(d.getMonth() + 1)} · ${roman(d.getDate())}`
})

const sysOf = (s) => sysByBase[s._base] || {}

const ordered = computed(() => [...servers].sort((a, b) => (num(a.sort_order) - num(b.sort_order)) || String(a.name).localeCompare(String(b.name))))
const groups = computed(() => {
  const map = new Map()
  ordered.value.forEach((server, index) => {
    const g = server.server_group || 'Default'
    if (!map.has(g)) map.set(g, [])
    map.get(g).push({ server, index })
  })
  return [...map.entries()].map(([name, items]) => ({ name: name === 'Default' ? (lang.value === 'zh' ? '默认' : 'Default') : name, items }))
})

const totalCount = computed(() => servers.length)
const onlineCount = computed(() => servers.filter(s => isOnline(s, now.value)).length)
const liveIn = computed(() => servers.reduce((a, s) => a + (isOnline(s, now.value) ? num(s.net_in_speed) : 0), 0))
const liveOut = computed(() => servers.reduce((a, s) => a + (isOnline(s, now.value) ? num(s.net_out_speed) : 0), 0))
const totalRx = computed(() => servers.reduce((a, s) => a + num(s.net_rx), 0))
const totalTx = computed(() => servers.reduce((a, s) => a + num(s.net_tx), 0))
const totalTraffic = computed(() => totalRx.value + totalTx.value)

function rememberNumerals() {
  try {
    const map = {}
    ordered.value.forEach((s, i) => { map[s.id] = i + 1 })
    sessionStorage.setItem('hellas_numerals', JSON.stringify(map))
  } catch (_) {}
}

async function fetchServers() {
  const bases = getApiBases()
  const results = await Promise.allSettled(bases.map(b => api.servers(b)))
  const next = []
  let failures = 0
  results.forEach((r, i) => {
    if (r.status !== 'fulfilled' || !r.value) { failures++; return }
    const base = bases[i]
    const data = r.value
    sysByBase[base] = data.sysConfig || {}
    const byId = new Map()
    for (const s of data.servers || []) {
      const copy = { ...s, _base: base, _key: base + '|' + s.id }
      byId.set(s.id, copy)
      next.push(copy)
    }
    // Replay the short buffer of recent samples so the first paint is current.
    for (const u of data.latestReportUpdates || []) {
      const s = byId.get(u.serverId)
      if (s) mergeSamples(s, u.samples)
    }
  })
  if (failures === bases.length) {
    loadError.value = 'Failed to load /api/servers'
    return false
  }
  servers.splice(0, servers.length, ...next)
  loaded.value = true
  rememberNumerals()
  return true
}

function queue(updates, base) {
  for (const u of updates) {
    if (!u || !u.serverId) continue
    const key = base + '|' + u.serverId
    const patch = pending.get(key) || {}
    mergeSamples(patch, u.samples)
    pending.set(key, patch)
  }
  if (!flushTimer) flushTimer = setTimeout(flush, 1000)
}

function flush() {
  flushTimer = null
  if (pending.size) {
    for (const s of servers) {
      const p = pending.get(s._key)
      if (p) Object.assign(s, p)
    }
    pending.clear()
  }
  now.value = Date.now()
}

function scheduleTick() {
  // Re-evaluate online/offline once in a while even without pushes (no network).
  clearTimeout(tickTimer)
  tickTimer = setTimeout(() => { now.value = Date.now(); scheduleTick() }, 30000)
}

function connect() {
  stopSockets()
  const bases = getApiBases()
  for (const base of bases) {
    const ids = servers.filter(s => s._base === base).map(s => s.id)
    if (!ids.length) continue
    const sock = new LiveSocket({
      base,
      subscribe: 'all',
      ids,
      timeoutMinutes: Number(site.config.frontend_ws_timeout_minutes) || 0,
      onBatch: (updates) => queue(updates, base),
      onState: (st) => { wsState.value = st },
      onTimeout: () => { site.wsPaused = true }
    })
    sockets.push(sock)
    sock.start()
  }
}

function stopSockets() {
  while (sockets.length) sockets.pop().stop()
}

async function onVisibility() {
  if (document.hidden) {
    hiddenAt = Date.now()
    stopSockets()
    wsState.value = 'idle'
    return
  }
  if (!hiddenAt || site.wsPaused) return
  hiddenAt = 0
  if (await fetchServers()) connect()
}

function resume() { if (!document.hidden) connect() }

onMounted(async () => {
  site.resumeFns = [resume]
  document.addEventListener('visibilitychange', onVisibility)
  scheduleTick()
  if (await fetchServers()) connect()
})

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibility)
  stopSockets()
  clearTimeout(flushTimer)
  clearTimeout(tickTimer)
  site.resumeFns = []
})
</script>

<style scoped>
.masthead { text-align: center; padding-top: 64px; padding-bottom: 8px; }
.motto { letter-spacing: .32em; }
.title { margin: 16px 0 10px; font-family: var(--display); font-weight: 400; font-size: clamp(30px, 4.4vw, 54px); line-height: 1.1; letter-spacing: .06em; }
.title:lang(zh) { font-family: var(--display), var(--cjk); }
.date { letter-spacing: .4em; color: var(--accent); }

.ledger { display: grid; grid-template-columns: repeat(4, 1fr); margin-top: 44px; border-top: 1px solid var(--ink-line); border-bottom: 1px solid var(--ink-line); }
.cell { display: flex; flex-direction: column; gap: 4px; padding: 18px 22px; border-left: 1px solid var(--rule); min-width: 0; }
.cell:first-child { border-left: 0; padding-left: 0; }
.big { font-size: 24px; line-height: 1.25; color: var(--ink); white-space: nowrap; }
.big.num { font-weight: 400; }
.subnum { font-size: 11px; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.of { font-size: 14px; color: var(--ink-3); margin-left: 6px; }

.divider { margin: 44px auto 40px; }

.group-head { display: flex; align-items: center; gap: 14px; margin: 8px 0 18px; }
.group-head .rule { flex: 1; height: 1px; background: var(--rule); }

.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 470px), 1fr)); gap: 28px; margin-bottom: 40px; }
.grid.single { grid-template-columns: minmax(0, 620px); justify-content: center; }
.notice { text-align: center; font-family: var(--serif); font-style: italic; color: var(--ink-3); padding: 40px 0; font-size: 18px; }

@media (max-width: 900px) {
  .ledger { grid-template-columns: 1fr 1fr; }
  .cell:nth-child(3) { border-left: 0; padding-left: 0; }
  .cell:nth-child(n + 3) { border-top: 1px solid var(--rule); }
}
@media (max-width: 720px) {
  .masthead { padding-top: 40px; }
  .ledger { margin-top: 32px; }
  .cell { padding: 14px 0 14px 16px; }
  .big { font-size: 19px; }
  .divider { margin: 32px auto 28px; }
  .grid { gap: 20px; }
}
</style>
