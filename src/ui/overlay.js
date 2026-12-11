/**
 * 高亮框、悬浮标签与 toast。全部放在 Shadow DOM，避免页面样式互相污染。
 */

import { accessibleName } from '../accessibility.js';
import { CFG } from '../config.js';
import { truncate } from '../utils.js';
import overlayCss from './styles/overlay.css?inline';
import { applyTheme } from './theme.js';

const TOAST_DURATION = 2200;

function quickDescribe(el) {
  const tag = el.tagName.toLowerCase();
  const name = accessibleName(el);
  return name ? `${tag} · “${truncate(name, 30)}”` : tag;
}

export function createOverlay() {
  const host = document.createElement('div');
  host.id = '__pinpoint_overlay__';
  host.style.cssText = `all: initial; position: fixed; inset: 0; pointer-events: none; z-index: ${CFG.zIndex};`;
  applyTheme(host);

  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>${overlayCss}</style>
    <div class="box"></div>
    <div class="label"></div>
    <div class="toast"></div>
  `;

  const box = root.querySelector('.box');
  const label = root.querySelector('.label');
  const toast = root.querySelector('.toast');
  document.documentElement.appendChild(host);

  let toastTimer = null;

  function clearHighlight() {
    box.style.display = 'none';
    label.style.display = 'none';
  }

  function updateHighlight(el) {
    if (!el) {
      clearHighlight();
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      clearHighlight();
      return;
    }

    box.style.display = 'block';
    box.style.left = `${rect.left}px`;
    box.style.top = `${rect.top}px`;
    box.style.width = `${rect.width}px`;
    box.style.height = `${rect.height}px`;

    label.textContent = quickDescribe(el);
    label.style.display = 'block';
    label.style.left = '0px';
    label.style.top = '0px';

    const labelWidth = label.offsetWidth;
    const labelHeight = label.offsetHeight;
    let left = rect.left;
    let top = rect.top - labelHeight - 4;

    if (top < 4) top = rect.bottom + 4;
    if (left + labelWidth > window.innerWidth - 8) left = window.innerWidth - labelWidth - 8;
    if (left < 4) left = 4;

    label.style.left = `${left}px`;
    label.style.top = `${top}px`;
  }

  function showToast(text) {
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), TOAST_DURATION);
  }

  return { host, clearHighlight, updateHighlight, showToast };
}
