/**
 * 备注气泡：只包含一个可选备注框和复制/关闭动作。
 * 点击后出现在鼠标附近，不再有摘要、面包屑、强度或格式选择。
 */

import { CFG } from '../config.js';
import { placeBubble } from './position.js';
import panelCss from './styles/panel.css?inline';
import { applyTheme } from './theme.js';

const NOTE_PLACEHOLDER = '备注（可选）：你想让 AI 做什么？Ctrl/Cmd+Enter 复制';
const FALLBACK_SIZE = { w: 320, h: 112 };

export function createPanel(callbacks = {}) {
  const host = document.createElement('div');
  host.id = '__pinpoint_panel__';
  host.style.cssText = `all: initial; position: fixed; inset: 0; pointer-events: none; z-index: ${CFG.zIndex}; display: none;`;
  applyTheme(host);

  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>${panelCss}</style>
    <div class="panel" role="dialog" aria-label="控件备注">
      <textarea class="note" placeholder="${NOTE_PLACEHOLDER}"></textarea>
      <div class="actions">
        <button type="button" class="btn" data-act="copy">复制</button>
        <button type="button" class="close" data-act="close" title="关闭" aria-label="关闭">×</button>
      </div>
    </div>
  `;
  document.documentElement.appendChild(host);

  const panelEl = root.querySelector('.panel');
  const noteEl = root.querySelector('.note');

  function openAt(x, y, note = '') {
    noteEl.value = note;
    host.style.display = 'block';

    panelEl.style.visibility = 'hidden';
    panelEl.style.left = '0px';
    panelEl.style.top = '0px';

    const rect = panelEl.getBoundingClientRect();
    const size = {
      w: rect.width || FALLBACK_SIZE.w,
      h: rect.height || FALLBACK_SIZE.h,
    };
    const viewport = {
      w: window.innerWidth || 1024,
      h: window.innerHeight || 768,
    };
    const position = placeBubble({ x, y }, size, viewport);

    panelEl.style.left = `${position.x}px`;
    panelEl.style.top = `${position.y}px`;
    panelEl.style.visibility = 'visible';

    try {
      noteEl.focus({ preventScroll: true });
    } catch {
      noteEl.focus();
    }
  }

  function close() {
    host.style.display = 'none';
    noteEl.blur();
  }

  panelEl.addEventListener('click', (event) => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;

    const actionEl = target.closest('[data-act]');
    if (!actionEl) return;

    const action = actionEl.dataset.act;
    if (action === 'copy') callbacks.onCopy?.();
    else if (action === 'close') callbacks.onClose?.();
  });

  noteEl.addEventListener('input', () => callbacks.onNoteChange?.(noteEl.value));

  return { host, openAt, close };
}
