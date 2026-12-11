import { beforeEach, describe, expect, it } from 'vitest';
import {
  accessibleName,
  accessibleNameInfo,
  implicitRole,
  visibleText,
} from '../src/accessibility.js';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('accessibleName', () => {
  it('优先使用 aria-labelledby 引用的文本', () => {
    document.body.innerHTML = `
      <span id="save">保存</span>
      <span id="settings">设置</span>
      <button aria-labelledby="save settings" aria-label="被忽略"></button>
    `;
    expect(accessibleName(document.querySelector('button'))).toBe('保存 设置');
  });

  it('使用 aria-label', () => {
    document.body.innerHTML = '<div aria-label=" 开启新对话 "></div>';
    expect(accessibleName(document.querySelector('div'))).toBe('开启新对话');
  });

  it('使用 label 关联文本而不是 placeholder', () => {
    document.body.innerHTML = `
      <label for="q">搜索</label>
      <input id="q" placeholder="请输入关键字">
    `;
    expect(accessibleName(document.getElementById('q'))).toBe('搜索');
  });

  it('按钮型 input 使用 value', () => {
    document.body.innerHTML = '<input type="submit" value="提交">';
    expect(accessibleName(document.querySelector('input'))).toBe('提交');
  });

  it('图片使用 alt', () => {
    document.body.innerHTML = '<img alt="品牌标志">';
    expect(accessibleName(document.querySelector('img'))).toBe('品牌标志');
  });

  it('没有其他名称时使用 placeholder', () => {
    document.body.innerHTML = '<input placeholder="搜索消息">';
    expect(accessibleName(document.querySelector('input'))).toBe('搜索消息');
  });

  it('最后才使用 title', () => {
    document.body.innerHTML = '<div title="悬浮提示"></div>';
    expect(accessibleName(document.querySelector('div'))).toBe('悬浮提示');
  });

  it('退回可见文本并折叠空白', () => {
    document.body.innerHTML = '<button>  保存 \n  修改  </button>';
    expect(accessibleName(document.querySelector('button'))).toBe('保存 修改');
  });

  it('忽略脚本、样式与 aria-hidden 子树', () => {
    document.body.innerHTML = `
      <div>可见<script>bad()</script><style>.x{}</style><span aria-hidden="true">隐藏</span></div>
    `;
    expect(accessibleName(document.querySelector('div'))).toBe('可见');
  });
});

describe('accessibleNameInfo', () => {
  it('标注名称来源：aria-label', () => {
    document.body.innerHTML = '<button aria-label="发送"></button>';
    expect(accessibleNameInfo(document.querySelector('button'))).toEqual({
      value: '发送',
      source: 'aria-label',
      approximate: false,
    });
  });

  it('标注名称来源：label', () => {
    document.body.innerHTML = '<label for="q">搜索</label><input id="q">';
    expect(accessibleNameInfo(document.getElementById('q'))).toEqual({
      value: '搜索',
      source: 'label',
      approximate: false,
    });
  });

  it('可见文本来源标记为近似', () => {
    document.body.innerHTML = '<button>保存</button>';
    expect(accessibleNameInfo(document.querySelector('button'))).toEqual({
      value: '保存',
      source: 'text',
      approximate: true,
    });
  });

  it('没有名称时来源为 none', () => {
    document.body.innerHTML = '<div></div>';
    expect(accessibleNameInfo(document.querySelector('div'))).toEqual({
      value: '',
      source: 'none',
      approximate: false,
    });
  });
});

describe('visibleText', () => {
  it('按配置长度截断并追加省略号', () => {
    document.body.innerHTML = `<div>${'字'.repeat(100)}</div>`;
    const text = visibleText(document.querySelector('div'));
    expect(text).toHaveLength(80);
    expect(text.endsWith('…')).toBe(true);
  });

  it('支持调用方指定更长的上限', () => {
    document.body.innerHTML = `<div>${'字'.repeat(200)}</div>`;
    const text = visibleText(document.querySelector('div'), 120);
    expect(text).toHaveLength(120);
    expect(text.endsWith('…')).toBe(true);
  });
});

describe('implicitRole', () => {
  it('映射常见链接与表单控件', () => {
    document.body.innerHTML = `
      <a href="/x">链接</a>
      <a>无 href</a>
      <button>按钮</button>
      <input type="search">
      <input type="checkbox">
      <input type="range">
      <input type="number">
      <select></select>
      <select multiple></select>
      <textarea></textarea>
    `;
    const [link, plainAnchor, button, search, checkbox, range, number, select, multiSelect] =
      document.body.querySelectorAll('*');

    expect(implicitRole(link)).toBe('link');
    expect(implicitRole(plainAnchor)).toBe('');
    expect(implicitRole(button)).toBe('button');
    expect(implicitRole(search)).toBe('searchbox');
    expect(implicitRole(checkbox)).toBe('checkbox');
    expect(implicitRole(range)).toBe('slider');
    expect(implicitRole(number)).toBe('spinbutton');
    expect(implicitRole(select)).toBe('combobox');
    expect(implicitRole(multiSelect)).toBe('listbox');
    expect(implicitRole(document.querySelector('textarea'))).toBe('textbox');
  });

  it('映射地标与装饰性图片', () => {
    document.body.innerHTML = `
      <nav></nav>
      <main></main>
      <aside></aside>
      <dialog></dialog>
      <img alt="">
    `;
    expect(implicitRole(document.querySelector('nav'))).toBe('navigation');
    expect(implicitRole(document.querySelector('main'))).toBe('main');
    expect(implicitRole(document.querySelector('aside'))).toBe('complementary');
    expect(implicitRole(document.querySelector('dialog'))).toBe('dialog');
    expect(implicitRole(document.querySelector('img'))).toBe('presentation');
  });
});
