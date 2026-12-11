/**
 * 文本与选择器的小工具。这里不碰 DOM 状态，方便单测。
 */

const TAG_LABELS = {
  form: '表单',
  nav: '导航',
  header: '页头',
  footer: '页脚',
  main: '主区域',
  section: '区块',
  article: '文章',
  aside: '侧栏',
  fieldset: '字段组',
  dialog: '对话框',
  button: '按钮',
  a: '链接',
  input: '输入框',
  select: '下拉框',
  textarea: '文本框',
  img: '图片',
};

export const GENERIC_TAGS = new Set(['div', 'span']);

export function truncate(value, maxLength) {
  if (!value) return '';
  const text = String(value);
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

export function normalizeSpace(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tagLabel(tag) {
  return TAG_LABELS[tag] || tag;
}

export function isGenericTag(tag) {
  return GENERIC_TAGS.has(tag);
}

/**
 * 属性选择器里的字符串转义。除引号/反斜杠外，CSS 字符串不能包含裸换行，
 * 因此换行必须转成 CSS 的十六进制转义。
 */
export function attrEscape(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\a ')
    .replace(/\r/g, '\\d ');
}

/**
 * CSS.escape 在部分内核/测试环境缺失，保留一个符合 CSSOM 基本规则的回退。
 */
export function cssEscape(value) {
  const input = String(value);
  if (typeof globalThis.CSS !== 'undefined' && typeof globalThis.CSS.escape === 'function') {
    return globalThis.CSS.escape(input);
  }
  return input
    .replace(/[^a-zA-Z0-9_\u00a0-\uffff-]/g, (char) => `\\${char}`)
    .replace(/^(\d)/, '\\3$1 ');
}

/**
 * ID 是否值得写进定位器。随机哈希、纯数字、React useId 都不稳定。
 */
export function isStableId(id) {
  if (!id) return false;
  if (/^\d/.test(id)) return false;
  if (/[0-9a-f]{12,}/i.test(id)) return false;
  // React useId 形如 ":r1:"，每次渲染都可能变化。
  if (/^:.*:$/.test(id)) return false;
  return true;
}

/**
 * 纯标签选择器（div/button/a）不携带任何锚点信息，视为不稳定。
 */
export function isStableSelector(selector) {
  if (!selector) return false;
  return !/^[a-z][a-z0-9]*$/i.test(selector);
}
