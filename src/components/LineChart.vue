<template>
  <figure class="plate">
    <figcaption class="plate-head">
      <span class="plate-title">{{ title }}</span>
      <span class="legend">
        <span v-for="s in visible" :key="s.key" class="lg" :class="s.tone">
          <svg width="18" height="6" aria-hidden="true"><line x1="0" x2="18" y1="3" y2="3" :stroke-dasharray="s.dash || null" /></svg>
          <span class="lg-name">{{ s.label }}</span>
          <span class="lg-val num">{{ latestText(s) }}</span>
        </span>
      </span>
    </figcaption>
    <div ref="box" class="plate-body" @pointermove="onMove" @pointerleave="hover = null">
      <svg v-if="w > 0" :width="w" :height="H" class="chart">
        <g class="grid">
          <line v-for="g in yTicks" :key="'y' + g.v" :x1="PL" :x2="w - PR" :y1="g.y" :y2="g.y" />
        </g>
        <g class="ylabels">
          <text v-for="g in yTicks" :key="'yl' + g.v" :x="PL - 6" :y="g.y + 3" text-anchor="end">{{ g.label }}</text>
        </g>
        <g class="xlabels">
          <text v-for="g in xTicks" :key="'x' + g.t" :x="g.x" :y="H - 4" text-anchor="middle">{{ g.label }}</text>
        </g>
        <line class="axis" :x1="PL" :x2="w - PR" :y1="H - PB" :y2="H - PB" />
        <path v-for="s in drawn" :key="s.key" :d="s.d" class="series" :class="s.tone" :stroke-dasharray="s.dash || null" />
        <g v-for="s in drawn" :key="'t' + s.key">
          <line v-for="(tx, i) in s.timeouts" :key="i" class="timeout-tick" :x1="tx" :x2="tx" :y1="H - PB" :y2="H - PB - 6" />
        </g>
        <g v-if="hover">
          <line class="cursor" :x1="hover.x" :x2="hover.x" :y1="PT" :y2="H - PB" />
          <circle v-for="p in hover.dots" :key="p.key" :cx="hover.x" :cy="p.y" r="2.6" class="cursor-dot" :class="p.tone" />
        </g>
      </svg>
      <div v-if="!hasData" class="nodata">{{ emptyText }}</div>
      <div v-if="hover" class="tip" :style="{ left: tipLeft + 'px' }">
        <div class="tip-time num">{{ hover.time }}</div>
        <div v-for="r in hover.rows" :key="r.key" class="tip-row">
          <span>{{ r.label }}</span><span class="num">{{ r.text }}</span>
        </div>
      </div>
    </div>
  </figure>
</template>

<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { clock, dayClock } from '../utils/format'

const props = defineProps({
  title: String,
  series: { type: Array, default: () => [] }, // {key,label,tone,dash,points:[[t,v|null]]}
  format: { type: Function, default: (v) => String(v) },
  axisFormat: { type: Function, default: null },
  max: { type: Number, default: null },
  t0: Number,
  t1: Number,
  timeoutText: { type: String, default: 'Timeout' },
  emptyText: { type: String, default: '—' }
})

const H = 196, PL = 54, PR = 10, PT = 10, PB = 24
const box = ref(null)
const w = ref(0)
const hover = ref(null)
let ro = null
onMounted(() => {
  ro = new ResizeObserver(([e]) => { w.value = Math.round(e.contentRect.width) })
  ro.observe(box.value)
})
onBeforeUnmount(() => ro && ro.disconnect())

const visible = computed(() => props.series.filter(s => s.points.length > 0))
const hasData = computed(() => visible.value.some(s => s.points.some(p => typeof p[1] === 'number')))

const span = computed(() => {
  let a = props.t0, b = props.t1
  if (!a || !b) {
    const all = visible.value.flatMap(s => s.points.map(p => p[0]))
    a = Math.min(...all); b = Math.max(...all)
  }
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) { a = Date.now() - 600000; b = Date.now() }
  return [a, b]
})

const yMax = computed(() => {
  if (props.max != null) return props.max
  let m = 0
  for (const s of visible.value) for (const p of s.points) if (typeof p[1] === 'number' && p[1] > m) m = p[1]
  if (m <= 0) return 1
  const mag = Math.pow(10, Math.floor(Math.log10(m)))
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
  for (const st of steps) if (m * 1.08 <= st * mag) return st * mag
  return 10 * mag
})

const xOf = (t) => PL + ((t - span.value[0]) / (span.value[1] - span.value[0])) * (w.value - PL - PR)
const yOf = (v) => H - PB - (Math.max(0, v) / yMax.value) * (H - PB - PT)

const yTicks = computed(() => {
  const out = []
  const fmt = props.axisFormat || props.format
  for (let i = 0; i <= 3; i++) {
    const v = (yMax.value / 3) * i
    out.push({ v, y: yOf(v), label: fmt(v) })
  }
  return out
})

