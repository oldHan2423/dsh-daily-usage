// Repeatable tests for the dsh-daily-usage scan worker and its host/client shell.
// Every test builds synthetic session logs under its own mkdtemp directory and
// removes them on completion. Run with Node 24:
//   $env:ELECTRON_RUN_AS_NODE='1'; & '<DeepSeek Harness.exe>' --test test/scan.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import {
  assistantAttempt, assistantChunkText, assistantChunkUsage, assistantMessage, compactionSummary, endSeed, line, loadBuildDays, localNoon,
  requestHeader, retryStarted, runScan, sessionHeader, tokens, writeSessionFile, zstdFrame,
} from './helpers.mjs'

const DAY1 = '2026-03-05'
const DAY2 = '2026-03-06'
const DAY3 = '2026-03-07'

/** A fresh sessions root and cache path for one test, cleaned up afterwards. */
function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-daily-usage-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }))
  return {
    dir,
    sessionsRoot: join(dir, 'sessions'),
    cachePath: join(dir, 'cache', 'usage-cache.json'),
  }
}

function bucket(i, o, cr, cw, r, models) {
  return { i, o, cr, cw, r, models }
}

test('aggregates a root session per local date; totalTokens and reasoningTokens are not double-counted', async (t) => {
  const ws = workspace(t)
  const path = writeSessionFile(join(ws.sessionsRoot, 'alpha'), 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({
      seq: 1, time: localNoon(DAY1), turn: 1, step: 1,
      usage: { ...tokens(100, 20, 30, 40), reasoningTokens: 7, totalTokens: 999 },
    }),
    assistantMessage({
      seq: 2, time: localNoon(DAY1) + 60_000, turn: 1, step: 2,
      usage: { ...tokens(10, 5, 0, 0), reasoningTokens: 3, totalTokens: 15 },
    }),
    assistantMessage({
      seq: 3, time: localNoon(DAY2), turn: 2, step: 1,
      usage: { ...tokens(1, 2, 3, 4), reasoningTokens: 100, totalTokens: 10 },
    }),
  ]])

  const res = await runScan(ws)
  assert.equal(res.type, 'done')
  assert.equal(res.doc.version, 3)
  assert.equal(typeof res.doc.updatedAt, 'number')
  assert.equal(res.total, 1)
  assert.equal(res.parsed, 1)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])

  const file = res.doc.files[path]
  assert.ok(file, 'the parsed session is stored under its log path')
  const st = statSync(path)
  assert.equal(file.mtimeMs, st.mtimeMs)
  assert.equal(file.size, st.size)
  assert.equal(file.origin, 'root')
  assert.deepEqual(Object.keys(file.days).sort(), [DAY1, DAY2])

  // 100+10 input, 20+5 output, 30 cache read, 40 cache write, two calls.
  // output does not include the 7 and 3 reasoning tokens; totalTokens is ignored.
  assert.deepEqual(file.days[DAY1], bucket(110, 25, 30, 40, 2, {
    'provA|modelA': { i: 110, o: 25, cr: 30, cw: 40, r: 2 },
  }))
  assert.deepEqual(file.days[DAY2], bucket(1, 2, 3, 4, 1, {
    'provA|modelA': { i: 1, o: 2, cr: 3, cw: 4, r: 1 },
  }))
  assert.equal(file.days[DAY1].o, 25, 'reasoningTokens must not be added to output')
  assert.equal(file.days[DAY1].i + file.days[DAY1].o + file.days[DAY1].cr + file.days[DAY1].cw, 205,
    'only the four usage buckets form the token sum')
})

test('marks subagent sessions (origin or delegationDepth) and folds same-day root+sub tokens in host buildDays', async (t) => {
  const ws = workspace(t)
  const rootPath = writeSessionFile(join(ws.sessionsRoot, 'main'), 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({
      seq: 1, time: localNoon(DAY1), turn: 1, step: 1,
      source: { provider: 'prov-root', model: 'model-root' }, usage: tokens(100, 10, 20, 5),
    }),
  ]])
  const subOriginPath = writeSessionFile(join(ws.sessionsRoot, 'sub-origin'), 'session.jsonl.zstd', [[
    sessionHeader({ origin: 'subagent' }),
    assistantMessage({
      seq: 1, time: localNoon(DAY1), turn: 1, step: 1,
      source: { provider: 'prov-sub', model: 'model-sub' }, usage: tokens(50, 5, 0, 0),
    }),
  ]])
  const subDepthPath = writeSessionFile(join(ws.sessionsRoot, 'sub-depth'), 'session.jsonl.zstd', [[
    sessionHeader({ delegationDepth: 2 }),
    assistantMessage({
      seq: 1, time: localNoon(DAY1), turn: 1, step: 1,
      source: { provider: 'prov-deep', model: 'model-deep' }, usage: tokens(7, 3, 1, 2),
    }),
  ]])

  const res = await runScan(ws)
  assert.equal(res.total, 3)
  assert.equal(res.parsed, 3)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])

  const root = res.doc.files[rootPath]
  const sub = res.doc.files[subOriginPath]
  const deep = res.doc.files[subDepthPath]
  assert.equal(root.origin, 'root')
  assert.equal(sub.origin, 'subagent')
  assert.equal(deep.origin, 'subagent')

  // Model entries are keyed by provider|model.
  assert.deepEqual(root.days[DAY1], bucket(100, 10, 20, 5, 1, {
    'prov-root|model-root': { i: 100, o: 10, cr: 20, cw: 5, r: 1 },
  }))
  assert.deepEqual(sub.days[DAY1], bucket(50, 5, 0, 0, 1, {
    'prov-sub|model-sub': { i: 50, o: 5, cr: 0, cw: 0, r: 1 },
  }))
  assert.deepEqual(deep.days[DAY1], bucket(7, 3, 1, 2, 1, {
    'prov-deep|model-deep': { i: 7, o: 3, cr: 1, cw: 2, r: 1 },
  }))

  // The real host.js fold: all = root + subagent for the same day, and the
  // model list is sorted by total tokens (root 135, sub 55, deep 13).
  const days = loadBuildDays()(res.doc)
  assert.equal(days.length, 1)
  assert.equal(days[0].date, DAY1)
  assert.deepEqual(days[0].root, { i: 100, o: 10, cr: 20, cw: 5, r: 1, total: 135 })
  assert.deepEqual(days[0].sub, { i: 57, o: 8, cr: 1, cw: 2, r: 2, total: 68 })
  assert.deepEqual(days[0].all, { i: 157, o: 18, cr: 21, cw: 7, r: 3, total: 203 })
  assert.deepEqual(days[0].models.map(m => m.key), ['prov-root|model-root', 'prov-sub|model-sub', 'prov-deep|model-deep'])
})

test('seeded sessions count only seq > N owned events and error without an inherited marker', async (t) => {
  const ws = workspace(t)
  const seededPath = writeSessionFile(join(ws.sessionsRoot, 'seeded'), 'session.jsonl.zstd', [[
    sessionHeader({ isSeeded: true }),
    // First marker has no inherited:true, so it is not the inherited-segment cut.
    endSeed({ seq: 1, time: localNoon(DAY1) }),
    assistantMessage({ seq: 2, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(9999, 9999, 9999, 9999) }),
    // The last marker is inherited and carries seq N = 3: seq <= 3 is inherited.
    endSeed({ seq: 3, time: localNoon(DAY1), inherited: true }),
    assistantMessage({ seq: 4, time: localNoon(DAY1), turn: 2, step: 1, usage: tokens(10, 2, 1, 0) }),
    assistantMessage({ seq: 5, time: localNoon(DAY1), turn: 2, step: 2, usage: tokens(20, 4, 2, 1) }),
  ]])
  // A seeded session whose only session/end-seed lacks inherited:true has no marker.
  const noMarkerPath = writeSessionFile(join(ws.sessionsRoot, 'seeded-no-marker'), 'session.jsonl.zstd', [[
    sessionHeader({ isSeeded: true }),
    endSeed({ seq: 1, time: localNoon(DAY1) }),
    assistantMessage({ seq: 2, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(500, 500, 500, 500) }),
  ]])

  const res = await runScan(ws)
  assert.equal(res.total, 2)
  assert.equal(res.parsed, 1)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [`${noMarkerPath}: seed`])
  assert.equal(res.doc.files[noMarkerPath], undefined, 'a seeded session without a valid marker is not folded')

  const file = res.doc.files[seededPath]
  assert.ok(file)
  assert.equal(file.origin, 'root')
  // Only seq 4 and 5 are owned: the inherited seq 2 sample (9999) is skipped.
  assert.deepEqual(file.days, {
    [DAY1]: bucket(30, 6, 3, 1, 2, {
      'provA|modelA': { i: 30, o: 6, cr: 3, cw: 1, r: 2 },
    }),
  })
})

