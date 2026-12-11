/**
 * 点击行为设置。值通过 Tampermonkey 的 GM_setValue/GM_getValue 持久化。
 */

export const CLICK_ACTION_KEY = 'pinpoint.clickAction';
export const INCLUDE_FENCE_KEY = 'pinpoint.includeFence';

export const CLICK_ACTION = Object.freeze({
  BUBBLE: 'bubble',
  COPY: 'copy',
});

export function normalizeClickAction(value) {
  return value === CLICK_ACTION.COPY ? CLICK_ACTION.COPY : CLICK_ACTION.BUBBLE;
}

export function readClickAction(getValue) {
  try {
    return normalizeClickAction(getValue?.(CLICK_ACTION_KEY, CLICK_ACTION.BUBBLE));
  } catch {
    return CLICK_ACTION.BUBBLE;
  }
}

export function writeClickAction(setValue, action) {
  try {
    setValue?.(CLICK_ACTION_KEY, normalizeClickAction(action));
  } catch {
    // 设置持久化失败时保留本次会话内的选择。
  }
}

export function clickActionLabel(action) {
  return action === CLICK_ACTION.COPY ? '直接复制' : '显示备注浮层';
}

export function normalizeIncludeFence(value) {
  return value !== false;
}

export function readIncludeFence(getValue) {
  try {
    return normalizeIncludeFence(getValue?.(INCLUDE_FENCE_KEY, true));
  } catch {
    return true;
  }
}

export function writeIncludeFence(setValue, includeFence) {
  try {
    setValue?.(INCLUDE_FENCE_KEY, Boolean(includeFence));
  } catch {
    // 设置持久化失败时保留本次会话内的选择。
  }
}

export function includeFenceLabel(includeFence) {
  return includeFence ? '包含' : '不包含';
}
