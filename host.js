/**
 * dsh-daily-usage (host half): per-day token usage aggregated from every DSH
 * session log (root and subagent sessions alike), served to the panel.
 *
 * The scan runs in a worker thread; a cached per-file fold makes later scans
 * incremental (only files whose size/mtime changed are re-read). No network,
 * no changes to other plugins: the data comes from $DSH_HOME/sessions.
 */
import { Worker } from 'node:worker_threads'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { mkdirSync, existsSync } from 'node:fs'

export const name = 'dsh-daily-usage'
export const inject = []

const API = '/dsh-daily-usage/api'
const SCAN_INTERVAL_MS = 60000

function paths() {
  const home = process.env.DSH_HOME && process.env.DSH_HOME.length > 0 ? process.env.DSH_HOME : join(homedir(), '.dsh')
  return {
    sessionsRoot: join(home, 'sessions'),
    cachePath: join(home, 'cache', 'dsh-daily-usage', 'usage-cache.json'),
  }
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

export function apply(ctx) {
  const { sessionsRoot, cachePath } = paths()
  try { mkdirSync(join(cachePath, '..'), { recursive: true }) } catch { /* reported by scan */ }
  const state = {
    status: 'idle', progress: { done: 0, total: 0 }, error: undefined,
    updatedAt: 0, dataUpdatedAt: 0, days: [], originCounts: { root: 0, subagent: 0 }, errors: [],
  }
  let worker = null

  function startScan() {
    if (worker !== null) return
    if (!existsSync(sessionsRoot)) { state.status = 'error'; state.error = 'sessions directory not found: ' + sessionsRoot; return }
    state.status = 'scanning'
    state.error = undefined
    state.progress = { done: 0, total: 0 }
    let w
    try {
      w = new Worker(new URL('./scan-worker.js', import.meta.url), { workerData: { sessionsRoot, cachePath } })
    } catch (e) {
      state.status = 'error'; state.error = String((e && e.message) || e); return
    }
    worker = w
    w.on('message', (msg) => {
      if (!msg || typeof msg !== 'object') return
      if (msg.type === 'progress') { state.progress = { done: msg.done, total: msg.total } }
      else if (msg.type === 'done') {
        // The worker already aggregated per-day totals; the host only keeps the summary.
        if (!Array.isArray(msg.days)) { state.status = 'error'; state.error = 'scan worker returned no summary'; return }
        state.days = msg.days
        state.updatedAt = msg.scannedAt ?? msg.updatedAt
        state.dataUpdatedAt = msg.dataUpdatedAt ?? msg.updatedAt
        state.progress = { done: msg.total, total: msg.total }
        state.error = undefined
        state.originCounts = msg.originCounts || { root: 0, subagent: 0 }
        state.errors = msg.errors || []
        state.status = 'ready'
      } else if (msg.type === 'error') {
        state.status = 'error'; state.error = msg.message
      }
    })
    w.on('error', (e) => { state.status = 'error'; state.error = String((e && e.message) || e) })
    w.on('exit', () => { if (worker === w) worker = null; if (state.status === 'scanning') state.status = 'error'; })
  }

  startScan()
  const timer = setInterval(startScan, SCAN_INTERVAL_MS)
  if (typeof timer.unref === 'function') timer.unref()

  ctx.effect(() => () => {
    clearInterval(timer)
    if (worker !== null) { try { worker.terminate() } catch { /* already gone */ } }
  }, 'dsh-daily-usage: scan lifecycle')

  ctx.inject(['webServer'], (webCtx) => {
    const route = webCtx.webServer.register({
      kind: 'exact',
      path: `${API}/summary`,
      // Default auth ('required'): the Host's own connection authentication
      // admits the same-origin desktop page and refuses unauthenticated callers.
      handler: (req, res) => {
        sendJson(res, 200, {
          status: state.status,
          progress: state.progress,
          error: state.error,
          updatedAt: state.updatedAt,
          dataUpdatedAt: state.dataUpdatedAt,
          days: state.days,
          originCounts: state.originCounts,
          decodeErrors: state.errors.length,
        })
      },
    })
    webCtx.effect(() => () => { try { route() } catch { /* released */ } }, 'dsh-daily-usage: route')
  })
}
