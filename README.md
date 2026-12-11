# Pinpoint · AI 控件指认器

一个 Tampermonkey 用户脚本：按 `Ctrl+Shift+Alt+C` 在网页上点选任意控件，输出一段可直接粘贴给 AI 的**单行 JSON 事实包**。它解决的是“我说的是这个按钮，但 AI 不知道是哪个”的指代问题。

## 特性

- **点选即输出**：高亮跟随鼠标，点击锁定；可递归进入开放的 Shadow DOM。
- **只输出 JSON**：压缩成一行，放在 `json` 代码块里；没有摘要、标题、角色中文名或“注意”提示。
- **稳定锚点优先**：`data-*`、稳定 `id`、`aria-label`、`name` 优先，`nth-of-type` 路径只做最后兜底。
- **统一事实包**：所有控件都输出同一套 `pinpoint.facts.v1` schema，不按锚点强度裁剪。
- **候选定位器**：同时给出多条选择器及当前文档命中数，让 AI 自己判断哪条更稳。
- **代码搜索标识符**：提取 `id`、`data-testid`、`aria-label`、`placeholder`、`name`、文本、`href`、`title`、`alt`，方便回到源码 grep。
- **备注气泡**：点击后在鼠标附近弹出一个小浮层，只包含可选备注与复制按钮。
- **可配置点击行为**：在 Tampermonkey 的脚本菜单里切换“直接复制”或“显示备注浮层”，设置持久化。
- **全本地**：不发起网络请求，不写入页面存储；除复制动作外不修改页面内容。

## 安装

需要先安装 Tampermonkey（或兼容的用户脚本管理器）。

```bash
pnpm install
pnpm build
```

构建产物是 `dist/pinpoint.user.js`。在浏览器中打开该文件，或在用户脚本管理器中新建脚本并粘贴内容。

> 0.3.0 起使用 `GM_getValue` / `GM_setValue` / `GM_registerMenuCommand`，从旧版本升级后需要重新安装或确认新的授权。

## 使用

1. 在任意网页按 `Ctrl+Shift+Alt+C`，进入选择模式。
2. 移动鼠标查看高亮，点击目标控件。
3. 默认弹出备注气泡：
   - 备注可选；不填就直接复制。
   - 点“复制”，或按 `Ctrl/Cmd + Enter`。
   - 点 `×` 或按 `Esc` 关闭并退出。

| 操作 | 效果 |
| --- | --- |
| `Ctrl+Shift+Alt+C` | 进入选择模式 / 退出 |
| `Esc` | 退出选择模式或关闭气泡 |
| `Ctrl/Cmd + Enter` | 气泡内复制 |
| `Enter` | 备注内换行 |

### Tampermonkey 菜单设置

Tampermonkey 扩展菜单 → 当前脚本 → 菜单命令：

```text
点击后：显示备注浮层（切换为直接复制）
输出围栏：包含（切换为不包含）
```

两项设置都通过 `GM_setValue` 持久化：

- **点击行为**：`显示备注浮层`（默认）或 `直接复制`。
- **输出围栏**：默认包含 `json` 代码块；关闭后只复制一行纯 JSON，适合要求裸 JSON 的工具。

菜单命令标签会随当前设置更新。若脚本管理器不支持 `GM_unregisterMenuCommand`，菜单标签保持静态，但切换仍然有效。

## 输出

默认输出形式：

`````text
````json
{"schema":"pinpoint.facts.v1","capture":{"url":"https://example.com/chat","title":"示例页"},"target":{"tag":"div","name":{"value":"开启新对话","source":"aria-label","approximate":false}},"note":"改悬停颜色"}
````
`````

关闭围栏后：

```text
{"schema":"pinpoint.facts.v1","capture":{"url":"https://example.com/chat","title":"示例页"},"target":{"tag":"div"},"note":"改悬停颜色"}
```

- JSON 压缩为一行，减少输入 token。
- 默认使用 4 个反引号；值里出现反引号时会自动加长围栏，避免提前闭合。
- 可在 Tampermonkey 菜单关闭围栏，关闭后输出一行纯 JSON，不再包代码块。
- 没有备注时不输出 `note` 字段。
- 上面示例省略了大部分事实字段；真实输出包含完整 schema。

