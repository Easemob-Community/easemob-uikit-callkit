# CallKit V5 Vue3 — P4 工程与发版规格

> 阶段：P4（类型检查、构建、关键单测、测试工程接入、包产物验证）
> 前置：P1 单聊 + P2 群聊 + P3 完整体验已完成并静态验证（typecheck 0、v5 单测 67/67、build 成功、core 149/149）
> 约束：不修改 `packages/callkit-core-v5`、`packages/callkit-vue3`、`test/`；不 commit/push；**未经用户再次确认不生成 tgz、不发布**。

---

## 1. 目标与验收

### 目标

1. **测试工程可辨识真实版本**：playground 支持 source / dist 两种模式，横幅同时显示 mode、vue3 版本、core 版本；端口固定且 strictPort。
2. **版本常量分离**：vue3 构建使用 `__CALLKIT_VUE3_VERSION__`，core 使用 `__CALLKIT_VERSION__`，互不覆盖；两种模式下都显示真实版本而非 `dev`。
3. **关键行为有针对性测试**：IM 归一化、事件投影（core 事件 → store/UI 状态）、RTC 幂等与代际取消。
4. **包产物可交付**：`package.json` 元数据（exports/files/sideEffects/peerDeps）与 vite external 一致，dist 含 JS + d.ts + style.css，不含源码/测试。
5. **回归门禁**：v5 typecheck 0、单测全绿、build 成功；core-v5 测试不回归。

### 验收（可执行）

- [ ] `playground` 以 source 模式启动，横幅显示 `mode=source`、`vue3=0.1.0`、`core=0.1.0`
- [ ] `playground` 以 dist 模式启动，横幅显示 `mode=dist`、版本相同，且运行时加载的是 `dist/index.js`
- [ ] 端口被占用时直接报错（strictPort），不会静默切换端口
- [ ] `vitest run` 含新增事件投影测试，全绿
- [ ] `vite build` 成功；`dist/index.js` 中 `VERSION` 为 `0.1.0` 字面量；`dist/index.d.ts` + `dist/style.css` 存在
- [ ] core-v5 `vitest run` 不低于 149/149

---

## 2. 架构决策

| 关注点 | 决策 | 理由 |
|---|---|---|
| playground 配置位置 | 新增 `playground/vite.config.ts` | `vite playground` 的配置从 root（playground）解析，此前根 `vite.config.ts` 的 define 不会生效，导致 source 模式显示 `dev` |
| source / dist 切换 | 同一配置按 `mode` 分支：`vite playground`（source）/ `vite playground --mode dist`（dist） | 不引入第二套工程；dist 模式等价于 tgz 消费者加载的产物 |
| 模块解析 | source 别名包名 → `src/index.ts`；dist 别名 → `dist/index.js` | 两种模式走同一份 `import ... from 包名`，切换只影响解析目标 |
| 版本展示 | 横幅分别读取 vue3 `VERSION` 与 core `VERSION` | 防呆：一眼区分包版本与 core 版本 |
| 事件投影测试 | 直接构造 fake `CallKitV5Instance`，捕获 `core.onEvent` 后手动派发事件 | 不依赖真实 IM/RTC；验证 store 投影与群聊/单聊分流 |
| 产物验证 | shell 检查 dist 结构与版本字面量，不新增打包脚本 | 避免过度工程 |

---

## 3. 文件级实施清单

### 3.1 `packages/callkit-v5-vue3/package.json`（修改）

- 新增 `"sideEffects": ["**/*.css"]`（CSS 不被 tree-shake）。
- 新增 `"build:pack": "pnpm run build && node -e \"require('fs').mkdirSync('../../release',{recursive:true})\" && pnpm pack --pack-destination ../../release"`（仅脚本，不在本阶段执行）。
- `peerDependencies` 保持 `agora-rtc-sdk-ng` 可选（仅类型引用，运行时不强依赖）；不改 `files`/`exports`。

### 3.2 `playground/vite.config.ts`（新增）

