import { describe, expect, it, vi } from 'vitest';
import {
  CLICK_ACTION,
  CLICK_ACTION_KEY,
  INCLUDE_FENCE_KEY,
  clickActionLabel,
  includeFenceLabel,
  normalizeClickAction,
  normalizeIncludeFence,
  readClickAction,
  readIncludeFence,
  writeClickAction,
  writeIncludeFence,
} from '../src/settings.js';

describe('点击行为设置', () => {
  it('只接受 copy 与 bubble，其余回退到 bubble', () => {
    expect(normalizeClickAction('copy')).toBe(CLICK_ACTION.COPY);
    expect(normalizeClickAction('bubble')).toBe(CLICK_ACTION.BUBBLE);
    expect(normalizeClickAction('unknown')).toBe(CLICK_ACTION.BUBBLE);
    expect(normalizeClickAction(undefined)).toBe(CLICK_ACTION.BUBBLE);
  });

  it('读取持久化值，getter 异常时回退到 bubble', () => {
    const getValue = vi.fn((key, fallback) => (key === CLICK_ACTION_KEY ? 'copy' : fallback));
    expect(readClickAction(getValue)).toBe(CLICK_ACTION.COPY);

    const broken = vi.fn(() => {
      throw new Error('no storage');
    });
    expect(readClickAction(broken)).toBe(CLICK_ACTION.BUBBLE);
    expect(readClickAction(undefined)).toBe(CLICK_ACTION.BUBBLE);
  });

  it('写入时归一化并忽略 setter 异常', () => {
    const setValue = vi.fn();
    writeClickAction(setValue, 'copy');
    expect(setValue).toHaveBeenCalledWith(CLICK_ACTION_KEY, CLICK_ACTION.COPY);

    const broken = vi.fn(() => {
      throw new Error('no storage');
    });
    expect(() => writeClickAction(broken, 'bubble')).not.toThrow();
    expect(() => writeClickAction(undefined, 'bubble')).not.toThrow();
  });

  it('菜单标签可读', () => {
    expect(clickActionLabel(CLICK_ACTION.COPY)).toBe('直接复制');
    expect(clickActionLabel(CLICK_ACTION.BUBBLE)).toBe('显示备注浮层');
    expect(clickActionLabel('unknown')).toBe('显示备注浮层');
  });
});

describe('围栏设置', () => {
  it('默认包含围栏，只有显式 false 才关闭', () => {
    expect(normalizeIncludeFence(true)).toBe(true);
    expect(normalizeIncludeFence(undefined)).toBe(true);
    expect(normalizeIncludeFence(false)).toBe(false);
  });

  it('读取围栏设置并在异常时回退到包含', () => {
    const getValue = vi.fn((key, fallback) => (key === INCLUDE_FENCE_KEY ? false : fallback));
    expect(readIncludeFence(getValue)).toBe(false);
    expect(readIncludeFence(undefined)).toBe(true);

    const broken = vi.fn(() => {
      throw new Error('no storage');
    });
    expect(readIncludeFence(broken)).toBe(true);
  });

  it('写入围栏设置并忽略 setter 异常', () => {
    const setValue = vi.fn();
    writeIncludeFence(setValue, false);
    expect(setValue).toHaveBeenCalledWith(INCLUDE_FENCE_KEY, false);

    const broken = vi.fn(() => {
      throw new Error('no storage');
    });
    expect(() => writeIncludeFence(broken, true)).not.toThrow();
    expect(() => writeIncludeFence(undefined, true)).not.toThrow();
  });

  it('围栏标签可读', () => {
    expect(includeFenceLabel(true)).toBe('包含');
    expect(includeFenceLabel(false)).toBe('不包含');
  });
});