### 事实包字段

| 字段 | 内容 |
| --- | --- |
| `schema` | `pinpoint.facts.v1` |
| `capture` | URL（去掉 query/hash）、标题、视口、滚动、DPR |
| `locator` | 当前首选定位器（人读形式） |
| `target` | 标签、role/name 及来源、文本、rect、属性、aria/data、状态、关键样式、直接子节点摘要、命中栈 |
| `parent` | 父容器尺寸、`position`、`fixed`、到视口四边距离 |
| `ancestors` | 最多 6 层祖先的标签、role、显式 label、id/testId、文本、尺寸、position |
| `siblings` | 同级索引、同类索引、前后相邻节点摘要 |
| `landmarks` / `heading` / `nearestText` | 地标链、最近标题区、最近紧凑文本 |
| `locatorCandidates` | 最多 6 条候选选择器 + `kind` / `stable` / `matches` |
| `identifiers` | 可回代码搜索的 id、testId、label、placeholder、name、文本、href、title、alt |
| `limits` | 不可采集项、截断标记、URL 与 class 的处理策略 |
| `note` | 可选备注，仅在填写时出现 |

事实包只记录测到的内容，不输出“这是图标按钮 / tab / 菜单项”之类需要模型判断的结论。控件类型、定位器选择、是否值得改代码，都由下游模型决定。

### 字段来源与近似

- `role.source`：`aria`（显式 `role`）、`implicit`（标签隐式角色）、`none`。
- `name.source`：`aria-labelledby`、`aria-label`、`label`、`alt`、`value`、`placeholder`、`selected-option`、`title`、`text`、`none`。
- `name.approximate` 为 `true` 表示名称来自可见文本回退，不是显式标签。
- `limits` 会说明 iframe、closed shadow、事件监听器、无障碍树、canvas、伪元素等边界；截断字段使用 `*Truncated` / `*Capped` 标记，不会静默丢数据。

### 代码搜索

`identifiers` 和 `locatorCandidates` 是回源码的主要入口。`class` 会保留但标记 `classNames: "may-be-generated"`；`href` 会去掉 query/hash，避免把 token 带进输出。输入框的 `value` 不采集。

## 开发

```bash
pnpm dev        # Vite 开发服务器（vite-plugin-monkey 提供装载入口）
pnpm watch      # 持续构建 dist/pinpoint.user.js
pnpm test       # Vitest + jsdom
pnpm lint       # Biome
pnpm build      # 生产构建
```

模块边界：

- `config`：配置与状态工厂，不持有 DOM。
- `settings`：点击行为的读写与归一化。
- `accessibility`：可访问名称、名称来源与隐式角色。
- `locator`：选择器、候选定位器、语义祖先与布局测量。
- `facts`：统一事实包采集。
- `format`：单行 JSON 代码块输出。
- `ui`：Shadow DOM 高亮、气泡与位置计算。
- `main`：顶层 frame 守卫、状态机、菜单设置与事件绑定。

## 已知边界

- 只在顶层 frame 安装；跨域或同域 iframe 内的控件不会被选中。
- 只进入开放的 Shadow DOM；`closed` 模式无法遍历。
- 浏览器无障碍树、真实事件监听器、canvas/视频像素、伪元素无法采集；可访问名称是近似计算。
- 事实包有固定上限：祖先 6 层、直接子节点 10 个、候选定位器 6 条、标识符每类 8 个、文本 120 字；超出时标记截断。
- 复制依赖 Clipboard API；权限被拒时退回 `execCommand('copy')`，两者都失败时静默关闭。
- 严格 CSP 页面可能拦截 Shadow DOM 内的内联样式，此时功能仍可用但高亮/气泡样式可能不完整。
- 菜单命令依赖 Tampermonkey 的 GM API；不支持时脚本仍可运行，默认使用备注气泡。

## 隐私

脚本在页面本地运行，只读取当前 DOM 并写入系统剪贴板。没有网络请求、远程配置或遥测。

事实包会包含页面文本、属性和布局信息；URL 的 query/hash 与输入框 `value` 会被排除，但粘贴前仍应确认内容适合发送给目标模型。`class` 与 `data-*` 可能包含业务或环境信息。

## License

MIT
