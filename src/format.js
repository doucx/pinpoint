/**
 * 三种输出格式。纯函数，便于快照式断言。
 *
 * “给 AI”格式 = 简短人读摘要 + 完整事实包；事实包统一包含所有采集维度，
 * 不按锚点强度裁剪。
 */

import { isGenericTag, roleLabel, tagLabel } from './utils.js';

export const AI_PREAMBLE = '请把下面这个控件当作我所说的“这个控件”：';

/**
 * 展示用标签：generic tag 上有显式/隐式 role 时用角色中文名，否则用标签名。
 * 这是对 role 的确定性翻译，不是“控件类型”猜测。
 */
export function elementLabel(info) {
  if (isGenericTag(info.tag) && info.role) {
    const label = roleLabel(info.role);
    if (label && label !== info.role) return label;
  }
  return tagLabel(info.tag);
}

function buildAi(info, note) {
  const facts = info.facts;
  const lines = [AI_PREAMBLE, '', `- 页面：${info.pageTitle}`, `- 元素：${info.tag}`];

  if (info.role) lines.push(`- 角色：${info.role}`);
  if (info.name) lines.push(`- 可访问名称：${info.name}`);
  if (info.text && info.text !== info.name) lines.push(`- 可见文本：${info.text}`);
  if (info.ancestorDesc) lines.push(`- 所在区域：${info.ancestorDesc}`);
  if (info.locator) lines.push(`- 定位：${info.locator}`);

  if (facts) {
    lines.push('', `- 事实（${facts.schema}）：`, '', '````json');
    lines.push(JSON.stringify(facts, null, 2));
    lines.push('````');
  }

  if (note) lines.push('', `- 备注：${note}`);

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
  if (!info.facts) return '';

  const payload = { ...info.facts };
  if (url && payload.capture) {
    payload.capture = { ...payload.capture, url };
  }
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
