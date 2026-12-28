# dsh-daily-usage

View your daily token usage in the DeepSeek Harness (DSH) Web interface: a local-only plugin that reads your machine's session logs across all workspaces and sessions, with a today preview, a yearly activity heatmap, a daily trend, and a day-by-day history table.

Version 0.1.1 · MIT License · [中文](README.md)

[![powered by dsh](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
[![author oldHan2423](https://img.shields.io/badge/author-oldHan2423-4D6BFE?style=flat-square&logo=github&logoColor=white)](https://github.com/oldHan2423)
[![version 0.1.1](https://img.shields.io/badge/version-0.1.1-3B82F6?style=flat-square)](https://github.com/oldHan2423/dsh-daily-usage)
[![license MIT](https://img.shields.io/badge/license-MIT-3DDC97?style=flat-square)](LICENSE)
[![dsh >=0.1.0-rc.2](https://img.shields.io/badge/dsh-%3E%3D0.1.0--rc.2-8B5CF6?style=flat-square)](https://github.com/deepseek-ai/deepseek-harness)
[![node >=22.19](https://img.shields.io/badge/node-%3E%3D22.19-5FA04E?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)

![Token usage panel](assets/light.png)

![Dark theme](assets/dark.png)

## What it counts

**The plugin counts every session.** It reads all session logs under `$DSH_HOME/sessions` and never filters by the workspace you have open, the current session, the current model, or the provider.

- **All workspaces and all sessions** — only the highest-version session log (`session*.jsonl.zstd` or uncompressed `session*.jsonl`) in each session directory under `$DSH_HOME/sessions`, regardless of which workspace it belongs to or whether the session is open.
- **Main sessions + subagent sessions + the own part of seeded/fork sessions** — main and subagent sessions are reported separately and together; seeded/fork sessions count only their own part, so inherited history is not counted twice.
- **All models and providers** — no filtering by the current model or provider; each entry is grouped under the provider/model recorded in its log.
- **All calls** — completed `assistant/message` entries, new-format attempt records (`assistant/attempt`, including failed or retried attempts; the last usage record in `data.stream`, following DSH's same-`(turn, step)` replacement and `llm/retry-started` reset rules), legacy v0/v1 attempt records (`assistant/chunk`, using `data.chunk.usage` and sharing the same `(turn, step)` replacement slot as `assistant/attempt`), and compaction summaries (`compaction/summary`).

**Not counted:**

- Sessions in another `DSH_HOME` or on another machine; only this machine's `$DSH_HOME/sessions` is read.
- Historical archives moved out of `sessions`, and any files outside `sessions`.
- When a directory holds several generations, only the highest-version session file is read (for example, `session.v4.jsonl.zstd` takes precedence over `session.jsonl`); older generations are ignored.
- Events without usage, and usage records whose four fields (input, output, cache read, cache write) are all 0 (they add nothing and do not increment the call count).
- The inherited part of seeded/fork sessions: newer logs use the last `data.inherited === true` `session/end-seed` boundary, and legacy v0/v1 logs use `header.seedLength` when the header has no `isSeeded` field; events with `seq` at or below the boundary are skipped, and only the own part after it is counted, avoiding double counting.
- Repeated records for the same `(turn, step)`: under the runtime replacement rule only the last record is kept, so nothing is counted twice; an `assistant/message` with the same usage in the same slot is counted only once.

## Features

- **Local only** — reads only local session logs and writes only its own cache file; no network requests, no uploads, no changes to other plugins.
- **Covers every session** — no filtering by workspace, open session, model, or provider; main and subagent sessions are tracked separately and combined.
- **Complete accounting** — counts `assistant/message`, `assistant/attempt`, legacy `assistant/chunk`, and `compaction/summary`, applying the same `(turn, step)` replacement and `llm/retry-started` reset rules as the runtime.
- **Today preview and yearly heatmap** — the "今日用量" row in the lower-left sidebar expands into today's card; the full page adds a yearly activity heatmap, a 30/90-day trend, and a daily history table (the main panel on newer versions, or "设置 → Token 用量" on older versions).
- **Theme and skin aware** — styles use `--ddu-*` custom properties that read DSH's `--dsw-alias-*` semantic variables; light by default, dark under `body[data-ds-dark-theme]`, with data colors kept consistent.
- **Zero third-party dependencies** — the host side is plain ESM with no build step; decompression uses Node's built-in `zlib` zstd, and later scans re-read only changed files.

## Installation

Requires DeepSeek Harness (DSH) **0.1.0-rc.2 or newer** (no upper bound), and a desktop or Web client with the DSH Web UI. The top level of `package.json` declares `engines.dsh: ">=0.1.0-rc.2"` and `engines.node: ">=22.19.0"`; `dsh.client.platform` is `"web"`.

Install from npm into the `desktop` profile of the desktop app:

```sh
dsh plugin --profile desktop add dsh-daily-usage
```

Or install directly from GitHub:

```sh
dsh plugin --profile desktop add github:oldHan2423/dsh-daily-usage
```

`dsh plugin` forwards its arguments to pnpm inside the profile directory, so `pnpm` must be on `PATH`. For the Web client, replace `desktop` with your profile name (for example `web`). Restart DSH after installation and the "今日用量" preview appears at the bottom of the left sidebar. On first use, or when the cache is empty, a full scan runs in the background (measured about 40 seconds on this machine; the time varies with the number of sessions and the machine); the UI shows scan progress and displays the data when it finishes.

### DSH version compatibility

- **0.1.5-alpha.2 and later** — the full page is registered in the `main` slot; clicking the preview card in the lower-left corner opens the main panel (the original behavior).
- **0.1.0-rc.2 through 0.1.5-alpha.1** — there is no `main` slot and no `layout.selectPanel`. The same full page is registered automatically as a settings page ("设置 → Token 用量", Settings → Token usage). The lower-left preview card still expands to show today's usage, the bottom of the card says "完整面板在 设置 → Token 用量" (the full panel is under Settings → Token usage), and clicking the card does not open the main panel.
- **Registration and install prechecks** — the plugin does not declare `peerDependencies`; it adapts through runtime capability checks: when `slots.inject` exists it registers a `main` slot, otherwise it registers a settings page; when `layout.selectPanel` exists the preview card opens the main panel, otherwise it shows the settings-page hint. Older DSH versions behave differently during install prechecks: 0.1.7 through 0.2.0 read only `peerDependencies` and do not read `engines.dsh`; reading the top-level `engines.dsh` begins with 0.2.1-rc.5.
- **Basis for older-version compatibility** — compatibility with older versions is based on reviewing the source of older npm packages and offline verification with legacy log samples (v0/v3/v4); it was not verified by launching each older version on a real machine. See "Compatibility and limitations" for the verified environment.
- **Version-range and settings-slot checks** — `engines.dsh` sets only a lower bound, `>=0.1.0-rc.2`, with no upper bound, so a newly released DSH version (for example 0.4.0-rc.1) is not blocked by the install precheck. Prerelease matching was confirmed against the install-precheck source of DSH (which uses `semver.satisfies(..., { includePrerelease: true })`; both 0.3.0-rc.5 and 0.4.0-rc.1 were checked). Runtime testing covers 0.3.0-rc.5 and 0.4.0-rc.1 (under 0.4.0-rc.1 the `main` slot, `layout.selectPanel`, `webServer` routes and `--dsw-alias-*` theme variables are the same as in older versions); newer versions have not been tested individually, and a future change to DSH's plugin interfaces may require an update to the plugin. `settings.section` has existed since 0.1.0-rc.2 (verified against the older `ui-settings` types).

## Usage

The plugin UI is currently in Chinese; UI labels below are quoted as displayed. A scan is triggered every 60 seconds in a separate worker thread (a trigger is skipped while the previous scan is still running), without occupying the host event loop. Each round walks the directories and runs `stat` on the current highest-version file of every session directory: files whose mtime and size are unchanged reuse the cached fold directly and are not decompressed or parsed again; only changed files are parsed.

On a cold scan (the first scan, a missing/damaged cache, a different cache format version, or a batch with many changed files), when at least 8 files totaling at least 8 MiB are to be parsed and at least 2 shard workers are available, the work is split by file size across up to 4 shard workers (the same file referencing itself in `workerData.shard` mode) and merged by the main thread. Files whose shard worker reports no result (a crash, or termination after the 180-second timeout) are parsed again by the main thread as a fallback. Small batches of changed files are still parsed serially on the main thread. On this machine, a cold scan of 4,244 session files and about 1.7 GB of compressed logs measured about 40 seconds (with 4 shard workers; the previous single-threaded run took 110–155 seconds); the time varies with the number of sessions and CPU, and the page still shows scanning status and progress during the first scan.

Per-day aggregation (`buildDays` / `countOrigins` in `aggregate.js`) also runs inside the worker; when it finishes, the worker sends only the aggregated `days` (about 40 KB on this machine) and summary fields such as `originCounts` to the host, which no longer receives or holds the per-file cache document (about 1.39 MB on this machine).

### Sidebar preview

- **Collapsed** — a single row at the bottom of the left sidebar, above the settings area: "今日用量 xxx tokens ›".
- **Expanded** — clicking the row opens today's card with the date, a large total, the "tokens · N calls" line, three chips (main sessions / subagents / cache hit), three share bars (input / output / cache read), and a ring labelled "子代理占比" (subagent share) on the right; hovering the ring shows the subagent share of today's total.
- **Open the main panel** — on 0.1.5-alpha.2 and later, click the expanded card (anywhere except the `−` button) to open the main panel; click `−` at the top right to collapse it back to one row. On 0.1.0-rc.2 through 0.1.5-alpha.1 there is no `main` slot and no `layout.selectPanel`: the bottom of the card shows "完整面板在 设置 → Token 用量" (the full panel is under Settings → Token usage), clicking the card does not open the main panel, and the full page is opened from Settings → Token usage instead; the preview card still expands and collapses.
- **Remembered state** — the expanded state is stored in `localStorage` under `ddu.foot.expanded` (`'1'` expanded, `'0'` collapsed) and persists across reloads and restarts.

### Main panel

On 0.1.5-alpha.2 and later this is the main panel in the `main` slot; on 0.1.0-rc.2 through 0.1.5-alpha.1 the same page is provided as the "设置 → Token 用量" settings page, with the same structure as below.

The panel is centered and at most 1180px wide. From top to bottom:

1. **Header** — title, local-only description, last scan time, and auto-refresh status.
2. **Three KPI cards** — "Last 7 days" (近 7 天: the last seven calendar days combined, with a 7-day bar sparkline, daily average, call count, and subagent tokens within that total), "Today's cache hit rate" (今日缓存命中率: a hit-rate bar and cache reads / input / output), and "Historical total" (历史累计: the sum of every scanned record, the number of days with records, and the earliest date).
3. **Yearly activity heatmap** — the rolling 365 days up to today, 7 rows (Monday–Sunday) × 53 columns, 16px cells with 5px gaps. Recorded days fall into four quartile levels shown as blue–violet gradients (days without records use the base color); today is outlined and the peak day is highlighted. Hovering a cell shows that day's details at the bottom (date, tokens, calls, main sessions, subagents) and a native tooltip; a "less → more" legend sits alongside.
4. **Stats row** — Today (今日), Peak (峰值), Daily average (日均), Total (累计), Active days (活跃天数). Daily average, Total, and Active days cover the rolling year shown by the heatmap (365 days); the "Historical total" KPI card above is the sum of all recorded history.
5. **Daily trend** — a full-width stacked bar chart with a "30 days" / "90 days" toggle (default 30 days); main sessions and subagents use different colors, and hovering a day shows its total, main-session, subagent, and call figures.
6. **History (by day) table** — newest first, 9 columns: Date, Main / subagent share bar, Total tokens, Main, Subagent, Input, Output, Cache read, Calls. It shows 14 rows by default; with more than 14 recorded days, "展开全部 N 天" shows all rows and "收起" collapses them again.
7. **Accounting note** — a short summary of the counting rules at the bottom.

The Total tokens column includes input, output, cache read, and cache write. The table has no separate cache-write column, so Input + Output + Cache read can be smaller than Total for a given day.

Number formatting: values reaching 1e8 (100M tokens) are always displayed in B with at most two decimal places and trailing zeros removed — for example, 602.82M tokens is shown as 0.6B, 489.27M as 0.49B, 1.35B stays 1.35B, and 18.82B stays 18.82B. Values from 1M up to but below 100M use M (at most two decimal places, trailing zeros removed); thousands use K with trailing zeros removed; smaller values are shown as integers. The full exact value is still shown as a comma-separated integer below the large total or in hover tooltips.

## Accounting

All figures come from local session logs and are grouped by the local date (`YYYY-MM-DD`) of the machine running DSH. Only the usage fields of the following events are counted.

| Item | Rule |
|---|---|
| `assistant/message` | `data.usage`; if missing or `null`, falls back to the last usage record in `data.stream` (the newer shape `{ type: "chunk", chunk: { type: "usage", usage } }`, with the older bare `{ type: "usage", usage }` record also accepted). |
| `assistant/attempt` | Attempt record of newer (v2+) logs: the last usage record in `data.stream`; the actual shape is `{ type: "chunk", time, chunk: { type: "usage", usage } }`, with the older bare `{ type: "usage", usage }` record also accepted. |
| `assistant/chunk` | Attempt record of legacy v0/v1 logs (these versions have no `assistant/attempt`): when `data.chunk.type === "usage"`, use `data.chunk.usage`. The event carries `data.turn` / `data.step` and shares the same `(turn, step)` replacement slot with `assistant/attempt`; an `assistant/message` with the same usage in the same slot is counted only once. |
| `compaction/summary` | `data.usage`. |
| Main vs. subagent | A session counts as a subagent session when `header.origin === "subagent"` or `header.delegationDepth > 0`; all other sessions count as main sessions. Both are also folded into `all`. |
| Seeded sessions (v2+) | When `header.isSeeded === true`, the `seq` of the last `session/end-seed` with `data.inherited === true` is the boundary: events with `seq <=` that sequence (the inherited part) are skipped, and only the own part after it is counted. If the marker is missing or its `seq` is not a non-negative integer, the session is not counted in this scan, is counted in `decodeErrors`, and is retried on the next scan. |
| Seeded sessions (v0/v1) | Only when the header has no `isSeeded` field (`undefined`) and `header.seedLength > 0` is `seedLength` used as the boundary (the number of inherited events): the `session/end-seed` at that `seq` is an empty marker; events with `seq <= seedLength` are skipped, and only the own events after it are counted. With `isSeeded: false`, `seedLength` does not truncate. |
| Same-`(turn, step)` replacement | For `assistant/message` / `assistant/attempt` / `assistant/chunk` carrying numeric `turn` and `step`, repeated records for the same `(turn, step)` keep the last one: the previous record is subtracted before the new one is added. A non-zero duplicate on the same day and model with identical values for all four fields is skipped outright. All three record types share the same replacement slot. |
| `llm/retry-started` | If its `turn` and `step` match the current slot, the slot is cleared; usage from retried attempts is counted as new records and is not replaced by the earlier record. |
| Token fields | `inputTokens` is **non-cached input** and is stored as `i`; `outputTokens` as `o`; `cacheReadTokens` as `cr`; `cacheWriteTokens` as `cw`. `reasoningTokens` is already included in `outputTokens` and is not added again; `totalTokens` is not summed as an independent increment. |
| Total | `total = i + o + cr + cw` (input + output + cache read + cache write). Call count `r` is the number of usage samples counted. |
| Cache hit rate | `cacheReadTokens / (inputTokens + cacheReadTokens + cacheWriteTokens)`, shown on today's preview card and the "Today's cache hit rate" KPI card. |
| By model | Grouped by the `provider` and `model` pair. Provider and model come from `data.message.source`, falling back to the last `request/header` or `request/context` route recorded in the session. `compaction/summary` prefers its own `data.provider` / `data.model` and otherwise uses the current route. Per-model totals appear only in `days[].models` of the summary endpoint; the UI does not display them. |
| All-zero usage | A usage record whose four fields (`inputTokens`, `outputTokens`, `cacheReadTokens`, `cacheWriteTokens`) are all 0 is not added and does not increment the call count. If the same `(turn, step)` slot already holds a non-zero record and a zero record for that slot follows, the old record is subtracted and the slot is cleared; a day bucket that becomes empty does not appear as a zero-usage day. Therefore, for the same logs, this version may report a slightly lower call count than an older cache (format version 2); zero samples do not affect the token total. |
| Logs that cannot be parsed yet | A log that fails to read, decode, or parse is left unchanged for this scan; any previous cached result is kept and counted in `decodeErrors`, and the log is retried on the next scan. |

Compared with tools that count only `assistant/message`, this plugin additionally covers attempt usage (`assistant/attempt` in newer logs, `assistant/chunk` in older logs) and `compaction/summary`, so its figures can be higher.

Version notes: legacy v0/v1 logs have no `assistant/attempt`; their attempt usage comes from `assistant/chunk`. `compaction/summary`, `llm/retry-started`, `request/header`, and `request/context` exist from 0.1.0-rc.2 onward and have the same shape as in newer versions.

## Themes and skins

Theme-related styles are expressed through custom properties. `--ddu-*` variables on `.ddu-root` and `.ddu-foot-wrap` define the light defaults; text, borders, hover fills, and similar surfaces read DSH's `--dsw-alias-*` semantic variables (`--dsw-alias-label-primary/secondary/tertiary`, `--dsw-alias-border-l1/l2`, `--dsw-alias-bg-skeleton`, `--dsw-alias-interactive-bg-hover`) with static fallbacks. Dark values are applied under `body[data-ds-dark-theme]`.

The plugin therefore follows DSH's light and dark themes and third-party skins that restyle through `--dsw-alias-*` variables (for example, skin-center). Data colors such as the heatmap scale, trend bars, and share ring stay in the blue–violet range regardless of skin.

## Configuration and data files

The plugin has no configuration options and works as soon as it is installed; on older DSH versions the full page is registered as the "设置 → Token 用量" settings page (see the version notes under Installation).

| Item | Location / notes |
|---|---|
| Data directory | `$DSH_HOME`, falling back to `~/.dsh` when the variable is not set |
| Session logs | `session*.jsonl.zstd` (multi-frame zstd: when only the final frame is truncated, complete earlier frames are still read; with a corrupt frame — invalid magic/blocks, a complete frame that fails to decompress, or a frame that decompresses without throwing but yields a line that fails `JSON.parse` and contains the U+FFFD replacement character — the file is not updated this scan, its previous cache is kept, and it is counted in `decodeErrors`; valid JSON string values that already contain U+FFFD (for example, tool output logged as-is after GBK mojibake) are unaffected and counted normally) or uncompressed plain-text `session*.jsonl` up to 4 directory levels below `$DSH_HOME/sessions`; only the highest-version file in a directory is read (for example, `session.v4.jsonl.zstd` takes precedence over `session.jsonl`; any `vN` such as `session.v3.jsonl.zstd` is recognized), and when `.jsonl` and `.jsonl.zstd` of the same generation coexist, `.zstd` wins |
| Cache file | `$DSH_HOME/cache/dsh-daily-usage/usage-cache.json` (format version 3; rewritten only when the cache is missing, damaged, or of another version, when at least one file was re-parsed successfully this scan, or when files were added or removed so the result set changed; writes go to a temporary file renamed into place atomically, a failed write removes the temporary file and keeps the old data, and idle rescans neither rewrite nor modify the cache file); delete it to rebuild from scratch on the next scan |
| Summary endpoint | `GET /dsh-daily-usage/api/summary` (host default authentication; unauthenticated requests receive 401), with `cache-control: no-store` |

The main panel requests the summary endpoint every 5 seconds and the preview card every 30 seconds; the host triggers a scan every 60 seconds. When a response is unchanged and the local date has not rolled over, the main panel does not update state or re-render, and the preview card does not rewrite the DOM; a local-date rollover forces one refresh (the today row and highlight follow the local date). The header's "更新于" (Updated at) shows `updatedAt`, the last scan completion time, which advances about once a minute as scans finish.

### Summary endpoint response

`GET /dsh-daily-usage/api/summary` returns aggregates only — no individual messages and no raw logs.

| Field | Type | Description |
|---|---|---|
| `status` | string | Scan state: `idle`, `scanning`, `ready`, or `error` |
| `progress` | `{ done, total }` | Scan progress for the first scan. It advances in two phases: the directory walk accounts for about the first 30% and file parsing for the last 70%; progress messages are sent about every 200 work units. |
| `error` | string? | Scan-level error message (omitted when there is none) |
| `updatedAt` | number | Time (ms) of the last completed scan; it advances on every completed scan, including an idle rescan. The header's "更新于" displays this value. |
| `dataUpdatedAt` | number | Time (ms) when the cache was last successfully written; it stays unchanged when no file was re-parsed in this scan and no file was added or removed. |
| `days` | array | Daily aggregates, newest date first |
| `originCounts` | `{ root, subagent }` | Number of main and subagent session files included |
| `decodeErrors` | number | Logs that could not be parsed this time; a previous cached result is kept if one exists, and the log is retried on the next scan |

Each `days[]` entry:

| Field | Description |
|---|---|
| `date` | Local date, `YYYY-MM-DD` |
| `all` | Usage bucket for all sessions that day |
| `root` | Usage bucket for main sessions that day |
| `sub` | Usage bucket for subagent sessions that day |
| `models` | Per-model totals for the whole day: `{ key, i, o, cr, cw, r, total }`, where `key` combines `provider` and `model`, sorted by `total` descending |

Every usage bucket contains `i` (input / `inputTokens`), `o` (output / `outputTokens`), `cr` (cache read / `cacheReadTokens`), `cw` (cache write / `cacheWriteTokens`), `r` (call count), and `total` (`i + o + cr + cw`).

## Compatibility and limitations

### Verified environment

- Tested on: DSH Desktop **0.3.0-rc.5** and **0.4.0-rc.1**, Windows.
- Version range: top-level `engines.dsh: ">=0.1.0-rc.2"` (lower bound only, no upper bound) and `engines.node: ">=22.19.0"` in `package.json` (DSH ships Node 24).
- Runtime dependencies: the host side is plain ESM with zero third-party dependencies; zstd decompression uses Node's built-in `zlib` `zstdDecompressSync`.
- Basis for older-version compatibility: review of older npm package sources and offline verification with legacy log samples (v0/v3/v4); older versions were not individually launched and verified on real machines.
- macOS and Linux are not verified: the host code uses only Node built-in modules and makes no Windows-specific calls, but it has not been tested on those platforms.

### Known limitations

- **Log files** — only files matching `session*.jsonl.zstd` or `session*.jsonl` up to 4 directory levels below `$DSH_HOME/sessions` are read; only the highest-version file in a directory is used (for example, `session.v4.jsonl.zstd` takes precedence over `session.jsonl`), and when `.jsonl` and `.jsonl.zstd` of the same generation coexist, `.zstd` wins; archives moved out of `sessions` are not counted. `.jsonl.zstd` supports multi-frame zstd: when only the final frame is truncated (still being written), complete earlier frames are still read; with a corrupt frame (invalid magic/blocks, a complete frame that fails to decompress, or a frame that decompresses without throwing but yields a line that fails `JSON.parse` and contains the U+FFFD replacement character), the file is not updated this scan, its previous cache is kept if any, it is counted in `decodeErrors`, and it is retried on the next scan; valid JSON string values that already contain U+FFFD (for example, tool output logged as-is after GBK mojibake) are unaffected and counted normally (only a line that fails `JSON.parse` and contains U+FFFD marks the file as corrupt); uncompressed plain-text `.jsonl` (`compression: none`) is read as UTF-8.
- **Cache and write-back rules** — later scans re-parse only files whose mtime or size changed (the rest reuse the cached fold); a file rewritten with both mtime and size unchanged is not parsed again. The whole cache is rewritten only when the cache is missing, damaged, or not version 3; when at least one file was re-parsed successfully this scan (including an mtime change that produced the same fold); or when session files were removed or added so the result set changed. A rewrite goes to a temporary file followed by an atomic `rename`; on failure the temporary file is removed, the old data is kept, and the error is reported through the summary endpoint (`status: "error"` / `error`; the page shows a scan failure). Idle rescans neither rewrite nor modify the cache file.
- **Slow first scan** — on first use or with an empty cache, a full scan runs; on this machine, a cold scan of 4,244 session files and about 1.7 GB of compressed logs measured about 40 seconds (4 shard workers; the earlier single-threaded 110–155 seconds no longer describes this version), and the time varies with the number of sessions and the machine. See the start of Usage for the shard-parallel and fallback rules; during the first full scan the page still shows scanning status and progress, not partial results, and everything appears at once when it finishes.
- **Parse failures** — a log that is temporarily unreadable, undecodable, or unparseable is left unchanged, keeps its previous cached results if any, is counted in `decodeErrors`, and is retried on the next scan; if the first read fails, no data for that log is shown. Seeded sessions with `header.isSeeded === true` that lack a `data.inherited === true` `session/end-seed` boundary marker, or whose marker's `seq` is not a non-negative integer, are likewise not counted in this scan, are counted in `decodeErrors`, and are retried on the next scan (the v2+ rule; v0/v1 use `header.seedLength` only when the header has no `isSeeded` field).
- **Missing routes** — an `assistant/message` / `assistant/attempt` / `assistant/chunk` entry with no usable provider route at all cannot be attributed to a model and is skipped; `compaction/summary` without a route is grouped under `unknown`.
- **Not a bill** — figures come from the usage fields recorded in session logs and are not a billing statement; `totalTokens` is not added as an independent increment, and cache writes are included in the total.
- **UI text** — the interface text is currently Chinese only.

## Development

```text
dsh-daily-usage/
├─ package.json        Package manifest and DSH metadata (engines, scripts, bundle patch, client platform, exports)
├─ cordis.patch.yml    Bundle patch that inserts this plugin's entry into a profile
├─ host.js             Host entry: schedules the scan worker, keeps the aggregated summary and scan state, registers the summary route
├─ scan-worker.js      Worker thread: walks and parses session logs, folds usage, runs shard-parallel cold scans, leaves the cache untouched when idle, sends only the aggregated summary when done
├─ aggregate.js        Per-day aggregation `buildDays(doc)` and origin counts `countOrigins(files)`; called by scan-worker.js and used by tests as a reference
├─ client.js           Browser side: injects styles, registers the full page (main panel or older settings page) and the lower-left preview card
├─ test/scan.test.mjs  Tests for scanning and accounting rules (npm test)
├─ test/helpers.mjs    Test helpers: synthesize session log fixtures
├─ assets/light.png, dark.png         Main panel screenshots in light / dark themes
├─ assets/foot-card.png, icon-180.png Preview card screenshot and icon
├─ README.md, README.en.md            Chinese and English documentation
├─ LICENSE                            MIT license
└─ .gitignore                         Ignore rules
```

There is no build step; the published package is the source in this repository (`files` in `package.json` lists `host.js`, `client.js`, `scan-worker.js`, `aggregate.js`, `cordis.patch.yml`, `assets`, `README.md`, `README.en.md`, and `LICENSE`). Running the tests from a source checkout needs Node ≥ 22.19.0 (`engines.node`) and no dependencies:

```sh
npm test
```

`npm test` is defined by `scripts.test` in `package.json` as `node --test test/scan.test.mjs`; the test entry is `test/scan.test.mjs`, covering accounting rules, legacy log formats, corrupt frames, cache write-back rules (idle rescans do not rewrite, deleted files are removed, a failed write leaves no temporary file), and identical results between sharded and serial scans.

Host-side changes take effect after reloading the plugin. Host HMR does not rebuild the browser bundle, so after editing `client.js` you need to sync the updated file into the installed copy in your profile and trigger a configuration reload or restart DSH.

## License

MIT