test('v0 seeded sessions skip seq <= header.seedLength; zero or absent seedLength skips nothing', async (t) => {
  const ws = workspace(t)
  const seededPath = writeSessionFile(join(ws.sessionsRoot, 'v0-seeded'), 'session.jsonl', [[
    sessionHeader({ seedLength: 2 }),
    // seq 0 and 1 are inherited (seq <= seedLength): their large usage is skipped.
    assistantMessage({ seq: 0, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(5000, 5000, 5000, 5000) }),
    assistantMessage({ seq: 1, time: localNoon(DAY1) + 1_000, turn: 2, step: 1, usage: tokens(4000, 4000, 4000, 4000) }),
    // The legacy end-seed marker sits at seq = seedLength and carries no inherited flag.
    endSeed({ seq: 2, time: localNoon(DAY1) + 2_000 }),
    // seq 3 and 4 are the owned samples after the cut.
    assistantMessage({ seq: 3, time: localNoon(DAY1) + 3_000, turn: 3, step: 1, usage: tokens(10, 2, 1, 0) }),
    assistantMessage({ seq: 4, time: localNoon(DAY1) + 4_000, turn: 3, step: 2, usage: tokens(20, 4, 2, 1) }),
  ]])
  // seedLength: 0 is not a positive inherited count, so seq 0 still counts.
  const zeroSeedPath = writeSessionFile(join(ws.sessionsRoot, 'v0-seed-zero'), 'session.jsonl', [[
    sessionHeader({ seedLength: 0 }),
    assistantMessage({ seq: 0, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(1, 1, 1, 1) }),
    assistantMessage({ seq: 1, time: localNoon(DAY1) + 1_000, turn: 2, step: 1, usage: tokens(2, 2, 2, 2) }),
  ]])
  // No seedLength at all: not a seeded log, seq 0 counts as well.
  const noSeedPath = writeSessionFile(join(ws.sessionsRoot, 'v0-no-seed'), 'session.jsonl', [[
    sessionHeader(),
    assistantMessage({ seq: 0, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(4, 4, 4, 4) }),
  ]])

  const res = await runScan(ws)
  assert.equal(res.total, 3)
  assert.equal(res.parsed, 3)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])

  const seeded = res.doc.files[seededPath]
  assert.equal(seeded.origin, 'root')
  // Only the owned seq 3 and 4 samples (after seedLength = 2) are folded.
  assert.deepEqual(seeded.days, {
    [DAY1]: bucket(30, 6, 3, 1, 2, {
      'provA|modelA': { i: 30, o: 6, cr: 3, cw: 1, r: 2 },
    }),
  })
  assert.deepEqual(res.doc.files[zeroSeedPath].days, {
    [DAY1]: bucket(3, 3, 3, 3, 2, {
      'provA|modelA': { i: 3, o: 3, cr: 3, cw: 3, r: 2 },
    }),
  })
  assert.deepEqual(res.doc.files[noSeedPath].days, {
    [DAY1]: bucket(4, 4, 4, 4, 1, {
      'provA|modelA': { i: 4, o: 4, cr: 4, cw: 4, r: 1 },
    }),
  })
})

test('seeded markers with an unusable seq report seed; isSeeded:false ignores seedLength', async (t) => {
  const ws = workspace(t)
  const base = localNoon(DAY1)
  const invalidSeeded = (name, markerSeq) => writeSessionFile(join(ws.sessionsRoot, name), 'session.jsonl.zstd', [[
    sessionHeader({ isSeeded: true }),
    { type: 'session/end-seed', seq: markerSeq, time: base, data: { inherited: true } },
    // Would be counted if an invalid marker silently degraded to cut = -1.
    assistantMessage({ seq: 4, time: base + 1_000, turn: 1, step: 1, usage: tokens(50, 5, 0, 0) }),
  ]])
  const missingPath = invalidSeeded('seed-missing-seq', undefined)
  const stringPath = invalidSeeded('seed-string-seq', '3')
  const negativePath = invalidSeeded('seed-negative-seq', -1)
  const nanPath = invalidSeeded('seed-nan-seq', Number.NaN) // JSON.stringify writes NaN as null
  // isSeeded:false is not the v0 seedLength form: both seq 0 and seq 1 count.
  const notSeededPath = writeSessionFile(join(ws.sessionsRoot, 'explicitly-not-seeded'), 'session.jsonl', [[
    sessionHeader({ isSeeded: false, seedLength: 2 }),
    assistantMessage({ seq: 0, time: base, turn: 1, step: 1, usage: tokens(1, 1, 1, 1) }),
    assistantMessage({ seq: 1, time: base + 1_000, turn: 2, step: 1, usage: tokens(2, 2, 2, 2) }),
  ]])

  const res = await runScan(ws)
  assert.equal(res.total, 5)
  assert.equal(res.parsed, 1)
  assert.equal(res.reused, 0)
  assert.deepEqual([...res.errors].sort(), [missingPath, stringPath, negativePath, nanPath].map(p => `${p}: seed`).sort())
  assert.deepEqual(Object.keys(res.doc.files), [notSeededPath])
  for (const p of [missingPath, stringPath, negativePath, nanPath]) {
    assert.equal(res.doc.files[p], undefined, 'a seeded session without a usable marker seq is not folded')
  }
  assert.deepEqual(res.doc.files[notSeededPath].days, {
    [DAY1]: bucket(3, 3, 3, 3, 2, {
      'provA|modelA': { i: 3, o: 3, cr: 3, cw: 3, r: 2 },
    }),
  })

  // A seeded session that was valid before loses its marker seq: the re-parse
  // reports seed and keeps the previous fold from the cache.
  const ws2 = workspace(t)
  const cachedDir = join(ws2.sessionsRoot, 'seed-cached')
  const cachedPath = writeSessionFile(cachedDir, 'session.jsonl.zstd', [[
    sessionHeader({ isSeeded: true, note: 'first-valid-marker' }),
    endSeed({ seq: 2, time: base, inherited: true }),
    assistantMessage({ seq: 3, time: base + 1_000, turn: 1, step: 1, usage: tokens(9, 2, 1, 0) }),
  ]])
  const first = await runScan(ws2)
  assert.equal(first.parsed, 1)
  assert.deepEqual(first.errors, [])
  const cached = first.doc.files[cachedPath]
  assert.ok(cached)
  writeSessionFile(cachedDir, 'session.jsonl.zstd', [[
    sessionHeader({ isSeeded: true, note: 'second-invalid-marker-with-a-longer-header-note' }),
    { type: 'session/end-seed', time: base, data: { inherited: true } },
    assistantMessage({ seq: 3, time: base + 1_000, turn: 1, step: 1, usage: tokens(9, 2, 1, 0) }),
  ]])
  // Move mtime away from the cached value so the changed file is definitely re-read.
  utimesSync(cachedPath, new Date(2000, 0, 1), new Date(2000, 0, 1))
  const second = await runScan(ws2)
  assert.equal(second.parsed, 0)
  assert.equal(second.reused, 0)
  assert.deepEqual(second.errors, [`${cachedPath}: seed`])
  assert.deepEqual(second.doc.files[cachedPath], cached, 'the previous fold survives an unusable seed marker')
})

test('assistant/attempt uses the last stream usage chunk, replaces by (turn, step) without stacking, and counts a retried slot twice', async (t) => {
  const ws = workspace(t)
  const base = localNoon(DAY1)
  const path = writeSessionFile(join(ws.sessionsRoot, 'attempts'), 'session.jsonl.zstd', [[
    sessionHeader(),
    requestHeader({ seq: 1, time: base, provider: 'provA', model: 'modelA' }),
    // turn 1, step 1: the attempt's last stream usage chunk counts; the message
    // repeats the same usage and replaces it in place (one copy, r = 1).
    assistantAttempt({ seq: 2, time: base + 1_000, turn: 1, step: 1, usage: tokens(100, 10, 20, 30), source: null }),
    assistantMessage({ seq: 3, time: base + 2_000, turn: 1, step: 1, usage: tokens(100, 10, 20, 30), source: null }),
    // Different (turn, step) pairs each count on their own.
    assistantAttempt({ seq: 4, time: base + 3_000, turn: 1, step: 2, usage: tokens(11, 2, 0, 0), source: null }),
    assistantMessage({ seq: 5, time: base + 4_000, turn: 2, step: 1, usage: tokens(3, 4, 5, 6), source: null }),
    // Retry of the same slot: attempt R1 -> retry-start clears the slot ->
    // attempt R2 -> matching message R2. R1 and R2 both count; the message
    // only replaces R2 and does not stack a third copy.
    assistantAttempt({ seq: 6, time: base + 5_000, turn: 5, step: 1, usage: tokens(7, 1, 0, 0), source: null }),
    retryStarted({ seq: 7, time: base + 6_000, turn: 5, step: 1 }),
    assistantAttempt({ seq: 8, time: base + 7_000, turn: 5, step: 1, usage: tokens(8, 2, 0, 0), source: null }),
    assistantMessage({ seq: 9, time: base + 8_000, turn: 5, step: 1, usage: tokens(8, 2, 0, 0), source: null }),
    // A retry for another (turn, step) does not clear this slot: the matching
    // message must still replace the attempt rather than count again.
    assistantAttempt({ seq: 10, time: base + 9_000, turn: 7, step: 1, usage: tokens(40, 4, 2, 1), source: null }),
    retryStarted({ seq: 11, time: base + 10_000, turn: 7, step: 2 }),
    assistantMessage({ seq: 12, time: base + 11_000, turn: 7, step: 1, usage: tokens(40, 4, 2, 1), source: null }),
  ]])

  const res = await runScan(ws)
  assert.equal(res.total, 1)
  assert.equal(res.parsed, 1)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])

  const file = res.doc.files[path]
  assert.equal(file.origin, 'root')
  // Samples kept: U1 (100,10,20,30), U2 (11,2,0,0), U3 (3,4,5,6),
  // R1 (7,1,0,0), R2 (8,2,0,0), R3 (40,4,2,1) -> 6 calls.
  assert.deepEqual(file.days, {
    [DAY1]: bucket(169, 23, 27, 37, 6, {
      'provA|modelA': { i: 169, o: 23, cr: 27, cw: 37, r: 6 },
    }),
  })
})

