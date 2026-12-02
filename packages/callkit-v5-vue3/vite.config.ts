import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import dts from 'vite-plugin-dts'
import { resolve } from 'node:path'
import pkg from './package.json'

export default defineConfig({
  plugins: [
    vue(),
    dts({
      include: ['src/**/*'],
      // env.d.ts 需参与声明生成（index.ts 引用其全局常量），但不随产物发布
      exclude: ['src/**/*.test.ts', 'src/**/*.spec.ts'],
      outDir: 'dist',
      tsconfigPath: './tsconfig.json',
      rollupTypes: false,
      insertTypesEntry: true,
      copyDtsFiles: false,
    }),
  ],
  define: {
    // 与 core 的 __CALLKIT_VERSION__ 分离：test 工程同时注入两者时不会互相覆盖
    __CALLKIT_VUE3_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      name: 'EasemobCallKitVue3V5',
      fileName: () => 'index.js',
      formats: ['es'],
    },
    cssCodeSplit: false,
    rollupOptions: {
      external: [
        '@easemob-community/callkit-core-v5',
        'easemob-websdk',
        'agora-rtc-sdk-ng',
        'vue',
      ],
      output: {
        exports: 'named',
        assetFileNames: (assetInfo) =>
          assetInfo.name?.endsWith('.css') ? 'style.css' : assetInfo.name || '',
      },
    },
    outDir: 'dist',
    sourcemap: true,
    emptyOutDir: true,
    minify: false,
  },
})
