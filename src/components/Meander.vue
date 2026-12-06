<template>
  <svg class="meander" :class="{ accent }" :height="h" width="100%" aria-hidden="true">
    <defs>
      <pattern :id="pid" x="0" y="0" :width="uw" :height="h" patternUnits="userSpaceOnUse">
        <path :d="path" fill="none" stroke="currentColor" :stroke-width="weight" stroke-linecap="square" stroke-linejoin="miter" />
      </pattern>
    </defs>
    <rect x="0" y="0" width="100%" :height="h" :fill="`url(#${pid})`" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'
// Classic running key on a 5×4 lattice: every stroke one lattice step from its
// neighbour, spirals hanging from a continuous base rail.
const props = defineProps({ size: { type: Number, default: 16 }, accent: Boolean, weight: { type: Number, default: 1 } })
const pid = 'mq' + Math.random().toString(36).slice(2, 8)
const g = computed(() => props.size / 4)
const o = computed(() => props.weight / 2)
const h = computed(() => props.size + props.weight)
const uw = computed(() => 5 * g.value)
const path = computed(() => {
  const P = (x, y) => `${(x * g.value).toFixed(2)} ${(y * g.value + o.value).toFixed(2)}`
  return `M${P(-0.2, 4)} L${P(5.2, 4)} M${P(0, 4)} L${P(0, 0)} L${P(4, 0)} L${P(4, 3)} L${P(1, 3)} L${P(1, 1)} L${P(3, 1)} L${P(3, 2)} L${P(2, 2)}`
})
</script>

<style scoped>
.meander { display: block; color: var(--ink); opacity: .42; }
.meander.accent { color: var(--accent); opacity: .85; }
</style>
