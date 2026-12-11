import { beforeEach, describe, expect, it } from 'vitest';
import { describe as describeElement } from '../src/facts.js';
import { buildOutput, elementLabel } from '../src/format.js';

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

function parseFacts(output) {
  const match = output.match(/````json\n([\s\S]*?)\n````/);
  if (!match) throw new Error('facts block not found');
  return JSON.parse(match[1]);
}

beforeEach(() => {
  document.body.innerHTML = '';
  document.title = '';
});

describe('elementLabel', () => {
  it('generic tag 上的 role 翻译成中文角色名', () => {
    expect(elementLabel({ tag: 'div', role: 'button' })).toBe('按钮');
    expect(elementLabel({ tag: 'span', role: 'link' })).toBe('链接');
  });

  it('没有 role 时使用标签名', () => {
    expect(elementLabel({ tag: 'div', role: '' })).toBe('div');
    expect(elementLabel({ tag: 'button', role: 'button' })).toBe('按钮');
  });
});

describe('给 AI 格式', () => {
  it('输出摘要与完整事实包，不再输出启发式控件类型', () => {
    const info = pick(
      `
      <aside aria-label="侧栏">
        <div aria-label="开启新对话" tabindex="0">开启新对话</div>
      </aside>
    `,
      'div[aria-label="开启新对话"]',
    );

    const output = buildOutput(info);
    const facts = parseFacts(output);

    expect(output).toContain('请把下面这个控件当作我所说的“这个控件”：');
    expect(output).toContain(`- 页面：${PAGE_TITLE}`);
    expect(output).toContain('- 元素：div');
    expect(output).toContain('- 可访问名称：开启新对话');
    expect(output).toContain('- 定位：aside[aria-label="侧栏"] 内的 div[aria-label="开启新对话"]');
    expect(output).not.toContain('图标按钮');
    expect(output).not.toContain('弱锚点');

    expect(facts.schema).toBe('pinpoint.facts.v1');
    expect(facts.target.name).toEqual({
      value: '开启新对话',
      source: 'aria-label',
      approximate: false,
    });
    expect(facts.target.attributes.tabindex).toBe('0');
    expect(facts.locatorCandidates.length).toBeGreaterThan(0);
    expect(facts.identifiers.labels).toContain('开启新对话');
    expect(facts.limits.shadow).toBe('open-only');
  });

  it('弱锚点的事实包包含标题区、地标、附近文本与父级布局', () => {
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
    const facts = parseFacts(output);

    expect(facts.heading).toBe('页面标题');
    expect(facts.landmarks).toEqual(['主区域']);
    expect(facts.nearestText).toBe('附近说明');
    expect(facts.parent).toMatchObject({
      tag: 'div',
      position: 'fixed',
      fixed: true,
      width: 34,
      height: 292,
    });
    expect(facts.target.rect).toEqual({
      x: 100,
      y: 50,
      w: 32,
      h: 32,
      right: 132,
      bottom: 82,
    });
    expect(output).toContain('- 备注：右上角第一个图标');
    expect(output).toContain('````json');
  });

  it('角色与备注进入摘要，事实包保持结构化', () => {
    const info = pick('<nav aria-label="主菜单"><a href="/home">首页</a></nav>', 'a');
    const output = buildOutput(info, { note: '把首页链接改成品牌色' });

    expect(output).toContain('- 角色：link');
    expect(output).toContain('- 备注：把首页链接改成品牌色');
    expect(parseFacts(output).target.attributes.href).toBe('/home');
  });
});

describe('极简格式', () => {
  it('没有启发式类型，使用标签名与定位器', () => {
    const info = pick(
      `
      <aside aria-label="侧栏">
        <div aria-label="开启新对话" tabindex="0">开启新对话</div>
      </aside>
    `,
      'div[aria-label="开启新对话"]',
    );

    expect(buildOutput(info, { format: 'minimal' })).toBe(
      '我说的是侧栏里的“开启新对话”div（aside[aria-label="侧栏"] 内的 div[aria-label="开启新对话"]）',
    );
  });

  it('有显式 role 时使用角色名', () => {
    const info = pick('<div role="button" aria-label="关闭"></div>');
    expect(buildOutput(info, { format: 'minimal' })).toContain('“关闭”按钮');
  });

  it('有备注时以句号追加', () => {
    const info = pick('<button aria-label="发送">发送</button>');
    expect(buildOutput(info, { format: 'minimal', note: '改大一点' })).toContain(
      '。备注：改大一点',
    );
  });
});

describe('JSON 格式', () => {
  it('直接输出事实包并附加备注和 URL', () => {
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

    expect(payload.schema).toBe('pinpoint.facts.v1');
    expect(payload.capture).toMatchObject({
      title: PAGE_TITLE,
      url: 'https://example.com/chat',
    });
    expect(payload.target.tag).toBe('div');
    expect(payload.target.name.value).toBe('开启新对话');
    expect(payload.note).toBe('改悬停颜色');
  });

  it('没有备注时省略 note 字段', () => {
    const info = pick('<button aria-label="发送">发送</button>');
    const payload = JSON.parse(buildOutput(info, { format: 'json' }));

    expect(payload.note).toBeUndefined();
    expect(payload.schema).toBe('pinpoint.facts.v1');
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
