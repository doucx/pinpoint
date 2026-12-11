import { defineConfig } from 'vite';
import monkey from 'vite-plugin-monkey';
import packageJson from './package.json';

// https://vitejs.dev/config/
export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.js'],
      // 事件绑定与 Shadow DOM 渲染由 tests/main.test.js 的 DOM 集成测试约束。
      exclude: ['src/main.js', 'src/ui/**'],
    },
  },
  plugins: [
    monkey({
      entry: 'src/main.js',
      userscript: {
        name: 'AI 控件指认器',
        namespace: 'https://github.com/doucx/pinpoint',
        version: packageJson.version,
        description: '按 Ctrl+Shift+Alt+C 选择页面控件，生成可直接粘贴给 AI 的单行 JSON 事实包。',
        author: 'doucx',
        match: ['*://*/*'],
        grant: ['GM_getValue', 'GM_setValue', 'GM_registerMenuCommand', 'GM_unregisterMenuCommand'],
        license: 'MIT',
        noframes: true,
        'run-at': 'document-idle',
      },
      build: {
        fileName: 'pinpoint.user.js',
      },
    }),
  ],
});