test('assistant/attempt still reads the legacy bare { type: "usage", usage } stream chunk', async (t) => {
  const ws = workspace(t)
  const base = localNoon(DAY1)
  const path = writeSessionFile(join(ws.sessionsRoot, 'legacy-attempt'), 'session.jsonl.zstd', [[
    sessionHeader(),
    requestHeader({ seq: 1, time: base, provider: 'provA', model: 'modelA' }),
    {
      type: 'assistant/attempt', seq: 2, time: base + 1_000,
      data: {
        turn: 1, step: 1,
        stream: [
          { type: 'text', text: 'legacy synthetic' },
          { type: 'usage', usage: tokens(9999, 9999, 9999, 9999) },
          { type: 'text', text: 'legacy synthetic tail' },
          { type: 'usage', usage: tokens(12, 3, 1, 0) },
        ],
      },
    },
  ]])

  const res = await runScan(ws)
  assert.equal(res.total, 1)
  assert.equal(res.parsed, 1)
  assert.deepEqual(res.errors, [])
  // The earlier bare usage record (the probe) is ignored; the last bare record counts.
  assert.deepEqual(res.doc.files[path].days, {
    [DAY1]: bucket(12, 3, 1, 0, 1, {
      'provA|modelA': { i: 12, o: 3, cr: 1, cw: 0, r: 1 },
    }),
  })
})

test('legacy assistant/chunk usage shares the replacement slot with assistant/message and ignores zero chunks', async (t) => {
  const ws = workspace(t)
  const base = localNoon(DAY1)
  const path = writeSessionFile(join(ws.sessionsRoot, 'legacy-chunk'), 'session.jsonl.zstd', [[
    sessionHeader(),
    requestHeader({ seq: 1, time: base, provider: 'provA', model: 'modelA' }),
    // (1,1): the chunk usage is the sample; the message repeats it exactly and
    // replaces it in place instead of stacking a second call.
    assistantChunkUsage({ seq: 2, time: base + 1_000, turn: 1, step: 1, usage: tokens(100, 10, 20, 30) }),
    assistantMessage({ seq: 3, time: base + 2_000, turn: 1, step: 1, usage: tokens(100, 10, 20, 30), source: null }),
    // (2,1): a chunk-only attempt with no final message still counts.
    assistantChunkUsage({ seq: 4, time: base + 3_000, turn: 2, step: 1, usage: tokens(11, 2, 0, 0) }),
    // (3,1): all-zero chunk, retry-started, then a non-zero chunk and its
    // matching message. The zero adds nothing and the final sample counts once.
    assistantChunkUsage({ seq: 5, time: base + 4_000, turn: 3, step: 1, usage: tokens(0, 0, 0, 0) }),
    retryStarted({ seq: 6, time: base + 5_000, turn: 3, step: 1 }),
    assistantChunkUsage({ seq: 7, time: base + 6_000, turn: 3, step: 1, usage: tokens(9, 4, 1, 2) }),
    assistantMessage({ seq: 8, time: base + 7_000, turn: 3, step: 1, usage: tokens(9, 4, 1, 2), source: null }),
  ]])

  const res = await runScan(ws)
  assert.equal(res.total, 1)
  assert.equal(res.parsed, 1)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])

  // Kept samples: (100,10,20,30) + (11,2,0,0) + (9,4,1,2) = 120,16,21,32 over 3 calls.
  assert.deepEqual(res.doc.files[path].days, {
    [DAY1]: bucket(120, 16, 21, 32, 3, {
      'provA|modelA': { i: 120, o: 16, cr: 21, cw: 32, r: 3 },
    }),
  })
})

test('text-only assistant/chunk records add nothing and do not clear the replacement slot', async (t) => {
  const ws = workspace(t)
  const base = localNoon(DAY1)
  const path = writeSessionFile(join(ws.sessionsRoot, 'text-chunk'), 'session.jsonl.zstd', [[
    sessionHeader(),
    requestHeader({ seq: 1, time: base, provider: 'provA', model: 'modelA' }),
    assistantAttempt({ seq: 2, time: base + 1_000, turn: 1, step: 1, usage: tokens(50, 5, 0, 0), source: null }),
    // Same slot, text only: no usage, so it neither adds a call nor clears the slot.
    assistantChunkText({ seq: 3, time: base + 2_000, turn: 1, step: 1 }),
    // A slot that only ever saw text chunks counts nothing either.
    assistantChunkText({ seq: 4, time: base + 3_000, turn: 2, step: 1 }),
  ]])
  const res = await runScan(ws)
  assert.equal(res.parsed, 1)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])
  assert.deepEqual(res.doc.files[path].days, {
    [DAY1]: bucket(50, 5, 0, 0, 1, {
      'provA|modelA': { i: 50, o: 5, cr: 0, cw: 0, r: 1 },
    }),
  })
})

test('assistant/chunk with no resolvable route is skipped; a later request/header supplies the route', async (t) => {
  const ws = workspace(t)
  const base = localNoon(DAY1)
  const path = writeSessionFile(join(ws.sessionsRoot, 'route-late'), 'session.jsonl.zstd', [[
    sessionHeader(),
    // No request/header and no message.source yet: routeOf returns null → not counted.
    assistantChunkUsage({ seq: 1, time: base + 1_000, turn: 1, step: 1, usage: tokens(99, 9, 0, 0) }),
    requestHeader({ seq: 2, time: base + 2_000, provider: 'prov-late', model: 'model-late' }),
    assistantChunkUsage({ seq: 3, time: base + 3_000, turn: 2, step: 1, usage: tokens(5, 6, 7, 8) }),
  ]])
  const res = await runScan(ws)
  assert.equal(res.parsed, 1)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])
  assert.deepEqual(res.doc.files[path].days, {
    [DAY1]: bucket(5, 6, 7, 8, 1, {
      'prov-late|model-late': { i: 5, o: 6, cr: 7, cw: 8, r: 1 },
    }),
  })
})

test('assistant/message with data.usage null falls back to the last nested usage chunk in data.stream', async (t) => {
  const ws = workspace(t)
  const base = localNoon(DAY1)
  const path = writeSessionFile(join(ws.sessionsRoot, 'null-usage-stream'), 'session.jsonl.zstd', [[
    sessionHeader(),
    requestHeader({ seq: 1, time: base, provider: 'provA', model: 'modelA' }),
    {
      type: 'assistant/message', seq: 2, time: base + 1_000,
      data: {
        turn: 1, step: 1,
        usage: null,
        message: {},
        stream: [
          { type: 'chunk', time: base + 1_000, chunk: { type: 'text', text: 'synthetic' } },
          // An earlier usage chunk is the probe; the settled sample is the last one.
          { type: 'chunk', time: base + 1_000, chunk: { type: 'usage', usage: tokens(10, 1, 0, 0) } },
          { type: 'chunk', time: base + 1_000, chunk: { type: 'usage', usage: tokens(100, 10, 20, 30) } },
          { type: 'chunk', time: base + 1_000, chunk: { type: 'text', text: 'synthetic tail' } },
        ],
      },
    },
  ]])
  const res = await runScan(ws)
  assert.equal(res.parsed, 1)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])
  assert.deepEqual(res.doc.files[path].days, {
    [DAY1]: bucket(100, 10, 20, 30, 1, {
      'provA|modelA': { i: 100, o: 10, cr: 20, cw: 30, r: 1 },
    }),
  })
})

