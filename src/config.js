/**
 * 全局配置与状态工厂。
 *
 * 状态对象只描述“当前会话”，所有 UI 都从 state 派生。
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

export function createState() {
  return {
    mode: STATE_MODES.IDLE,
    info: null,
    note: '',
    hovered: null,
  };
}
