<template>
  <svg ref="el" class="spark" :viewBox="`0 0 ${W} ${H}`" aria-hidden="true">
    <line :x1="0" :x2="W" :y1="H - 0.5" :y2="H - 0.5" class="base" />
    <path v-if="d" :d="d" class="line" />
    <line v-for="(m, i) in lossMarks" :key="i" :x1="m" :x2="m" :y1="H" :y2="H - 5" class="loss" />
    <circle v-if="last" :cx="last[0]" :cy="last[1]" r="1.8" class="dot" />
  </svg>
</template>
<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
// points: [{ts, v}] where v number|null (null = timeout → gap); loss: [{ts, v}]
const props = defineProps({ points: { type: Array, default: () => [] }, loss: { type: Array, default: () => [] } })
const H = 26
const el = ref(null)
const w = ref(120)
let ro = null
onMounted(() => {
  ro = new ResizeObserver(([e]) => { w.value = Math.max(40, Math.round(e.contentRect.width)) })
  ro.observe(el.value)
})
onBeforeUnmount(() => ro && ro.disconnect())
const W = computed(() => w.value)
const range = computed(() => {
  const ts = props.points.map(p => p.ts)
  const t0 = Math.min(...ts), t1 = Math.max(...ts)
  const vs = props.points.map(p => p.v).filter(v => typeof v === 'number')
  let lo = Math.min(...vs), hi = Math.max(...vs)
  if (!vs.length) { lo = 0; hi = 1 }
  const pad = Math.max(4, (hi - lo) * 0.25)
  return { t0, t1: t1 === t0 ? t0 + 1 : t1, lo: Math.max(0, lo - pad), hi: hi + pad }
})
const x = (ts) => ((ts - range.value.t0) / (range.value.t1 - range.value.t0)) * (W.value - 4) + 2
const y = (v) => H - 3 - ((v - range.value.lo) / (range.value.hi - range.value.lo)) * (H - 7)
const d = computed(() => {
  if (props.points.length < 2) return ''
  let out = '', pen = false
  for (const p of props.points) {
    if (typeof p.v !== 'number') { pen = false; continue }
    out += `${pen ? 'L' : 'M'}${x(p.ts).toFixed(1)} ${y(p.v).toFixed(1)}`
    pen = true
  }
  return out
})
const last = computed(() => {
  for (let i = props.points.length - 1; i >= 0; i--) {
    const p = props.points[i]
    if (typeof p.v === 'number') return [x(p.ts), y(p.v)]
  }
  return null
})
const lossMarks = computed(() => props.points.length < 2 ? [] : props.loss.filter(p => p.v === null || p.v > 0).map(p => x(p.ts)))
</script>
<style scoped>
.spark { width: 100%; height: 26px; display: block; overflow: visible; }
.base { stroke: var(--rule); stroke-width: 1; }
.line { fill: none; stroke: var(--ink); stroke-width: 1.1; stroke-linejoin: round; }
.loss { stroke: var(--accent); stroke-width: 1.4; }
.dot { fill: var(--accent); }
</style>
