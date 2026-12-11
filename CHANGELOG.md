# Changelog

本项目的重要变更记录在此文件中。

## [0.3.1] - 2026-12-11

### Added

- Tampermonkey 菜单新增“输出围栏”开关：默认包含 `json` 代码块，关闭后输出一行纯 JSON。
- 围栏长度会根据 JSON 内容里的反引号数量自动调整。

## [0.3.0] - 2026-12-11

### Changed

- 输出改为单行 JSON 事实包，放在 4 个反引号的 `json` 代码块中；移除摘要、极简与格式选择。
- 备注气泡改为在鼠标附近弹出，只保留备注框、复制与关闭。
- 移除面包屑、summary、定位强度、更多信息和格式选择 UI。
- 新增 Tampermonkey 菜单设置：点击后“显示备注浮层”（默认）或“直接复制”，通过 GM API 持久化。

### Added

- `settings`：点击行为读写、归一化与菜单标签。
- `ui/position`：气泡翻转与视口夹取。
- 直接复制模式：点击后不打开气泡，立即复制单行 JSON。

### Removed

- 页面内的人读摘要、定位强度徽标、候选详情面板。
- AI / 极简 / JSON 三种格式的选择状态。

## [0.2.0] - 2026-12-11

### Changed

- 所有锚点统一输出 `pinpoint.facts.v1` 事实包，不再按强/中/弱裁剪字段。
- “给 AI”格式改为简短摘要 + 完整 JSON 事实包；JSON 格式直接输出事实包。
- 面板“更多信息”改为展示候选定位器、标识符、地标与事实边界。

### Added

- `capture`、`target`、`parent`、`ancestors`、`siblings`、`landmarks`、`heading`、`nearestText`、`locatorCandidates`、`identifiers`、`limits` 等事实字段。
- 多条候选定位器及其当前文档命中数。
- 可回代码搜索的标识符提取（id、testId、label、placeholder、name、文本、href、title、alt）。
- 可访问名称来源与近似标记。
- 固定上限与显式截断标记。

### Removed

- AI 输出中的启发式控件类型（`roleGuess`）与定位强度标签。
- 仅弱锚点才生成的 fallback 文本块。

## [0.1.2] - 2026-12-11

### Added

- 弱锚点 fallback 增加父容器上下文：尺寸、`position` 计算值、是否 `fixed`，以及到视口四边的距离。
- 面板“更多信息”和给 AI 输出同步展示父级布局信息。

## [0.1.1] - 2026-12-11

### Added

- 无稳定锚点时的降级描述：标题区、地标链、附近文本、视口百分比与尺寸。
- 面板定位强度徽标；弱锚点自动聚焦备注框并隐藏无意义的“唯一”提示。

### Fixed

- 容器标签只读取显式 aria 标签，避免把整页可见正文当成区域名称。

## [0.1.0] - 2026-12-11

### Added

- 按 `Ctrl+Shift+Alt+C` 进入控件选择模式，支持高亮跟随、点击锁定与面包屑改选。
- 定位器生成：稳定锚点（`data-*`、稳定 `id`、`aria-label`、`name`）优先，语义祖先作为可选前缀，DOM 路径仅作兜底。
- 无 `role` 的图标 `div` / `span` 语义推断。
- 选择器唯一性检测与面板提示。
- 给 AI、极简、JSON 三种输出格式，支持自定义备注。
- Shadow DOM 隔离的高亮层、toast 与结果面板。
- 基于 Vite、`vite-plugin-monkey`、Biome 与 Vitest 的工程化构建和回归测试。
