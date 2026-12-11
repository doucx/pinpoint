/**
 * AI 控件指认器入口。
 *
 * 只在顶层 frame 安装一次。Ctrl+Shift+Alt+C 进入选择模式；
 * 点击控件后按 Tampermonkey 菜单设置，直接复制 JSON 或弹出备注气泡。
 */

import { CFG, STATE_MODES, createState } from './config.js';
import { collectFacts } from './facts.js';
import { buildOutput } from './format.js';
import {
  CLICK_ACTION,
  clickActionLabel,
  includeFenceLabel,
  readClickAction,
  readIncludeFence,
  writeClickAction,
  writeIncludeFence,
} from './settings.js';
import { createOverlay } from './ui/overlay.js';
import { createPanel } from './ui/panel.js';

(function bootstrap() {
  try {
    if (window.top !== window.self) return;
  } catch {
    return;
  }

  if (window.__AI_PICKER_INSTALLED__) return;
  window.__AI_PICKER_INSTALLED__ = true;

  const state = createState();
  const overlay = createOverlay();

  const gmGetValue = typeof globalThis.GM_getValue === 'function' ? globalThis.GM_getValue : null;
  const gmSetValue = typeof globalThis.GM_setValue === 'function' ? globalThis.GM_setValue : null;
  const gmRegisterMenu =
    typeof globalThis.GM_registerMenuCommand === 'function'
      ? globalThis.GM_registerMenuCommand
      : null;
  const gmUnregisterMenu =
    typeof globalThis.GM_unregisterMenuCommand === 'function'
      ? globalThis.GM_unregisterMenuCommand
      : null;

  let clickAction = readClickAction(gmGetValue);
  let includeFence = readIncludeFence(gmGetValue);
  let clickMenuId = null;
  let fenceMenuId = null;
  let panel = null;
  let previousCursor = null;
  let hoverRaf = null;

  function unregisterMenus() {
    if (!gmUnregisterMenu) return;

    for (const id of [clickMenuId, fenceMenuId]) {
      if (id != null) {
        try {
          gmUnregisterMenu(id);
        } catch {
          // 菜单刷新失败时继续尝试注册。
        }
      }
    }

    clickMenuId = null;
    fenceMenuId = null;
  }

  function refreshMenus() {
    if (!gmRegisterMenu) return;

    if (gmUnregisterMenu) {
      unregisterMenus();
    } else if (clickMenuId != null || fenceMenuId != null) {
      return;
    }

    const nextAction = clickAction === CLICK_ACTION.COPY ? CLICK_ACTION.BUBBLE : CLICK_ACTION.COPY;
    const clickLabel = gmUnregisterMenu
      ? `点击后：${clickActionLabel(clickAction)}（切换为${clickActionLabel(nextAction)}）`
      : '切换点击行为（直接复制 / 备注浮层）';
    const fenceLabel = gmUnregisterMenu
      ? `输出围栏：${includeFenceLabel(includeFence)}（切换为${includeFenceLabel(!includeFence)}）`
      : '切换输出围栏（包含 / 纯 JSON）';

    try {
      clickMenuId = gmRegisterMenu(clickLabel, toggleClickAction);
    } catch {
      // 某些管理器不允许注册菜单命令。
    }
    try {
      fenceMenuId = gmRegisterMenu(fenceLabel, toggleFence);
    } catch {
      // 某些管理器不允许注册菜单命令。
    }
  }

  function toggleClickAction() {
    clickAction = clickAction === CLICK_ACTION.COPY ? CLICK_ACTION.BUBBLE : CLICK_ACTION.COPY;
    writeClickAction(gmSetValue, clickAction);
    refreshMenus();
    exit();
    overlay.showToast(`点击后：${clickActionLabel(clickAction)}`);
  }

  function toggleFence() {
    includeFence = !includeFence;
    writeIncludeFence(gmSetValue, includeFence);
    refreshMenus();
    overlay.showToast(`输出围栏：${includeFenceLabel(includeFence)}`);
  }

  function setPickingCursor() {
    if (previousCursor !== null) return;
    const style = document.documentElement.style;
    previousCursor = style.cursor;
    style.setProperty('cursor', 'crosshair', 'important');
  }

  function restoreCursor() {
    if (previousCursor === null) return;
    const style = document.documentElement.style;
    if (previousCursor) style.setProperty('cursor', previousCursor);
    else style.removeProperty('cursor');
    previousCursor = null;
  }

  function enterPicking() {
    state.mode = STATE_MODES.PICKING;
    state.info = null;
    state.note = '';
    state.hovered = null;
    panel.close();
    overlay.clearHighlight();
    setPickingCursor();

    const hint = clickAction === CLICK_ACTION.COPY ? '点击控件直接复制' : '点击控件填写备注';
    overlay.showToast(`选择控件：${hint}；Esc 退出`);
  }

  function exit() {
    state.mode = STATE_MODES.IDLE;
    state.info = null;
    state.note = '';
    state.hovered = null;
    overlay.clearHighlight();
    panel.close();
    restoreCursor();
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // 非安全上下文或权限被拒时，退回 execCommand。
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.cssText = 'position:fixed;left:-9999px;top:0;';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } catch {
        // 两条复制通道都失败时保持静默。
      }
      textarea.remove();
    }
  }

  async function copyCurrent() {
    if (!state.info) return;

    const text = buildOutput(state.info, { note: state.note, includeFence });
    if (!text) return;

    await copyText(text);
    overlay.showToast('已复制控件 JSON');
    exit();
  }

  function handlePick(element, point) {
    if (!element) return;

    state.mode = STATE_MODES.LOCKED;
    state.info = collectFacts(element);
    state.note = '';
    state.hovered = null;
    overlay.clearHighlight();
    restoreCursor();

    if (clickAction === CLICK_ACTION.COPY) {
      copyCurrent();
      return;
    }

    panel.openAt(point.x, point.y, '');
  }

  function isOwnNode(element) {
    return element === overlay.host || (panel !== null && element === panel.host);
  }

  /**
   * 递归进入开放 shadow root，选中用户真正看到的那个节点。
   */
  function deepElementAt(x, y) {
    let element = document.elementFromPoint(x, y);
    if (!element || isOwnNode(element)) return null;

    let guard = 0;
    while (element.shadowRoot && guard < 10) {
      const inner = element.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === element) break;
      element = inner;
      guard += 1;
    }

    if (!element || isOwnNode(element)) return null;
    return element;
  }

  function blockOthers(event) {
    if (state.mode === STATE_MODES.IDLE) return;
    if (event.composedPath().includes(panel.host)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  }

  function onMouseMove(event) {
    if (state.mode !== STATE_MODES.PICKING || hoverRaf !== null) return;

    const x = event.clientX;
    const y = event.clientY;
    hoverRaf = requestAnimationFrame(() => {
      hoverRaf = null;
      if (state.mode !== STATE_MODES.PICKING) return;

      const element = deepElementAt(x, y);
      if (element === state.hovered) return;
      state.hovered = element;
      overlay.updateHighlight(element);
    });
  }

  function onClick(event) {
    if (state.mode === STATE_MODES.IDLE) return;
    if (event.composedPath().includes(panel.host)) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    if (state.mode === STATE_MODES.PICKING) {
      const element = deepElementAt(event.clientX, event.clientY);
      if (element) {
        handlePick(element, { x: event.clientX, y: event.clientY });
      }
    }
  }

  function onScrollOrResize() {
    if (state.mode === STATE_MODES.PICKING && state.hovered) {
      overlay.updateHighlight(state.hovered);
    }
  }

  function onKeyDown(event) {
    if (event.ctrlKey && event.shiftKey && event.altKey && event.code === CFG.hotkeyCode) {
      if (event.repeat) return;
      event.preventDefault();
      event.stopPropagation();
      if (state.mode === STATE_MODES.IDLE) enterPicking();
      else exit();
      return;
    }

    if (event.key === 'Escape') {
      if (state.mode !== STATE_MODES.IDLE) {
        event.preventDefault();
        exit();
      }
      return;
    }

    if (
      state.mode === STATE_MODES.LOCKED &&
      event.key === 'Enter' &&
      (event.ctrlKey || event.metaKey)
    ) {
      event.preventDefault();
      copyCurrent();
    }
  }

  panel = createPanel({
    onCopy: copyCurrent,
    onClose: exit,
    onNoteChange: (value) => {
      state.note = value;
    },
  });

  refreshMenus();

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('mousemove', onMouseMove, true);
  window.addEventListener('click', onClick, true);
  for (const type of [
    'mousedown',
    'mouseup',
    'dblclick',
    'contextmenu',
    'pointerdown',
    'pointerup',
  ]) {
    window.addEventListener(type, blockOthers, true);
  }
  window.addEventListener('scroll', onScrollOrResize, true);
  window.addEventListener('resize', onScrollOrResize, true);
})();
