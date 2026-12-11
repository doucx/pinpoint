import { beforeEach, describe, expect, it } from 'vitest';
import { describe as describeElement } from '../src/facts.js';

function mount(html) {
  document.body.innerHTML = html;
  return document.body.firstElementChild;
}

beforeEach(() => {
  document.body.innerHTML = '';
  document.title = '';
});

describe('统一事实包', () => {
  it('强锚点也输出完整 facts，而不是只给简要定位', () => {
    document.title = '测试页';
    mount(`
      <aside aria-label="侧栏">
        <button id="send" data-testid="send-btn" aria-label="发送" type="button">发送</button>
      </aside>
    `);

    const info = describeElement(document.querySelector('button'));
    const facts = info.facts;

    expect(info.anchorStrength).toBe('strong');
    expect(facts.schema).toBe('pinpoint.facts.v1');
    expect(facts.capture.title).toBe('测试页');
    expect(facts.capture.url).toMatch(/^https?:\/\//);

    expect(facts.target.tag).toBe('button');
    expect(facts.target.role).toEqual({ value: 'button', source: 'implicit' });
    expect(facts.target.name).toEqual({
      value: '发送',
      source: 'aria-label',
      approximate: false,
    });
    expect(facts.target.attributes).toMatchObject({
      id: 'send',
      'data-testid': 'send-btn',
      'aria-label': '发送',
      type: 'button',
    });
    expect(facts.target.states.disabled).toBe(false);
    expect(facts.target.childCount).toBe(0);
    expect(facts.target.hitTest.available).toBe(false);

    expect(facts.parent.tag).toBe('aside');
    expect(facts.ancestors[0]).toMatchObject({ tag: 'aside', label: '侧栏' });
    expect(facts.landmarks).toEqual(['侧栏']);
    expect(facts.locatorCandidates[0]).toMatchObject({
      selector: '[data-testid="send-btn"]',
      matches: 1,
    });
    expect(facts.identifiers.testIds).toContain('send-btn');
    expect(facts.identifiers.labels).toContain('发送');
    expect(facts.identifiers.texts).toContain('发送');
    expect(facts.limits.shadow).toBe('open-only');
    expect(facts.limits.eventListeners).toBe('unavailable');
  });

  it('弱锚点同样生成同一套 facts 字段', () => {
    document.title = '弱锚点页';
    mount(`
      <main>
        <h1>页面标题</h1>
        <div class="weak-zone">
          <p>附近说明</p>
          <div><div><span class="weak-target"></span></div></div>
        </div>
      </main>
    `);

    const target = document.querySelector('.weak-target');
    target.getBoundingClientRect = () => ({
      left: 100,
      top: 50,
      width: 32,
      height: 32,
    });

    const parent = target.parentElement;
    parent.style.position = 'fixed';
    parent.getBoundingClientRect = () => ({
      left: 990,
      top: 200,
      width: 34,
      height: 292,
    });

    const info = describeElement(target);
    const facts = info.facts;

    expect(info.anchorStrength).toBe('weak');
    expect(facts.target.name).toEqual({ value: '', source: 'none', approximate: false });
    expect(facts.target.role).toEqual({ value: '', source: 'none' });
    expect(facts.target.rect).toEqual({
      x: 100,
      y: 50,
      w: 32,
      h: 32,
      right: 132,
      bottom: 82,
    });
    expect(facts.heading).toBe('页面标题');
    expect(facts.landmarks).toEqual(['主区域']);
    expect(facts.nearestText).toBe('附近说明');
    expect(facts.parent).toMatchObject({
      tag: 'div',
      width: 34,
      height: 292,
      position: 'fixed',
      fixed: true,
    });
    expect(facts.locatorCandidates.some((candidate) => candidate.kind === 'path')).toBe(true);
    expect(facts.limits.locatorCandidatesCapped).toBe(false);
  });

  it('强弱锚点共享完全相同的顶层 schema', () => {
    mount('<button aria-label="发送">发送</button>');
    const strong = describeElement(document.querySelector('button'));

    mount('<div><span class="weak-target"></span></div>');
    const weak = describeElement(document.querySelector('.weak-target'));

    expect(Object.keys(strong.facts).sort()).toEqual(Object.keys(weak.facts).sort());
    expect(Object.keys(strong.facts.target).sort()).toEqual(Object.keys(weak.facts.target).sort());
  });
});

describe('事实边界与截断', () => {
  it('祖先超过上限时显式标记 truncated', () => {
    mount(`
      <div><div><div><div><div><div><div><div>
        <span class="target"></span>
      </div></div></div></div></div></div></div></div>
    `);
    const facts = describeElement(document.querySelector('.target')).facts;

    expect(facts.ancestors).toHaveLength(6);
    expect(facts.limits.ancestorsTruncated).toBe(true);
  });

  it('子节点超过上限、文本过长时显式标记 truncated', () => {
    mount(`<div class="target">${'字'.repeat(200)}${'<span>x</span>'.repeat(12)}</div>`);
    const facts = describeElement(document.querySelector('.target')).facts;

    expect(facts.target.children).toHaveLength(10);
    expect(facts.target.childCount).toBe(12);
    expect(facts.limits.childrenTruncated).toBe(true);
    expect(facts.target.text).toHaveLength(120);
    expect(facts.limits.textTruncated).toBe(true);
  });

  it('hitTest 可用时记录遮挡栈', () => {
    mount('<div class="target"></div>');
    const target = document.querySelector('.target');
    const parent = target.parentElement;
    target.getBoundingClientRect = () => ({ left: 10, top: 10, width: 20, height: 20 });
    document.elementsFromPoint = () => [target, parent];

    try {
      const facts = describeElement(target).facts;
      expect(facts.target.hitTest.available).toBe(true);
      expect(facts.target.hitTest.targetIsTopmost).toBe(true);
      expect(facts.target.hitTest.stack).toHaveLength(2);
      expect(facts.limits.hitTest).toBe('available');
    } finally {
      document.elementsFromPoint = undefined;
    }
  });
});
