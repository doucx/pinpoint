/**
 * 气泡定位。纯函数：给定点击点、气泡尺寸与视口，返回左上角坐标。
 */

const MARGIN = 8;
const GAP = 12;

export function placeBubble(point, size, viewport) {
  const width = Math.max(0, size.w || 0);
  const height = Math.max(0, size.h || 0);
  const viewportWidth = Math.max(0, viewport.w || 0);
  const viewportHeight = Math.max(0, viewport.h || 0);

  let x = point.x + GAP;
  let y = point.y + GAP;

  if (x + width > viewportWidth - MARGIN) {
    x = point.x - width - GAP;
  }
  if (y + height > viewportHeight - MARGIN) {
    y = point.y - height - GAP;
  }

  const maxX = Math.max(MARGIN, viewportWidth - width - MARGIN);
  const maxY = Math.max(MARGIN, viewportHeight - height - MARGIN);

  x = Math.min(Math.max(x, MARGIN), maxX);
  y = Math.min(Math.max(y, MARGIN), maxY);

  return { x, y };
}