test('a same-(turn, step) replacement across dates drops the emptied old day from doc.files and buildDays', async (t) => {
  // Stage A: DAY1 and DAY2 hold only the replaced slot, so neither day may
  // survive in the worker fold or in the host aggregate.
  const a = workspace(t)
  const onlyPath = writeSessionFile(join(a.sessionsRoot, 'replace-only'), 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(10, 1, 0, 0) }),
    assistantMessage({ seq: 2, time: localNoon(DAY2), turn: 1, step: 1, usage: tokens(30, 3, 0, 0) }),
    assistantMessage({ seq: 3, time: localNoon(DAY3), turn: 1, step: 1, usage: tokens(20, 2, 0, 0) }),
  ]])
  const resA = await runScan(a)
  assert.equal(resA.total, 1)
  assert.equal(resA.parsed, 1)
  assert.deepEqual(resA.errors, [])
  const only = resA.doc.files[onlyPath]
  assert.deepEqual(Object.keys(only.days), [DAY3], 'emptied old days are removed from the worker fold')
  assert.equal(only.days[DAY1], undefined)
  assert.equal(only.days[DAY2], undefined)
  assert.deepEqual(only.days[DAY3], bucket(20, 2, 0, 0, 1, {
    'provA|modelA': { i: 20, o: 2, cr: 0, cw: 0, r: 1 },
  }))
  const daysA = loadBuildDays()(resA.doc)
  assert.equal(daysA.length, 1, 'buildDays lists no emptied old day')
  assert.equal(daysA[0].date, DAY3)
  assert.deepEqual(daysA[0].all, { i: 20, o: 2, cr: 0, cw: 0, r: 1, total: 22 })
  assert.deepEqual(daysA[0].models, [{ key: 'provA|modelA', i: 20, o: 2, cr: 0, cw: 0, r: 1, total: 22 }])

  // Stage B: DAY1 also holds an independent summary, so the day stays while
  // only the replaced assistant model key disappears from its bucket.
  const b = workspace(t)
  const mixedPath = writeSessionFile(join(b.sessionsRoot, 'replace-with-summary'), 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(10, 1, 0, 0) }),
    compactionSummary({ seq: 2, time: localNoon(DAY1), provider: 'provB', model: 'modelB', usage: tokens(5, 5, 5, 5) }),
    assistantMessage({ seq: 3, time: localNoon(DAY2), turn: 1, step: 1, usage: tokens(30, 3, 0, 0) }),
  ]])
  const resB = await runScan(b)
  assert.equal(resB.total, 1)
  assert.equal(resB.parsed, 1)
  assert.deepEqual(resB.errors, [])
  const mixed = resB.doc.files[mixedPath]
  assert.deepEqual(Object.keys(mixed.days).sort(), [DAY1, DAY2])
  assert.deepEqual(mixed.days[DAY1], bucket(5, 5, 5, 5, 1, {
    'provB|modelB': { i: 5, o: 5, cr: 5, cw: 5, r: 1 },
  }))
  assert.deepEqual(mixed.days[DAY2], bucket(30, 3, 0, 0, 1, {
    'provA|modelA': { i: 30, o: 3, cr: 0, cw: 0, r: 1 },
  }))
  const daysB = loadBuildDays()(resB.doc)
  assert.deepEqual(daysB.map(d => d.date), [DAY2, DAY1])
  assert.deepEqual(daysB[0].all, { i: 30, o: 3, cr: 0, cw: 0, r: 1, total: 33 })
  assert.deepEqual(daysB[1].all, { i: 5, o: 5, cr: 5, cw: 5, r: 1, total: 20 })
  assert.deepEqual(daysB[1].models, [{ key: 'provB|modelB', i: 5, o: 5, cr: 5, cw: 5, r: 1, total: 20 }])

  // Stage C: a pre-fix cache document can still carry a zero-call bucket; the
  // host fold must not report such a day.
  const staleDoc = {
    version: 2, updatedAt: 0,
    files: {
      'stale.jsonl.zstd': {
        mtimeMs: 0, size: 0, origin: 'root',
        days: {
          [DAY1]: bucket(0, 0, 0, 0, 0, { 'provA|modelA': { i: 0, o: 0, cr: 0, cw: 0, r: 0 } }),
          [DAY2]: bucket(3, 0, 0, 0, 1, { 'provA|modelA': { i: 3, o: 0, cr: 0, cw: 0, r: 1 } }),
        },
      },
    },
  }
  const staleDays = loadBuildDays()(staleDoc)
  assert.deepEqual(staleDays.map(d => d.date), [DAY2], 'buildDays skips a bucket with r = 0')
})

test('all-zero usage adds no record and clears a same-slot non-zero record on a later day', async (t) => {
  const ws = workspace(t)
  // (1,1) has a non-zero attempt on DAY1, then an all-zero attempt for the same
  // slot on DAY2: the old record is subtracted (and its emptied day dropped),
  // and the zero attempt itself is not recorded on DAY2.
  const clearedPath = writeSessionFile(join(ws.sessionsRoot, 'zero-clears'), 'session.jsonl.zstd', [[
    sessionHeader(),
    requestHeader({ seq: 1, time: localNoon(DAY1), provider: 'provA', model: 'modelA' }),
    assistantAttempt({ seq: 2, time: localNoon(DAY1) + 1_000, turn: 1, step: 1, usage: tokens(10, 2, 3, 4), source: null }),
    assistantAttempt({ seq: 3, time: localNoon(DAY2) + 1_000, turn: 1, step: 1, usage: tokens(0, 0, 0, 0), source: null }),
  ]])
  // A standalone all-zero assistant/message and an all-zero compaction/summary
  // also produce no record.
  const zeroOnlyPath = writeSessionFile(join(ws.sessionsRoot, 'zero-only'), 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(0, 0, 0, 0) }),
    compactionSummary({ seq: 2, time: localNoon(DAY1), provider: 'provZ', model: 'modelZ', usage: tokens(0, 0, 0, 0), turn: 1, step: 1 }),
  ]])

  const res = await runScan(ws)
  assert.equal(res.total, 2)
  assert.equal(res.parsed, 2)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])

  const cleared = res.doc.files[clearedPath]
  assert.deepEqual(cleared.days, {}, 'the emptied DAY1 bucket is dropped and DAY2 adds no zero record')
  assert.equal(cleared.days[DAY1], undefined)
  assert.equal(cleared.days[DAY2], undefined)
  assert.deepEqual(res.doc.files[zeroOnlyPath].days, {}, 'all-zero message and summary usage is never recorded')
  assert.deepEqual(loadBuildDays()(res.doc), [], 'buildDays lists no day for all-zero-only sessions')
})

test('a zero attempt clears its slot and a later non-zero attempt for the same slot counts alone', async (t) => {
  const ws = workspace(t)
  const path = writeSessionFile(join(ws.sessionsRoot, 'zero-refill'), 'session.jsonl.zstd', [[
    sessionHeader(),
    requestHeader({ seq: 1, time: localNoon(DAY1), provider: 'provA', model: 'modelA' }),
    // DAY1: non-zero attempt for (1,1).
    assistantAttempt({ seq: 2, time: localNoon(DAY1) + 1_000, turn: 1, step: 1, usage: tokens(10, 2, 3, 4), source: null }),
    // DAY2: same slot, all-zero — clears the DAY1 record and is not recorded itself.
    assistantAttempt({ seq: 3, time: localNoon(DAY2) + 1_000, turn: 1, step: 1, usage: tokens(0, 0, 0, 0), source: null }),
    // DAY3: same slot again, non-zero — the slot is empty, so this is the only record.
    assistantAttempt({ seq: 4, time: localNoon(DAY3) + 1_000, turn: 1, step: 1, usage: tokens(20, 4, 6, 8), source: null }),
  ]])
  const res = await runScan(ws)
  assert.equal(res.total, 1)
  assert.equal(res.parsed, 1)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])
  const file = res.doc.files[path]
  assert.deepEqual(Object.keys(file.days), [DAY3])
  assert.equal(file.days[DAY1], undefined)
  assert.equal(file.days[DAY2], undefined)
  assert.deepEqual(file.days[DAY3], bucket(20, 4, 6, 8, 1, {
    'provA|modelA': { i: 20, o: 4, cr: 6, cw: 8, r: 1 },
  }))
  const days = loadBuildDays()(res.doc)
  assert.equal(days.length, 1)
  assert.equal(days[0].date, DAY3)
  assert.equal(days[0].all.r, 1)
  assert.equal(days[0].all.total, 38)
})

