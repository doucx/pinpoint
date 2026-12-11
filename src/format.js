/**
 * 三种输出格式。纯函数，便于快照式断言。
 */

import { ANCHOR_STRENGTH } from './config.js';
import { isGenericTag, tagLabel } from './utils.js';

export const AI_PREAMBLE = '请把下面这个控件当作我所说的“这个控件”：';

/**
 * 给 div/span 的展示名称：有 roleGuess 时称“图标按钮”，否则退回标签名。
 */
export function elementLabel(info) {
  if (isGenericTag(info.tag) && info.roleGuess) return '图标按钮';
  return tagLabel(info.tag);
}

function buildAi(info, note) {
  const elementSuffix = info.roleGuess ? `（${info.roleGuess}）` : '';
  const lines = [
    AI_PREAMBLE,
    '',
    `- 页面：${info.pageTitle}`,
    `- 元素：${info.tag}${elementSuffix}`,
  ];

  if (info.role && info.role !== info.tag) lines.push(`- 角色：${info.role}`);
  if (info.name) lines.push(`- 可访问名称：${info.name}`);
  if (info.text && info.text !== info.name) lines.push(`- 可见文本：${info.text}`);

  const fallback = info.anchorStrength === ANCHOR_STRENGTH.WEAK ? info.fallback : null;

  if (fallback) {
    if (info.locator) lines.push(`- 定位：${info.locator}（弱锚点，路径依赖页面结构）`);

    const landmarks = fallback.landmarks || [];
    if (fallback.heading) lines.push(`- 所在标题区：${fallback.heading}`);
    if (landmarks.length) lines.push(`- 所在区域：${landmarks.join(' › ')}`);
    else if (info.ancestorDesc) lines.push(`- 所在区域：${info.ancestorDesc}`);
    if (fallback.nearestText) lines.push(`- 附近文本：${fallback.nearestText}`);

    const pos = fallback.pos;
    if (pos) {
      lines.push(`- 位置：视口约 (${pos.x}%, ${pos.y}%)，尺寸 ${pos.w}×${pos.h}px`);
    }

    const parent = fallback.parent;
    if (parent) {
      lines.push(
        `- 父级容器：${parent.tag}，尺寸 ${parent.width}×${parent.height}px，position: ${parent.position}，是否 fixed：${parent.fixed ? '是' : '否'}`,
      );
      lines.push(
        `- 父级视口：left ${parent.left}px / top ${parent.top}px / 距右 ${parent.right}px / 距底 ${parent.bottom}px`,
      );
    }

    lines.push('- 注意：该控件无稳定语义锚点，建议在备注里补充它长什么样 / 在哪个位置');
  } else {
    if (info.ancestorDesc) lines.push(`- 所在区域：${info.ancestorDesc}`);
    if (info.locator) lines.push(`- 定位：${info.locator}`);
  }

  if (note) lines.push(`- 备注：${note}`);

  return lines.join('\n');
}

function buildMinimal(info, note) {
  let output = '我说的是';
  if (info.ancestorDesc) output += `${info.ancestorDesc}里的`;

  const label = info.name || info.text;
  if (label) output += `“${label}”`;

  output += elementLabel(info);
  if (info.locator) output += `（${info.locator}）`;
  if (note) output += `。备注：${note}`;

  return output;
}

function buildJson(info, note, url) {
  const page = { title: info.pageTitle };
  if (url) page.url = url;

  const element = { tag: info.tag };
  if (info.role) element.role = info.role;
  if (info.name) element.name = info.name;
  if (info.text && info.text !== info.name) element.text = info.text;
  if (info.locator) element.locator = info.locator;

  const payload = { page, element };
  if (note) payload.note = note;

  return JSON.stringify(payload, null, 2);
}

/**
 * @param {object} info describe() 的返回值
 * @param {{ format?: string, note?: string, url?: string }} options
 */
export function buildOutput(info, options = {}) {
  if (!info) return '';

  const format = options.format || 'ai';
  const note = options.note || '';

  if (format === 'json') return buildJson(info, note, options.url || '');
  if (format === 'minimal') return buildMinimal(info, note);
  return buildAi(info, note);
}
