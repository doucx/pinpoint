import { CFG } from '../config.js';

/**
 * 把 JS 侧配置映射成 Shadow DOM 内的 CSS 变量，CSS 文件只引用变量。
 */
export function applyTheme(host) {
  host.style.setProperty('--pp-accent', CFG.accent);
  host.style.setProperty('--pp-accent-strong', CFG.accentStrong);
  host.style.setProperty('--pp-accent-bg', CFG.accentBg);
}
