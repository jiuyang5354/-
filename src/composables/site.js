import { reactive, computed, watch } from 'vue'
import { api, setTurnstileEnabled, redirectToLogin } from '../utils/http'
import { setupTurnstile, ensureTurnstile } from '../utils/turnstile'
import { STRINGS } from './strings'

export const site = reactive({
  ready: false,
  error: '',
  config: {},
  themePref: localStorage.getItem('hellas_theme') || '', // '' = follow site setting
  systemDark: window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)').matches : false,
  wsPaused: false,
  resumeFns: []
})

if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', (e) => { site.systemDark = e.matches })
}

export const lang = computed(() => {
  const l = String(site.config.default_language || 'auto')
  if (l === 'zh' || l === 'en') return l
  return /^zh/i.test(navigator.language || '') ? 'zh' : 'en'
})

export const t = computed(() => STRINGS[lang.value] || STRINGS.zh)

export const isDark = computed(() => {
  if (site.themePref === 'dark') return true
  if (site.themePref === 'light') return false
  const p = String(site.config.preferred_theme || 'auto')
  if (p === 'dark') return true
  if (p === 'light') return false
  return site.systemDark
})

watch(isDark, (d) => { document.documentElement.dataset.theme = d ? 'dark' : 'light' }, { immediate: true })
watch(lang, (l) => { document.documentElement.lang = l === 'zh' ? 'zh-CN' : 'en' }, { immediate: true })

export function toggleTheme() {
  site.themePref = isDark.value ? 'light' : 'dark'
  localStorage.setItem('hellas_theme', site.themePref)
}

export const probeName = (key) => {
  const c = site.config
  const map = {
    ct: c.custom_ct_name || (lang.value === 'zh' ? '电信' : 'CT'),
    cu: c.custom_cu_name || (lang.value === 'zh' ? '联通' : 'CU'),
    cm: c.custom_cm_name || (lang.value === 'zh' ? '移动' : 'CM'),
    bd: c.custom_bd_name || 'BGP',
    node_1: c.node_1_name || 'Node 1',
    node_2: c.node_2_name || 'Node 2',
    node_3: c.node_3_name || 'Node 3',
    node_4: c.node_4_name || 'Node 4'
  }
  return map[key] || key
}
export const PROBE_KEYS = ['ct', 'cu', 'cm', 'bd', 'node_1', 'node_2', 'node_3', 'node_4']

let loading = null
// /api/config is requested once per page lifetime (plus once more only when a
// Turnstile token has to be exchanged for the reusable credential).
export function loadSite() {
  if (loading) return loading
  loading = (async () => {
    try {
      let cfg = await api.config()
      site.config = cfg || {}
      if (cfg && cfg.turnstile_enabled === true) {
        setTurnstileEnabled(true)
        setupTurnstile(cfg.turnstile_site_key, async () => { site.config = await api.config() || site.config })
        await ensureTurnstile()
      }
      if (cfg && cfg.is_public !== true && cfg.authorization !== true) {
        localStorage.removeItem('jwt_token')
        if (!redirectToLogin()) site.error = t.value.needLogin
        return
      }
      site.ready = true
    } catch (e) {
      site.error = (e && e.message) || 'config failed'
    }
  })()
  return loading
}