test('compaction/summary counts every summary usage under data.provider|data.model and skips inherited summaries', async (t) => {
  const ws = workspace(t)
  const rootPath = writeSessionFile(join(ws.sessionsRoot, 'compact-root'), 'session.jsonl.zstd', [[
    sessionHeader(),
    requestHeader({ seq: 1, time: localNoon(DAY1), provider: 'prov-route', model: 'model-route' }),
    // Two summaries share turn/step and even provider/model: no turn/step
    // dedupe applies, so both count as separate calls.
    compactionSummary({ seq: 2, time: localNoon(DAY1), provider: 'prov-sum', model: 'model-sum', usage: tokens(1000, 100, 10, 1), turn: 1, step: 1 }),
    compactionSummary({ seq: 3, time: localNoon(DAY1), provider: 'prov-sum', model: 'model-sum', usage: tokens(200, 20, 2, 2), turn: 1, step: 1 }),
    // data.usage absent: not a billed call.
    compactionSummary({ seq: 4, time: localNoon(DAY1), provider: 'prov-sum', model: 'model-sum', turn: 1, step: 1 }),
    // A summary must not occupy the replacement slot of the assistant call.
    assistantMessage({ seq: 5, time: localNoon(DAY1), turn: 1, step: 1, source: null, usage: tokens(1, 2, 3, 4) }),
  ]])
  const seededPath = writeSessionFile(join(ws.sessionsRoot, 'compact-seeded'), 'session.jsonl.zstd', [[
    sessionHeader({ isSeeded: true }),
    endSeed({ seq: 1, time: localNoon(DAY1) }),
    compactionSummary({ seq: 2, time: localNoon(DAY1), provider: 'prov-sum', model: 'model-sum', usage: tokens(9999, 9999, 9999, 9999) }),
    endSeed({ seq: 3, time: localNoon(DAY1), inherited: true }),
    compactionSummary({ seq: 4, time: localNoon(DAY1), provider: 'prov-sum', model: 'model-sum', usage: tokens(5, 6, 7, 8) }),
  ]])

  const res = await runScan(ws)
  assert.equal(res.total, 2)
  assert.equal(res.parsed, 2)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])

  const root = res.doc.files[rootPath]
  // Summaries: (1000+200, 100+20, 10+2, 1+2) under prov-sum|model-sum; the
  // assistant message falls back to the request/header route and sits under
  // prov-route|model-route. The summary without data.usage contributes nothing.
  assert.deepEqual(root.days, {
    [DAY1]: bucket(1201, 122, 15, 7, 3, {
      'prov-sum|model-sum': { i: 1200, o: 120, cr: 12, cw: 3, r: 2 },
      'prov-route|model-route': { i: 1, o: 2, cr: 3, cw: 4, r: 1 },
    }),
  })

  // The inherited summary (seq 2 <= N = 3) is skipped; the owned seq 4 counts.
  const seeded = res.doc.files[seededPath]
  assert.deepEqual(seeded.days, {
    [DAY1]: bucket(5, 6, 7, 8, 1, {
      'prov-sum|model-sum': { i: 5, o: 6, cr: 7, cw: 8, r: 1 },
    }),
  })
})

test('a session directory reads only its highest generation file (v4 over v3 and v0)', async (t) => {
  const ws = workspace(t)
  const dir = join(ws.sessionsRoot, 'multi-gen')
  const v0Path = writeSessionFile(dir, 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), usage: tokens(1000, 1000, 1000, 1000) }),
  ]])
  const v3Path = writeSessionFile(dir, 'session.v3.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), usage: tokens(300, 300, 300, 300) }),
  ]])
  const v4Path = writeSessionFile(dir, 'session.v4.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY2), usage: tokens(5, 6, 7, 8) }),
  ]])

  const res = await runScan(ws)
  assert.equal(res.total, 1, 'the three generations form one session group')
  assert.equal(res.parsed, 1, 'only the highest generation is parsed')
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])
  assert.deepEqual(Object.keys(res.doc.files), [v4Path])
  assert.equal(res.doc.files[v0Path], undefined)
  assert.equal(res.doc.files[v3Path], undefined)
  // Only the v4 sample appears, on its own day; v0 and v3 are not double-counted.
  assert.deepEqual(res.doc.files[v4Path].days, {
    [DAY2]: bucket(5, 6, 7, 8, 1, {
      'provA|modelA': { i: 5, o: 6, cr: 7, cw: 8, r: 1 },
    }),
  })
})

test('plain UTF-8 session.jsonl logs are scanned and higher vN.jsonl generations win', async (t) => {
  const ws = workspace(t)
  const dir = join(ws.sessionsRoot, 'plain')
  const v0Path = writeSessionFile(dir, 'session.jsonl', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(40, 4, 3, 2) }),
  ]])
  // The file is real plain text, not a zstd frame carrying a .jsonl name.
  assert.equal(readFileSync(v0Path).subarray(0, 1).toString('utf8'), '{')

  const first = await runScan(ws)
  assert.equal(first.total, 1)
  assert.equal(first.parsed, 1)
  assert.equal(first.reused, 0)
  assert.deepEqual(first.errors, [])
  assert.deepEqual(Object.keys(first.doc.files), [v0Path])
  assert.deepEqual(first.doc.files[v0Path].days, {
    [DAY1]: bucket(40, 4, 3, 2, 1, {
      'provA|modelA': { i: 40, o: 4, cr: 3, cw: 2, r: 1 },
    }),
  })

  // A newer uncompressed generation (session.v3.jsonl) wins over the v0 file,
  // which also proves versionOf reads the `.vN.jsonl` suffix without `.zstd`.
  const v3Path = writeSessionFile(dir, 'session.v3.jsonl', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY3), turn: 1, step: 1, usage: tokens(30, 3, 0, 0) }),
  ]])
  const second = await runScan(ws)
  assert.equal(second.total, 1)
  assert.equal(second.parsed, 1)
  assert.equal(second.reused, 0)
  assert.deepEqual(second.errors, [])
  assert.deepEqual(Object.keys(second.doc.files), [v3Path])
  assert.equal(second.doc.files[v0Path], undefined)
  assert.deepEqual(second.doc.files[v3Path].days, {
    [DAY3]: bucket(30, 3, 0, 0, 1, {
      'provA|modelA': { i: 30, o: 3, cr: 0, cw: 0, r: 1 },
    }),
  })

  // The compressed v4 generation wins over both plain-text files.
  const v4Path = writeSessionFile(dir, 'session.v4.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY2), turn: 1, step: 1, usage: tokens(5, 6, 7, 8) }),
  ]])
  const third = await runScan(ws)
  assert.equal(third.total, 1)
  assert.equal(third.parsed, 1, 'only the selected v4 file is parsed')
  assert.equal(third.reused, 0)
  assert.deepEqual(third.errors, [])
  assert.deepEqual(Object.keys(third.doc.files), [v4Path])
  assert.equal(third.doc.files[v0Path], undefined)
  assert.equal(third.doc.files[v3Path], undefined)
  assert.deepEqual(third.doc.files[v4Path].days, {
    [DAY2]: bucket(5, 6, 7, 8, 1, {
      'provA|modelA': { i: 5, o: 6, cr: 7, cw: 8, r: 1 },
    }),
  })
})

test('a plain session.jsonl and a compressed session.jsonl.zstd of the same generation prefer .zstd', async (t) => {
  const ws = workspace(t)
  const dir = join(ws.sessionsRoot, 'same-gen')
  const plainPath = writeSessionFile(dir, 'session.jsonl', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), usage: tokens(1000, 1000, 1000, 1000) }),
  ]])
  const zstdPath = writeSessionFile(dir, 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY2), usage: tokens(7, 3, 1, 2) }),
  ]])

  const res = await runScan(ws)
  assert.equal(res.total, 1)
  assert.equal(res.parsed, 1)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])
  assert.deepEqual(Object.keys(res.doc.files), [zstdPath], 'the compressed sibling wins the same-generation tie')
  assert.equal(res.doc.files[plainPath], undefined)
  assert.deepEqual(res.doc.files[zstdPath].days, {
    [DAY2]: bucket(7, 3, 1, 2, 1, {
      'provA|modelA': { i: 7, o: 3, cr: 1, cw: 2, r: 1 },
    }),
  })
})

test('a torn final zstd frame keeps every event from the complete frames before it', async (t) => {
  const ws = workspace(t)
  const dir = join(ws.sessionsRoot, 'torn')
  mkdirSync(dir, { recursive: true })
  const path = join(dir, 'session.jsonl.zstd')
  const header = sessionHeader()
  // Distinct turns keep the three samples in separate replacement slots.
  const m1 = assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(1, 10, 100, 1000) })
  const m2 = assistantMessage({ seq: 2, time: localNoon(DAY2), turn: 2, step: 1, usage: tokens(2, 20, 200, 2000) })
  const m3 = assistantMessage({ seq: 3, time: localNoon(DAY3), turn: 3, step: 1, usage: tokens(3, 30, 300, 3000) })
  const f1 = zstdFrame(line(header) + line(m1))
  const f2 = zstdFrame(line(m2))
  const f3 = zstdFrame(line(m3))

  // Sanity: the complete multi-frame file yields all three events.
  writeFileSync(path, Buffer.concat([f1, f2, f3]))
  const whole = await runScan(ws)
  assert.equal(whole.total, 1)
  assert.equal(whole.parsed, 1)
  assert.equal(whole.reused, 0)
  assert.deepEqual(whole.errors, [])
  assert.deepEqual(whole.doc.files[path].days, {
    [DAY1]: bucket(1, 10, 100, 1000, 1, { 'provA|modelA': { i: 1, o: 10, cr: 100, cw: 1000, r: 1 } }),
    [DAY2]: bucket(2, 20, 200, 2000, 1, { 'provA|modelA': { i: 2, o: 20, cr: 200, cw: 2000, r: 1 } }),
    [DAY3]: bucket(3, 30, 300, 3000, 1, { 'provA|modelA': { i: 3, o: 30, cr: 300, cw: 3000, r: 1 } }),
  })

  // Cut the last frame in half; earlier frames stay complete and decodable.
  const tornFrame = f3.subarray(0, Math.floor(f3.length / 2))
  assert.ok(tornFrame.length > 0 && tornFrame.length < f3.length)
  const torn = Buffer.concat([f1, f2, tornFrame])
  writeFileSync(path, torn)

  const res = await runScan(ws)
  assert.equal(res.total, 1)
  assert.equal(res.parsed, 1, 'the truncated file re-parses from its complete frames')
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [], 'a torn final frame is dropped, not reported as a failed session')

  const file = res.doc.files[path]
  assert.equal(file.size, torn.length)
  assert.deepEqual(Object.keys(file.days).sort(), [DAY1, DAY2])
  assert.deepEqual(file.days[DAY1], bucket(1, 10, 100, 1000, 1, {
    'provA|modelA': { i: 1, o: 10, cr: 100, cw: 1000, r: 1 },
  }))
  assert.deepEqual(file.days[DAY2], bucket(2, 20, 200, 2000, 1, {
    'provA|modelA': { i: 2, o: 20, cr: 200, cw: 2000, r: 1 },
  }))
  assert.equal(file.days[DAY3], undefined, 'the torn final frame is not decoded')
})

