<template>
  <header class="top">
    <Meander :size="8" class="band" />
    <div class="wrap"><div class="bar">
      <router-link to="/" class="runhead">{{ title }}</router-link>
      <router-link to="/" class="mark" aria-label="home">Ω</router-link>
      <div class="ctrl">
        <span class="ws" :class="wsState" :title="t.ws[wsState] || wsState">
          <i class="state-dot" :class="wsState === 'live' ? 'on' : 'off'"></i>
          <span class="ws-text">{{ t.ws[wsState] || wsState }}</span>
        </span>
        <button class="toggle" @click="toggleTheme" :aria-label="t.theme">
          <span :class="{ cur: !isDark }">{{ t.light }}</span><span class="slash">/</span><span :class="{ cur: isDark }">{{ t.dark }}</span>
        </button>
        <a class="admin" href="/admin#/admin">{{ t.admin }}</a>
      </div>
    </div></div>
  </header>
</template>
<script setup>
import { computed } from 'vue'
import Meander from './Meander.vue'
import { site, t, isDark, toggleTheme } from '../composables/site'
defineProps({ wsState: { type: String, default: 'idle' } })
const title = computed(() => site.config.site_title || document.title || '')
</script>
<style scoped>
.band { opacity: .35; }
.bar { display: flex; align-items: center; justify-content: space-between; gap: 16px; height: 56px; border-bottom: 1px solid var(--rule); }
.runhead { font-family: var(--display); font-size: 12px; letter-spacing: .26em; text-transform: uppercase; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.runhead:hover { color: var(--accent); }
.ctrl { display: flex; align-items: center; gap: 22px; font-family: var(--cjk); font-size: 12px; letter-spacing: .16em; color: var(--ink-2); white-space: nowrap; }
.ws { display: inline-flex; align-items: center; gap: 7px; }
.ws.live .ws-text { color: var(--accent); }
.toggle .slash { margin: 0 5px; color: var(--ink-3); }
.toggle span { color: var(--ink-3); transition: color .2s; }
.toggle span.cur { color: var(--ink); }
.admin:hover, .toggle:hover span:not(.slash) { color: var(--accent); }
.mark { display: none; font-family: var(--display); font-size: 18px; color: var(--accent); }
@media (max-width: 720px) {
  .runhead { display: none; }
  .mark { display: inline; }
  .ctrl { gap: 14px; }
  .ws-text { display: none; }
}
</style>
