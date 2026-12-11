# Pinpoint · AI 控件指认器

一个 Tampermonkey 用户脚本：按 `Ctrl+Shift+Alt+C` 在网页上点选任意控件，生成一段可以直接粘贴给 AI 的控件描述。它解决的是“我说的是这个按钮，但 AI 不知道是哪个”的指代问题。

## 特性

- **点选即描述**：高亮跟随鼠标，点击锁定；可递归进入开放的 Shadow DOM。
- **稳定锚点优先**：`data-*`、稳定 `id`、`aria-label`、`name` 优先，`nth-of-type` 路径只做最后兜底。
- **弱锚点降级**：三层都落空时，输出标题区、地标链、附近文本、视口百分比与尺寸，以及父容器的尺寸、`position` 与 `fixed` 状态。
- **语义补全**：没有声明 `role` 的图标 `div` / `span`，会依据 `aria-label` 与可点击线索推断为“图标按钮”。
- **定位强度与唯一性**：面板显示强/中/弱徽标；稳定选择器命中多个时提示“不唯一，谨慎使用”。
- **三种输出**：给 AI、极简、JSON；可以附加一句自定义备注。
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

给 AI：

```text
请把下面这个控件当作我所说的“这个控件”：

- 页面：AI 控件指认器 UX 设计 - DeepSeek
- 元素：div（未声明 role 的 div，通过 aria-label 表达图标按钮语义，疑似可点击）
- 可访问名称：开启新对话
- 定位：div[aria-label="开启新对话"]
```

极简：

```text
我说的是“开启新对话”图标按钮（div[aria-label="开启新对话"]）。
```

弱锚点（没有任何稳定锚点，也没有可访问名称、`role` 或语义祖先）：

```text
- 定位：main > div:nth-of-type(2) > div > div > span（弱锚点，路径依赖页面结构）
- 所在标题区：AI 控件指认器 UX 设计
- 所在区域：主区域 › 侧栏“对话历史”
- 附近文本：开启新对话
- 位置：视口约 (18%, 6%)，尺寸 32×32px
- 父级容器：div，尺寸 34×292px，position: fixed，是否 fixed：是
- 父级视口：left 990px / top 200px / 距右 0px / 距底 276px
- 注意：该控件无稳定语义锚点，建议在备注里补充它长什么样 / 在哪个位置
```

JSON：

```json
{
  "page": {
    "title": "AI 控件指认器 UX 设计 - DeepSeek",
    "url": "https://example.com/chat"
  },
  "element": {
    "tag": "div",
    "name": "开启新对话",
    "locator": "div[aria-label=\"开启新对话\"]"
  },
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

自身选择器稳定时直接使用自身；祖先只是可选前缀（`祖先选择器 内的 自身选择器`）。只有自身与祖先都没有锚点时，才退回 DOM 路径。这样 `aria-label`、`data-testid` 这类强锚点不会被页面层级变化轻易破坏。

“更多信息”里的匹配数量来自对自身选择器的 `querySelectorAll`。大于 1 时说明锚点不足以唯一定位，需要换一个更强的锚点，或在备注里补充“侧栏最上面那个”之类的空间信息。弱锚点的选择器只是纯标签，命中数没有定位意义，因此不展示“唯一”。

### 定位强度

- **强**：自身选择器含稳定锚点（`data-*`、稳定 `id`、`aria-label`、`name` 等）。
- **中**：自身不稳定，但有稳定的语义祖先，或元素本身带 `role` / 可访问名称。
- **弱**：以上都不满足。除了路径，还会采集：
  - 最近的 `h1`–`h6` / `role="heading"` 标题区；
  - 从内到外的地标链（`main`、`nav`、`aside`、`section`、`dialog` 等及其显式 `aria-label`）；
  - 最近一段不超过 120 字的邻近文本；
  - 控件中心的视口百分比与像素尺寸；
  - 父容器的尺寸、`position` 计算值、是否 `fixed`，以及父容器到视口四边的距离。

父容器信息用于补足纯坐标表达不了的布局语义。例如“宽度 34px、`position: fixed`、距右 0px”可以直接让 AI 推断出“固定在右缘的竖条”，而不是让它去猜 98% 的横坐标意味着什么。

弱锚点会同时显示红色“定位强度：弱”徽标，并自动聚焦备注框，提示补充控件的外观或位置。

`roleGuess` 只处理没有 `role` 的 `div` / `span`：有 `aria-label` 或 `aria-labelledby`，并且带 `tabindex`、内联点击处理器或 `cursor: pointer` 时，描述为“疑似可点击的图标按钮”；否则只说明它通过 aria 属性表达交互语义。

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
- `accessibility`：可访问名称与隐式角色。
- `locator`：选择器、定位器、语义祖先与元素描述。
- `format`：三种输出格式的纯函数。
- `ui`：Shadow DOM 的 overlay 与结果面板，只负责渲染和事件转发。
- `main`：顶层 frame 守卫、状态机、事件绑定与复制。

## 已知边界

- 只在顶层 frame 安装；跨域或同域 iframe 内的控件不会被选中。
- 只进入开放的 Shadow DOM；`closed` 模式无法遍历。
- `canvas`、视频画面等没有对应 DOM 子节点的内容无法描述。
- 复制依赖 Clipboard API；权限被拒时退回 `execCommand('copy')`，两者都失败时静默关闭面板。
- 严格 CSP 页面可能拦截 Shadow DOM 内的内联样式，此时功能仍可用但高亮/面板样式可能不完整。

## 隐私

脚本在页面本地运行，只读取当前 DOM 并写入系统剪贴板。没有网络请求、远程配置或遥测。

## License

MIT
