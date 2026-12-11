import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildLocator,
  countMatches,
  describeContainer,
  describe as describeElement,
  explicitLabel,
  findSemanticAncestor,
  pathSelector,
  roleGuess,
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
});

describe('roleGuess', () => {
  it('可点击的 aria-label div 被推断为图标按钮', () => {
    mount('<div aria-label="开启新对话" tabindex="0"></div>');
    const guess = roleGuess(document.querySelector('div'));
    expect(guess).toContain('图标按钮语义');
    expect(guess).toContain('疑似可点击');
  });

  it('不可点击的 aria-label div 只给出交互语义', () => {
    mount('<div aria-label="设置"></div>');
    const guess = roleGuess(document.querySelector('div'));
    expect(guess).toContain('表达可交互语义');
    expect(guess).not.toContain('疑似可点击');
  });

  it('已经声明 role 的元素不再猜测', () => {
    mount('<div role="button" aria-label="关闭"></div>');
    expect(roleGuess(document.querySelector('div'))).toBe('');
  });
});

describe('describe', () => {
  it('汇总定位、名称、区域、唯一性与页面标题', () => {
    document.title = 'AI 控件指认器 UX 设计 - DeepSeek';
    mount(`
      <aside aria-label="侧栏">
        <div aria-label="开启新对话" tabindex="0">开启新对话</div>
      </aside>
    `);

    const info = describeElement(document.querySelector('[aria-label="开启新对话"]'));

    expect(info.tag).toBe('div');
    expect(info.name).toBe('开启新对话');
    expect(info.text).toBe('开启新对话');
    expect(info.pageTitle).toBe('AI 控件指认器 UX 设计 - DeepSeek');
    expect(info.ancestorDesc).toBe('侧栏');
    expect(info.locator).toBe('aside[aria-label="侧栏"] 内的 div[aria-label="开启新对话"]');
    expect(info.matchCount).toBe(1);
    expect(info.roleGuess).toContain('疑似可点击');
    expect(info.anchorStrength).toBe('strong');
    expect(info.fallback).toBeNull();
    expect(info.path.map((node) => node.tagName)).toEqual(['BODY', 'ASIDE', 'DIV']);
  });

  it('多个同锚点元素时 matchCount 大于 1', () => {
    mount('<div aria-label="关闭"></div><div aria-label="关闭"></div>');
    const info = describeElement(document.querySelector('div'));
    expect(info.matchCount).toBe(2);
  });
});

describe('锚点强度与弱锚点降级', () => {
  it('自身有锚点为强，只有 role 时为中，都不生成 fallback', () => {
    mount('<aside aria-label="侧栏"><button aria-label="发送"></button></aside>');
    const strong = describeElement(document.querySelector('button'));
    expect(strong.anchorStrength).toBe('strong');
    expect(strong.fallback).toBeNull();

    mount('<button></button>');
    const medium = describeElement(document.querySelector('button'));
    expect(medium.anchorStrength).toBe('medium');
    expect(medium.fallback).toBeNull();
  });

  it('无锚点时采集标题区、地标、附近文本与视口位置', () => {
    document.title = '测试页';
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
    expect(info.anchorStrength).toBe('weak');
    expect(info.name).toBe('');
    expect(info.role).toBe('');
    expect(info.fallback.heading).toBe('页面标题');
    expect(info.fallback.landmarks).toEqual(['主区域']);
    expect(info.fallback.nearestText).toBe('附近说明');
    expect(info.fallback.pos).toEqual({ x: 11, y: 9, w: 32, h: 32 });
    expect(info.fallback.parent).toEqual({
      tag: 'div',
      width: 34,
      height: 292,
      position: 'fixed',
      fixed: true,
      left: 990,
      top: 200,
      right: 0,
      bottom: 276,
    });
  });

  it('父级不是 fixed 时明确标记为 static / 否', () => {
    mount('<div><span class="weak-target"></span></div>');
    const info = describeElement(document.querySelector('.weak-target'));
    expect(info.anchorStrength).toBe('weak');
    expect(info.fallback.parent.position).toBe('static');
    expect(info.fallback.parent.fixed).toBe(false);
  });

  it('未命名地标不会把整页正文当成区域标签', () => {
    mount('<main><p>正文</p><section aria-label="设置"></section></main>');
    const main = document.querySelector('main');
    expect(explicitLabel(main)).toBe('');
    expect(describeContainer(main)).toBe('主区域');
    expect(describeContainer(document.querySelector('section'))).toBe('区块“设置”');
  });
});
