import { describe, expect, it } from 'vitest';
import { placeBubble } from '../src/ui/position.js';

describe('气泡定位', () => {
  it('默认放在鼠标右下方', () => {
    expect(placeBubble({ x: 100, y: 100 }, { w: 200, h: 100 }, { w: 1000, h: 800 })).toEqual({
      x: 112,
      y: 112,
    });
  });

  it('右边缘放不下时翻到左侧', () => {
    expect(placeBubble({ x: 900, y: 100 }, { w: 200, h: 100 }, { w: 1000, h: 800 })).toEqual({
      x: 688,
      y: 112,
    });
  });

  it('下边缘放不下时翻到上方', () => {
    expect(placeBubble({ x: 100, y: 700 }, { w: 200, h: 100 }, { w: 1000, h: 800 })).toEqual({
      x: 112,
      y: 588,
    });
  });

  it('翻到外侧后仍夹在视口边距内', () => {
    expect(placeBubble({ x: 5, y: 5 }, { w: 990, h: 890 }, { w: 1000, h: 800 })).toEqual({
      x: 8,
      y: 8,
    });
  });

  it('气泡大于视口时也只贴边放置', () => {
    expect(placeBubble({ x: 500, y: 400 }, { w: 1200, h: 900 }, { w: 1000, h: 800 })).toEqual({
      x: 8,
      y: 8,
    });
  });
});
