/**
 * 结果面板：面包屑、摘要、备注、格式选择与复制动作。
 * 面板只负责渲染与事件转发，选择状态由 main.js 持有。
 */

import { ANCHOR_STRENGTH, CFG } from '../config.js';
import { elementLabel } from '../format.js';
import { truncate } from '../utils.js';
import panelCss from './styles/panel.css?inline';
import { applyTheme } from './theme.js';

const MAX_CRUMBS = 5;
const DEFAULT_NOTE_PLACEHOLDER = '可选：你想对这个控件做什么？例如“改悬停颜色”';
const WEAK_NOTE_PLACEHOLDER =
  '该控件缺少稳定锚点，请描述它的外观或位置，例如“右上角第一个图标按钮”';
const STRENGTH_LABELS = { strong: '强', medium: '中', weak: '弱' };

export function createPanel(callbacks = {}) {
  const host = document.createElement('div');
  host.id = '__pinpoint_panel__';
  host.style.cssText = `all: initial; position: fixed; z-index: ${CFG.zIndex}; display: none;`;
  applyTheme(host);

  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>${panelCss}</style>
    <div class="panel" role="dialog" aria-label="AI 控件指认">
      <div class="header">
        <span>AI 控件指认</span>
        <button type="button" class="close" data-act="close" title="关闭" aria-label="关闭">×</button>
      </div>
      <div class="body">
        <div class="crumb"></div>
        <div class="summary"></div>
        <div class="strength"></div>
        <textarea class="note" placeholder="${DEFAULT_NOTE_PLACEHOLDER}"></textarea>
        <div class="formats">
          <label><input type="radio" name="fmt" value="ai" checked> 给 AI</label>
          <label><input type="radio" name="fmt" value="minimal"> 极简</label>
          <label><input type="radio" name="fmt" value="json"> JSON</label>
        </div>
        <details class="more">
          <summary>更多信息</summary>
          <pre class="detail"></pre>
        </details>
        <div class="actions">
          <button type="button" class="btn secondary" data-act="repick">重选</button>
          <button type="button" class="btn primary" data-act="copy">复制给 AI</button>
        </div>
      </div>
    </div>
  `;
  document.documentElement.appendChild(host);

  const panelEl = root.querySelector('.panel');
  const crumbEl = root.querySelector('.crumb');
  const summaryEl = root.querySelector('.summary');
  const strengthEl = root.querySelector('.strength');
  const noteEl = root.querySelector('.note');
  const detailEl = root.querySelector('.detail');
  const formatInputs = root.querySelectorAll('input[name="fmt"]');
  let pendingWeakFocus = false;

  function renderCrumbs(info, state) {
    crumbEl.textContent = '';
    const shown = info.path.slice(-MAX_CRUMBS);

    shown.forEach((element, index) => {
      if (index > 0) {
        const separator = document.createElement('span');
        separator.className = 'sep';
        separator.textContent = '›';
        crumbEl.appendChild(separator);
      }

      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `crumb-item${element === state.target ? ' current' : ''}`;
      chip.textContent = element.tagName.toLowerCase();
      if (element !== state.target) {
        chip.addEventListener('click', () => callbacks.onPick?.(element));
      }
      crumbEl.appendChild(chip);
    });
  }

  function renderSummary(info) {
    const parts = [];
    if (info.ancestorDesc) parts.push(`${info.ancestorDesc}里的`);
    const label = info.name || info.text;
    if (label) parts.push(`“${truncate(label, 40)}”`);
    parts.push(elementLabel(info));
    summaryEl.textContent = parts.join('');
  }

  function renderStrength(info) {
    const strength = info.anchorStrength || ANCHOR_STRENGTH.MEDIUM;
    strengthEl.className = `strength ${strength}`;
    strengthEl.textContent = `定位强度：${STRENGTH_LABELS[strength] || STRENGTH_LABELS.medium}`;
    strengthEl.title =
      strength === ANCHOR_STRENGTH.WEAK ? '路径依赖页面结构，建议补充外观或位置' : '';
  }

  function renderDetail(info) {
    const facts = info.facts;
    const target = facts?.target;
    const roleSource = target?.role?.source;
    const nameSource = target?.name?.source;

    const lines = [
      `页面：${info.pageTitle}`,
      `标签：${info.tag}`,
      info.role
        ? `角色：${info.role}${roleSource && roleSource !== 'none' ? `（${roleSource}）` : ''}`
        : '',
      info.name
        ? `名称：${info.name}${
            nameSource && nameSource !== 'none'
              ? `（${nameSource}${target.name.approximate ? '，近似' : ''}）`
              : ''
          }`
        : '',
      info.text ? `文本：${info.text}` : '',
      info.locator ? `定位：${info.locator}` : '',
    ];

    if (info.anchorStrength) {
      const label = STRENGTH_LABELS[info.anchorStrength] || info.anchorStrength;
      const suffix = info.anchorStrength === ANCHOR_STRENGTH.WEAK ? '（路径依赖页面结构）' : '';
      lines.push(`定位强度：${label}${suffix}`);
    }

    if (facts) {
      if (facts.heading) lines.push(`标题区：${facts.heading}`);
      if (facts.landmarks?.length) lines.push(`地标：${facts.landmarks.join(' › ')}`);
      if (facts.nearestText) lines.push(`附近文本：${facts.nearestText}`);

      if (target?.rect) {
        const viewport = facts.capture?.viewport || { w: 0, h: 0 };
        const x = viewport.w
          ? Math.round(((target.rect.x + target.rect.w / 2) / viewport.w) * 100)
          : 0;
        const y = viewport.h
          ? Math.round(((target.rect.y + target.rect.h / 2) / viewport.h) * 100)
          : 0;
        lines.push(`视口：约 (${x}%, ${y}%)，尺寸 ${target.rect.w}×${target.rect.h}px`);
      }

      if (facts.parent) {
        const parent = facts.parent;
        lines.push(
          `父级：${parent.tag}，${parent.width}×${parent.height}px，position: ${parent.position}，fixed=${parent.fixed ? '是' : '否'}`,
        );
        lines.push(
          `父级视口：left ${parent.left}px / top ${parent.top}px / 距右 ${parent.right}px / 距底 ${parent.bottom}px`,
        );
      }

      if (facts.locatorCandidates?.length) {
        lines.push('候选定位器：');
        for (const candidate of facts.locatorCandidates) {
          lines.push(`  ${candidate.selector}（命中 ${candidate.matches}）`);
        }
      }

      if (facts.identifiers) {
        const identifiers = Array.from(new Set(Object.values(facts.identifiers).flat()));
        if (identifiers.length) lines.push(`标识符：${identifiers.slice(0, 6).join(' / ')}`);
      }

      if (facts.limits) {
        const unavailable = [];
        if (facts.limits.shadow === 'open-only') unavailable.push('closed shadow');
        if (facts.limits.iframes === 'excluded') unavailable.push('iframe');
        if (facts.limits.eventListeners === 'unavailable') unavailable.push('事件监听器');
        if (unavailable.length) lines.push(`未采集：${unavailable.join('、')}`);
      }
    }

    detailEl.textContent = lines.filter(Boolean).join('\n');
  }

  function render(info, state) {
    if (!info) return;

    renderCrumbs(info, state);
    renderSummary(info);
    renderStrength(info);
    renderDetail(info);

    if (noteEl.value !== state.note) noteEl.value = state.note;

    const weak = info.anchorStrength === ANCHOR_STRENGTH.WEAK;
    noteEl.placeholder = weak ? WEAK_NOTE_PLACEHOLDER : DEFAULT_NOTE_PLACEHOLDER;
    pendingWeakFocus = weak;
    if (weak && host.style.display === 'block') {
      noteEl.focus();
      pendingWeakFocus = false;
    }

    for (const input of formatInputs) {
      input.checked = input.value === state.format;
    }
  }

  function open() {
    host.style.display = 'block';
    if (pendingWeakFocus) {
      noteEl.focus();
      pendingWeakFocus = false;
    }
  }

  function close() {
    host.style.display = 'none';
    pendingWeakFocus = false;
  }

  function isNoteFocused() {
    return root.activeElement === noteEl || document.activeElement === noteEl;
  }

  function blurNote() {
    noteEl.blur();
  }

  panelEl.addEventListener('click', (event) => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;

    const actionEl = target.closest('[data-act]');
    if (!actionEl) return;

    const action = actionEl.dataset.act;
    if (action === 'close') callbacks.onClose?.();
    else if (action === 'repick') callbacks.onRepick?.();
    else if (action === 'copy') callbacks.onCopy?.();
  });

  noteEl.addEventListener('input', () => callbacks.onNoteChange?.(noteEl.value));

  for (const input of formatInputs) {
    input.addEventListener('change', () => {
      if (input.checked) callbacks.onFormatChange?.(input.value);
    });
  }

  return { host, render, open, close, isNoteFocused, blurNote };
}
