/**
 * Playground 专用配置。
 *
 * `vite playground` 的配置从 playground 目录解析，因此根目录 vite.config.ts 的
 * define 不会生效——这里显式注入两个独立版本常量，并支持 source / dist 两种运行模式：
 *
 *   pnpm dev        → source：加载 ../src/index.ts
 *   pnpm dev:dist   → dist  ：加载 ../dist/index.js（等价 tgz 消费者的产物）
 */
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'
import v5Pkg from '../package.json'
import corePkg from '../../callkit-core-v5/package.json'

/**
 * dev 模式下 Vite 不会把 define 常量替换进依赖里的源码（会被当作未声明标识符原样保留），
 * 这里在页面入口先行挂到 globalThis，使 `typeof __CALLKIT_VUE3_VERSION__` 能读到真实版本。
 * 构建产物里的 VERSION 已在打包时固化为字面量，不依赖此注入。
 */
function versionGlobals(): Plugin {
  return {
    name: 'callkit-playground-version-globals',
    transformIndexHtml() {
      return [
        {
          tag: 'script',
          injectTo: 'head-prepend',
          children: [
            `globalThis.__CALLKIT_VUE3_VERSION__=${JSON.stringify(v5Pkg.version)};`,
            `globalThis.__CALLKIT_VERSION__=${JSON.stringify(corePkg.version)};`,
          ].join(''),
        },
      ]
    },
  }
}

export default defineConfig(({ mode }) => {
  const isDist = mode === 'dist'

  return {
    plugins: [vue(), versionGlobals()],
    define: {
      // 与 core 的 __CALLKIT_VERSION__ 分离，防止两个包版本互相覆盖
      __CALLKIT_VUE3_VERSION__: JSON.stringify(v5Pkg.version),
      __CALLKIT_VERSION__: JSON.stringify(corePkg.version),
    },
    resolve: {
      alias: [
        {
          find: /^\.\.\/src\/index$/,
          replacement: isDist
            ? resolve(__dirname, '../dist/index.js')
            : resolve(__dirname, '../src/index.ts'),
        },
      ],
    },
    server: {
      port: 5175,
      strictPort: true,
    },
  }
})
