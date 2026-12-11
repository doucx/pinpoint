import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildLocator,
  countMatches,
  describeContainer,
  explicitLabel,
  findSemanticAncestor,
  locatorCandidates,
  pathSelector,
  shortSelector,
} from '../src/locator.js';
import { isStableId, isStableSelector } from '../src/utils.js';

function mount(html) {
  document.body.innerHTML = html;
  return document.body.firstElementChild;
}

beforeEach(() => {
  document.body.innerHTML = '';
  document.title = '';
});

describe('稳定性判定', () => {
  it('纯标签选择器视为不稳定', () => {
    expect(isStableSelector('div')).toBe(false);
    expect(isStableSelector('button')).toBe(false);
    expect(isStableSelector('a')).toBe(false);
  });

  it('锚点选择器视为稳定', () => {
    expect(isStableSelector('#main')).toBe(true);
    expect(isStableSelector('div[aria-label="关闭"]')).toBe(true);
    expect(isStableSelector('[data-testid="send"]')).toBe(true);
    expect(isStableSelector('')).toBe(false);
  });

  it('拒绝随机、纯数字与 React useId 形式的 id', () => {
    expect(isStableId('composer')).toBe(true);
    expect(isStableId('send-btn')).toBe(true);
    expect(isStableId('1panel')).toBe(false);
    expect(isStableId('a1b2c3d4e5f6a7b8')).toBe(false);
    expect(isStableId(':r1:')).toBe(false);
  });
});

describe('shortSelector', () => {
  it('测试属性优先于 aria-label 与 id', () => {
    mount('<div id="composer" data-testid="compose" aria-label="写消息"></div>');
    const el = document.getElementById('composer');
    expect(shortSelector(el)).toBe('[data-testid="compose"]');
  });

  it('稳定 id 优先于 aria-label', () => {
    mount('<div id="composer" aria-label="写消息"></div>');
    expect(shortSelector(document.getElementById('composer'))).toBe('#composer');
  });

  it('无锚点时退回纯标签', () => {
    mount('<div><span></span></div>');
    expect(shortSelector(document.querySelector('span'))).toBe('span');
  });
});

describe('buildLocator', () => {
  it('没有语义祖先时优先使用自身 aria-label，而不是 nth-of-type 路径', () => {
    mount('<div><div aria-label="开启新对话" tabindex="0"></div></div>');
    const el = document.querySelector('[aria-label="开启新对话"]');
    expect(buildLocator(el, findSemanticAncestor(el))).toBe('div[aria-label="开启新对话"]');
  });

  it('自身与祖先都稳定时，祖先作为可选前缀', () => {
    mount(`
      <aside aria-label="侧栏">
        <div aria-label="开启新对话" tabindex="0"></div>
      </aside>
    `);
    const el = document.querySelector('[aria-label="开启新对话"]');
    expect(buildLocator(el, findSemanticAncestor(el))).toBe(
      'aside[aria-label="侧栏"] 内的 div[aria-label="开启新对话"]',
    );
  });

  it('自身不稳定而祖先稳定时，路径相对于祖先，不重复祖先本身', () => {
    mount(`
      <nav aria-label="主菜单">
        <div><span>a</span><span>b</span></div>
      </nav>
    `);
    const el = document.querySelectorAll('span')[1];
    const locator = buildLocator(el, findSemanticAncestor(el));
    expect(locator).toBe('nav[aria-label="主菜单"] 内的 div > span:nth-of-type(2)');
    expect(locator).not.toContain('内的 nav');
  });

  it('自身与祖先都没有锚点时退回完整路径', () => {
    mount('<div id="root"><div><span>a</span><span>b</span></div></div>');
    const el = document.querySelectorAll('span')[1];
    expect(buildLocator(el, findSemanticAncestor(el))).toBe(
      'body > #root > div > span:nth-of-type(2)',
    );
  });
});

describe('pathSelector', () => {
  it('在 boundary 处停止，且遵守最大深度', () => {
    mount('<div id="a"><div id="b"><div><span>x</span></div></div></div>');
    const span = document.querySelector('span');
    expect(pathSelector(span, document.getElementById('b'))).toBe('div > span');
  });
});

describe('语义祖先与唯一性', () => {
  it('识别 aria-label 容器并生成区域描述', () => {
    mount('<aside aria-label="侧栏"><button>发送</button></aside>');
    const button = document.querySelector('button');
    const ancestor = findSemanticAncestor(button);
    expect(ancestor.tagName).toBe('ASIDE');
  });

  it('可以从 shadow DOM 内部向上找到宿主外的语义祖先', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<nav aria-label="菜单"><div><span>x</span></div></nav>';

    const span = shadow.querySelector('span');
    expect(findSemanticAncestor(span)?.tagName).toBe('NAV');
  });

  it('统计定位器匹配数量，并对非法选择器返回 -1', () => {
    mount('<div aria-label="关闭"></div><div aria-label="关闭"></div>');
    expect(countMatches('div[aria-label="关闭"]')).toBe(2);
    expect(countMatches('div[')).toBe(-1);
  });

  it('未命名地标不会把整页正文当成区域标签', () => {
    mount('<main><p>正文</p><section aria-label="设置"></section></main>');
    const main = document.querySelector('main');
    expect(explicitLabel(main)).toBe('');
    expect(describeContainer(main)).toBe('主区域');
    expect(describeContainer(document.querySelector('section'))).toBe('区块“设置”');
  });
});

describe('locatorCandidates', () => {
  it('返回自身锚点、祖先作用域与路径候选，并附命中数', () => {
    mount(`
      <aside aria-label="侧栏">
        <div aria-label="开启新对话" tabindex="0"></div>
      </aside>
    `);
    const el = document.querySelector('[aria-label="开启新对话"]');
    const candidates = locatorCandidates(el, findSemanticAncestor(el));

    expect(candidates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          selector: 'div[aria-label="开启新对话"]',
          kind: 'aria-label',
          matches: 1,
          stable: true,
        }),
        expect.objectContaining({
          selector: 'aside[aria-label="侧栏"] div[aria-label="开启新对话"]',
          kind: 'scoped',
          matches: 1,
        }),
        expect.objectContaining({ kind: 'path', stable: false }),
      ]),
    );
  });

  it('测试属性是第一个候选，且路径候选不会被截断掉', () => {
    mount('<button data-testid="send">发送</button>');
    const candidates = locatorCandidates(document.querySelector('button'), null);

    expect(candidates[0]).toMatchObject({
      selector: '[data-testid="send"]',
      kind: 'attribute',
      matches: 1,
    });
    expect(candidates.some((candidate) => candidate.kind === 'path')).toBe(true);
  });
});
