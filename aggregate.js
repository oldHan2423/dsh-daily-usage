// Per-day aggregation of the scan worker's per-file folds. Shared by the
// worker (which runs it once per scan and sends only the summary to the host)
// and the tests.

export function empty() { return { i: 0, o: 0, cr: 0, cw: 0, r: 0, models: {} } }

export function addInto(target, src) {
  target.i += src.i; target.o += src.o; target.cr += src.cr; target.cw += src.cw; target.r += src.r
}

export function addModels(target, models) {
  for (const [key, m] of Object.entries(models)) {
    let t = target[key]
    if (t === undefined) { t = { i: 0, o: 0, cr: 0, cw: 0, r: 0 }; target[key] = t }
    addInto(t, m)
  }
}

/** Build the per-day list (newest first) from a cache document. */
export function buildDays(doc) {
  const days = new Map()
  for (const file of Object.values(doc.files)) {
    for (const [date, bucket] of Object.entries(file.days)) {
      // A same-slot replacement may have emptied a day's bucket; do not list it as a recorded day.
      if (!(bucket.r > 0)) continue
      let d = days.get(date)
      if (d === undefined) { d = { all: empty(), root: empty(), sub: empty() }; days.set(date, d) }
      const originBucket = file.origin === 'subagent' ? d.sub : d.root
      addInto(d.all, bucket)
      addInto(originBucket, bucket)
      addModels(d.all.models, bucket.models)
      addModels(originBucket.models, bucket.models)
    }
  }
  const list = []
  for (const [date, d] of days) {
    const tot = b => ({ i: b.i, o: b.o, cr: b.cr, cw: b.cw, r: b.r, total: b.i + b.o + b.cr + b.cw })
    list.push({ date, all: tot(d.all), root: tot(d.root), sub: tot(d.sub), models: Object.entries(d.all.models).map(([key, m]) => ({ key, ...tot(m) })).sort((a, b) => b.total - a.total) })
  }
  list.sort((a, b) => a.date < b.date ? 1 : -1)
  return list
}

/** Number of root and subagent session files in a cache document. */
export function countOrigins(files) {
  const counts = { root: 0, subagent: 0 }
  for (const f of Object.values(files)) counts[f.origin === 'subagent' ? 'subagent' : 'root'] += 1
  return counts
}
