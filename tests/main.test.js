import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const TARGET_LABEL = '开启新对话';
const settingStore = new Map();
const writeText = vi.fn().mockResolvedValue(undefined);

let menuCommands = [];
let menuId = 0;
let target = null;

function findMenu(text) {
  return menuCommands.find((command) => command.label.includes(text));
}

function parseOutput(text) {
  const lines = text.split('\n');
  expect(lines).toHaveLength(3);
  expect(lines[0]).toBe('````json');
  expect(lines[2]).toBe('````');
  return JSON.parse(lines[1]);
}

beforeAll(async () => {
  document.body.innerHTML = `
    <main>
      <h1>测试页标题</h1>
      <aside aria-label="侧栏">
        <div aria-label="${TARGET_LABEL}" tabindex="0">${TARGET_LABEL}</div>
      </aside>
    </main>
  `;
  document.title = '测试页';

  target = document.querySelector(`[aria-label="${TARGET_LABEL}"]`);
  document.elementFromPoint = () => target;

  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });

  globalThis.GM_getValue = (key, fallback) =>
    settingStore.has(key) ? settingStore.get(key) : fallback;
  globalThis.GM_setValue = (key, value) => {
    settingStore.set(key, value);
  };
  globalThis.GM_registerMenuCommand = (label, callback) => {
    menuId += 1;
    const command = { id: menuId, label, callback };
    menuCommands.push(command);
    return command.id;
  };
  globalThis.GM_unregisterMenuCommand = vi.fn((id) => {
    menuCommands = menuCommands.filter((command) => command.id !== id);
  });

  await import('../src/main.js');
});

beforeEach(() => {
  writeText.mockClear();
  document.documentElement.style.cursor = '';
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

describe('备注气泡模式', () => {
  it('点击后在鼠标附近打开备注气泡，复制 JSON 并退出', async () => {
    expect(findMenu('点击后')?.label).toContain('显示备注浮层');
    expect(findMenu('输出围栏')?.label).toContain('包含');

    target = document.querySelector(`[aria-label="${TARGET_LABEL}"]`);
    pressHotkey();
    expect(document.documentElement.style.cursor).toBe('crosshair');

    clickTarget();

    const panel = document.getElementById('__pinpoint_panel__');
    expect(panel.style.display).toBe('block');
    expect(panel.shadowRoot.querySelector('.panel').style.left).toBe('22px');
    expect(panel.shadowRoot.querySelector('.panel').style.top).toBe('22px');

    const note = panel.shadowRoot.querySelector('.note');
    expect(panel.shadowRoot.activeElement).toBe(note);

    note.value = '改悬停颜色';
    note.dispatchEvent(new Event('input', { bubbles: true }));

    panel.shadowRoot.querySelector('[data-act="copy"]').click();

    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const payload = parseOutput(writeText.mock.calls[0][0]);
    expect(payload.schema).toBe('pinpoint.facts.v1');
    expect(payload.target.name.value).toBe(TARGET_LABEL);
    expect(payload.note).toBe('改悬停颜色');

    await vi.waitFor(() => expect(panel.style.display).toBe('none'));
    expect(document.documentElement.style.cursor).toBe('');
  });

  it('Esc 关闭气泡并退出选择模式', () => {
    target = document.querySelector(`[aria-label="${TARGET_LABEL}"]`);
    pressHotkey();
    clickTarget();

    const panel = document.getElementById('__pinpoint_panel__');
    expect(panel.style.display).toBe('block');

    pressEscape();

    expect(panel.style.display).toBe('none');
    expect(document.documentElement.style.cursor).toBe('');
    expect(writeText).not.toHaveBeenCalled();
  });
});

describe('直接复制模式', () => {
  it('通过 Tampermonkey 菜单切换后，点击直接复制且不打开气泡', async () => {
    findMenu('点击后').callback();

    expect(settingStore.get('pinpoint.clickAction')).toBe('copy');
    expect(findMenu('点击后').label).toContain('直接复制');

    target = document.querySelector(`[aria-label="${TARGET_LABEL}"]`);
    pressHotkey();
    clickTarget();

    const panel = document.getElementById('__pinpoint_panel__');
    expect(panel.style.display).not.toBe('block');

    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const payload = parseOutput(writeText.mock.calls[0][0]);
    expect(payload.target.name.value).toBe(TARGET_LABEL);
    expect(payload.note).toBeUndefined();
    expect(document.documentElement.style.cursor).toBe('');

    findMenu('点击后').callback();
    expect(settingStore.get('pinpoint.clickAction')).toBe('bubble');
    expect(findMenu('点击后').label).toContain('显示备注浮层');
  });
});

describe('围栏设置', () => {
  it('关闭围栏后复制纯 JSON，再次切换恢复围栏', async () => {
    findMenu('输出围栏').callback();

    expect(settingStore.get('pinpoint.includeFence')).toBe(false);
    expect(findMenu('输出围栏').label).toContain('不包含');

    target = document.querySelector(`[aria-label="${TARGET_LABEL}"]`);
    pressHotkey();
    clickTarget();

    const panel = document.getElementById('__pinpoint_panel__');
    expect(panel.style.display).toBe('block');
    panel.shadowRoot.querySelector('[data-act="copy"]').click();

    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const raw = writeText.mock.calls[0][0];
    expect(raw.split('\n')).toHaveLength(1);
    expect(raw.startsWith('{')).toBe(true);
    expect(JSON.parse(raw).schema).toBe('pinpoint.facts.v1');

    findMenu('输出围栏').callback();
    expect(settingStore.get('pinpoint.includeFence')).toBe(true);
    expect(findMenu('输出围栏').label).toContain('包含');
  });
});
