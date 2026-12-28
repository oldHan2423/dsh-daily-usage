# dsh-daily-usage

在 DeepSeek Harness（DSH）的本地 Web 界面中查看每日 Token 用量：只读本机会话日志，覆盖所有工作区与会话，提供今日预览、一年活跃热力图、每日趋势与历史明细。

版本 0.1.1 · MIT License · [English](README.en.md)

[![powered by dsh](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
[![作者 oldHan2423](https://img.shields.io/badge/author-oldHan2423-4D6BFE?style=flat-square&logo=github&logoColor=white)](https://github.com/oldHan2423)
[![version 0.1.1](https://img.shields.io/badge/version-0.1.1-3B82F6?style=flat-square)](https://github.com/oldHan2423/dsh-daily-usage)
[![license MIT](https://img.shields.io/badge/license-MIT-3DDC97?style=flat-square)](LICENSE)
[![dsh >=0.1.0-rc.2](https://img.shields.io/badge/dsh-%3E%3D0.1.0--rc.2-8B5CF6?style=flat-square)](https://github.com/deepseek-ai/deepseek-harness)
[![node >=22.19](https://img.shields.io/badge/node-%3E%3D22.19-5FA04E?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)

![Token 用量面板](assets/light.png)

![深色主题](assets/dark.png)

## 它统计什么

**插件统计的是「所有」会话的用量**：它读取 `$DSH_HOME/sessions` 下的全部会话日志，不按当前打开的工作区、当前会话、当前模型或供应商过滤。

- **所有工作区、所有会话**：`$DSH_HOME/sessions` 下每个会话目录当前最高版本的会话日志（`session*.jsonl.zstd` 或未压缩的 `session*.jsonl`）都会被纳入，无论属于哪个工作区、是否正在打开。
- **主会话 + 子代理会话 + seeded/fork 会话的自有部分**：主会话与子代理分别统计并同时给出合计；seeded/fork 会话只统计其自有部分，继承段不重复计。
- **所有模型与供应商**：不按当前模型或供应商筛选；每条用量按日志中记录的 provider/model 归组。
- **所有调用**：正常完成的 `assistant/message`、新版尝试记录 `assistant/attempt`（含失败或重试的尝试；取 `data.stream` 中最后一个 usage 记录，并遵循 DSH 运行时同一 `(turn, step)` 替换与 `llm/retry-started` 重置规则）、旧版 v0/v1 的尝试记录 `assistant/chunk`（取 `data.chunk.usage`，与 `assistant/attempt` 共用同一 `(turn, step)` 替换槽）、压缩摘要调用 `compaction/summary`。

**不计入的对象**：

- 其它 `DSH_HOME` 或其他机器上的会话；本插件只读本机 `$DSH_HOME/sessions`。
- 已移出 `sessions` 的历史归档会话，以及不在 `sessions` 下的文件。
- 同一目录有多个代际时只取版本号最高的一个会话文件（例如 `session.v4.jsonl.zstd` 优先于 `session.jsonl`），较早代际不读。
- 没有 usage 的事件，以及四项（输入、输出、缓存读、缓存写）全为 0 的用量记录（不新增，也不计入调用次数）。
- seeded/fork 会话的继承段：新版以最后一个 `data.inherited === true` 的 `session/end-seed` 为界，旧版 v0/v1 在头部没有 `isSeeded` 字段时以 `header.seedLength` 为界；`seq` 不大于边界的事件不计入，只统计其后的自有部分，避免重复。
- 同一 `(turn, step)` 的重复记录：按运行时替换规则只保留最后一次，不重复计数；同一槽位中用量相同的 `assistant/message` 只计一次。

## 特性

- **纯本地**：只读取本机会话日志，缓存只写入自己的缓存目录；不联网、不上传、不改动其它插件。
- **统计全部会话**：不按工作区、当前打开的会话、当前模型或供应商过滤；主会话与子代理分开统计，同时给出合计。
- **完整口径**：覆盖 `assistant/message`、`assistant/attempt`、旧版 `assistant/chunk` 与 `compaction/summary`，并按同一 `(turn, step)` 替换与 `llm/retry-started` 重置规则处理重试。
- **今日预览与一年热力图**：左下侧栏的「今日用量」可展开为今日用量卡；完整页面提供一年活跃热力图、30/90 天趋势与按日历史表（新版在主面板中，旧版见「设置 → Token 用量」）。
- **跟随主题与皮肤**：样式变量化（`--ddu-*`），读取 DSH 的 `--dsw-alias-*` 语义变量；默认浅色，`body[data-ds-dark-theme]` 下深色，数据色系保持。
- **零第三方依赖**：宿主端为纯 ESM，无构建步骤；使用 Node 内置 `zlib` 的 zstd 解压；后续扫描只重读变化的文件。

## 安装

需要 DeepSeek Harness（DSH）**0.1.0-rc.2 及以上**（不设上限），并且是带 Web 界面的桌面版或 Web 客户端。`package.json` 顶层声明了 `engines.dsh: ">=0.1.0-rc.2"` 与 `engines.node: ">=22.19.0"`，`dsh.client.platform` 为 `"web"`。

从 npm 安装到桌面版的 `desktop` profile：

```sh
dsh plugin --profile desktop add dsh-daily-usage
```

或直接从 GitHub 安装：

```sh
dsh plugin --profile desktop add github:oldHan2423/dsh-daily-usage
```

`dsh plugin` 会把参数转发给 profile 目录内的 pnpm，因此需要 `pnpm` 在 `PATH` 中。使用 Web 客户端时，把 `desktop` 换成实际的 profile 名（例如 `web`）。安装完成后重启 DSH，左下侧栏会出现「今日用量」预览。首次启用或缓存为空时会在后台执行一次全量扫描（本机实测约 40 秒，耗时随会话数量与机器变化），期间界面显示扫描进度，完成后自动显示数据。

### DSH 版本兼容性

- **0.1.5-alpha.2 及以后**：完整页面注册在 `main` 槽中；点击左下角预览卡打开主面板（原行为）。
- **0.1.0-rc.2 到 0.1.5-alpha.1**：没有 `main` 槽与 `layout.selectPanel`。同一完整页面自动注册为设置页（「设置 → Token 用量」）；左下预览卡仍可展开今日用量，卡片底部提示「完整面板在 设置 → Token 用量」，点击卡片不打开主面板。
- **注册方式与安装预检**：插件不声明 `peerDependencies`，而是通过运行时能力检测兼容：`slots.inject` 存在时注册 `main` 槽，否则注册为设置页；`layout.selectPanel` 存在时预览卡打开主面板，否则显示设置页提示。旧版 DSH 的安装预检行为不同：0.1.7 到 0.2.0 只读取 `peerDependencies`、不读取 `engines.dsh`，0.2.1-rc.5 起才读取顶层 `engines.dsh`。
- **兼容性依据**：旧版兼容性来自对旧版 npm 包源码的核对，以及旧格式日志样本（v0/v3/v4）的离线验证；未在每个旧版本上逐一真机启动验证。实测环境见「兼容性与已知限制」。
- **版本范围与设置页核对**：`engines.dsh` 只设下限 `>=0.1.0-rc.2`、不设上限，以免 DSH 发布新版本（例如 0.4.0-rc.1）时被安装预检拦截。对预发布版本的匹配已对照 DSH 的安装预检源码确认（其使用 `semver.satisfies(..., { includePrerelease: true })`；0.3.0-rc.5 与 0.4.0-rc.1 两版均已核对）。已在 0.3.0-rc.5 与 0.4.0-rc.1 上实测运行（0.4.0-rc.1 下 `main` 槽、`layout.selectPanel`、`webServer` 路由与 `--dsw-alias-*` 主题变量均与旧版一致）；更新的版本未逐一实测，若 DSH 后续更改插件接口，可能需要更新插件。`settings.section` 自 0.1.0-rc.2 起存在（旧版 `ui-settings` 类型已核对）。

## 使用

后台每 60 秒在独立 worker 线程中触发一次扫描（若上一次扫描尚未结束，本次触发会跳过），不占用宿主事件循环。每轮会遍历目录并对每个会话目录当前最高版本的文件做 stat：mtime 与 size 都没变的文件直接复用缓存里的折叠结果，不重新解压或解析；只有变化的文件进入解析。

冷扫描（首次、缓存缺失/损坏/格式版本不符，或一次有大量文件变化）时，若待解析文件数 ≥ 8、总大小 ≥ 8 MiB 且可用并行度 ≥ 2，会按文件大小把工作分给最多 4 个子 worker（同文件自引用，`workerData.shard` 模式）并行解析，由主线程合并结果；子 worker 未报告结果（崩溃，或超时 180 秒被终止）的文件由主线程兜底重试解析。小批量变化仍由主线程串行解析。本机 4244 个会话文件、约 1.7 GB 压缩日志的冷扫描实测约 40 秒（4 个子 worker；旧的单线程为 110–155 秒），耗时随会话数量与 CPU 变化；首次扫描期间页面仍显示扫描中状态与进度。

按日聚合（`aggregate.js` 的 `buildDays` / `countOrigins`）也在 worker 中完成；worker 完成后只把聚合后的 `days`（本机约 40 KB 量级）与 `originCounts` 等摘要发给宿主，宿主不再接收或持有逐文件缓存文档（本机约 1.39 MB）。

### 左下角预览卡

- **折叠态**：侧栏底部设置区上方的一行「今日用量 xxx tokens ›」。
- **展开态**：点击折叠行展开为今日用量卡，显示日期、大号总 Token 数、`tokens · N 次调用` 摘要、主会话 / 子代理 / 命中（缓存命中率）三个标签、输入 / 输出 / 缓存读三条占比条，以及右侧标注「子代理占比」的环；悬停在环上可查看子代理用量占今日总量的比例。
- **打开主面板**：在 0.1.5-alpha.2 及以后，点击展开卡（`−` 按钮除外）打开主面板；点击右上角 `−` 收起回一行。0.1.0-rc.2 到 0.1.5-alpha.1 没有 `main` 槽与 `layout.selectPanel`：卡片底部提示「完整面板在 设置 → Token 用量」，点击卡片不打开主面板，从「设置 → Token 用量」打开完整页面；预览卡仍可展开与收起。
- **状态记忆**：展开状态保存在 `localStorage` 的 `ddu.foot.expanded`（`'1'` 展开、`'0'` 收起），刷新或重启后保持。

### 主面板

在 0.1.5-alpha.2 及以后，完整页面是 `main` 槽中的主面板；在 0.1.0-rc.2 到 0.1.5-alpha.1 中，同一页面作为「设置 → Token 用量」设置页提供，内容与下面的结构相同。

主面板最大宽度 1180px、水平居中，从上到下依次为：

1. **标题栏**：标题、本地说明、最近一次扫描的更新时间与自动刷新状态。
2. **三张指标卡**：「近 7 天」（近 7 个自然日合计，含 7 日柱状小图、日均、调用次数、其中子代理 Token）、「今日缓存命中率」（命中率进度条与缓存读 / 输入 / 输出）、「历史累计」（全部已扫描记录之和、有记录天数与最早日期）。
3. **一年活跃热力图**：覆盖截至今天的滚动 365 天，周一至周日 7 行 × 53 列，格 16px、间距 5px；有记录日按 Token 数四分位分为 4 档蓝紫渐变（无记录日为底色），今天描边、峰值高亮；悬停某格时底部显示当日明细（日期、Token、调用次数、主会话、子代理），并显示浏览器原生提示；底部还有「少 → 多」图例。
4. **统计行**：今日、峰值、日均、累计、活跃天数。这里的日均、累计与活跃天数按热力图覆盖的滚动一年（365 天）计算；上面的「历史累计」指标卡才是全部记录之和。
5. **每日趋势**：整宽堆叠柱状图，可在「30 天」与「90 天」间切换（默认 30 天）；主会话与子代理分色，悬停某一天显示当日合计、主会话、子代理与调用次数。
6. **历史（按日）表**：按日期倒序，共 9 列——日期、主会话 / 子代理占比条、合计 Token、主会话、子代理、输入、输出、缓存读、调用；默认显示 14 行，有记录天数超过 14 天时可点「展开全部 N 天」查看全部，再点「收起」。
7. **口径说明**：页面底部的口径摘要。

历史表的合计 Token 包含输入、输出、缓存读与缓存写四项；表格没有单列缓存写，因此某天的「输入 + 输出 + 缓存读」可能小于「合计 Token」。

数值显示：达到亿级（≥ 1e8，即 ≥ 100M tokens）一律以 B 显示，最多保留两位小数并去掉尾随零——例如 602.82M tokens 显示为 0.6B，489.27M 显示为 0.49B，1.35B 保持 1.35B，18.82B 保持 18.82B；1M 到不足 100M 用 M（最多两位小数、去掉尾随零），千级用 K 并去掉尾随零，更小的值用整数。完整的精确值仍以千分位整数显示在大卡下方或悬停提示中。

## 统计口径

所有数字都来自本地会话日志，按运行 DSH 的机器本地日期（`YYYY-MM-DD`）归入当天，并且只统计下列事件中的用量字段。

| 项目 | 口径 |
|---|---|
| `assistant/message` | 取 `data.usage`；若缺失或为 `null`，则回退到 `data.stream` 中最后一个 usage 记录（新形状 `{ type: "chunk", chunk: { type: "usage", usage } }`，也兼容旧裸记录 `{ type: "usage", usage }`）。 |
| `assistant/attempt` | 新版（v2+）日志的尝试记录：取 `data.stream` 中最后一个 usage 记录；实际形状为 `{ type: "chunk", time, chunk: { type: "usage", usage } }`，也兼容旧裸记录 `{ type: "usage", usage }`。 |
| `assistant/chunk` | 旧版 v0/v1 的尝试记录（这些版本没有 `assistant/attempt`）：当 `data.chunk.type === "usage"` 时取 `data.chunk.usage`；事件带 `data.turn` / `data.step`，与 `assistant/attempt` 共用同一 `(turn, step)` 替换槽；同一槽位中用量相同的 `assistant/message` 只计一次。 |
| `compaction/summary` | 取 `data.usage`。 |
| 主会话 / 子代理归属 | `header.origin === "subagent"` 或 `header.delegationDepth > 0` 的会话计入子代理，其余计入主会话；两者同时汇总进 `all`。 |
| seeded 会话（v2+） | `header.isSeeded === true` 时，取最后一个 `data.inherited === true` 的 `session/end-seed` 的 `seq` 为边界：`seq <=` 边界的事件（继承段）跳过，只统计其后的自有部分。若该标记缺失，或其 `seq` 不是非负整数，则该会话本次不计入，计入 `decodeErrors`，下次扫描重试。 |
| seeded 会话（v0/v1） | 仅当头部没有 `isSeeded` 字段（`undefined`）且 `header.seedLength > 0` 时，才把 `seedLength` 当边界（继承的事件数量）：在 `seedLength` 那个 `seq` 上的 `session/end-seed` 是空标记，`seq <= seedLength` 的继承段跳过，只统计其后的自有事件；`isSeeded: false` 时不按 `seedLength` 截断。 |
| 同一 `(turn, step)` 替换 | `assistant/message` / `assistant/attempt` / `assistant/chunk` 带数字 `turn` 与 `step` 时，同一 `(turn, step)` 的重复记录以最后一次为准：先减去上一次记录，再加入本次；同一天、同一模型且四项用量完全相同的非零重复记录直接跳过；三类记录共用同一替换槽。 |
| `llm/retry-started` | 若 `turn`、`step` 与当前记录的槽位相同，则清空槽位；重试产生的用量作为新记录分别计入，不会被此前的记录替换掉。 |
| Token 字段 | `inputTokens` 是**非缓存输入**，计入 `i`；`outputTokens` 计入 `o`；`cacheReadTokens` 计入 `cr`；`cacheWriteTokens` 计入 `cw`。`reasoningTokens` 已包含在 `outputTokens` 中，不另行相加；`totalTokens` 不作为独立增量累加。 |
| 合计 | `total = i + o + cr + cw`（输入 + 输出 + 缓存读 + 缓存写）。调用数 `r` 是计入的用量样本数。 |
| 缓存命中率 | `cacheReadTokens / (inputTokens + cacheReadTokens + cacheWriteTokens)`，用于今日预览卡与「今日缓存命中率」指标卡。 |
| 按模型汇总 | 按 `provider` 与 `model` 的组合分组。provider/model 取自 `data.message.source`；缺失时回退到该会话最近一次 `request/header` 或 `request/context` 记录的路由。`compaction/summary` 优先使用自身的 `data.provider` / `data.model`，否则沿用当前路由。按模型汇总只出现在汇总接口的 `days[].models` 中，界面不展示。 |
| 全零用量 | 某一用量记录的四项（`inputTokens`、`outputTokens`、`cacheReadTokens`、`cacheWriteTokens`）全为 0 时不新增，也不计入调用次数；若同一 `(turn, step)` 槽此前已有一条非零记录、随后出现同槽全零记录，则减去并清空旧记录；变空的日期桶不会作为零用量日期出现；因此同一份日志在本版本下统计的「调用次数」可能比旧缓存（格式 version 2）略低，Token 合计不受零样本影响。 |
| 暂时无法解析的日志 | 读取、解压或解析失败的日志本次不更新；若此前有缓存则保留上一份结果，计入 `decodeErrors`，下次扫描重试。 |

与只统计 `assistant/message` 的工具相比，本插件额外覆盖尝试用量（新版 `assistant/attempt`、旧版 `assistant/chunk`）与 `compaction/summary`，因此统计值可能更高。

版本差异：旧版 v0/v1 日志没有 `assistant/attempt`，尝试用量由 `assistant/chunk` 提供；`compaction/summary`、`llm/retry-started`、`request/header`、`request/context` 从 0.1.0-rc.2 起就已存在，且与新版同形。

## 主题与皮肤

主题相关样式通过自定义属性表达：`.ddu-root` 与 `.ddu-foot-wrap` 上的 `--ddu-*` 变量定义浅色默认值，文字、分割线、悬浮底色等读取 DSH 的 `--dsw-alias-*` 语义变量（`--dsw-alias-label-primary/secondary/tertiary`、`--dsw-alias-border-l1/l2`、`--dsw-alias-bg-skeleton`、`--dsw-alias-interactive-bg-hover`），并带有静态兜底值；`body[data-ds-dark-theme]` 下覆盖深色值。

因此插件跟随 DSH 的浅色 / 深色主题，也能跟随通过 `--dsw-alias-*` 变量换肤的第三方皮肤（例如 skin-center）。热力图色阶、趋势柱与占比环等数据色系保持蓝紫系，不随皮肤改变。

## 配置与数据文件

插件没有可配置项，安装后即可使用；旧版 DSH 中完整页面注册为「设置 → Token 用量」设置页（见「安装」中的版本说明）。

| 项目 | 位置 / 说明 |
|---|---|
| 数据目录 | `$DSH_HOME`；未设置该环境变量时回退到 `~/.dsh` |
| 会话日志 | `$DSH_HOME/sessions` 下最多 4 层子目录中的 `session*.jsonl.zstd`（多帧 zstd：仅尾部最后一帧被截断时仍读前面完整帧；损坏帧——魔数/块非法、完整帧解压失败，或帧解压器未抛错但解压出的某行无法解析为 JSON 且含 U+FFFD 替换字符——该文件本次不更新并保留旧缓存，计入 `decodeErrors`，下次扫描重试；合法 JSON 字符串值中本来就含 U+FFFD 的文本（例如工具输出的乱码被如实保存）不受影响，正常计入）或未压缩纯文本 `session*.jsonl`；同一目录只读取版本号最高的一个（如 `session.v4.jsonl.zstd` 优先于 `session.jsonl`，`session.v3.jsonl.zstd` 等任意 `vN` 都识别），同一代际的 `.jsonl` 与 `.jsonl.zstd` 并存时优先 `.zstd` |
| 缓存文件 | `$DSH_HOME/cache/dsh-daily-usage/usage-cache.json`（缓存格式版本为 3；仅当缓存缺失/损坏/版本不符、本次有文件被重新解析成功，或有会话文件新增/删除导致结果集合变化时才重写整份缓存；先写临时文件再原子 `rename`，失败会清理临时文件并保留旧数据；空闲重扫不重写、不改变缓存文件）；删除后下次扫描会全量重建 |
| 汇总接口 | `GET /dsh-daily-usage/api/summary`（沿用宿主默认认证，未认证返回 401），响应 `cache-control: no-store` |

主面板每 5 秒、预览卡每 30 秒请求一次汇总接口；后台扫描每 60 秒触发一次。响应没有变化且本地日期未跨天时，主面板不更新状态、不重渲染，预览卡不重写 DOM；本地日期跨天后会强制刷新一次（今日行与高亮跟随本地日期）。页头「更新于」显示 `updatedAt`（最近一次扫描完成的时刻），随扫描完成约每分钟推进一次。

### 汇总接口响应

`GET /dsh-daily-usage/api/summary` 只返回聚合结果，不返回逐条消息或原始日志。

| 字段 | 类型 | 说明 |
|---|---|---|
| `status` | string | 扫描状态：`idle`、`scanning`、`ready` 或 `error` |
| `progress` | `{ done, total }` | 扫描进度，供首次扫描显示。扫描期间分两段推进：目录遍历约占前 30%，文件解析约占后 70%；进度消息约每 200 个工作单元一条。 |
| `error` | string? | 扫描级错误信息（正常时省略） |
| `updatedAt` | number | 最近一次扫描完成的时刻（毫秒）；每次扫描完成都会推进（空闲重扫也推进）。页头「更新于」显示的就是它。 |
| `dataUpdatedAt` | number | 最近一次缓存被成功写入的时刻（毫秒）；本次扫描没有文件被重新解析、也没有文件被新增或删除时保持不变。 |
| `days` | array | 按日期倒序的每日聚合 |
| `originCounts` | `{ root, subagent }` | 已纳入统计的主会话 / 子代理会话文件数 |
| `decodeErrors` | number | 暂无法解析的日志数量；若有旧缓存则保留上一份结果，并在下次扫描重试 |

`days[]` 的每一项：

| 字段 | 说明 |
|---|---|
| `date` | 本地日期 `YYYY-MM-DD` |
| `all` | 当日全部用量桶 |
| `root` | 当日主会话用量桶 |
| `sub` | 当日子代理用量桶 |
| `models` | 当日全部用量的按模型汇总数组，元素为 `{ key, i, o, cr, cw, r, total }`，`key` 为 `provider` 与 `model` 的组合键，按 `total` 降序 |

每个用量桶包含 `i`（输入 / `inputTokens`）、`o`（输出 / `outputTokens`）、`cr`（缓存读 / `cacheReadTokens`）、`cw`（缓存写 / `cacheWriteTokens`）、`r`（调用数）、`total`（`i + o + cr + cw`）。

## 兼容性与已知限制

### 已验证环境

- 实测环境：DSH 桌面版 **0.3.0-rc.5** 与 **0.4.0-rc.1**，Windows。
- 版本范围：`package.json` 顶层 `engines.dsh: ">=0.1.0-rc.2"`（只设下限、不设上限）、`engines.node: ">=22.19.0"`（DSH 自带 Node 24）。
- 运行依赖：宿主端为纯 ESM，零第三方依赖；zstd 解压使用 Node 内置 `zlib` 的 `zstdDecompressSync`。
- 旧版兼容性依据：对旧版 npm 包源码的核对，以及旧格式日志样本（v0/v3/v4）的离线验证；未在每个旧版本上逐一真机启动验证。
- macOS 与 Linux 未验证：宿主端代码只使用 Node 内置模块，没有 Windows 专有调用，但未在这两个平台实测。

### 已知限制

- **日志范围**：只读 `$DSH_HOME/sessions` 下最多 4 层子目录中匹配 `session*.jsonl.zstd` 或 `session*.jsonl` 的文件；同一目录只取版本号最高的一个（如 `session.v4.jsonl.zstd` 优先于 `session.jsonl`），同一代际的 `.jsonl` 与 `.jsonl.zstd` 并存时优先 `.zstd`；已移出 `sessions` 的归档不计。`.jsonl.zstd` 支持多帧 zstd：仅尾部最后一帧被截断（写入中）时仍读取前面的完整帧；损坏帧——魔数/块非法、完整帧解压失败，或帧解压器未抛错但解压出的某行无法解析为 JSON 且含 U+FFFD 替换字符——该文件本次不更新并保留旧缓存（若有）、计入 `decodeErrors`，下次扫描重试；合法 JSON 字符串值中本来就含 U+FFFD 的文本（例如工具输出的乱码被如实保存）不受影响，正常计入（只有 `JSON.parse` 失败且含 U+FFFD 的行才判损坏）；未压缩的纯文本 `.jsonl`（`compression: none`）按 UTF-8 读取。
- **缓存与写回规则**：后续扫描只重新解析 mtime 或 size 发生变化的文件（其余复用缓存中的折叠结果）；若文件被改写但 mtime 与 size 都不变，不会重新解析。整份缓存只在以下情况重写：缓存缺失、损坏或版本号不是 3；本次有文件被重新解析成功（包括 mtime 变化但折叠结果相同）；或有会话文件被删除/新增导致结果集合变化。重写先写临时文件再原子 `rename`，失败会清理临时文件、保留旧数据，并通过汇总接口的 `status: "error"` / `error` 报告（页面显示扫描失败）。空闲重扫不重写缓存、不改变缓存文件。
- **首次扫描较慢**：首次启用或缓存为空时执行全量扫描；本机 4244 个会话文件、约 1.7 GB 压缩日志的冷扫描实测约 40 秒（4 个子 worker；旧的单线程 110–155 秒不再代表现版本），耗时随会话数量与机器变化。冷扫描分片并行与兜底重试的规则见「使用」开头；首次全量扫描期间页面仍显示扫描中状态与进度，不展示部分结果，完成后一次性显示。
- **解析失败的处理**：暂时无法读取、解压或解析的日志本次不更新，若有旧缓存则保留上一次结果，计入 `decodeErrors` 并在下次扫描重试；若首次读取就失败，则暂无该日志的数据。`header.isSeeded === true` 的 seeded 会话若缺少 `data.inherited === true` 的 `session/end-seed` 边界标记，或其 `seq` 不是非负整数，同样本次不计入并计入 `decodeErrors`、下次扫描重试（v2+ 规则；v0/v1 仅在头部没有 `isSeeded` 字段时使用 `header.seedLength`）。
- **路由缺失**：`assistant/message` / `assistant/attempt` / `assistant/chunk` 若完全没有可用的 provider 路由信息，则无法归属模型，该条不计入；`compaction/summary` 缺少路由时归入 `unknown`。
- **不是账单**：统计值来自会话日志中记录的用量字段，不等同于计费账单；`totalTokens` 不作为独立增量累加，缓存写入计入合计。
- **界面文案**：界面文案当前为中文。

## 开发

```text
dsh-daily-usage/
├─ package.json        包清单与 DSH 元数据（engines、scripts、bundle patch、client platform、exports）
├─ cordis.patch.yml    向 profile 插入本插件 entry 的 bundle patch
├─ host.js             宿主端入口：调度扫描 worker、保存聚合摘要与扫描状态、注册汇总路由
├─ scan-worker.js      worker 线程：遍历与解析会话日志、折叠用量、冷扫描分片并行、空闲不写缓存、完成后只回传聚合摘要
├─ aggregate.js        按日聚合 `buildDays(doc)` 与来源计数 `countOrigins(files)`，由 scan-worker.js 调用，测试用它做对照
├─ client.js           浏览器端：注入样式、注册完整页面（主面板或旧版设置页）与左下角预览卡
├─ test/scan.test.mjs  扫描与口径测试（npm test）
├─ test/helpers.mjs    测试辅助：合成会话日志样本
├─ assets/light.png、dark.png         主面板浅色 / 深色截图
├─ assets/foot-card.png、icon-180.png 预览卡截图与图标
├─ README.md、README.en.md            中英文文档
├─ LICENSE                             MIT 许可证
└─ .gitignore                          忽略规则
```

没有构建步骤，发布的就是仓库中的源文件（`package.json` 的 `files` 列出 `host.js`、`client.js`、`scan-worker.js`、`aggregate.js`、`cordis.patch.yml`、`assets`、`README.md`、`README.en.md` 与 `LICENSE`）。在源码仓库中运行测试，需要 Node ≥ 22.19.0（`engines.node`），无第三方依赖：

```sh
npm test
```

`npm test` 由 `package.json` 的 `scripts.test` 定义为 `node --test test/scan.test.mjs`；测试入口是 `test/scan.test.mjs`，覆盖统计口径、旧版日志格式、损坏帧、缓存写回规则（空闲不重写、删除后移除、写失败无残留临时文件）、分片与串行结果一致等。

宿主端改动重载插件后生效；宿主端热更新不会重新打包浏览器端 bundle，修改 `client.js` 后需要把更新后的文件同步到 profile 中已安装的副本，并触发一次配置重载或重启 DSH。

## License

MIT
