/**
 * 全局配置与状态工厂。
 *
 * 状态对象只描述“当前会话”，不持有 DOM 引用以外的页面数据；
 * 所有 UI 都从 state 派生，避免面板与真实选择状态不同步。
 */

export const CFG = {
  hotkeyCode: 'KeyC',
  maxTextLength: 80,
  maxPathDepth: 5,
  zIndex: 2147483647,
  accent: '#6c5ce7',
  accentStrong: '#5a4bd6',
  accentBg: 'rgba(108, 92, 231, 0.08)',
};

export const STATE_MODES = Object.freeze({
  IDLE: 'idle',
  PICKING: 'picking',
  LOCKED: 'locked',
});

export const FORMATS = Object.freeze(['ai', 'minimal', 'json']);

export const ANCHOR_STRENGTH = Object.freeze({
  STRONG: 'strong',
  MEDIUM: 'medium',
  WEAK: 'weak',
});

export function createState() {
  return {
    mode: STATE_MODES.IDLE,
    target: null,
    info: null,
    note: '',
    format: 'ai',
    hovered: null,
  };
}