```ts
export default defineConfig(({ mode }) => {
  const isDist = mode === 'dist'
  return {
    plugins: [vue()],
    define: {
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
    server: { port: 5175, strictPort: true },
  }
})
```

### 3.3 `playground/index.html`（修改）

- 横幅区域增加 `mode` / `vue3` / `core` 三个 badge；标题由 “P0 Headless 信令验证” 改为通用描述。

### 3.4 `playground/main.ts`（修改）

- 从 core 引入 `VERSION as CORE_VERSION`。
- 启动横幅显示 `mode = import.meta.env.DEV ? 'source' : 'build'`（dist/source 由配置注入的 `__CALLKIT_PLAYGROUND_MODE__` 决定更准确）。

> 实现采用 `define: { __CALLKIT_PLAYGROUND_MODE__: JSON.stringify(isDist ? 'dist' : 'source') }`，避免依赖 `import.meta.env` 的模糊语义。

### 3.5 `src/composables/useCallKitCore.test.ts`（新增）

覆盖：

1. `incomingCall` 的 `callerInfo` 以 `signal` 来源写入 `globalCallStore`。
2. `callAccepted` 的 `calleeInfo` 写入 `globalCallStore`。
3. `callDurationUpdated` 写入 `singleCallStore`；`callEnded` 后时长归零、状态回到 IDLE。
4. `localVideoChanged` 在无群会话时写单聊 store；有群会话时写群聊 store。
5. `callError` 写入 `error`，`clearError()` 清空。
6. `detach()` 退订 core 并复位单聊/群聊状态。

测试通过 fake 实例：

```ts
const handlers: Array<(e: CallKitEvent) => void> = []
const core = {
  onEvent: (h) => { handlers.push(h); return () => {...} },
  getSingleCallState: () => state,
  getGroupCallSession: () => groupSession,
  getGroupCallParticipants: () => [],
  toggleAudio: vi.fn(),
  toggleVideo: vi.fn(),
  ...
}
```

### 3.6 明确不做

- 不新增第二套测试工程；不改 `test/`（SDK 4）工程。
- 不改 core-v5 任何文件。
- 不生成 tgz、不发布 npm。
- 不为 playground 引入 Vue UI 重写（现有 headless 页面保留）。

---

## 4. 验证命令

```bash
cd packages/callkit-v5-vue3 && ../../node_modules/.bin/vue-tsc --noEmit --skipLibCheck
cd packages/callkit-v5-vue3 && ./node_modules/.bin/vitest run
cd packages/callkit-v5-vue3 && ./node_modules/.bin/vite build
cd packages/callkit-core-v5 && ./node_modules/.bin/vitest run   # 不得低于 149/149
cd packages/callkit-v5-vue3 && ./node_modules/.bin/vite playground --mode dist --port 5176  # 冒烟（可选）
```

产物检查：

```bash
ls packages/callkit-v5-vue3/dist
grep -c "0.1.0" packages/callkit-v5-vue3/dist/index.js
test ! -e packages/callkit-v5-vue3/dist/*.test.* 
```

---

## 5. 风险与处置

| 风险 | 处置 |
|---|---|
| playground 配置未被解析 | 配置放在 `playground/` 根（vite root 即该目录），并在启动横幅打印 mode 验证 |
| dist 模式误加载源码 | alias 明确指向 `dist/index.js`；横幅显示 dist 且启动前 `vite build` |
| useCallKitCore 模块级单例串测 | 每个用例 `afterEach(() => detach())`，事件日志与订阅在 detach 后复位 |
| 版本常量再次互相覆盖 | vue3 用独立常量名；配置同时注入两者，测试断言横幅取值互不影响 |

---

## 6. 交付物

- P4 代码变更（package.json、playground 配置/入口、新增事件投影测试）
- `.trae/specs/callkit-v5-vue3-p4/spec.md` 与 `tasks.md`
- typecheck / vitest / build / core 回归 / dist 产物检查输出
- 明确声明：未执行手动双账号通话验证，未生成 tgz，未提交
