/**
 * 可访问名称与隐式角色。
 *
 * 顺序尽量贴近 accname 计算：aria-labelledby → aria-label → 原生标签/alt/placeholder → title → 可见文本。
 * 这样“开启新对话”这类图标按钮不会只被描述成一个空 div。
 */

import { CFG } from './config.js';
import { normalizeSpace, truncate } from './utils.js';

const SKIPPED_TEXT_PARENTS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
const BUTTON_INPUT_TYPES = new Set(['button', 'submit', 'reset']);

/**
 * 元素内部可见文本。只取文本节点，跳过脚本/样式/模板与 aria-hidden 子树。
 */
export function visibleText(el, maxLength = CFG.maxTextLength) {
  if (!el || el.nodeType !== 1) return '';
  const doc = el.ownerDocument;
  if (!doc) return '';

  let text = '';
  const walker = doc.createTreeWalker(el, 4, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return 2;
      if (SKIPPED_TEXT_PARENTS.has(parent.tagName)) return 2;
      if (parent.closest('[aria-hidden="true"]')) return 2;
      if (!node.nodeValue || !node.nodeValue.trim()) return 2;
      return 1;
    },
  });

  let node = walker.nextNode();
  while (node) {
    text += node.nodeValue;
    if (text.length > 200) break;
    node = walker.nextNode();
  }

  return truncate(normalizeSpace(text), maxLength);
}

function labelsText(el) {
  const labels = el.labels;
  if (!labels || labels.length === 0) return '';
  const text = Array.from(labels)
    .map((label) => visibleText(label))
    .filter(Boolean)
    .join(' ');
  return normalizeSpace(text);
}

function nativeName(el) {
  const tag = el.tagName;

  if (tag === 'IMG') {
    const value = normalizeSpace(el.getAttribute('alt') || '');
    return value ? { value, source: 'alt' } : null;
  }

  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
    const text = labelsText(el);
    if (text) return { value: text, source: 'label' };
  }

  if (tag === 'INPUT') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    if (BUTTON_INPUT_TYPES.has(type)) {
      const value = normalizeSpace(el.getAttribute('value') || '');
      if (value) return { value, source: 'value' };
    }
    const placeholder = normalizeSpace(el.getAttribute('placeholder') || '');
    return placeholder ? { value: placeholder, source: 'placeholder' } : null;
  }

  if (tag === 'TEXTAREA') {
    const placeholder = normalizeSpace(el.getAttribute('placeholder') || '');
    return placeholder ? { value: placeholder, source: 'placeholder' } : null;
  }

  if (tag === 'SELECT') {
    const option = el.selectedOptions?.[0];
    const value = option ? normalizeSpace(option.textContent || '') : '';
    return value ? { value, source: 'selected-option' } : null;
  }

  return null;
}

export function accessibleNameInfo(el) {
  if (!el || el.nodeType !== 1) {
    return { value: '', source: 'none', approximate: false };
  }

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const texts = labelledBy
      .split(/\s+/)
      .map((id) => {
        const ref = el.ownerDocument.getElementById(id);
        return ref ? visibleText(ref) : '';
      })
      .filter(Boolean);
    if (texts.length) {
      return {
        value: truncate(normalizeSpace(texts.join(' ')), CFG.maxTextLength),
        source: 'aria-labelledby',
        approximate: false,
      };
    }
  }

  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel?.trim()) {
    return {
      value: truncate(normalizeSpace(ariaLabel), CFG.maxTextLength),
      source: 'aria-label',
      approximate: false,
    };
  }

  const native = nativeName(el);
  if (native) {
    return {
      value: truncate(native.value, CFG.maxTextLength),
      source: native.source,
      approximate: false,
    };
  }

  const title = el.getAttribute('title');
  if (title?.trim()) {
    return {
      value: truncate(normalizeSpace(title), CFG.maxTextLength),
      source: 'title',
      approximate: false,
    };
  }

  const text = visibleText(el);
  return text
    ? { value: text, source: 'text', approximate: true }
    : { value: '', source: 'none', approximate: false };
}

export function accessibleName(el) {
  return accessibleNameInfo(el).value;
}

export function implicitRole(el) {
  if (!el || el.nodeType !== 1) return '';
  const tag = el.tagName.toLowerCase();

  switch (tag) {
    case 'a':
    case 'area':
      return el.hasAttribute('href') ? 'link' : '';
    case 'button':
      return 'button';
    case 'select':
      return el.hasAttribute('multiple') ? 'listbox' : 'combobox';
    case 'textarea':
      return 'textbox';
    case 'img':
      return el.getAttribute('alt') === '' ? 'presentation' : 'img';
    case 'nav':
      return 'navigation';
    case 'main':
      return 'main';
    case 'aside':
      return 'complementary';
    case 'header':
      return 'banner';
    case 'footer':
      return 'contentinfo';
    case 'form':
      return 'form';
    case 'dialog':
      return 'dialog';
    case 'fieldset':
      return 'group';
    case 'details':
      return 'group';
    case 'summary':
      return 'button';
    case 'table':
      return 'table';
    case 'ul':
    case 'ol':
      return 'list';
    case 'li':
      return 'listitem';
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return 'heading';
    case 'input': {
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      switch (type) {
        case 'button':
        case 'submit':
        case 'reset':
        case 'image':
          return 'button';
        case 'checkbox':
          return 'checkbox';
        case 'radio':
          return 'radio';
        case 'range':
          return 'slider';
        case 'search':
          return 'searchbox';
        case 'number':
          return 'spinbutton';
        case 'hidden':
          return '';
        default:
          return 'textbox';
      }
    }
    default:
      return '';
  }
}