const xTicks = computed(() => {
  const [a, b] = span.value
  const n = w.value < 420 ? 3 : 5
  const long = b - a > 36 * 3600e3
  const out = []
  for (let i = 0; i < n; i++) {
    const t = a + ((b - a) * (i + 0.5)) / n
    out.push({ t, x: xOf(t), label: long ? dayClock(t) : clock(t) })
  }
  return out
})

const drawn = computed(() => visible.value.map(s => {
  let d = '', pen = false
  const timeouts = []
  for (const [t, v] of s.points) {
    if (t < span.value[0] || t > span.value[1]) continue
    if (typeof v !== 'number') { pen = false; if (v === null) timeouts.push(xOf(t)); continue }
    d += `${pen ? 'L' : 'M'}${xOf(t).toFixed(1)} ${yOf(v).toFixed(1)}`
    pen = true
  }
  return { ...s, d, timeouts }
}))

function latestText(s) {
  for (let i = s.points.length - 1; i >= 0; i--) {
    const v = s.points[i][1]
    if (v === null) return props.timeoutText
    if (typeof v === 'number') return props.format(v)
  }
  return '—'
}

function nearest(points, t) {
  let best = null, bd = Infinity
  for (const p of points) {
    const dd = Math.abs(p[0] - t)
    if (dd < bd) { bd = dd; best = p }
  }
  return best
}

function onMove(e) {
  if (!hasData.value || !box.value) return
  const r = box.value.getBoundingClientRect()
  const x = e.clientX - r.left
  if (x < PL || x > w.value - PR) { hover.value = null; return }
  const t = span.value[0] + ((x - PL) / (w.value - PL - PR)) * (span.value[1] - span.value[0])
  const ref0 = nearest(visible.value[0].points, t)
  if (!ref0) return
  const rows = [], dots = []
  for (const s of visible.value) {
    const p = nearest(s.points, ref0[0])
    if (!p) continue
    rows.push({ key: s.key, label: s.label, text: p[1] === null ? props.timeoutText : (typeof p[1] === 'number' ? props.format(p[1]) : '—') })
    if (typeof p[1] === 'number') dots.push({ key: s.key, y: yOf(p[1]), tone: s.tone })
  }
  const long = span.value[1] - span.value[0] > 36 * 3600e3
  hover.value = { x: xOf(ref0[0]), rows, dots, time: long ? dayClock(ref0[0]) : clock(ref0[0], true) }
}
const tipLeft = computed(() => {
  if (!hover.value) return 0
  const tw = 150
  return hover.value.x + 12 + tw > w.value ? hover.value.x - tw - 12 : hover.value.x + 12
})
</script>

<style scoped>
.plate { margin: 0; border-top: 1px solid var(--ink-line); padding-top: 14px; }
.plate-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 18px; margin-bottom: 8px; }
.plate-title { font-family: var(--serif); font-size: 16px; letter-spacing: .04em; color: var(--ink); }
.legend { display: flex; flex-wrap: wrap; gap: 4px 16px; }
.lg { display: inline-flex; align-items: center; gap: 6px; font-family: var(--mono); font-size: 11px; color: var(--ink-2); }
.lg svg line { stroke: var(--ink); stroke-width: 1.4; }
.lg.accent svg line { stroke: var(--accent); }
.lg.muted svg line { stroke: var(--ink-3); }
.lg-val { color: var(--ink); min-width: 4.5em; }
.plate-body { position: relative; height: 196px; touch-action: pan-y; }
.chart { display: block; overflow: visible; }
.grid line { stroke: var(--rule); stroke-width: 1; stroke-dasharray: 1 4; }
.axis { stroke: var(--ink-line); stroke-width: 1; }
.ylabels text, .xlabels text { font-family: var(--mono); font-size: 10px; fill: var(--ink-3); font-variant-numeric: tabular-nums; }
.series { fill: none; stroke: var(--ink); stroke-width: 1.25; stroke-linejoin: round; stroke-linecap: round; }
.series.accent { stroke: var(--accent); stroke-width: 1.5; }
.series.muted { stroke: var(--ink-3); }
.timeout-tick { stroke: var(--accent); stroke-width: 1.5; }
.cursor { stroke: var(--ink-3); stroke-width: 1; stroke-dasharray: 2 3; }
.cursor-dot { fill: var(--paper); stroke: var(--ink); stroke-width: 1.2; }
.cursor-dot.accent { stroke: var(--accent); }
.nodata { position: absolute; inset: 0 0 24px 54px; display: grid; place-items: center; font-family: var(--serif); font-style: italic; color: var(--ink-3); font-size: 14px; }
.tip { position: absolute; top: 6px; width: 150px; padding: 8px 10px; background: var(--paper); border: 1px solid var(--ink-line); font-family: var(--mono); font-size: 11px; color: var(--ink-2); pointer-events: none; z-index: 2; }
.tip-time { color: var(--ink); margin-bottom: 4px; letter-spacing: .06em; }
.tip-row { display: flex; justify-content: space-between; gap: 8px; }
.tip-row .num { color: var(--ink); }
</style>