test('a corrupt frame reports decode and keeps the previous cached fold for structural and payload damage', async (t) => {
  const ws = workspace(t)
  const header = sessionHeader()
  const frames = () => {
    const m1 = assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(1, 10, 100, 1000) })
    const m2 = assistantMessage({ seq: 2, time: localNoon(DAY2), turn: 2, step: 1, usage: tokens(2, 20, 200, 2000) })
    const m3 = assistantMessage({ seq: 3, time: localNoon(DAY3), turn: 3, step: 1, usage: tokens(3, 30, 300, 3000) })
    return {
      f1: zstdFrame(line(header) + line(m1)),
      f2: zstdFrame(line(m2)),
      f3: zstdFrame(line(m3)),
    }
  }
  const writeFrames = (name) => {
    const dir = join(ws.sessionsRoot, name)
    mkdirSync(dir, { recursive: true })
    const path = join(dir, 'session.jsonl.zstd')
    const { f1, f2, f3 } = frames()
    const full = Buffer.concat([f1, f2, f3])
    writeFileSync(path, full)
    return { path, f1, f2, full }
  }
  const structural = writeFrames('corrupt-structural')
  const payloadDamaged = writeFrames('corrupt-payload')

  const first = await runScan(ws)
  assert.equal(first.total, 2)
  assert.equal(first.parsed, 2)
  assert.equal(first.reused, 0)
  assert.deepEqual(first.errors, [])
  const oldStructural = first.doc.files[structural.path]
  const oldPayload = first.doc.files[payloadDamaged.path]
  assert.ok(oldStructural)
  assert.ok(oldPayload)
  assert.deepEqual(Object.keys(oldStructural.days).sort(), [DAY1, DAY2, DAY3])
  assert.deepEqual(Object.keys(oldPayload.days).sort(), [DAY1, DAY2, DAY3])

  // (1) Structural damage: set the reserved bits of the middle frame's descriptor.
  // Overall decompression rejects it and the frame scanner flags corrupt:true.
  const badDescriptor = Buffer.from(structural.full)
  badDescriptor[structural.f1.length + 4] |= 0x18
  // (2) Payload damage: flip the last byte of the middle frame's compressed data.
  // Its frame/block headers still parse, but that complete frame fails to inflate.
  const badPayload = Buffer.from(payloadDamaged.full)
  badPayload[payloadDamaged.f1.length + payloadDamaged.f2.length - 1] ^= 0xff
  // Append one byte so both files change size and cannot be served from the cache.
  writeFileSync(structural.path, Buffer.concat([badDescriptor, Buffer.from([0])]))
  writeFileSync(payloadDamaged.path, Buffer.concat([badPayload, Buffer.from([0])]))

  const second = await runScan(ws)
  assert.equal(second.total, 2)
  assert.equal(second.parsed, 0)
  assert.equal(second.reused, 0)
  assert.deepEqual([...second.errors].sort(), [`${structural.path}: decode`, `${payloadDamaged.path}: decode`].sort())
  assert.deepEqual(Object.keys(second.doc.files).sort(), [structural.path, payloadDamaged.path].sort())
  assert.deepEqual(second.doc.files[structural.path], oldStructural, 'structural damage keeps the old fold')
  assert.deepEqual(second.doc.files[payloadDamaged.path], oldPayload, 'payload damage keeps the old fold')
  assert.deepEqual(JSON.parse(readFileSync(ws.cachePath, 'utf8')).files, second.doc.files,
    'the carried-over folds are written back to the cache document')
})

test('a corrupted middle-frame magic reports decode and keeps the previous cached fold', async (t) => {
  const ws = workspace(t)
  const header = sessionHeader()
  const m1 = assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(1, 10, 100, 1000) })
  const m2 = assistantMessage({ seq: 2, time: localNoon(DAY2), turn: 2, step: 1, usage: tokens(2, 20, 200, 2000) })
  const m3 = assistantMessage({ seq: 3, time: localNoon(DAY3), turn: 3, step: 1, usage: tokens(3, 30, 300, 3000) })
  const f1 = zstdFrame(line(header) + line(m1))
  const f2 = zstdFrame(line(m2))
  const f3 = zstdFrame(line(m3))
  const dir = join(ws.sessionsRoot, 'corrupt-magic')
  mkdirSync(dir, { recursive: true })
  const path = join(dir, 'session.jsonl.zstd')
  writeFileSync(path, Buffer.concat([f1, f2, f3]))

  const first = await runScan(ws)
  assert.equal(first.total, 1)
  assert.equal(first.parsed, 1)
  assert.deepEqual(first.errors, [])
  const cached = first.doc.files[path]
  assert.ok(cached)
  assert.deepEqual(Object.keys(cached.days).sort(), [DAY1, DAY2, DAY3])

  // Flip the first byte of the middle frame's zstd magic. Decompressing the whole
  // buffer at once used to stop here and silently return only frame 1.
  const damaged = Buffer.from(Buffer.concat([f1, f2, f3]))
  damaged[f1.length] ^= 0xff
  // Append one byte so the size changes and the cache entry cannot be reused.
  writeFileSync(path, Buffer.concat([damaged, Buffer.from([0])]))

  const second = await runScan(ws)
  assert.equal(second.total, 1)
  assert.equal(second.parsed, 0)
  assert.equal(second.reused, 0)
  assert.deepEqual(second.errors, [`${path}: decode`])
  assert.deepEqual(second.doc.files[path], cached, 'the previous fold survives a damaged middle-frame magic')
  assert.deepEqual(JSON.parse(readFileSync(ws.cachePath, 'utf8')).files[path], cached)
})

test('a flipped last byte of a small middle frame reports decode and keeps the previous fold', async (t) => {
  const ws = workspace(t)
  const header = sessionHeader()
  const m1 = assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(1, 10, 100, 1000) })
  const m3 = assistantMessage({ seq: 3, time: localNoon(DAY3), turn: 3, step: 1, usage: tokens(3, 30, 300, 3000) })
  const f1 = zstdFrame(line(header) + line(m1))
  // A small synthetic text frame: flipping its last byte used to make whole-buffer
  // decompression return "two\uFFFD" instead of throwing. The frame-by-frame decoder
  // must reject it as a corrupt frame too, not parse the damaged text.
  const f2 = zstdFrame('two\n')
  const f3 = zstdFrame(line(m3))
  const dir = join(ws.sessionsRoot, 'corrupt-lastbyte')
  mkdirSync(dir, { recursive: true })
  const path = join(dir, 'session.jsonl.zstd')
  writeFileSync(path, Buffer.concat([f1, f2, f3]))

  const first = await runScan(ws)
  assert.equal(first.total, 1)
  assert.equal(first.parsed, 1)
  assert.deepEqual(first.errors, [])
  const cached = first.doc.files[path]
  assert.ok(cached)
  assert.deepEqual(Object.keys(cached.days).sort(), [DAY1, DAY3])

  const damaged = Buffer.from(Buffer.concat([f1, f2, f3]))
  damaged[f1.length + f2.length - 1] ^= 0xff
  // Append one byte so the size changes and the cache entry cannot be reused.
  writeFileSync(path, Buffer.concat([damaged, Buffer.from([0])]))

  const second = await runScan(ws)
  assert.equal(second.total, 1)
  assert.equal(second.reused, 0)
  assert.deepEqual(second.errors, [`${path}: decode`],
    'a frame that inflates to damaged text (U+FFFD) must be rejected as decode')
  assert.equal(second.parsed, 0, 'a corrupt frame is not parsed into a replacement fold')
  assert.deepEqual(second.doc.files[path], cached, 'the previous fold is kept when a frame fails to decode')
})

