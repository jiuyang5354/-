<template>
  <article class="card" :class="{ offline: !online }" @click="open" @keydown.enter="open" tabindex="0" role="link">
    <header class="head">
      <span class="numeral">{{ numeral }}</span>
      <div class="ident">
        <h2 class="name">{{ server.name || server.id }}</h2>
        <div class="meta">
          <img v-if="flag" class="flag" :src="`/flags/${flag}.svg`" alt="" loading="lazy" />
          <span v-if="server.region" class="num">{{ String(server.region).toUpperCase() }}</span>
          <span class="dot-sep" v-if="server.os">·</span>
          <img v-if="server.os" class="os" :src="osIcon(server.os)" alt="" loading="lazy" />
          <span v-if="server.os" class="os-name">{{ osShort }}</span>
          <span class="dot-sep hide-sm" v-if="cores">·</span>
          <span v-if="cores" class="num hide-sm">{{ cores }} {{ t.cores }}</span>
        </div>
      </div>
      <span class="status" :class="online ? 'is-on' : 'is-off'">
        <i class="state-dot" :class="online ? 'on' : 'off'"></i>
        <span>{{ online ? t.online : t.offline }}</span>
      </span>
    </header>

    <div class="measures">
      <div v-for="m in measures" :key="m.key" class="measure">
        <span class="m-label">{{ m.label }}</span>
        <span class="m-track"><span class="m-fill" :class="{ hot: m.pct >= 80 }" :style="{ width: m.pct + '%' }"></span></span>
        <span class="m-pct num">{{ m.pct.toFixed(1) }}<small>%</small></span>
        <span class="m-sub num">{{ m.sub }}</span>
      </div>
    </div>

    <dl class="flow">
      <div><dt>{{ t.down }}</dt><dd class="num">{{ speed(server.net_in_speed) }}</dd></div>
      <div><dt>{{ t.up }}</dt><dd class="num">{{ speed(server.net_out_speed) }}</dd></div>
      <div><dt>{{ t.month }}</dt><dd class="num">↓ {{ bytes(server.net_rx_monthly) }}<span class="gap"></span>↑ {{ bytes(server.net_tx_monthly) }}</dd></div>
      <div><dt>{{ t.uptime }}</dt><dd class="num">{{ uptimeText }}</dd></div>
    </dl>

    <div v-if="limit" class="limit">
      <span class="label-cjk">{{ t.traffic }}</span>
      <span class="m-track"><span class="m-fill" :class="{ hot: limit.pct >= 80 }" :style="{ width: Math.min(100, limit.pct) + '%' }"></span></span>
      <span class="num small">{{ bytes(limit.used) }} / {{ bytes(limit.total) }}</span>
    </div>

    <section v-if="threeNet.length" class="three">
      <div class="three-head">
        <span class="label-cjk">{{ t.latency }}</span>
        <span class="label-cjk win">{{ t.window(windowHours) }}</span>
      </div>
      <div v-for="row in threeNet" :key="row.key" class="three-row">
        <span class="tn-name">{{ row.name }}</span>
        <Spark :points="row.points" :loss="row.loss" />
        <span class="tn-ping num" :class="{ warn: row.ping === null }">{{ row.ping === null ? t.timeout : row.ping + ' ms' }}</span>
        <span class="tn-loss num" :class="{ warn: row.lossNow === null || row.lossNow > 0 }">{{ row.lossNow === null ? '—' : fmtLoss(row.lossNow) }}</span>
      </div>
    </section>

    <footer v-if="tags.length || price || expire" class="foot">
      <span v-for="tag in tags" :key="tag" class="tag">{{ tag }}</span>
      <span class="spacer"></span>
      <span v-if="price" class="num small">{{ price }}</span>
      <span v-if="expire" class="num small" :class="{ warn: expire.days <= 7 }">{{ t.expire }} {{ expire.date }} · {{ t.daysLeft(expire.days) }}</span>
    </footer>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Spark from './Spark.vue'
import { t, lang, probeName, PROBE_KEYS, site } from '../composables/site'
import { bytes, speed, mb, ratio, roman, uptime, probe, isOnline, flagCode, num, trafficUsed, priceText, daysLeft, tsMs } from '../utils/format'
import { osIcon } from '../utils/os'

