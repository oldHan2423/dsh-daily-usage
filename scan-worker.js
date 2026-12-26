// Worker: scans DSH session logs and folds per-day, per-origin, per-model token usage.
// Runs off the host event loop; returns only the aggregated summary to the host.
// Counts every billed model sample: assistant/message, assistant/attempt (the
// last stream usage chunk) and legacy assistant/chunk usage with the runtime's
// same-(turn,step) replacement rule and llm/retry-started slot reset, plus
// compaction/summary usage.
import { parentPort, workerData, Worker } from 'node:worker_threads'
import { readdirSync, readFileSync, statSync, writeFileSync, renameSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { availableParallelism } from 'node:os'
import { zstdDecompressSync } from 'node:zlib'
import { buildDays, countOrigins } from './aggregate.js'

const { sessionsRoot, cachePath, shard } = workerData
// Bumped on every change of the fold rules: older caches are recomputed.
const CACHE_VERSION = 3
// v0/v1 logs may be plain `.jsonl` (compression: none); v2+ logs are zstd frames.
const RE = /^session(?:\.v(\d+))?\.jsonl(?:\.zstd)?$/
const ZSTD_MAGIC = 0xFD2FB528
// A cold scan (thousands of logs) is spread over a few shard workers; an
// incremental scan of a handful of changed files stays on this thread.
// The three parallel* values are optional workerData overrides for tests.
const PARALLEL_MIN_FILES = Number.isInteger(workerData.parallelMinFiles) && workerData.parallelMinFiles > 0 ? workerData.parallelMinFiles : 8
const PARALLEL_MIN_BYTES = Number.isFinite(workerData.parallelMinBytes) && workerData.parallelMinBytes >= 0 ? workerData.parallelMinBytes : 8 * 1024 * 1024
const PARALLEL_MAX_WORKERS = 4
const SHARD_TIMEOUT_MS = 180000
const PROGRESS_EVERY = 200
const WALK_SHARE = 0.3 // the directory walk reports the first 30 % of the progress scale

function versionOf(name) {
  const m = /^session(?:\.v(\d+))?\.jsonl(?:\.zstd)?$/.exec(name)
  return m && m[1] !== undefined ? Number(m[1]) : 0
}

/** Higher generation wins; the compressed file wins a same-generation tie. */
function scoreOf(name) {
  return versionOf(name) * 2 + (name.endsWith('.zstd') ? 1 : 0)
}

function collectSessionFiles(root) {
  const groups = []
  const walk = (dir, depth) => {
    if (depth > 4) return
    let entries
    try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
    const files = entries.filter(e => e.isFile() && RE.test(e.name)).map(e => e.name)
    if (files.length > 0) groups.push({ dir, files })
    for (const e of entries) if (e.isDirectory()) walk(join(dir, e.name), depth + 1)
  }
  walk(root, 0)
  return groups
}

function localDate(ms) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function emptyBucket() {
  return { i: 0, o: 0, cr: 0, cw: 0, r: 0, models: {} }
}

function add(bucket, key, u) {
  bucket.i += u.i; bucket.o += u.o; bucket.cr += u.cr; bucket.cw += u.cw; bucket.r += 1
  let mm = bucket.models[key]
  if (mm === undefined) { mm = { i: 0, o: 0, cr: 0, cw: 0, r: 0 }; bucket.models[key] = mm }
  mm.i += u.i; mm.o += u.o; mm.cr += u.cr; mm.cw += u.cw; mm.r += 1
}

function subtract(bucket, key, u) {
  bucket.i -= u.i; bucket.o -= u.o; bucket.cr -= u.cr; bucket.cw -= u.cw; bucket.r -= 1
  const mm = bucket.models[key]
  if (mm !== undefined) { mm.i -= u.i; mm.o -= u.o; mm.cr -= u.cr; mm.cw -= u.cw; mm.r -= 1 }
}

/** Drop a day/model bucket that a replacement left empty, so it is not reported as a recorded day. */
function dropIfEmpty(bucket, key) {
  const mm = bucket.models[key]
  if (mm !== undefined && mm.r <= 0 && mm.i <= 0 && mm.o <= 0 && mm.cr <= 0 && mm.cw <= 0) delete bucket.models[key]
  return bucket.r <= 0 && bucket.i <= 0 && bucket.o <= 0 && bucket.cr <= 0 && bucket.cw <= 0
}

function num(v) { return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0 }

/**
 * Last usage record in an attempt stream. Current logs wrap it as
 * `{ type: 'chunk', chunk: { type: 'usage', usage } }`; older shapes used the
 * bare record. Both are accepted.
 */
function lastUsageChunk(stream) {
  if (!Array.isArray(stream)) return undefined
  for (let i = stream.length - 1; i >= 0; i--) {
    const rec = stream[i]
    if (!rec || typeof rec !== 'object') continue
    if (rec.type === 'usage' && rec.usage && typeof rec.usage === 'object') return rec.usage
    if (rec.type === 'chunk' && rec.chunk && typeof rec.chunk === 'object' && rec.chunk.type === 'usage' && rec.chunk.usage && typeof rec.chunk.usage === 'object') return rec.chunk.usage
  }
  return undefined
}

function sameBuckets(a, b) { return a.i === b.i && a.o === b.o && a.cr === b.cr && a.cw === b.cw }

/** Complete Zstandard frames in `buffer`; an incomplete final frame is ignored. */
function completeFrames(buffer) {
  const frames = []
  let offset = 0
  while (offset < buffer.length) {
    const start = offset
    if (buffer.length - offset < 4) break
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) return { frames, corrupt: true }
    offset += 4
    if (offset === buffer.length) break
    const descriptor = buffer.readUInt8(offset)
    offset += 1
    if ((descriptor & 0x18) !== 0) return { frames, corrupt: true }
    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 0x20) !== 0
    const checksum = (descriptor & 0x04) !== 0
    const dictionaryFlag = descriptor & 0x03
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag
    const remainingHeaderBytes = (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
    if (buffer.length - offset < remainingHeaderBytes) break
    offset += remainingHeaderBytes
    let torn = false
    for (;;) {
      if (buffer.length - offset < 3) { torn = true; break }
      const blockHeader = buffer.readUIntLE(offset, 3)
      offset += 3
      const lastBlock = (blockHeader & 1) !== 0
      const blockType = (blockHeader >>> 1) & 0x03
      const blockSize = blockHeader >>> 3
      if (blockType === 0x03) return { frames, corrupt: true }
      const payloadBytes = blockType === 0x01 ? 1 : blockSize
      if (buffer.length - offset < payloadBytes) { torn = true; break }
      offset += payloadBytes
      if (lastBlock) break
    }
    if (torn) break
    if (checksum) {
      if (buffer.length - offset < 4) break
      offset += 4
    }
    frames.push({ start, end: offset })
  }
  return { frames, corrupt: false }
}

