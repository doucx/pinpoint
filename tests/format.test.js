import { beforeEach, describe, expect, it } from 'vitest';
import { collectFacts } from '../src/facts.js';
import { buildOutput } from '../src/format.js';

const PAGE_TITLE = 'AI 控件指认器 UX 设计 - DeepSeek';

function pick(html, selector = '[aria-label]') {
  document.body.innerHTML = html;
  document.title = PAGE_TITLE;
  return collectFacts(document.querySelector(selector));
}

function parse(output) {
  const lines = output.split('\n');
  expect(lines).toHaveLength(3);
  expect(lines[0]).toBe('````json');
  expect(lines[2]).toBe('````');
  return JSON.parse(lines[1]);
}

beforeEach(() => {
  document.body.innerHTML = '';
  document.title = '';
});

describe('单行 JSON 输出', () => {
  it('只输出 JSON 代码块，没有摘要或 preamble', () => {
    const facts = pick(
      `
      <aside aria-label="侧栏">
        <div aria-label="开启新对话" tabindex="0">开启新对话</div>
      </aside>
    `,
      'div[aria-label="开启新对话"]',
    );

    const output = buildOutput(facts);
    const payload = parse(output);

    expect(output.startsWith('````json\n')).toBe(true);
    expect(output.endsWith('\n````')).toBe(true);
    expect(output).not.toContain('请把下面这个控件');
    expect(output).not.toContain('- 页面：');
    expect(output).not.toContain('图标按钮');

    expect(payload.schema).toBe('pinpoint.facts.v1');
    expect(payload.capture.title).toBe(PAGE_TITLE);
    expect(payload.target.name).toMatchObject({
      value: '开启新对话',
      source: 'aria-label',
    });
    expect(payload.target.attributes.tabindex).toBe('0');
    expect(payload.locatorCandidates.length).toBeGreaterThan(0);
  });

  it('JSON 压缩到一行', () => {
    const facts = pick('<button aria-label="发送">发送</button>');
    const payload = parse(buildOutput(facts));

    expect(payload.target.tag).toBe('button');
    expect(payload.limits.shadow).toBe('open-only');
  });

  it('有备注时作为顶层 note 字段，含换行也能正确转义', () => {
    const facts = pick('<button aria-label="发送">发送</button>');
    const payload = parse(buildOutput(facts, { note: '改大一点\n并改成品牌色' }));

    expect(payload.note).toBe('改大一点\n并改成品牌色');
  });

  it('没有备注时不输出 note 字段', () => {
    const facts = pick('<button aria-label="发送">发送</button>');
    expect(parse(buildOutput(facts)).note).toBeUndefined();
  });

  it('关闭围栏时直接输出单行 JSON', () => {
    const facts = pick('<button aria-label="发送">发送</button>');
    const output = buildOutput(facts, { includeFence: false, note: '改大一点' });

    expect(output.split('\n')).toHaveLength(1);
    expect(output.startsWith('{')).toBe(true);
    expect(JSON.parse(output).note).toBe('改大一点');
  });

  it('内容包含反引号时自动加长围栏', () => {
    const facts = pick('<button aria-label="发送">发送</button>');
    const output = buildOutput(facts, { note: '这里有四个反引号 ````' });
    const lines = output.split('\n');

    expect(lines[0]).toBe('`````json');
    expect(lines[2]).toBe('`````');
    expect(JSON.parse(lines[1]).note).toBe('这里有四个反引号 ````');
  });

  it('没有事实时返回空字符串', () => {
    expect(buildOutput(null)).toBe('');
  });
});