test('a valid JSON line containing literal U+FFFD text is parsed normally and counted', async (t) => {
  const ws = workspace(t)
  const garbled = '乱码 \uFFFD 内容'
  assert.ok(garbled.includes('\uFFFD'))
  const message = assistantMessage({ seq: 2, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(40, 4, 3, 2) })
  // A real U+FFFD inside a JSON string value (for example tool output captured from
  // a GBK console) is legitimate data, not evidence of a damaged frame.
  message.data.text = garbled
  message.data.message.content = [{ type: 'text', text: garbled }]
  const toolResult = { type: 'tool/result', seq: 3, time: localNoon(DAY1) + 1_000, data: { output: garbled } }
  // The raw serialized lines carry literal U+FFFD characters, not \uFFFD escapes.
  assert.ok(line(message).includes('\uFFFD'))
  assert.ok(line(toolResult).includes('\uFFFD'))
  const path = writeSessionFile(join(ws.sessionsRoot, 'literal-fffd'), 'session.jsonl.zstd', [[
    sessionHeader({ title: '乱码 \uFFFD 标题' }),
    message,
    toolResult,
  ]])

  const res = await runScan(ws)
  assert.equal(res.total, 1)
  assert.equal(res.parsed, 1)
  assert.equal(res.reused, 0)
  assert.deepEqual(res.errors, [])
  assert.equal(res.doc.files[path].origin, 'root')
  assert.deepEqual(res.doc.files[path].days, {
    [DAY1]: bucket(40, 4, 3, 2, 1, {
      'provA|modelA': { i: 40, o: 4, cr: 3, cw: 2, r: 1 },
    }),
  })
})

test('empty, short and garbage session files report header without crashing the worker', async (t) => {
  const ws = workspace(t)
  const emptyDir = join(ws.sessionsRoot, 'empty')
  mkdirSync(emptyDir, { recursive: true })
  const emptyPath = join(emptyDir, 'session.jsonl')
  writeFileSync(emptyPath, Buffer.alloc(0))

  const shortDir = join(ws.sessionsRoot, 'short')
  mkdirSync(shortDir, { recursive: true })
  const shortPath = join(shortDir, 'session.jsonl')
  writeFileSync(shortPath, Buffer.from('{}\n', 'utf8'))

  const garbageDir = join(ws.sessionsRoot, 'garbage')
  mkdirSync(garbageDir, { recursive: true })
  const garbagePath = join(garbageDir, 'session.jsonl.zstd')
  writeFileSync(garbagePath, Buffer.from('this is neither a zstd frame nor a session log\n', 'utf8'))

  const res = await runScan(ws)
  assert.equal(res.total, 3)
  assert.equal(res.parsed, 0)
  assert.equal(res.reused, 0)
  assert.deepEqual([...res.errors].sort(), [`${emptyPath}: header`, `${shortPath}: header`, `${garbagePath}: header`].sort())
  assert.deepEqual(res.doc.files, {})
})

test('a file that fails to parse keeps its previous cached fold in doc.files', async (t) => {
  const ws = workspace(t)
  const path = writeSessionFile(join(ws.sessionsRoot, 'broken'), 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), usage: tokens(42, 24, 12, 6) }),
  ]])

  const first = await runScan(ws)
  assert.equal(first.total, 1)
  assert.equal(first.parsed, 1)
  assert.deepEqual(first.errors, [])
  const cached = first.doc.files[path]
  assert.ok(cached, 'the first scan folds the intact file')
  assert.deepEqual(cached.days, {
    [DAY1]: bucket(42, 24, 12, 6, 1, {
      'provA|modelA': { i: 42, o: 24, cr: 12, cw: 6, r: 1 },
    }),
  })

  // Overwrite with non-zstd bytes. The size changes, so the cache entry is not
  // reused; parsing fails without a session header.
  writeFileSync(path, Buffer.from('corrupt', 'utf8'))
  const second = await runScan(ws)
  assert.equal(second.total, 1)
  assert.equal(second.parsed, 0)
  assert.equal(second.reused, 0)
  assert.deepEqual(second.errors, [`${path}: header`])
  assert.deepEqual(second.doc.files[path], cached, 'the previous fold survives a failed re-parse')
  assert.deepEqual(JSON.parse(readFileSync(ws.cachePath, 'utf8')).files[path], cached,
    'the carried-over fold is written back to the cache document')
})

test('reuses a cached fold while the file is unchanged and recomputes once it changes', async (t) => {
  const ws = workspace(t)
  const dir = join(ws.sessionsRoot, 'cache')
  const path = writeSessionFile(dir, 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(10, 1, 0, 0) }),
  ]])

  const first = await runScan(ws)
  assert.equal(first.total, 1)
  assert.equal(first.parsed, 1)
  assert.equal(first.reused, 0)
  assert.equal(first.errors.length, 0)
  assert.ok(existsSync(ws.cachePath), 'the first scan writes the cache document')
  const firstCache = JSON.parse(readFileSync(ws.cachePath, 'utf8'))
  assert.equal(firstCache.version, 3)
  assert.deepEqual(firstCache.files, first.doc.files)

  // Second scan without touching the file: reused, identical folds.
  const second = await runScan(ws)
  assert.equal(second.total, 1)
  assert.equal(second.parsed, 0)
  assert.equal(second.reused, 1)
  assert.ok(second.reused > 0)
  assert.deepEqual(second.doc.files, first.doc.files)
  assert.ok(second.doc.updatedAt >= first.doc.updatedAt)
  assert.deepEqual(JSON.parse(readFileSync(ws.cachePath, 'utf8')).files, first.doc.files)

  // Rewrite with one extra event: size/mtime change, so the fold is recomputed.
  writeSessionFile(dir, 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(10, 1, 0, 0) }),
    assistantMessage({ seq: 2, time: localNoon(DAY2), turn: 2, step: 1, usage: tokens(20, 2, 0, 0) }),
  ]])
  const third = await runScan(ws)
  assert.equal(third.total, 1)
  assert.equal(third.parsed, 1, 'the changed file is re-parsed, not served from the stale cache')
  assert.equal(third.reused, 0)
  assert.deepEqual(Object.keys(third.doc.files[path].days).sort(), [DAY1, DAY2])
  assert.deepEqual(third.doc.files[path].days[DAY1], bucket(10, 1, 0, 0, 1, {
    'provA|modelA': { i: 10, o: 1, cr: 0, cw: 0, r: 1 },
  }))
  assert.deepEqual(third.doc.files[path].days[DAY2], bucket(20, 2, 0, 0, 1, {
    'provA|modelA': { i: 20, o: 2, cr: 0, cw: 0, r: 1 },
  }))
  assert.deepEqual(JSON.parse(readFileSync(ws.cachePath, 'utf8')).files, third.doc.files)
})

test('a cache document written by an older version is ignored and rebuilt with the current rules', async (t) => {
  const ws = workspace(t)
  const path = writeSessionFile(join(ws.sessionsRoot, 'old-cache'), 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(10, 1, 2, 3) }),
  ]])
  const first = await runScan(ws)
  assert.equal(first.doc.version, 3)
  assert.equal(first.parsed, 1)
  assert.equal(first.reused, 0)
  assert.equal(JSON.parse(readFileSync(ws.cachePath, 'utf8')).version, 3)

  // Downgrade only the cache version; the session file stays untouched.
  const downgraded = JSON.parse(readFileSync(ws.cachePath, 'utf8'))
  downgraded.version = 2
  writeFileSync(ws.cachePath, JSON.stringify(downgraded))

  const second = await runScan(ws)
  assert.equal(second.total, 1)
  assert.equal(second.parsed, 1, 'a version-2 cache is not reused; the session is parsed again')
  assert.equal(second.reused, 0)
  assert.deepEqual(second.errors, [])
  assert.equal(second.doc.version, 3)
  assert.deepEqual(second.doc.files, first.doc.files)
  assert.deepEqual(second.doc.files[path].days, {
    [DAY1]: bucket(10, 1, 2, 3, 1, {
      'provA|modelA': { i: 10, o: 1, cr: 2, cw: 3, r: 1 },
    }),
  })
  assert.equal(JSON.parse(readFileSync(ws.cachePath, 'utf8')).version, 3)
})

