/**
 * 定位器与元素描述。
 *
 * 核心不变式：稳定锚点（data-*、稳定 id、aria-label、name）优先；
 * 语义祖先只作为可选前缀；只有自身和祖先都没有锚点时才退回 nth-of-type 路径。
 * 这条顺序保证 aria-label 不会被脆弱的 DOM 路径覆盖。
 */

import { accessibleName, implicitRole, visibleText } from './accessibility.js';
import { ANCHOR_STRENGTH, CFG } from './config.js';
import {
  attrEscape,
  cssEscape,
  isStableId,
  isStableSelector,
  normalizeSpace,
  tagLabel,
  truncate,
} from './utils.js';

const ANCHOR_ATTRIBUTES = ['data-testid', 'data-test', 'data-qa', 'data-cy', 'data-automation-id'];
const GENERIC_TAGS = new Set(['div', 'span']);
const SEMANTIC_TAGS = new Set([
  'form',
  'nav',
  'header',
  'footer',
  'main',
  'section',
  'article',
  'aside',
  'fieldset',
  'dialog',
]);
const SEMANTIC_ROLES = new Set([
  'navigation',
  'main',
  'complementary',
  'banner',
  'contentinfo',
  'region',
  'dialog',
  'form',
  'search',
]);
const ROLE_LABELS = {
  navigation: '导航',
  main: '主区域',
  complementary: '侧栏',
  banner: '页头',
  contentinfo: '页脚',
  region: '区块',
  dialog: '对话框',
  form: '表单',
  search: '搜索区',
};

/**
 * 自身锚点选择器。优先级：测试属性 → 稳定 id → aria-label → name → placeholder/alt → type/role。
 * 返回纯标签时表示没有任何锚点，由调用方决定是否退回路径。
 */
export function shortSelector(el) {
  if (!el || el.nodeType !== 1) return '';
  const tag = el.tagName.toLowerCase();

  for (const attribute of ANCHOR_ATTRIBUTES) {
    const value = el.getAttribute(attribute);
    if (value) return `[${attribute}="${attrEscape(value)}"]`;
  }

  const id = el.getAttribute('id');
  if (id && isStableId(id)) return `#${cssEscape(id)}`;

  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel) return `${tag}[aria-label="${attrEscape(ariaLabel)}"]`;

  const name = el.getAttribute('name');
  if (name) return `${tag}[name="${attrEscape(name)}"]`;

  if (tag === 'input' || tag === 'textarea') {
    const placeholder = el.getAttribute('placeholder');
    if (placeholder) return `${tag}[placeholder="${attrEscape(placeholder)}"]`;
  }

  if (tag === 'img') {
    const alt = el.getAttribute('alt');
    if (alt) return `img[alt="${attrEscape(alt)}"]`;
  }

  if (tag === 'button') {
    const type = el.getAttribute('type');
    return type ? `button[type="${attrEscape(type)}"]` : 'button';
  }

  if (tag === 'a' && el.hasAttribute('href')) return 'a';

  const role = el.getAttribute('role');
  if (role) return `${tag}[role="${attrEscape(role)}"]`;

  return tag;
}

function segmentFor(el) {
  const tag = el.tagName.toLowerCase();
  const id = el.getAttribute('id');
  if (id && isStableId(id)) return `#${cssEscape(id)}`;

  const parent = el.parentElement;
  if (!parent) return tag;

  const siblings = Array.from(parent.children).filter((child) => child.tagName === el.tagName);
  if (siblings.length === 1) return tag;
  return `${tag}:nth-of-type(${siblings.indexOf(el) + 1})`;
}

/**
 * 从元素向上拼路径。传入 boundary 时在语义祖先处停止，避免生成
 * “nav[...] 内的 nav > div ...”这种重复祖先。
 */
export function pathSelector(el, boundary) {
  if (!el || el.nodeType !== 1) return '';
  const parts = [];
  let current = el;
  let depth = 0;

  while (
    current &&
    current.nodeType === 1 &&
    current !== boundary &&
    current.tagName !== 'HTML' &&
    depth < CFG.maxPathDepth
  ) {
    parts.unshift(segmentFor(current));
    current = current.parentElement;
    depth += 1;
  }

  return parts.join(' > ');
}

/**
 * 定位器生成：自身稳定优先，祖先稳定时加前缀，只有都不稳定才兜底路径。
 */
