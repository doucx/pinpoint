# Pinpoint · AI 控件指认器

一个 Tampermonkey 用户脚本：按 `Ctrl+Shift+Alt+C` 在网页上点选任意控件，生成一段可以直接粘贴给 AI 的控件描述与事实包。它解决的是“我说的是这个按钮，但 AI 不知道是哪个”的指代问题。

## 特性

- **点选即描述**：高亮跟随鼠标，点击锁定；可递归进入开放的 Shadow DOM。
- **稳定锚点优先**：`data-*`、稳定 `id`、`aria-label`、`name` 优先，`nth-of-type` 路径只做最后兜底。
- **统一事实包**：强、中、弱锚点都输出同一套 `pinpoint.facts.v1` schema，不按强度裁剪字段。
- **候选定位器**：同时给出多条选择器及当前文档命中数，让 AI 自己判断哪条更稳。
- **代码搜索标识符**：提取 `id`、`data-testid`、`aria-label`、`placeholder`、`name`、文本、`href`、`title`、`alt`，方便回到源码 grep。
- **布局与边界事实**：父容器尺寸、`position`、`fixed`、视口偏移、地标、标题区、截断标记与不可采集声明。
- **三种输出**：给 AI（摘要 + 事实包）、极简、JSON。
- **全本地**：不发起网络请求，不写入页面存储；除复制动作外不修改页面内容。

## 安装

需要先安装 Tampermonkey（或兼容的用户脚本管理器）。

```bash
pnpm install
pnpm build
```

构建产物是 `dist/pinpoint.user.js`。在浏览器中打开该文件，或在用户脚本管理器中新建脚本并粘贴内容。

## 使用

1. 在任意网页按 `Ctrl+Shift+Alt+C`，进入选择模式。
2. 移动鼠标查看高亮与控件名称，点击目标控件锁定。
3. 在右下角面板中填写备注、选择输出格式，点击“复制给 AI”。

| 操作 | 效果 |
| --- | --- |
| `Ctrl+Shift+Alt+C` | 进入选择模式 / 退出 |
| `Esc`（选择模式） | 退出 |
| `Esc`（已锁定） | 返回选择模式；备注框聚焦时先取消聚焦 |
| `Enter`（已锁定，非备注框） | 复制并退出 |
| `Ctrl/Cmd + Enter` | 在备注框内复制并退出 |
| 点击面包屑 | 改选祖先节点 |

## 输出示例

给 AI：前面是简短人读摘要，后面是完整的 JSON 事实包。

`````text
请把下面这个控件当作我所说的“这个控件”：

- 页面：AI 控件指认器 UX 设计 - DeepSeek
- 元素：div
- 可访问名称：开启新对话
- 定位：aside[aria-label="侧栏"] 内的 div[aria-label="开启新对话"]

- 事实（pinpoint.facts.v1）：

````json
{
  "schema": "pinpoint.facts.v1",
  "capture": { "url": "https://example.com/chat", "title": "AI 控件指认器 UX 设计 - DeepSeek", "viewport": { "w": 1440, "h": 900 }, "scroll": { "x": 0, "y": 0 }, "devicePixelRatio": 2 },
  "locator": "aside[aria-label=\"侧栏\"] 内的 div[aria-label=\"开启新对话\"]",
  "target": {
    "tag": "div",
    "role": { "value": "", "source": "none" },
    "name": { "value": "开启新对话", "source": "aria-label", "approximate": false },
    "text": "开启新对话",
    "rect": { "x": 1406, "y": 300, "w": 34, "h": 292, "right": 1440, "bottom": 592 },
    "attributes": { "aria-label": "开启新对话", "tabindex": "0" },
    "states": { "disabled": false, "checked": null, "selected": null, "ariaExpanded": null },
    "style": { "display": "block", "position": "static", "cursor": "pointer", "overflowY": "visible" },
    "children": [{ "tag": "svg" }],
    "childCount": 1
  },
  "parent": { "tag": "div", "width": 34, "height": 292, "position": "fixed", "fixed": true, "left": 1406, "top": 300, "right": 0, "bottom": 308 },
  "ancestors": [{ "tag": "aside", "label": "侧栏", "width": 34, "height": 292, "position": "fixed" }],
  "locatorCandidates": [
    { "selector": "div[aria-label=\"开启新对话\"]", "kind": "aria-label", "stable": true, "matches": 1 },
    { "selector": "aside[aria-label=\"侧栏\"] div[aria-label=\"开启新对话\"]", "kind": "scoped", "stable": true, "matches": 1 },
    { "selector": "body > div > aside > div", "kind": "path", "stable": false, "matches": 1 }
  ],
  "identifiers": { "labels": ["开启新对话", "侧栏"], "texts": ["开启新对话"] },
  "limits": { "shadow": "open-only", "iframes": "excluded", "eventListeners": "unavailable", "accessibilityTree": "approximate", "pseudoElements": "not-captured", "hitTest": "available", "ancestorsTruncated": false, "childrenTruncated": false, "textTruncated": false }
}
````
`````

