/**
 * 统一事实包。
 *
 * 所有元素都生成同一套 schema；不按 anchorStrength 裁剪字段。
 * 事实只描述“测到了什么”，控件类型、稳定性等判断留给下游模型。
 */

import { accessibleNameInfo, implicitRole, visibleText } from './accessibility.js';
import { ANCHOR_STRENGTH } from './config.js';
import {
  ANCHOR_ATTRIBUTES,
  MAX_LOCATOR_CANDIDATES,
  buildLocator,
  countMatches,
  describeContainer,
  explicitLabel,
  findSemanticAncestor,
  landmarkChain,
  locatorCandidates,
  nearestHeading,
  nearestReadableText,
  parentContext,
  parentElementOrHost,
  shortSelector,
} from './locator.js';
import { isStableSelector, normalizeSpace, truncate } from './utils.js';

export const FACTS_SCHEMA = 'pinpoint.facts.v1';

const MAX_ANCESTORS = 6;
const MAX_CHILDREN = 10;
const MAX_HIT_TEST = 5;
const MAX_ATTRIBUTE_ENTRIES = 12;
const MAX_IDENTIFIERS = 8;
const MAX_TEXT = 120;
const MAX_ATTR_VALUE = 120;
const MAX_CLASS_VALUE = 200;
const MAX_STYLE_VALUE = 120;

const STYLE_PROPERTIES = {
  display: 'display',
  position: 'position',
  cursor: 'cursor',
  pointerEvents: 'pointer-events',
  overflowX: 'overflow-x',
  overflowY: 'overflow-y',
  visibility: 'visibility',
  opacity: 'opacity',
  zIndex: 'z-index',
  transform: 'transform',
  backgroundColor: 'background-color',
  backgroundImage: 'background-image',
  borderRadius: 'border-radius',
  boxShadow: 'box-shadow',
  fontSize: 'font-size',
  fontWeight: 'font-weight',
  color: 'color',
  fontFamily: 'font-family',
  border: 'border',
  outline: 'outline',
};

const TEXTUAL_TAGS = new Set(['a', 'button', 'label', 'li', 'td', 'th']);
const TEXTUAL_ROLES = new Set(['button', 'link', 'tab', 'menuitem', 'option']);

const ATTRIBUTE_KEYS = [
  'id',
  'class',
  'name',
  'role',
  'type',
  'tabindex',
  'placeholder',
  'alt',
  'title',
  'href',
  'disabled',
  'checked',
  'readonly',
  'contenteditable',
  'aria-label',
  'aria-labelledby',
  'aria-expanded',
  'aria-pressed',
  'aria-selected',
  'aria-checked',
  'aria-controls',
  ...ANCHOR_ATTRIBUTES,
];

function clip(value, maxLength) {
  const text = String(value ?? '');
  return text.length > maxLength
    ? { value: `${text.slice(0, maxLength - 1)}…`, truncated: true }
    : { value: text, truncated: false };
}

function compact(object) {
  return Object.fromEntries(
    Object.entries(object).filter(
      ([, value]) => value !== null && value !== undefined && value !== '',
    ),
  );
}

function viewOf(el) {
  return el.ownerDocument?.defaultView || window;
}

function roundRect(rect) {
  const x = Math.round(rect.left);
  const y = Math.round(rect.top);
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  return { x, y, w, h, right: x + w, bottom: y + h };
}

