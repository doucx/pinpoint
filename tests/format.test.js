import { beforeEach, describe, expect, it } from 'vitest';
import { buildOutput, elementLabel } from '../src/format.js';
import { describe as describeElement } from '../src/locator.js';

const PAGE_TITLE = 'AI 控件指认器 UX 设计 - DeepSeek';

function pick(html, selector = '[aria-label]', rect = null, parent = null) {
  document.body.innerHTML = html;
  document.title = PAGE_TITLE;
  const el = document.querySelector(selector);
  if (rect) el.getBoundingClientRect = () => rect;
  if (parent) {
    const parentEl = el.parentElement;
    if (parent.position) parentEl.style.position = parent.position;
    if (parent.rect) parentEl.getBoundingClientRect = () => parent.rect;
  }
  return describeElement(el);
}

beforeEach(() => {
  document.body.innerHTML = '';
  document.title = '';
});

describe('elementLabel', () => {
  it('把带 roleGuess 的 div/span 展示为图标按钮', () => {
    expect(elementLabel({ tag: 'div', roleGuess: '疑似可点击' })).toBe('图标按钮');
    expect(elementLabel({ tag: 'div', roleGuess: '' })).toBe('div');
    expect(elementLabel({ tag: 'button', roleGuess: '不适用' })).toBe('按钮');
  });
});

describe('给 AI 格式', () => {
  it('包含语义提示、名称、区域与定位，且不重复可见文本', () => {
    const info = pick(
      `
      <aside aria-label="侧栏">
        <div aria-label="开启新对话" tabindex="0">开启新对话</div>
      </aside>
    `,
      'div[aria-label="开启新对话"]',
    );

    const output = buildOutput(info);

    expect(output).toContain('请把下面这个控件当作我所说的“这个控件”：');
    expect(output).toContain(
      '- 元素：div（未声明 role 的 div，通过 aria-label 表达图标按钮语义，疑似可点击）',
    );
    expect(output).toContain('- 可访问名称：开启新对话');
    expect(output).toContain('- 所在区域：侧栏');
    expect(output).toContain('- 定位：aside[aria-label="侧栏"] 内的 div[aria-label="开启新对话"]');
    expect(output).not.toContain('- 可见文本：');
    expect(output).not.toContain('- 角色：');
  });

  it('弱锚点输出标题区、地标、附近文本与视口位置', () => {
    const info = pick(
      `
        <main>
          <h1>页面标题</h1>
          <div class="weak-zone">
            <p>附近说明</p>
            <div><div><span class="weak-target"></span></div></div>
          </div>
        </main>
      `,
      '.weak-target',
      { left: 100, top: 50, width: 32, height: 32 },
      { position: 'fixed', rect: { left: 990, top: 200, width: 34, height: 292 } },
    );

    const output = buildOutput(info, { note: '右上角第一个图标' });

    expect(output).toContain('- 定位：');
    expect(output).toContain('（弱锚点，路径依赖页面结构）');
    expect(output).toContain('- 所在标题区：页面标题');
    expect(output).toContain('- 所在区域：主区域');
    expect(output).toContain('- 附近文本：附近说明');
    expect(output).toContain('- 位置：视口约 (11%, 9%)，尺寸 32×32px');
    expect(output).toContain('- 父级容器：div，尺寸 34×292px，position: fixed，是否 fixed：是');
    expect(output).toContain('- 父级视口：left 990px / top 200px / 距右 0px / 距底 276px');
    expect(output).toContain('- 注意：该控件无稳定语义锚点');
    expect(output).toContain('- 备注：右上角第一个图标');
    expect(output.match(/- 所在区域：/g)).toHaveLength(1);
  });

  it('强锚点不输出弱锚点提示', () => {
    const info = pick('<button aria-label="发送">发送</button>');
    expect(buildOutput(info)).not.toContain('弱锚点');
  });

  it('角色与标签不同时输出角色，并附加备注', () => {
    const info = pick('<nav aria-label="主菜单"><a href="/home">首页</a></nav>', 'a');
    const output = buildOutput(info, { note: '把首页链接改成品牌色' });

    expect(output).toContain('- 角色：link');
    expect(output).toContain('- 备注：把首页链接改成品牌色');
  });
});

describe('极简格式', () => {
  it('使用图标按钮而不是 div，并带上定位器', () => {
    const info = pick(
      `
      <aside aria-label="侧栏">
        <div aria-label="开启新对话" tabindex="0">开启新对话</div>
      </aside>
    `,
      'div[aria-label="开启新对话"]',
    );

    expect(buildOutput(info, { format: 'minimal' })).toBe(
      '我说的是侧栏里的“开启新对话”图标按钮（aside[aria-label="侧栏"] 内的 div[aria-label="开启新对话"]）',
    );
  });

  it('有备注时以句号追加', () => {
    const info = pick('<button aria-label="发送">发送</button>');
    expect(buildOutput(info, { format: 'minimal', note: '改大一点' })).toContain(
      '。备注：改大一点',
    );
  });
});

describe('JSON 格式', () => {
  it('输出页面、元素与备注', () => {
    const info = pick(
      '<aside aria-label="侧栏"><div aria-label="开启新对话" tabindex="0"></div></aside>',
      'div[aria-label="开启新对话"]',
    );
    const output = buildOutput(info, {
      format: 'json',
      note: '改悬停颜色',
      url: 'https://example.com/chat',
    });
    const payload = JSON.parse(output);

    expect(payload.page).toEqual({
      title: PAGE_TITLE,
      url: 'https://example.com/chat',
    });
    expect(payload.element).toEqual({
      tag: 'div',
      name: '开启新对话',
      locator: 'aside[aria-label="侧栏"] 内的 div[aria-label="开启新对话"]',
    });
    expect(payload.note).toBe('改悬停颜色');
  });

  it('没有 url 与备注时省略字段', () => {
    const info = pick('<button aria-label="发送">发送</button>');
    const payload = JSON.parse(buildOutput(info, { format: 'json' }));

    expect(payload.page.url).toBeUndefined();
    expect(payload.note).toBeUndefined();
  });
});

describe('边界', () => {
  it('没有 info 时返回空字符串', () => {
    expect(buildOutput(null)).toBe('');
  });

  it('未知格式回退到给 AI 格式', () => {
    const info = pick('<button aria-label="发送">发送</button>');
    expect(buildOutput(info, { format: 'unknown' })).toContain('请把下面这个控件');
  });
});