/**
 * Plain UTF-8 for uncompressed session logs; zstd frames otherwise. Frames
 * are validated and decoded one by one: a torn final frame is dropped (the
 * earlier complete frames are kept), while a corrupt frame throws so the
 * caller keeps the previous cached fold. (Decompressing the whole buffer at
 * once silently kept only the prefix before a damaged frame's magic.)
 */
function decodeSessionText(buffer) {
  if (buffer.length < 4 || buffer.readUInt32LE(0) !== ZSTD_MAGIC) return buffer.toString('utf8')
  const { frames, corrupt } = completeFrames(buffer)
  if (corrupt) throw new Error('decode')
  const parts = []
  for (const f of frames) {
    try { parts.push(zstdDecompressSync(buffer.subarray(f.start, f.end)).toString('utf8')) } catch { throw new Error('decode') }
  }
  return parts.join('')
}

function parseFile(filePath) {
  let buffer
  try { buffer = readFileSync(filePath) } catch { return { error: 'read' } }
  let text
  try { text = decodeSessionText(buffer) } catch { return { error: 'decode' } }
  const lines = text.split('\n')
  // An unterminated final line is an incomplete write (its torn frame was
  // dropped); it is ignored rather than treated as damage.
  const endsWithNewline = text.endsWith('\n')
  let header = null
  const events = []
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li]
    if (line.length === 0) continue
    let o
    try { o = JSON.parse(line) } catch {
      // Tool output logged as text can legitimately hold U+FFFD (for example a
      // mojibake console capture) inside valid JSON. A complete line that fails
      // to parse and carries U+FFFD means a lightly damaged frame decoded to
      // garbage without throwing; treat the file as undecodable and keep the
      // old fold.
      const completeLine = li < lines.length - 1 || endsWithNewline
      if (completeLine && line.includes('\uFFFD')) return { error: 'decode' }
      continue
    }
    if (o && o.type === 'session' && header === null) { header = o; continue }
    events.push(o)
  }
  if (header === null) return { error: 'header' }
  // Seeded/fork sessions: events up to the cut were inherited and are counted
  // by the parent already. v2+ marks the cut with the last `session/end-seed`
  // carrying `inherited: true`; v0/v1 carry the inherited event count in
  // `header.seedLength` (the end-seed event itself sits at that seq).
  let cut = -1
  let seeded = false
  if (header.isSeeded === true) {
    seeded = true
    let marker = null
    for (const e of events) {
      if (e && e.type === 'session/end-seed' && e.data && e.data.inherited === true) marker = e
    }
    // A seeded session without a usable cut cannot be counted safely: report it
    // and retry instead of adding the inherited history again.
    if (marker === null || typeof marker.seq !== 'number' || !Number.isInteger(marker.seq) || marker.seq < 0) return { error: 'seed' }
    cut = marker.seq
  } else if (header.isSeeded === undefined && typeof header.seedLength === 'number' && header.seedLength > 0) {
    seeded = true
    cut = header.seedLength
  }
  const origin = header.origin === 'subagent' || (typeof header.delegationDepth === 'number' && header.delegationDepth > 0) ? 'subagent' : 'root'
  const days = {}
  const bucketFor = (day) => {
    let b = days[day]
    if (b === undefined) { b = emptyBucket(); days[day] = b }
    return b
  }
  let route = null
  let last = null // { turn, step, day, key, u } — the runtime's replacement slot
  const routeOf = (event) => {
    const src = event.data && event.data.message && event.data.message.source
    let provider = src && typeof src.provider === 'string' && src.provider !== '' ? src.provider : null
    let model = src && typeof src.model === 'string' && src.model !== '' ? src.model : null
    if (provider === null || model === null) {
      if (route !== null) {
        if (provider === null) provider = route.provider
        if (model === null) model = route.model
      }
    }
    if (provider === null) return null
    return { provider, model: model === null ? 'unknown' : model }
  }
  for (const e of events) {
    if (!e || typeof e !== 'object') continue
    if (seeded && typeof e.seq === 'number' && e.seq <= cut) continue
    if (e.type === 'request/header') {
      const c = e.data && e.data.header && e.data.header.config
      if (c && typeof c.provider === 'string' && c.provider !== '') route = { provider: c.provider, model: typeof c.model === 'string' && c.model !== '' ? c.model : 'unknown' }
      continue
    }
    if (e.type === 'request/context') {
      const c = e.data
      if (c && typeof c.provider === 'string' && c.provider !== '') route = { provider: c.provider, model: typeof c.model === 'string' && c.model !== '' ? c.model : 'unknown' }
      continue
    }
    if (e.type === 'llm/retry-started') {
      const turn = e.data && e.data.turn
      const step = e.data && e.data.step
      if (last !== null && last.turn === turn && last.step === step) last = null
      continue
    }
    if (e.type === 'compaction/summary') {
      const usage = e.data && e.data.usage
      if (usage === undefined || usage === null) continue
      const t = e.time
      if (typeof t !== 'number' || !Number.isFinite(t)) continue
      const provider = typeof e.data.provider === 'string' && e.data.provider !== '' ? e.data.provider : (route ? route.provider : 'unknown')
      const model = typeof e.data.model === 'string' && e.data.model !== '' ? e.data.model : (provider === (route && route.provider) && route ? route.model : 'unknown')
      const u = { i: num(usage.inputTokens), o: num(usage.outputTokens), cr: num(usage.cacheReadTokens), cw: num(usage.cacheWriteTokens) }
      if (u.i + u.o + u.cr + u.cw > 0) add(bucketFor(localDate(t)), provider + '|' + model, u)
      continue
    }
    // Usage-bearing records:
    //  - assistant/message: durable result (data.usage, else the stream's last usage)
    //  - assistant/attempt: one streamed attempt (v2+ logs)
    //  - assistant/chunk: the per-attempt usage chunk of legacy v0/v1 logs, which
    //    carry no assistant/attempt event; a final assistant/message replaces it
    if (e.type !== 'assistant/message' && e.type !== 'assistant/attempt' && e.type !== 'assistant/chunk') continue
    let usage
    if (e.type === 'assistant/message' && e.data && e.data.usage !== undefined && e.data.usage !== null) usage = e.data.usage
    else if (e.type === 'assistant/chunk') {
      const chunk = e.data && e.data.chunk
      if (chunk && typeof chunk === 'object' && chunk.type === 'usage') usage = chunk.usage
    } else usage = lastUsageChunk(e.data && e.data.stream)
    if (usage === undefined || usage === null || typeof usage !== 'object') continue
    const t = e.time
    if (typeof t !== 'number' || !Number.isFinite(t)) continue
    const r = routeOf(e)
    if (r === null) continue
    const key = r.provider + '|' + r.model
    const u = { i: num(usage.inputTokens), o: num(usage.outputTokens), cr: num(usage.cacheReadTokens), cw: num(usage.cacheWriteTokens) }
    const turn = e.data && e.data.turn
    const step = e.data && e.data.step
    const day = localDate(t)
    const replaceable = typeof turn === 'number' && typeof step === 'number'
    const sameSlot = replaceable && last !== null && last.turn === turn && last.step === step
    const zero = u.i === 0 && u.o === 0 && u.cr === 0 && u.cw === 0
    if (sameSlot) {
      // The runtime keeps only the latest record of one (turn, step) slot.
      if (!zero && last.day === day && last.key === key && sameBuckets(last.u, u)) continue
      const oldBucket = days[last.day]
      if (oldBucket !== undefined) {
        subtract(oldBucket, last.key, last.u)
        if (dropIfEmpty(oldBucket, last.key)) delete days[last.day]
      }
      last = null
    }
    // A zero-token sample (for example a failed attempt) adds no usage sample.
    if (zero) continue
    add(bucketFor(day), key, u)
    last = replaceable ? { turn, step, day, key, u } : null
  }
  return { origin, days }
}