const props = defineProps({ server: Object, index: Number, now: Number, sys: Object })
const router = useRouter()

const numeral = computed(() => roman(props.index + 1))
const online = computed(() => isOnline(props.server, props.now))
const flag = computed(() => flagCode(props.server.region))
const cores = computed(() => Number.parseInt(props.server.cpu_cores) || 0)
const osShort = computed(() => String(props.server.os || '').replace(/\s*\(.*\)$/, '').replace(/ LTS$/, '').replace(/GNU\/Linux/, '').trim())
const uptimeText = computed(() => uptime(props.server.boot_time, props.now, lang.value))

const measures = computed(() => {
  const s = props.server
  const out = [
    { key: 'cpu', label: t.value.cpu, pct: Math.max(0, Math.min(100, num(s.cpu))), sub: s.load_avg ? `${t.value.load} ${String(s.load_avg).split(/\s+/)[0]}` : '' },
    { key: 'ram', label: t.value.ram, pct: ratio(s.ram_used, s.ram_total), sub: `${mb(s.ram_used)} / ${mb(s.ram_total)}` },
    { key: 'disk', label: t.value.disk, pct: ratio(s.disk_used, s.disk_total), sub: `${mb(s.disk_used)} / ${mb(s.disk_total)}` }
  ]
  if (num(s.swap_total) > 0) out.splice(2, 0, { key: 'swap', label: t.value.swap, pct: ratio(s.swap_used, s.swap_total), sub: `${mb(s.swap_used)} / ${mb(s.swap_total)}` })
  return out
})

const limit = computed(() => {
  if (props.sys?.show_tf === false) return null
  const gb = num(props.server.traffic_limit)
  if (gb <= 0) return null
  const total = gb * 1024 ** 3
  const used = trafficUsed(props.server)
  return { used, total, pct: (used / total) * 100 }
})

const windowHours = computed(() => site.config.latency_window?.hours || props.sys?.latency_window?.hours || 2)

const threeNet = computed(() => {
  if (props.sys?.show_three_net_details !== true) return []
  const pings = Array.isArray(props.server.ping) ? props.server.ping : []
  const losses = Array.isArray(props.server.loss) ? props.server.loss : []
  if (!pings.length) return []
  const rows = []
  for (const key of PROBE_KEYS) {
    const pts = pings.map(p => ({ ts: tsMs(p.ts), v: probe(p[key]) })).filter(p => p.v !== false)
    const live = probe(props.server['ping_' + key])
    if (!pts.length && live === false) continue
    const lossPts = losses.map(p => ({ ts: tsMs(p.ts), v: probe(p[key]) })).filter(p => p.v !== false)
    const lossLive = probe(props.server['loss_' + key])
    const lastPing = pts.length ? pts[pts.length - 1].v : null
    const lastLoss = lossPts.length ? lossPts[lossPts.length - 1].v : null
    rows.push({
      key,
      name: probeName(key),
      points: pts,
      loss: lossPts,
      ping: live === false ? lastPing : (live === null ? null : Math.round(live)),
      lossNow: lossLive === false ? lastLoss : lossLive
    })
  }
  return rows
})

const fmtLoss = (v) => `${Number.isInteger(v) ? v : v.toFixed(1)}%`

const tags = computed(() => String(props.server.tags || '').split(',').map(x => x.trim()).filter(Boolean))
const price = computed(() => props.sys?.show_price === false ? '' : priceText(props.server, lang.value))
const expire = computed(() => {
  if (props.sys?.show_expire === false) return null
  const d = daysLeft(props.server.expire_date, props.now)
  if (d == null) return null
  return { days: d, date: String(props.server.expire_date).slice(0, 10) }
})

function open() {
  router.push({ name: 'server', params: { id: props.server.id } })
}
</script>

<style scoped>
.card {
  position: relative;
  background: var(--paper);
  border: 1px solid var(--ink-line);
  padding: 26px 28px 24px;
  cursor: pointer;
  transition: border-color .25s ease, transform .25s ease;
  outline: none;
}
.card::after { /* inner hairline, like a framed plate */
  content: ''; position: absolute; inset: 5px; border: 1px solid var(--rule); pointer-events: none;
}
.card:hover, .card:focus-visible { border-color: var(--ink); }
.card:hover .numeral { color: var(--accent); }