test('an idle rescan reuses the cache without rewriting it and the done message carries only the summary', async (t) => {
  const ws = workspace(t)
  const dir = join(ws.sessionsRoot, 'idle')
  writeSessionFile(dir, 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(10, 1, 0, 0) }),
  ]])

  const first = await runScan(ws)
  assert.equal(first.changed, true)
  assert.equal(first.parsed, 1)
  assert.equal(typeof first.scannedAt, 'number')
  assert.equal(first.dataUpdatedAt, first.doc.updatedAt)
  assert.equal(first.updatedAt, first.doc.updatedAt)
  assert.ok(!('doc' in first.rawDoneKeys), 'the done message no longer ships the per-file document')
  assert.ok(Array.isArray(first.days) && first.days.length === 1)
  assert.deepEqual(first.days, loadBuildDays()(first.doc))
  assert.deepEqual(first.originCounts, { root: 1, subagent: 0 })
  const firstStat = statSync(ws.cachePath)

  // Let the clock advance so a rewrite would be visible in mtime and updatedAt.
  await new Promise(resolve => setTimeout(resolve, 25))
  const second = await runScan(ws)
  assert.equal(second.parsed, 0)
  assert.equal(second.reused, 1)
  assert.equal(second.changed, false, 'an idle rescan does not rewrite the cache')
  assert.equal(second.updatedAt, first.updatedAt)
  assert.equal(second.dataUpdatedAt, first.dataUpdatedAt)
  assert.ok(second.scannedAt >= first.scannedAt, 'the scan time advances even when the data is unchanged')
  const secondStat = statSync(ws.cachePath)
  assert.equal(secondStat.mtimeMs, firstStat.mtimeMs, 'the cache file is left untouched')
  assert.equal(secondStat.ino, firstStat.ino)
  assert.deepEqual(second.days, first.days)

  // A real change is written and advances the data time.
  writeSessionFile(dir, 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(10, 1, 0, 0) }),
    assistantMessage({ seq: 2, time: localNoon(DAY2), turn: 2, step: 1, usage: tokens(20, 2, 0, 0) }),
  ]])
  await new Promise(resolve => setTimeout(resolve, 25))
  const third = await runScan(ws)
  assert.equal(third.parsed, 1)
  assert.equal(third.changed, true)
  assert.ok(third.updatedAt > first.updatedAt)
  assert.equal(third.dataUpdatedAt, third.updatedAt)
  assert.equal(third.days.length, 2)
  assert.deepEqual(third.days, loadBuildDays()(third.doc))
})

test('a failed cache write reports the error instead of hanging the scan', async (t) => {
  const ws = workspace(t)
  writeSessionFile(join(ws.sessionsRoot, 'nowrite'), 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(3, 1, 0, 0) }),
  ]])
  // The cache path is a directory, so the atomic rename onto it cannot succeed.
  mkdirSync(ws.cachePath, { recursive: true })

  const res = await runScan(ws)
  assert.equal(res.type, 'error')
  assert.match(res.message, /^cache write: /)
  // The temporary file that could not be renamed is removed again.
  const leftovers = readdirSync(join(ws.cachePath, '..')).filter(n => n.endsWith('.tmp'))
  assert.deepEqual(leftovers, [], 'a failed cache write leaves no .tmp file behind')
})

test('a removed session file drops out of the summary on the next scan, even when nothing else changes', async (t) => {
  const ws = workspace(t)
  const keep = writeSessionFile(join(ws.sessionsRoot, 'keep'), 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(111, 1, 0, 0) }),
  ]])
  const gone = writeSessionFile(join(ws.sessionsRoot, 'gone'), 'session.jsonl.zstd', [[
    sessionHeader(),
    assistantMessage({ seq: 1, time: localNoon(DAY2), turn: 1, step: 1, usage: tokens(222, 2, 0, 0) }),
  ]])

  const first = await runScan(ws)
  assert.equal(first.parsed, 2)
  assert.equal(first.days.length, 2)
  assert.equal(first.days.reduce((n, d) => n + d.all.total, 0), 111 + 1 + 222 + 2)

  // Only the deletion happens: no file is re-parsed and the surviving one hits the cache.
  rmSync(gone)
  await new Promise(resolve => setTimeout(resolve, 25))
  const second = await runScan(ws)
  assert.equal(second.parsed, 0)
  assert.equal(second.reused, 1)
  assert.equal(second.changed, true, 'a removed file changes the result set and rewrites the cache')
  assert.ok(second.updatedAt > first.updatedAt)
  assert.equal(second.dataUpdatedAt, second.updatedAt)
  assert.equal(second.days.length, 1)
  assert.equal(second.days[0].date, DAY1)
  assert.equal(second.days[0].all.total, 112)
  assert.deepEqual(second.originCounts, { root: 1, subagent: 0 })
  assert.deepEqual(Object.keys(second.doc.files), [keep])

  // And the idle scan after the rewrite leaves the cache alone again.
  await new Promise(resolve => setTimeout(resolve, 25))
  const third = await runScan(ws)
  assert.equal(third.changed, false)
  assert.equal(third.updatedAt, second.updatedAt)
})

test('shard workers produce the same folds, summary and error order as the serial path', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-daily-usage-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }))
  const sessionsRoot = join(root, 'sessions')
  for (let n = 0; n < 5; n++) {
    const dir = join(sessionsRoot, 'shard-' + n)
    if (n === 2) {
      // One damaged log among the shards, to check the error list and its order.
      writeSessionFile(dir, 'session.jsonl.zstd', [[{ type: 'not-a-session' }]])
    } else {
      writeSessionFile(dir, 'session.jsonl.zstd', [[
        sessionHeader(),
        assistantMessage({ seq: 1, time: localNoon(DAY1), turn: 1, step: 1, usage: tokens(10 + n, 1, 0, n) }),
        assistantMessage({ seq: 2, time: localNoon(DAY2), turn: 2, step: 1, usage: tokens(5, n, 2, 0) }),
      ]])
    }
  }

  // Serial: the thresholds are out of reach.
  const serialCache = join(root, 'cache-serial', 'usage-cache.json')
  const serial = await runScan({ sessionsRoot, cachePath: serialCache })
  assert.equal(serial.parsed, 4)
  assert.equal(serial.errors.length, 1)
  assert.equal(serial.shards, 0, 'the serial path starts no shard workers')
  // Parallel: every pending log goes through shard workers (pinned to two for the test).
  const parallelCache = join(root, 'cache-parallel', 'usage-cache.json')
  const parallel = await runScan({ sessionsRoot, cachePath: parallelCache, parallelMinFiles: 2, parallelMinBytes: 1, parallelMaxWorkers: 2 })
  assert.equal(parallel.shards, 2, 'two shard workers produced the result')
  assert.equal(parallel.parsed, 4)
  assert.equal(parallel.reused, 0)
  assert.deepEqual(parallel.errors, serial.errors, 'errors keep the job order, not the shard completion order')
  assert.deepEqual(parallel.days, serial.days)
  assert.deepEqual(parallel.originCounts, serial.originCounts)
  assert.deepEqual(parallel.doc.files, serial.doc.files)

  // A second run over the same shards reuses the cache for the four good logs;
  // the damaged one is retried and reported again, and nothing is rewritten.
  const again = await runScan({ sessionsRoot, cachePath: parallelCache, parallelMinFiles: 2, parallelMinBytes: 1, parallelMaxWorkers: 2 })
  assert.equal(again.parsed, 0)
  assert.equal(again.reused, 4)
  assert.equal(again.shards, 0)
  assert.deepEqual(again.errors, serial.errors)
  assert.equal(again.changed, false)
  assert.deepEqual(again.days, serial.days)
})

test('host.js wires the worker and summary route; its module loads; client.js is valid classic-script syntax', async () => {
  const hostSource = readFileSync(new URL('../host.js', import.meta.url), 'utf8')
  assert.match(hostSource, /const API = '\/dsh-daily-usage\/api'/)
  assert.match(hostSource, /path: `\$\{API\}\/summary`/)
  assert.match(hostSource, /handler: \(req, res\) =>/)
  assert.match(hostSource, /new Worker\(new URL\('\.\/scan-worker\.js', import\.meta\.url\), \{ workerData: \{ sessionsRoot, cachePath \} \}\)/)
  assert.match(hostSource, /msg\.type === 'done'/)
  assert.match(hostSource, /if \(!Array\.isArray\(msg\.days\)\)/)
  assert.match(hostSource, /state\.days = msg\.days/)
  assert.match(hostSource, /state\.updatedAt = msg\.scannedAt \?\? msg\.updatedAt/)
  assert.match(hostSource, /state\.dataUpdatedAt = msg\.dataUpdatedAt \?\? msg\.updatedAt/)
  const aggregateSource = readFileSync(new URL('../aggregate.js', import.meta.url), 'utf8')
  assert.match(aggregateSource, /export function buildDays\(doc\)/)
  assert.match(aggregateSource, /file\.origin === 'subagent' \? d\.sub : d\.root/)
  assert.match(aggregateSource, /addInto\(d\.all, bucket\)/)
  const workerSource = readFileSync(new URL('../scan-worker.js', import.meta.url), 'utf8')
  assert.match(workerSource, /days: buildDays\(doc\)/)
  assert.match(workerSource, /originCounts: countOrigins\(doc\.files\)/)

  const host = await import('../host.js')
  assert.equal(host.name, 'dsh-daily-usage')
  assert.equal(typeof host.apply, 'function')
  assert.ok(Array.isArray(host.inject))

  const clientSource = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.doesNotThrow(() => new vm.Script(clientSource, { filename: 'client.js' }))
  assert.match(clientSource, /var API = '\/dsh-daily-usage\/api'/)
})