/** The version-3 cache document, or null when it is missing, damaged or of another version. */
function loadCache() {
  try {
    const cache = JSON.parse(readFileSync(cachePath, 'utf8'))
    if (cache && cache.version === CACHE_VERSION && cache.files && typeof cache.files === 'object') return cache
  } catch { /* cold */ }
  return null
}

/** Parse a job on this thread: `{ origin, days }` or `{ error }`. */
function parseJob(job) {
  const r = parseFile(job.path)
  if (r.error !== undefined) return { error: r.error }
  return { mtimeMs: job.mtimeMs, size: job.size, origin: r.origin, days: r.days }
}

/** A shard worker: parse its share and report the folds (no cache access). */
function runShard(jobs) {
  const results = []
  for (const job of jobs) {
    const r = parseJob(job)
    if (r.error !== undefined) results.push({ path: job.path, error: r.error })
    else results.push({ path: job.path, fold: r })
  }
  parentPort.postMessage({ type: 'shard-done', results })
  process.exit(0)
}

/**
 * Parse a large job list on up to PARALLEL_MAX_WORKERS shard workers, balanced
 * by file size. Resolves with `{ results, workers }` where results maps
 * path -> fold/error; a job whose shard did not report a result (crash,
 * timeout) is parsed again by the caller on the main thread. `onShardDone`
 * receives the number of jobs of each finished shard.
 */