function safeHref(el, raw) {
  if (!raw) return '';
  if (raw.startsWith('#')) return raw;

  try {
    const url = new URL(raw, el.ownerDocument.baseURI);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      const base = new URL(el.ownerDocument.baseURI);
      return url.origin === base.origin ? url.pathname : `${url.origin}${url.pathname}`;
    }
  } catch {
    // 落到下面的保守截断。
  }

  return String(raw).split(/[?#]/)[0];
}

function collectAttributes(el) {
  const attributes = {};
  let truncated = false;

  const add = (key, value, maxLength = MAX_ATTR_VALUE) => {
    if (value === null || value === undefined || value === '') return;
    const clipped = clip(key === 'href' ? safeHref(el, value) : value, maxLength);
    if (!clipped.value) return;
    attributes[key] = clipped.value;
    if (clipped.truncated) truncated = true;
  };

  for (const key of ATTRIBUTE_KEYS) {
    const maxLength = key === 'class' ? MAX_CLASS_VALUE : MAX_ATTR_VALUE;
    add(key, el.getAttribute(key), maxLength);
  }

  const aria = {};
  const data = {};
  let ariaCount = 0;
  let dataCount = 0;

  for (const attribute of Array.from(el.attributes)) {
    if (attribute.name in attributes) continue;

    if (attribute.name.startsWith('aria-')) {
      if (ariaCount >= MAX_ATTRIBUTE_ENTRIES) {
        truncated = true;
        continue;
      }
      const clipped = clip(attribute.value, MAX_ATTR_VALUE);
      aria[attribute.name] = clipped.value;
      ariaCount += 1;
      if (clipped.truncated) truncated = true;
    } else if (attribute.name.startsWith('data-')) {
      if (dataCount >= MAX_ATTRIBUTE_ENTRIES) {
        truncated = true;
        continue;
      }
      const clipped = clip(attribute.value, MAX_ATTR_VALUE);
      data[attribute.name] = clipped.value;
      dataCount += 1;
      if (clipped.truncated) truncated = true;
    }
  }

  return { attributes, aria, data, truncated };
}

function collectStyle(el) {
  const view = viewOf(el);
  if (!view) return { style: {}, truncated: false };

  const computed = view.getComputedStyle(el);
  const style = {};
  let truncated = false;

  for (const [key, property] of Object.entries(STYLE_PROPERTIES)) {
    const value = computed.getPropertyValue(property);
    if (!value) continue;
    const clipped = clip(value, MAX_STYLE_VALUE);
    style[key] = clipped.value;
    if (clipped.truncated) truncated = true;
  }

  return { style, truncated };
}

function nativeBoolean(el, prop, attribute) {
  return prop in el ? Boolean(el[prop]) : el.hasAttribute(attribute);
}

function collectStates(el) {
  return {
    disabled: nativeBoolean(el, 'disabled', 'disabled'),
    checked: 'checked' in el ? Boolean(el.checked) : null,
    selected: 'selected' in el ? Boolean(el.selected) : null,
    readOnly: nativeBoolean(el, 'readOnly', 'readonly'),
    required: nativeBoolean(el, 'required', 'required'),
    contentEditable: el.getAttribute('contenteditable'),
    ariaExpanded: el.getAttribute('aria-expanded'),
    ariaPressed: el.getAttribute('aria-pressed'),
    ariaSelected: el.getAttribute('aria-selected'),
    ariaChecked: el.getAttribute('aria-checked'),
  };
}

function testIdOf(el) {
  return (
    el.getAttribute('data-testid') ||
    el.getAttribute('data-test') ||
    el.getAttribute('data-qa') ||
    el.getAttribute('data-cy') ||
    el.getAttribute('data-automation-id')
  );
}

function summarizeNode(el) {
  const name = accessibleNameInfo(el);
  return compact({
    tag: el.tagName.toLowerCase(),
    role: el.getAttribute('role') || implicitRole(el) || null,
    name: name.value || null,
    id: el.getAttribute('id') || null,
    testId: testIdOf(el) || null,
    text: visibleText(el, 40) || null,
  });
}

function collectChildren(el) {
  const nodes = Array.from(el.children);
  return {
    nodes,
    items: nodes.slice(0, MAX_CHILDREN).map(summarizeNode),
    total: nodes.length,
    truncated: nodes.length > MAX_CHILDREN,
  };
}

function ancestorText(el) {
  const tag = el.tagName.toLowerCase();
  const role = el.getAttribute('role');
  const textual =
    TEXTUAL_TAGS.has(tag) || (role && TEXTUAL_ROLES.has(role)) || el.children.length === 0;
  return textual ? visibleText(el, 60) : '';
}

function summarizeAncestor(el, view) {
  const rect = el.getBoundingClientRect();
  const style = view ? view.getComputedStyle(el) : null;
  return compact({
    tag: el.tagName.toLowerCase(),
    role: el.getAttribute('role') || implicitRole(el) || null,
    label: explicitLabel(el) || null,
    id: el.getAttribute('id') || null,
    testId: testIdOf(el) || null,
    text: ancestorText(el) || null,
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    position: style?.position || null,
  });
}

function collectAncestors(el) {
  const view = viewOf(el);
  const items = [];
  const nodes = [];
  let current = parentElementOrHost(el);
  let count = 0;

  while (current && current.nodeType === 1 && current.tagName !== 'BODY' && count < MAX_ANCESTORS) {
    nodes.push(current);
    items.push(summarizeAncestor(current, view));
    current = parentElementOrHost(current);
    count += 1;
  }

  const truncated = Boolean(
    current && current.nodeType === 1 && current.tagName !== 'BODY' && count >= MAX_ANCESTORS,
  );

  return { items, nodes, truncated };
}

function collectSiblings(el) {
  const parent = el.parentElement || el.parentNode;
  if (!parent || !parent.children) return null;

  const nodes = Array.from(parent.children);
  const index = nodes.indexOf(el);
  if (index === -1) return null;

  const sameTag = nodes.filter((node) => node.tagName === el.tagName);
  const summarize = (node) => (node ? summarizeNode(node) : null);

  return {
    index,
    total: nodes.length,
    sameTagIndex: sameTag.indexOf(el),
    sameTagTotal: sameTag.length,
    previous: summarize(nodes[index - 1]),
    next: summarize(nodes[index + 1]),
  };
}

function collectHitTest(el) {
  const doc = el.ownerDocument;
  if (!doc || typeof doc.elementsFromPoint !== 'function') {
    return { available: false, targetIsTopmost: null, stack: [] };
  }

  const rect = el.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;

  let nodes = [];
  try {
    nodes = doc.elementsFromPoint(x, y) || [];
  } catch {
    nodes = [];
  }

  const stack = nodes.slice(0, MAX_HIT_TEST).map((node) =>
    compact({
      tag: node.tagName?.toLowerCase() || null,
      role: node.getAttribute?.('role') || null,
      id: node.getAttribute?.('id') || null,
      testId: node.getAttribute ? testIdOf(node) : null,
    }),
  );

  const top = nodes[0];
  const targetIsTopmost = top ? top === el || el.contains(top) : null;

  return { available: true, targetIsTopmost, stack };
}

function collectIdentifiers(el, ancestorNodes, childNodes, heading, nearestText) {
  const sets = {
    ids: new Set(),
    testIds: new Set(),
    labels: new Set(),
    placeholders: new Set(),
    names: new Set(),
    texts: new Set(),
    hrefs: new Set(),
    titles: new Set(),
    alts: new Set(),
  };
  let capped = false;

  const add = (key, value, maxLength = MAX_ATTR_VALUE) => {
    const text = normalizeSpace(value);
    if (!text) return;

    const clipped = truncate(text, maxLength);
    if (sets[key].has(clipped)) return;
    if (sets[key].size >= MAX_IDENTIFIERS) {
      capped = true;
      return;
    }
    sets[key].add(clipped);
  };

  const visit = (node, includeText) => {
    if (!node || node.nodeType !== 1) return;

    for (const attribute of ANCHOR_ATTRIBUTES) {
      add('testIds', node.getAttribute(attribute));
    }
    add('ids', node.getAttribute('id'));
    add('labels', node.getAttribute('aria-label'));
    add('labels', explicitLabel(node));
    add('placeholders', node.getAttribute('placeholder'));
    add('names', node.getAttribute('name'));
    add('titles', node.getAttribute('title'));
    add('alts', node.getAttribute('alt'));

    const href = node.getAttribute('href');
    if (href) add('hrefs', safeHref(node, href));

    if (includeText) add('texts', visibleText(node, MAX_TEXT), MAX_TEXT);
  };

  visit(el, true);
  for (const ancestor of ancestorNodes) visit(ancestor, false);
  for (const child of childNodes) visit(child, true);

  add('texts', heading, MAX_TEXT);
  add('texts', nearestText, 60);

  const values = {};
  for (const [key, set] of Object.entries(sets)) {
    if (set.size) values[key] = Array.from(set);
  }

  return { values, capped };
}

/**
 * 采集统一事实包。所有元素都走这里，不按锚点强度分支。
 */
export function collectFacts(el) {
  const doc = el.ownerDocument;
  const view = viewOf(el);

  const explicitRole = el.getAttribute('role');
  const implicit = implicitRole(el);
  const roleValue = explicitRole || implicit || '';
  const roleSource = explicitRole ? 'aria' : implicit ? 'implicit' : 'none';

  const name = accessibleNameInfo(el);
  const rawText = visibleText(el, MAX_TEXT + 1);
  const textTruncated = rawText.length > MAX_TEXT;
  const text = textTruncated ? truncate(rawText, MAX_TEXT) : rawText;

  const ancestor = findSemanticAncestor(el);
  const locator = buildLocator(el, ancestor);
  const candidates = locatorCandidates(el, ancestor, doc);
  const parent = parentContext(el);
  const ancestors = collectAncestors(el);
  const children = collectChildren(el);
  const siblings = collectSiblings(el);
  const style = collectStyle(el);
  const attributes = collectAttributes(el);
  const heading = nearestHeading(el);
  const nearestText = nearestReadableText(el);
  const landmarks = landmarkChain(el);
  const hitTest = collectHitTest(el);
  const identifiers = collectIdentifiers(el, ancestors.nodes, children.nodes, heading, nearestText);

  const location = doc.location;
  const capture = {
    url: location ? `${location.origin}${location.pathname}` : '',
    title: clip(doc.title || '', MAX_TEXT).value,
    viewport: {
      w: Math.round(view?.innerWidth || 0),
      h: Math.round(view?.innerHeight || 0),
    },
    scroll: {
      x: Math.round(view?.scrollX || 0),
      y: Math.round(view?.scrollY || 0),
    },
    devicePixelRatio: view?.devicePixelRatio || 1,
  };

  return {
    schema: FACTS_SCHEMA,
    capture,
    locator,
    target: {
      tag: el.tagName.toLowerCase(),
      role: { value: roleValue, source: roleSource },
      name,
      text,
      rect: roundRect(el.getBoundingClientRect()),
      attributes: attributes.attributes,
      aria: attributes.aria,
      data: attributes.data,
      states: collectStates(el),
      style: style.style,
      children: children.items,
      childCount: children.total,
      hitTest,
    },
    parent,
    ancestors: ancestors.items,
    siblings,
    landmarks,
    heading,
    nearestText,
    locatorCandidates: candidates,
    identifiers: identifiers.values,
    limits: {
      shadow: 'open-only',
      iframes: 'excluded',
      eventListeners: 'unavailable',
      accessibilityTree: 'approximate',
      pseudoElements: 'not-captured',
      canvas: 'not-captured',
      hitTest: hitTest.available ? 'available' : 'unavailable',
      siblings: siblings ? 'previous-and-next-only' : 'unavailable',
      classNames: 'may-be-generated',
      url: 'query-and-hash-stripped',
      ancestorsTruncated: ancestors.truncated,
      childrenTruncated: children.truncated,
      attributesTruncated: attributes.truncated,
      styleTruncated: style.truncated,
      textTruncated,
      identifiersCapped: identifiers.capped,
      locatorCandidatesCapped: candidates.length >= MAX_LOCATOR_CANDIDATES,
    },
  };
}

/**
 * 面板与输出需要的摘要字段；事实包本体在 facts 中。
 */
export function describe(el) {
  const facts = collectFacts(el);
  const doc = el.ownerDocument;
  const tag = facts.target.tag;
  const role = facts.target.role.value;
  const name = facts.target.name.value;
  const text = facts.target.text;
  const pageTitle = facts.capture.title || (doc.location ? doc.location.hostname : '');

  const ancestor = findSemanticAncestor(el);
  const selfSel = shortSelector(el);
  const locator = facts.locator;
  const matchCount = countMatches(selfSel, doc);

  const ancestorSelector = ancestor ? shortSelector(ancestor) : '';
  const selfStable = isStableSelector(selfSel);
  const ancestorStable = Boolean(ancestor) && isStableSelector(ancestorSelector);
  const hasName = Boolean(name || role);

  let anchorStrength = ANCHOR_STRENGTH.WEAK;
  if (selfStable) anchorStrength = ANCHOR_STRENGTH.STRONG;
  else if (ancestorStable || hasName) anchorStrength = ANCHOR_STRENGTH.MEDIUM;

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
    anchorStrength,
    facts,
    path,
  };
}