.head { display: grid; grid-template-columns: auto 1fr auto; gap: 18px; align-items: start; }
.numeral { font-family: var(--display); font-size: 34px; line-height: 1; color: var(--ink); min-width: 1.6em; padding-top: 2px; transition: color .25s; letter-spacing: .02em; }
.name { margin: 0; font-family: var(--serif); font-weight: 500; font-size: 25px; line-height: 1.15; letter-spacing: .01em; overflow-wrap: anywhere; }
.meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 6px; font-family: var(--mono); font-size: 11px; color: var(--ink-2); letter-spacing: .04em; }
.flag { width: 16px; height: 11px; object-fit: cover; filter: saturate(.55) contrast(.95); outline: 1px solid var(--rule); }
.os { width: 13px; height: 13px; object-fit: contain; filter: grayscale(1) contrast(1.1); opacity: .8; }
:root[data-theme='dark'] .os { filter: grayscale(1) invert(.9); }
.dot-sep { color: var(--ink-3); }
.status { display: inline-flex; align-items: center; gap: 7px; font-family: var(--cjk); font-size: 12px; letter-spacing: .2em; color: var(--ink-2); white-space: nowrap; padding-top: 6px; }
.status.is-on span { color: var(--accent); }

.measures { margin-top: 24px; display: grid; gap: 10px; }
.measure { display: grid; grid-template-columns: var(--lab-w, 3.4em) 1fr 4.4em 9.6em; align-items: center; gap: 12px; }
.m-label { font-family: var(--cjk); font-size: 12px; letter-spacing: .14em; color: var(--ink-2); }
.m-track { position: relative; height: 3px; display: block; }
.m-track::before { content: ''; position: absolute; left: 0; right: 0; top: 1px; height: 1px; background: var(--ink-line); }
.m-fill { position: absolute; left: 0; top: 0; height: 3px; background: var(--ink); transition: width .6s ease; min-width: 1px; }
.m-fill.hot { background: var(--accent); }
.m-pct { text-align: right; font-size: 14px; }
.m-pct small { font-size: 10px; color: var(--ink-3); margin-left: 1px; }
.m-sub { font-size: 10.5px; color: var(--ink-3); text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.flow { margin: 22px 0 0; padding-top: 16px; border-top: 1px solid var(--rule); display: grid; grid-template-columns: 1fr 1fr; gap: 12px 20px; }
.flow div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.flow dt { font-family: var(--cjk); font-size: 11px; letter-spacing: .2em; color: var(--ink-3); }
.flow dd { margin: 0; font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gap { display: inline-block; width: 10px; }

.limit { margin-top: 14px; display: grid; grid-template-columns: var(--lab-w, 3.4em) 1fr auto; align-items: center; gap: 12px; }
.small { font-size: 11px; color: var(--ink-2); }

.three { margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--rule); }
.win { font-size: 11px; letter-spacing: .12em; color: var(--ink-3); }
.three-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 6px; }
.three-row { display: grid; grid-template-columns: var(--lab-w, 3.4em) 1fr 4.6em 3.4em; align-items: center; gap: 12px; height: 30px; }
.tn-name { font-family: var(--cjk); font-size: 12px; color: var(--ink-2); letter-spacing: .1em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tn-ping { text-align: right; font-size: 12.5px; }
.tn-loss { text-align: right; font-size: 11px; color: var(--ink-3); }
.warn { color: var(--accent) !important; }

.foot { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--rule); display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; }
.tag { font-family: var(--mono); font-size: 10px; letter-spacing: .14em; text-transform: uppercase; border: 1px solid var(--ink-line); padding: 1px 7px; color: var(--ink-2); }
.spacer { flex: 1; }

.offline .measures, .offline .flow, .offline .three { opacity: .45; }
.offline .numeral { color: var(--ink-3); }

@media (max-width: 720px) {
  .card { padding: 22px 20px 20px; }
  .numeral { font-size: 28px; }
  .name { font-size: 22px; }
  .head { gap: 12px; }
  .measure { grid-template-columns: var(--lab-w, 3.4em) 1fr 4.2em; }
  .m-sub, .hide-sm { display: none; }
  .three-row { grid-template-columns: var(--lab-w, 3.4em) 1fr 4.4em 3em; gap: 10px; }
}
</style>