export function buildLocator(el, ancestor) {
  const selfSelector = shortSelector(el);
  const ancestorSelector = ancestor ? shortSelector(ancestor) : '';
  const selfStable = isStableSelector(selfSelector);
  const ancestorStable = Boolean(ancestor) && isStableSelector(ancestorSelector);

  if (selfStable) {
    if (ancestorStable && ancestorSelector !== selfSelector) {
      return `${ancestorSelector} 内的 ${selfSelector}`;
    }
    return selfSelector;
  }

  if (ancestorStable) {
    const relativePath = pathSelector(el, ancestor);
    if (relativePath) {
      return `${ancestorSelector} 内的 ${relativePath}`;
    }
  }

  return pathSelector(el);
}

export function isSemanticContainer(el) {
  if (!el || el.nodeType !== 1) return false;
  const tag = el.tagName.toLowerCase();
  if (SEMANTIC_TAGS.has(tag)) return true;

  const role = el.getAttribute('role');
  if (role && SEMANTIC_ROLES.has(role)) return true;

  return el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby');
}

function parentElementOrHost(el) {
  if (el.parentElement) return el.parentElement;
  const root = typeof el.getRootNode === 'function' ? el.getRootNode() : null;
  return root?.host ? root.host : null;
}

export function findSemanticAncestor(el) {
  let current = parentElementOrHost(el);
  let guard = 0;

  while (current && current.nodeType === 1 && guard < 50) {
    if (isSemanticContainer(current)) return current;
    current = parentElementOrHost(current);
    guard += 1;
  }

  return null;
}

/**
 * 容器自己的显式标签。不能退回 visibleText：未命名的 <main> 会把整页正文
 * 当成“名称”，从而生成“主区域‘整页文字’”这种误导性描述。
 */
export function explicitLabel(el) {
  if (!el || el.nodeType !== 1) return '';

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const texts = labelledBy
      .split(/\s+/)
      .map((id) => {
        const ref = el.ownerDocument.getElementById(id);
        return ref ? visibleText(ref) : '';
      })
      .filter(Boolean);
    if (texts.length) return normalizeSpace(texts.join(' '));
  }

  const ariaLabel = el.getAttribute('aria-label');
  return ariaLabel ? normalizeSpace(ariaLabel) : '';
}

function containerBase(el) {
  const tag = el.tagName.toLowerCase();
  const role = el.getAttribute('role');
  const roleText = role ? ROLE_LABELS[role] : '';
  return GENERIC_TAGS.has(tag) && roleText ? roleText : tagLabel(tag);
}

export function describeContainer(el) {
  const base = containerBase(el);
  const label = explicitLabel(el);
  return label && label !== base ? `${base}“${truncate(label, 30)}”` : base;
}

/**
 * 最近的“可读邻近文本”。只取紧凑文本，避免把一个巨大的布局容器整段搬进输出。
 */
export function nearestReadableText(el) {
  let current = parentElementOrHost(el);
  let guard = 0;

  while (current && current.nodeType === 1 && guard < 4) {
    const raw = typeof current.innerText === 'string' ? current.innerText : current.textContent;
    const text = normalizeSpace(raw);
    if (text && text.length <= 120) return truncate(text, 60);
    current = parentElementOrHost(current);
    guard += 1;
  }

  return '';
}

/**
 * 向上找最近的标题区。优先当前容器内的标题，再逐层上溯。
 */
export function nearestHeading(el) {
  let current = el;
  let guard = 0;

  while (current && current.nodeType === 1 && guard < 8) {
    if (typeof current.querySelector === 'function') {
      const heading = current.querySelector('h1,h2,h3,h4,h5,h6,[role="heading"]');
      if (heading) {
        const text = normalizeSpace(heading.textContent || '') || explicitLabel(heading);
        if (text) return truncate(text, 40);
      }
    }
    current = parentElementOrHost(current);
    guard += 1;
  }

  return '';
}

/**
 * 从内到外收集地标，返回“主区域 › 侧栏‘对话历史’”形式的链。
 */
export function landmarkChain(el) {
  const chain = [];
  let current = parentElementOrHost(el);
  let guard = 0;

  while (current && current.nodeType === 1 && current.tagName !== 'BODY' && guard < 30) {
    const tag = current.tagName.toLowerCase();
    const role = current.getAttribute('role');
    if (SEMANTIC_TAGS.has(tag) || (role && SEMANTIC_ROLES.has(role))) {
      const label = explicitLabel(current);
      const base = containerBase(current);
      chain.unshift(label && label !== base ? `${base}“${truncate(label, 20)}”` : base);
    }
    current = parentElementOrHost(current);
    guard += 1;
  }

  return chain;
}

/**
 * 视口百分比与像素尺寸，用于没有锚点时的人话定位。
 */
