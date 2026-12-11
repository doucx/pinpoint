/**
 * AI 控件指认器入口。
 *
 * 只在顶层 frame 安装一次；Ctrl+Shift+Alt+C 进入选择模式，
 * 点击锁定控件后由面板生成描述并复制。
 */

import { CFG, STATE_MODES, createState } from './config.js';
import { buildOutput } from './format.js';
import { describe } from './locator.js';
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
  let panel = null;
  let previousCursor = null;
  let hoverRaf = null;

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
    state.target = null;
    state.info = null;
    state.hovered = null;
    panel?.close();
    overlay.clearHighlight();
    setPickingCursor();
    overlay.showToast('AI 控件指认模式：点击选择，Esc 退出');
  }

  function exit() {
    state.mode = STATE_MODES.IDLE;
    state.target = null;
    state.info = null;
    state.hovered = null;
    overlay.clearHighlight();
    panel?.close();
    restoreCursor();
  }

  function lockOn(element) {
    if (!element) return;
    state.mode = STATE_MODES.LOCKED;
    state.target = element;
    state.info = describe(element);
    state.hovered = null;
    overlay.clearHighlight();
    restoreCursor();
    panel.render(state.info, state);
    panel.open();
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
      if (element) lockOn(element);
    }
  }

  function onScrollOrResize() {
    if (state.mode === STATE_MODES.PICKING && state.hovered) {
      overlay.updateHighlight(state.hovered);
    }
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
        // 两条复制通道都失败时保持静默，不阻塞面板关闭。
      }
      textarea.remove();
    }
  }

  async function doCopy() {
    const text = buildOutput(state.info, {
      format: state.format,
      note: state.note,
      url: `${location.origin}${location.pathname}`,
    });
    if (!text) return;

    await copyText(text);
    overlay.showToast('已复制控件描述，可粘贴给 AI');
    exit();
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
      if (state.mode === STATE_MODES.LOCKED) {
        if (panel.isNoteFocused()) {
          event.preventDefault();
          panel.blurNote();
          return;
        }
        enterPicking();
      } else if (state.mode === STATE_MODES.PICKING) {
        exit();
      }
      return;
    }

    if (state.mode !== STATE_MODES.LOCKED) return;

    const inNote = panel.isNoteFocused();
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      doCopy();
    } else if (event.key === 'Enter' && !inNote) {
      event.preventDefault();
      doCopy();
    }
  }

  panel = createPanel({
    onClose: exit,
    onRepick: enterPicking,
    onCopy: doCopy,
    onPick: lockOn,
    onNoteChange: (value) => {
      state.note = value;
    },
    onFormatChange: (value) => {
      state.format = value;
    },
  });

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