function parseInParallel(jobs, workerCount, onShardDone) {
  const buckets = Array.from({ length: workerCount }, () => ({ jobs: [], bytes: 0 }))
  for (const job of [...jobs].sort((a, b) => b.size - a.size)) {
    let smallest = 0
    for (let i = 1; i < buckets.length; i++) if (buckets[i].bytes < buckets[smallest].bytes) smallest = i
    buckets[smallest].jobs.push(job)
    buckets[smallest].bytes += job.size
  }
  const active = buckets.filter(b => b.jobs.length > 0)
  const parts = active.map(b => new Promise((resolve) => {
    const results = new Map()
    let settled = false
    let w
    let timer
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (typeof onShardDone === 'function') { try { onShardDone(b.jobs.length) } catch { /* progress is best effort */ } }
      resolve(results)
    }
    try { w = new Worker(new URL(import.meta.url), { workerData: { shard: b.jobs } }) } catch { finish(); return }
    // A shard that stalls (blocked I/O, runtime fault) must not hold the scan forever.
    timer = setTimeout(() => { try { w.terminate() } catch { /* already gone */ } finish() }, SHARD_TIMEOUT_MS)
    if (typeof timer.unref === 'function') timer.unref()
    w.on('message', (msg) => {
      if (msg && msg.type === 'shard-done' && Array.isArray(msg.results)) for (const r of msg.results) results.set(r.path, r)
    })
    w.on('error', () => { /* the caller parses whatever the shard did not report */ })
    // setImmediate lets a trailing message that was queued just before exit arrive.
    w.on('exit', () => setImmediate(finish))
  }))
  return Promise.all(parts).then(list => {
    const merged = new Map()
    for (const results of list) for (const [path, r] of results) merged.set(path, r)
    return { results: merged, workers: active.length }
  })
}

