import { beforeAll, describe, expect, it, vi } from 'vitest';

const TARGET_LABEL = '开启新对话';

describe('主流程（真实安装后的 DOM 行为）', () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  let target = null;
  let strongTarget = null;
  let weakTarget = null;

  beforeAll(async () => {
    document.body.innerHTML = `
      <main>
        <h1>测试页标题</h1>
        <aside aria-label="侧栏">
          <div aria-label="${TARGET_LABEL}" tabindex="0">${TARGET_LABEL}</div>
        </aside>
        <div class="weak-zone">
          <p>附近说明</p>
          <div><div><span class="weak-target"></span></div></div>
        </div>
      </main>
    `;
    document.title = '测试页';
    strongTarget = document.querySelector(`[aria-label="${TARGET_LABEL}"]`);
    weakTarget = document.querySelector('.weak-target');
    target = strongTarget;
    document.elementFromPoint = () => target;
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    await import('../src/main.js');
  });

  function pressHotkey() {
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'c',
        code: 'KeyC',
        ctrlKey: true,
        shiftKey: true,
        altKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
  }

  function pressEscape() {
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
  }

  function clickTarget() {
    window.dispatchEvent(
      new MouseEvent('click', {
        clientX: 10,
        clientY: 10,
        bubbles: true,
        cancelable: true,
      }),
    );
  }

  it('快捷键进入、点击锁定、面板渲染并复制', async () => {
    target = strongTarget;
    pressHotkey();

    const panel = document.getElementById('__pinpoint_panel__');
    expect(document.documentElement.style.cursor).toBe('crosshair');
    expect(panel).not.toBeNull();
    expect(panel.style.display).not.toBe('block');

    clickTarget();

    expect(panel.style.display).toBe('block');
    const detail = panel.shadowRoot.querySelector('.detail').textContent;
    expect(detail).toContain('定位：aside[aria-label="侧栏"] 内的 div[aria-label="开启新对话"]');
    expect(detail).toContain('候选定位器：');
    expect(detail).toContain('div[aria-label="开启新对话"]（命中 1）');

    panel.shadowRoot.querySelector('[data-act="copy"]').click();

    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0][0]).toContain('请把下面这个控件当作我所说的“这个控件”');
    expect(writeText.mock.calls[0][0]).toContain('pinpoint.facts.v1');
    await vi.waitFor(() => expect(panel.style.display).toBe('none'));
    expect(document.documentElement.style.cursor).toBe('');
  });

  it('Esc 先从锁定回到选择，再退出并恢复光标', () => {
    target = strongTarget;
    pressHotkey();
    clickTarget();

    pressEscape();
    expect(document.documentElement.style.cursor).toBe('crosshair');

    pressEscape();
    expect(document.documentElement.style.cursor).toBe('');
    expect(document.getElementById('__pinpoint_panel__').style.display).toBe('none');
  });

  it('弱锚点显示弱徽标、自动聚焦备注并隐藏无意义的唯一性提示', () => {
    target = weakTarget;
    target.getBoundingClientRect = () => ({
      left: 100,
      top: 50,
      width: 32,
      height: 32,
    });

    const parent = target.parentElement;
    parent.style.position = 'fixed';
    parent.getBoundingClientRect = () => ({
      left: 990,
      top: 200,
      width: 34,
      height: 292,
    });

    pressHotkey();
    clickTarget();

    const panel = document.getElementById('__pinpoint_panel__');
    const badge = panel.shadowRoot.querySelector('.strength');
    expect(badge.textContent).toBe('定位强度：弱');
    expect(badge.classList.contains('weak')).toBe(true);

    const note = panel.shadowRoot.querySelector('.note');
    expect(note.placeholder).toContain('缺少稳定锚点');
    expect(panel.shadowRoot.activeElement).toBe(note);

    const detail = panel.shadowRoot.querySelector('.detail').textContent;
    expect(detail).toContain('定位强度：弱（路径依赖页面结构）');
    expect(detail).not.toContain('匹配：');
    expect(detail).toContain('附近文本：附近说明');
    expect(detail).toContain('父级：div，34×292px，position: fixed，fixed=是');
    expect(detail).toContain('父级视口：left 990px / top 200px / 距右 0px / 距底 276px');

    panel.shadowRoot.querySelector('[data-act="close"]').click();
    expect(panel.style.display).toBe('none');
  });
});
