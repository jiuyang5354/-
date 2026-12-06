// One WebSocket per subscription. Exponential back-off reconnect, optional
// session timeout (frontend_ws_timeout_minutes), explicit close on hide.
import { wsUrlFor } from './config'

export class LiveSocket {
  constructor({ base, subscribe, ids = null, timeoutMinutes = 0, onBatch, onState, onTimeout }) {
    Object.assign(this, { base, subscribe, ids, timeoutMinutes, onBatch, onState, onTimeout })
    this.ws = null
    this.attempt = 0
    this.maxAttempts = 10
    this.retryTimer = null
    this.sessionTimer = null
    this.stopped = true
  }

  start() {
    this.stopped = false
    this.attempt = 0
    this._open()
  }

  _setState(s) { this.onState && this.onState(s) }

  _open() {
    clearTimeout(this.retryTimer)
    if (this.stopped) return
    let ws
    try {
      ws = new WebSocket(wsUrlFor(this.base, this.subscribe))
    } catch (e) {
      this._scheduleRetry()
      return
    }
    this.ws = ws
    this._setState('connecting')
    ws.onopen = () => {
      this.attempt = 0
      this._setState('live')
      if (this.subscribe === 'all' && this.ids) {
        ws.send(JSON.stringify({ type: 'subscribe', scope: 'all', ids: this.ids }))
      }
      if (this.timeoutMinutes > 0) {
        clearTimeout(this.sessionTimer)
        this.sessionTimer = setTimeout(() => {
          this.stop()
          this._setState('paused')
          this.onTimeout && this.onTimeout()
        }, this.timeoutMinutes * 60000)
      }
    }
    ws.onmessage = (ev) => {
      let msg
      try { msg = JSON.parse(ev.data) } catch (_) { return }
      if (msg && msg.type === 'batchUpdate' && Array.isArray(msg.updates)) this.onBatch(msg.updates)
    }
    ws.onclose = (ev) => {
      if (this.ws === ws) this.ws = null
      if (this.stopped) return
      if (ev.code === 1008) { this._setState('error'); return }
      this._scheduleRetry()
    }
    ws.onerror = () => {}
  }

  _scheduleRetry() {
    if (this.stopped) return
    if (this.attempt >= this.maxAttempts) { this._setState('error'); return }
    const delay = Math.min(30000, 1000 * Math.pow(2, this.attempt))
    this.attempt++
    this._setState('reconnecting')
    this.retryTimer = setTimeout(() => this._open(), delay)
  }

  stop() {
    this.stopped = true
    clearTimeout(this.retryTimer)
    clearTimeout(this.sessionTimer)
    if (this.ws) {
      const ws = this.ws
      this.ws = null
      try { ws.close(1000) } catch (_) {}
    }
    this._setState('idle')
  }
}

// Merge incremental samples: later samples override, absent keys keep old values.
export function mergeSamples(target, samples) {
  for (const s of samples || []) {
    const d = s && (s.data || s.payload || s.metrics)
    if (!d || typeof d !== 'object') continue
    for (const k in d) {
      if (d[k] !== undefined) target[k] = d[k]
    }
    if (!d.last_updated && s.ts) target.last_updated = s.ts
  }
  return target
}