> 示例做了字段删减；真实输出会包含全部 schema 字段。字段含义和截断标记见“事实包”一节。

极简：

```text
我说的是侧栏里的“开启新对话”div（aside[aria-label="侧栏"] 内的 div[aria-label="开启新对话"]）。
```

JSON 格式直接输出事实包，并在有备注时附加 `note`：

```json
{
  "schema": "pinpoint.facts.v1",
  "capture": { "url": "https://example.com/chat", "title": "AI 控件指认器 UX 设计 - DeepSeek" },
  "target": { "tag": "div", "name": { "value": "开启新对话", "source": "aria-label", "approximate": false } },
  "note": "把悬停颜色改成品牌色"
}
```

## 定位策略

定位器按以下优先级生成，越靠前越不依赖页面结构：

1. `data-testid` / `data-test` / `data-qa` / `data-cy` / `data-automation-id`
2. 稳定 `id`（排除纯数字、长哈希、React `:r1:` 形式）
3. `aria-label`
4. `name`
5. `placeholder` / `alt`
6. `type` / `role`
7. 语义祖先前缀 + 相对路径
8. 从元素到 `BODY` 的 `nth-of-type` 路径

自身选择器稳定时直接使用自身；祖先只是可选前缀（`祖先选择器 内的 自身选择器`）。只有自身与祖先都没有锚点时，才退回 DOM 路径。

事实包里的 `locatorCandidates` 会同时保留多条候选（属性、id、aria-label、name、自身、祖先前缀、路径），每条都附当前文档的 `matches`。脚本不再替模型选“唯一正确”的那条。

## 事实包

所有元素都生成同一套字段，固定上限，不按定位强度裁剪：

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

事实包只记录测到的内容，不输出“这是图标按钮 / tab / 菜单项”之类需要模型判断的结论。控件类型、定位器选择、是否值得改代码，都由下游模型决定。

面板仍保留“定位强度：强/中/弱”徽标和弱锚点备注聚焦，作为人读提示；这些标记不写入 `facts`，也不进入给 AI 的事实包。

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
- `accessibility`：可访问名称、名称来源与隐式角色。
- `locator`：选择器、候选定位器、语义祖先与布局测量。
- `facts`：统一事实包与元素摘要。
- `format`：三种输出格式的纯函数。
- `ui`：Shadow DOM 的 overlay 与结果面板，只负责渲染和事件转发。
- `main`：顶层 frame 守卫、状态机、事件绑定与复制。

## 已知边界

- 只在顶层 frame 安装；跨域或同域 iframe 内的控件不会被选中。
- 只进入开放的 Shadow DOM；`closed` 模式无法遍历。
- 浏览器无障碍树、真实事件监听器、canvas/视频像素无法采集；可访问名称是近似计算。
- 伪元素、closed shadow、iframe 等未采集项会在 `limits` 中声明。
- 事实包有固定上限：祖先 6 层、直接子节点 10 个、候选定位器 6 条、标识符每类 8 个、文本 120 字；超出时标记截断。
- 复制依赖 Clipboard API；权限被拒时退回 `execCommand('copy')`，两者都失败时静默关闭面板。
- 严格 CSP 页面可能拦截 Shadow DOM 内的内联样式，此时功能仍可用但高亮/面板样式可能不完整。

## 隐私

脚本在页面本地运行，只读取当前 DOM 并写入系统剪贴板。没有网络请求、远程配置或遥测。

事实包会包含页面文本、属性和布局信息；URL 的 query/hash 与输入框 `value` 会被排除，但粘贴前仍应确认内容适合发送给目标模型。`class` 与 `data-*` 可能包含业务或环境信息。

## License

MIT