async function runScan() {
  const cache = loadCache()
  const old = cache === null ? {} : cache.files
  const files = {}
  const groups = collectSessionFiles(sessionsRoot)
  const total = groups.length
  const jobs = []
  const previous = new Map() // path -> previous fold, kept for the error fallback on this thread
  let reused = 0
  const walkShare = Math.round(total * WALK_SHARE)
  const report = (done) => parentPort.postMessage({ type: 'progress', done: Math.max(0, Math.min(total, done)), total })

  for (let index = 0; index < groups.length; index++) {
    const g = groups[index]
    const sorted = [...g.files].sort((a, b) => scoreOf(b) - scoreOf(a))
    const filePath = join(g.dir, sorted[0])
    if ((index + 1) % PROGRESS_EVERY === 0 && total > 0) report(Math.round(((index + 1) / total) * walkShare))
    let st
    try { st = statSync(filePath) } catch { continue }
    const cached = old[filePath]
    if (cached !== undefined && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
      files[filePath] = cached
      reused += 1
      continue
    }
    jobs.push({ path: filePath, mtimeMs: st.mtimeMs, size: st.size })
    if (cached !== undefined) previous.set(filePath, cached)
  }

  let shardResults = null
  let shardWorkers = 0
  if (jobs.length > 0) {
    let cores = 1
    try { cores = typeof availableParallelism === 'function' ? availableParallelism() : 1 } catch { /* keep 1 */ }
    // Tests may pin the shard count; otherwise use the cores left after the main thread.
    const forcedWorkers = Number.isInteger(workerData.parallelMaxWorkers) && workerData.parallelMaxWorkers > 0
    const workerCount = forcedWorkers ? workerData.parallelMaxWorkers : Math.min(PARALLEL_MAX_WORKERS, Math.max(1, cores - 1))
    const totalBytes = jobs.reduce((n, j) => n + j.size, 0)
    if (jobs.length >= PARALLEL_MIN_FILES && workerCount >= 2 && totalBytes >= PARALLEL_MIN_BYTES) {
      const share = (count) => report(walkShare + Math.round((total - walkShare) * Math.min(1, count / jobs.length)))
      let finishedJobs = 0
      const out = await parseInParallel(jobs, workerCount, (n) => { finishedJobs += n; share(finishedJobs) })
      shardResults = out.results
      shardWorkers = out.workers
    }
  }
  if (total > 0 && shardResults === null) report(walkShare)

  let parsed = 0
  const errors = []
  let handled = 0
  const span = total - walkShare
  for (const job of jobs) {
    let r
    const reported = shardResults === null ? undefined : shardResults.get(job.path)
    if (reported === undefined) r = parseJob(job)
    else if (reported.error !== undefined) r = { error: reported.error }
    else r = reported.fold
    handled += 1
    if ((handled % PROGRESS_EVERY === 0 || handled === jobs.length) && total > 0 && jobs.length > 0) {
      report(walkShare + Math.round(span * (handled / jobs.length)))
    }
    if (r.error !== undefined) {
      errors.push(job.path + ': ' + r.error)
      // Keep the previous fold of a session that is briefly unreadable (torn tail
      // while writing): dropping it would erase that session's whole history.
      const prev = previous.get(job.path)
      if (prev !== undefined) files[job.path] = prev
      continue
    }
    files[job.path] = r
    parsed += 1
  }

  // A removed/archived session file no longer contributes, even if nothing else changed.
  let removed = false
  const newKeys = Object.keys(files)
  if (cache !== null) {
    const oldKeys = Object.keys(old)
    if (oldKeys.length !== newKeys.length) removed = true
    else for (const k of oldKeys) if (!Object.hasOwn(files, k)) { removed = true; break }
  }

  const now = Date.now()
  // Reuse the cached document untouched when nothing was re-parsed, removed or added:
  // no rewrite of the full cache file on an idle minute.
  const changed = cache === null || parsed > 0 || removed
  const doc = changed ? { version: CACHE_VERSION, updatedAt: now, files } : cache
  if (changed) {
    let tmp = null
    try {
      tmp = cachePath + '.' + process.pid + '.' + Math.random().toString(36).slice(2) + '.tmp'
      writeFileSync(tmp, JSON.stringify(doc))
      renameSync(tmp, cachePath)
      tmp = null
    } catch (e) {
      if (tmp !== null) { try { unlinkSync(tmp) } catch { /* already gone */ } }
      parentPort.postMessage({ type: 'error', message: 'cache write: ' + (e && e.message) })
      process.exit(0)
    }
  }
  // The host only needs the aggregated summary; the per-file cache stays on disk.
  parentPort.postMessage({
    type: 'done',
    version: doc.version,
    updatedAt: doc.updatedAt,
    dataUpdatedAt: doc.updatedAt,
    scannedAt: now,
    changed,
    days: buildDays(doc),
    originCounts: countOrigins(doc.files),
    parsed,
    reused,
    errors,
    total,
    shards: shardWorkers,
  })
  process.exit(0)
}

if (Array.isArray(shard)) runShard(shard)
else await runScan()
