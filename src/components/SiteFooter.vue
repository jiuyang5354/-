<template>
  <footer class="foot">
    <Meander :size="10" />
    <div class="wrap foot-row">
      <span class="foot-mark">Ω</span>
      <a class="powered" href="https://github.com/huilang-me/CF-Server-Monitor/" target="_blank" rel="noopener"
         :title="version ? 'CF-Server-Monitor ' + version : 'CF-Server-Monitor'">Powered by CF-Server-Monitor</a>
      <span class="sep">·</span>
      <span class="theme-name">Hellas</span>
      <span class="sep hide-sm">·</span>
      <span class="hide-sm note">{{ t.footer }}</span>
      <span class="spacer" />
      <a class="admin" href="/admin#/admin">{{ t.admin }}</a>
    </div>
  </footer>
</template>
<script setup>
import { computed } from 'vue'
import Meander from './Meander.vue'
import { site, t } from '../composables/site'
const version = computed(() => site.config.version || '')
</script>
<style scoped>
.foot { margin-top: 96px; padding-bottom: 36px; }
.foot-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 18px; font-family: var(--mono); font-size: 11px; letter-spacing: .08em; color: var(--ink-3); }
.foot-mark { font-family: var(--display); color: var(--accent); font-size: 14px; }
.powered { color: var(--ink-2); border-bottom: 1px solid var(--ink-line); }
.powered:hover { color: var(--accent); border-color: var(--accent); }
.theme-name { font-family: var(--display); letter-spacing: .2em; }
.note { font-family: var(--cjk); letter-spacing: .14em; }
.spacer { flex: 1; }
.admin { color: var(--ink-2); }
.admin:hover { color: var(--accent); }
@media (max-width: 720px) { .hide-sm { display: none; } }
</style>
