<template>
  <div class="shell">
    <div v-if="site.error" class="wrap fatal">
      <div class="label">ΣΦΑΛΜΑ · ERROR</div>
      <p>{{ site.error }}</p>
    </div>
    <div v-else-if="!site.ready" class="wrap boot">
      <span class="label-cjk">{{ t.loading }}</span>
    </div>
    <router-view v-else />
    <SiteFooter v-if="site.ready" />

    <div v-if="site.wsPaused" class="modal">
      <div class="modal-card">
        <div class="label">ΑΝΑΠΑΥΣΙΣ · PAUSE</div>
        <h3>{{ t.timeoutTitle }}</h3>
        <p>{{ t.timeoutBody(site.config.frontend_ws_timeout_minutes) }}</p>
        <div class="modal-actions">
          <button class="btn primary" @click="resume">{{ t.resume }}</button>
          <button class="btn" @click="site.wsPaused = false">{{ t.stay }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted } from 'vue'
import SiteFooter from './components/SiteFooter.vue'
import { site, t, loadSite } from './composables/site'

onMounted(() => { loadSite() })

function resume() {
  site.wsPaused = false
  for (const fn of site.resumeFns) fn()
}
</script>

<style scoped>
.shell { min-height: 100vh; }
.boot, .fatal { min-height: 60vh; display: grid; place-content: center; text-align: center; }
.fatal p { font-family: var(--serif); font-size: 18px; }
.modal { position: fixed; inset: 0; background: rgba(20, 16, 12, .35); display: grid; place-items: center; z-index: 40; padding: 20px; }
.modal-card { background: var(--paper); border: 1px solid var(--ink-line); padding: 28px 30px; max-width: 380px; }
.modal-card h3 { font-family: var(--cjk); font-weight: 500; font-size: 20px; margin: 8px 0 6px; }
.modal-card p { color: var(--ink-2); margin: 0 0 20px; font-size: 14px; }
.modal-actions { display: flex; gap: 10px; }
.btn { font-family: var(--mono); font-size: 12px; letter-spacing: .1em; padding: 8px 14px; border: 1px solid var(--ink-line); }
.btn.primary { background: var(--ink); color: var(--paper); border-color: var(--ink); }
</style>
