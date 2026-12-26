// Shared fixtures for the dsh-daily-usage scan tests.
// Session logs are synthesized in a temporary directory; nothing here reads the
// real DSH home, sessions, or cache.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { zstdCompressSync } from 'node:zlib'
import { buildDays } from '../aggregate.js'

export const WORKER_URL = new URL('../scan-worker.js', import.meta.url)
export const HOST_URL = new URL('../host.js', import.meta.url)
export const CLIENT_URL = new URL('../client.js', import.meta.url)

/** Local-noon timestamp for a fixed synthetic date (YYYY-MM-DD). */
export function localNoon(date) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day, 12, 0, 0, 0).getTime()
}

/** Token usage with the four billed buckets the worker folds. */
export function tokens(inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens) {
  return { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens }
}

/** One JSONL line for a session event. */
export function line(event) {
  return JSON.stringify(event) + '\n'
}

/** Compress text as one independent zstd frame. */
export function zstdFrame(text) {
  return zstdCompressSync(Buffer.from(text, 'utf8'))
}

/**
 * Write `<dir>/<filename>` from frames of JSONL events. A `.zstd` filename gets
 * one compressed frame per entry; any other filename gets plain UTF-8 JSONL
 * (the uncompressed v0/v1 `session.jsonl` layout).
 */
export function writeSessionFile(dir, filename, frames) {
  mkdirSync(dir, { recursive: true })
  const textOf = (events) => events.map((event) => {
    if (typeof event === 'string') return event.endsWith('\n') ? event : event + '\n'
    return line(event)
  }).join('')
  const filePath = join(dir, filename)
  const content = filename.endsWith('.zstd')
    ? Buffer.concat(frames.map((events) => zstdFrame(textOf(events))))
    : Buffer.from(frames.map(textOf).join(''), 'utf8')
  writeFileSync(filePath, content)
  return filePath
}

/**
 * Run scan-worker.js once with `{ sessionsRoot, cachePath }` (plus optional
 * workerData overrides such as the parallel thresholds) and resolve with its
 * `done` message after the worker exits. A worker `error` message rejects.
 * The worker's `done` message carries the summary only, so `result.doc` is
 * read back from the cache file for the per-file assertions, and
 * `result.rawDoneKeys` lists the keys the worker actually sent.
 */
export function runScan({ sessionsRoot, cachePath, ...extra }) {
  mkdirSync(dirname(cachePath), { recursive: true })
  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER_URL, { workerData: { sessionsRoot, cachePath, ...extra } })
    let result
    let failure
    worker.on('message', (msg) => {
      if (msg && (msg.type === 'done' || msg.type === 'error')) result = msg
    })
    worker.on('error', (error) => { failure = error })
    worker.on('exit', (code) => {
      if (failure !== undefined) reject(failure)
      else if (result === undefined) reject(new Error(`scan worker exited with code ${code} before reporting a result`))
      else if (result.type === 'error') {
        result.rawDoneKeys = Object.keys(result)
        resolve(result)
      } else {
        result.rawDoneKeys = Object.keys(result)
        if (result.doc === undefined) result.doc = JSON.parse(readFileSync(cachePath, 'utf8'))
        resolve(result)
      }
    })
  })
}

/** The `session` header line; overrides may set isSeeded, seedLength, origin, delegationDepth. */
export function sessionHeader(overrides = {}) {
  return { type: 'session', id: 'synthetic-session', ...overrides }
}

function messageOf(source) {
  // `source: null` omits the message route on purpose so the worker falls back
  // to the latest request/header or request/context route.
  return source === null ? {} : { source }
}

/** An assistant/message carrying durable usage. */
export function assistantMessage({ seq, time, turn = 1, step = 1, usage, source = { provider: 'provA', model: 'modelA' } }) {
  return {
    type: 'assistant/message', seq, time,
    data: { turn, step, usage, message: messageOf(source) },
  }
}

/**
 * An assistant/attempt whose stream holds a text chunk, a nested probe usage
 * chunk, and the real last usage chunk; only the last
 * `{ type: 'chunk', chunk: { type: 'usage', usage } }` record counts.
 */
export function assistantAttempt({ seq, time, turn, step, usage, source = { provider: 'provA', model: 'modelA' } }) {
  return {
    type: 'assistant/attempt', seq, time,
    data: {
      turn, step,
      message: messageOf(source),
      stream: [
        { type: 'chunk', time, chunk: { type: 'text', text: 'synthetic' } },
        { type: 'chunk', time, chunk: { type: 'usage', usage: tokens(9999, 9999, 9999, 9999) } },
        { type: 'chunk', time, chunk: { type: 'text', text: 'synthetic tail' } },
        { type: 'chunk', time, chunk: { type: 'usage', usage } },
      ],
    },
  }
}

/**
 * A legacy v0/v1 assistant/chunk event carrying a usage chunk. The model route
 * comes from the preceding request/header or request/context record.
 */
export function assistantChunkUsage({ seq, time, turn, step, usage }) {
  return {
    type: 'assistant/chunk', seq, time,
    data: { turn, step, chunk: { type: 'usage', usage } },
  }
}

/** A legacy assistant/chunk text record without usage; it is not a billed call. */
export function assistantChunkText({ seq, time, turn, step, text = 'synthetic' }) {
  return {
    type: 'assistant/chunk', seq, time,
    data: { turn, step, chunk: { type: 'text', text } },
  }
}

/** A retry marker for one (turn, step); the runtime closes that replacement slot. */
export function retryStarted({ seq, time, turn, step }) {
  return { type: 'llm/retry-started', seq, time, data: { turn, step } }
}

/** A request/header record whose config supplies the fallback route. */
export function requestHeader({ seq, time, provider, model }) {
  return { type: 'request/header', seq, time, data: { header: { config: { provider, model } } } }
}

/** One session/end-seed marker; `inherited: true` marks the inherited-segment cut. */
export function endSeed({ seq, time, inherited = false }) {
  return { type: 'session/end-seed', seq, time, data: inherited ? { inherited: true } : {} }
}

/** A compaction/summary call; `usage: null` still supplies `data.usage` as null. */
export function compactionSummary({ seq, time, provider, model, usage, turn, step }) {
  const data = {}
  if (provider !== undefined) data.provider = provider
  if (model !== undefined) data.model = model
  if (usage !== undefined) data.usage = usage
  if (turn !== undefined) data.turn = turn
  if (step !== undefined) data.step = step
  return { type: 'compaction/summary', seq, time, data }
}

/**
 * The real buildDays aggregate (aggregate.js), the same function the scan
 * worker uses to produce its `done.days` summary.
 */
export function loadBuildDays() {
  return buildDays
}