export function viewportPosition(el) {
  const view = el.ownerDocument?.defaultView || window;
  const rect = el.getBoundingClientRect();
  const width = view.innerWidth || 1;
  const height = view.innerHeight || 1;

  return {
    x: Math.round(((rect.left + rect.width / 2) / width) * 100),
    y: Math.round(((rect.top + rect.height / 2) / height) * 100),
    w: Math.round(rect.width),
    h: Math.round(rect.height),
  };
}

/**
 * 父容器的尺寸、计算定位与视口偏移。弱锚点时让 AI 能推断
 * “固定在右缘的竖条”这类仅凭坐标看不出的布局。
 */
export function parentContext(el) {
  const parent = parentElementOrHost(el);
  if (!parent) return null;

  const view = el.ownerDocument?.defaultView || window;
  const rect = parent.getBoundingClientRect();
  const style = view ? view.getComputedStyle(parent) : null;
  const position = style?.position || 'static';
  const viewportWidth = view?.innerWidth || 1;
  const viewportHeight = view?.innerHeight || 1;

  return {
    tag: parent.tagName.toLowerCase(),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    position,
    fixed: position === 'fixed',
    left: Math.round(rect.left),
    top: Math.round(rect.top),
    right: Math.round(viewportWidth - (rect.left + rect.width)),
    bottom: Math.round(viewportHeight - (rect.top + rect.height)),
  };
}

function buildFallback(el) {
  return {
    nearestText: nearestReadableText(el),
    heading: nearestHeading(el),
    landmarks: landmarkChain(el),
    pos: viewportPosition(el),
    parent: parentContext(el),
  };
}

/**
 * div/span 没有声明 role 时，依据 aria-label 与可交互线索补一条语义提示，
 * 避免 AI 把它当成纯布局容器。
 */
export function roleGuess(el) {
  const tag = el.tagName.toLowerCase();
  if (!GENERIC_TAGS.has(tag)) return '';
  if (el.hasAttribute('role')) return '';

  const hasName = el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby');
  if (!hasName) return '';

  const view = el.ownerDocument?.defaultView;
  const cursor = view ? view.getComputedStyle(el).cursor : '';
  const clickable =
    el.hasAttribute('tabindex') ||
    el.onclick !== null ||
    cursor === 'pointer' ||
    cursor === 'grab' ||
    cursor === 'grabbing';

  return clickable
    ? `未声明 role 的 ${tag}，通过 aria-label 表达图标按钮语义，疑似可点击`
    : `未声明 role 的 ${tag}，通过 aria-label 表达可交互语义`;
}

export function countMatches(selector, doc = document) {
  if (!selector || !doc) return 0;
  try {
    return doc.querySelectorAll(selector).length;
  } catch {
    return -1;
  }
}

/**
 * 汇总面板与输出需要的全部元素信息。
 */
export function describe(el) {
  const doc = el.ownerDocument;
  const tag = el.tagName.toLowerCase();
  const role = el.getAttribute('role') || implicitRole(el);
  const name = accessibleName(el);
  const text = visibleText(el);
  const pageTitle = doc.title || (doc.location ? doc.location.hostname : '');

  const ancestor = findSemanticAncestor(el);
  const selfSel = shortSelector(el);
  const locator = buildLocator(el, ancestor);
  const matchCount = countMatches(selfSel, doc);

  const ancestorSelector = ancestor ? shortSelector(ancestor) : '';
  const selfStable = isStableSelector(selfSel);
  const ancestorStable = Boolean(ancestor) && isStableSelector(ancestorSelector);
  const hasName = Boolean(name || role);

  let anchorStrength = ANCHOR_STRENGTH.WEAK;
  if (selfStable) anchorStrength = ANCHOR_STRENGTH.STRONG;
  else if (ancestorStable || hasName) anchorStrength = ANCHOR_STRENGTH.MEDIUM;

  const fallback = anchorStrength === ANCHOR_STRENGTH.WEAK ? buildFallback(el) : null;

  const path = [];
  let current = el;
  while (current && current.nodeType === 1 && current.tagName !== 'HTML') {
    path.unshift(current);
    if (current.tagName === 'BODY') break;
    current = current.parentElement;
  }

  return {
    el,
    tag,
    role,
    name,
    text,
    pageTitle,
    ancestor,
    ancestorDesc: ancestor ? describeContainer(ancestor) : '',
    selfSel,
    locator,
    matchCount,
    roleGuess: roleGuess(el),
    anchorStrength,
    fallback,
    path,
  };
}
